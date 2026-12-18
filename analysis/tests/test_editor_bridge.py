"""Editor bridge: OTIO written to its published schema and read back by an independent reader, a portable package that checks itself, and a validator that finds real problems."""
import json
import os
import shutil

import pytest

from pulseframe_analysis import editor_bridge as B
from tests.test_editor_export import project  # noqa: F401  (the fixture: a small film with two shot takes and one missing)


def test_rates_are_the_exact_rationals_editors_use():
    assert B.rate(23.976) == pytest.approx(24000 / 1001) and B.rate(29.97) == pytest.approx(30000 / 1001) and B.rate(24.0) == 24.0 and B.rate(25) == 25.0


def test_otio_has_the_published_schema_names_and_exact_frames(project):
    d, film = project
    r = B.write_otio(d, film)
    assert len(r["files"]) == 2 and r["missing"] == ["S01-03"]
    shots = json.load(open([f for f in r["files"] if f.endswith("shots.otio")][0], encoding="utf-8"))
    assert shots["OTIO_SCHEMA"] == "Timeline.1" and shots["tracks"]["OTIO_SCHEMA"] == "Stack.1"
    video = shots["tracks"]["children"][0]
    assert video["OTIO_SCHEMA"] == "Track.1" and video["kind"] == "Video"
    clips = [c for c in video["children"] if c["OTIO_SCHEMA"] == "Clip.2"]
    assert len(clips) == 2
    first = clips[0]["source_range"]
    assert first["OTIO_SCHEMA"] == "TimeRange.1" and first["duration"]["OTIO_SCHEMA"] == "RationalTime.1"
    assert first["duration"]["value"] == 36.0 and first["duration"]["rate"] == 24.0            # 1.5 s at 24 fps
    ref = clips[0]["media_references"]["DEFAULT_MEDIA"]
    assert ref["OTIO_SCHEMA"] == "ExternalReference.1" and os.path.isabs(ref["target_url"]) and "\\" not in ref["target_url"] and ref["target_url"].endswith("a&b.mp4")      # a plain path, as Resolve reads it


def test_every_file_it_wrote_reads_back_clean(project):
    d, film = project
    for c in B.write_otio(d, film)["check"]:
        assert c["ok"], c
        assert c["clips"] >= 1


def test_the_package_is_self_contained_and_survives_being_moved(project, tmp_path):
    d, film = project
    r = B.portable(d, film)
    assert r["check"]["ok"], r["check"]
    moved = str(tmp_path / "elsewhere" / "copy")
    shutil.copytree(r["folder"], moved)
    shutil.rmtree(d)                                                     # the original media is gone
    assert B.validate(moved)["ok"]
    doc = json.load(open(os.path.join(moved, r["timelines"][-1]), encoding="utf-8"))
    urls = [c["media_references"]["DEFAULT_MEDIA"]["target_url"] for t in doc["tracks"]["children"] for c in t["children"] if c["OTIO_SCHEMA"] == "Clip.2"]
    assert urls and all(u.startswith("media/") and ":" not in u for u in urls)               # relative, no drive letter


def test_a_damaged_or_missing_media_file_is_found_not_guessed(project):
    d, film = project
    r = B.portable(d, film)
    media = sorted(os.listdir(os.path.join(r["folder"], "media")))
    with open(os.path.join(r["folder"], "media", media[-1]), "ab") as f:
        f.write(b"x")
    os.remove(os.path.join(r["folder"], "media", media[0]))
    v = B.validate(r["folder"])
    assert not v["ok"] and any("is missing" in p for p in v["problems"]) and any("does not match the manifest" in p for p in v["problems"])


def test_a_package_never_overwrites_an_existing_folder(project):
    d, film = project
    r = B.portable(d, film)
    with pytest.raises(SystemExit, match="already exists"):
        B.portable(d, film)
    assert os.path.isdir(r["folder"])


def test_the_validator_finds_a_clip_past_its_media_a_missing_file_and_an_overlap(project, tmp_path):
    d, film = project
    r = B.write_otio(d, film)
    p = [f for f in r["files"] if f.endswith("shots.otio")][0]
    doc = json.load(open(p, encoding="utf-8"))
    track = doc["tracks"]["children"][0]["children"]
    clips = [c for c in track if c["OTIO_SCHEMA"] == "Clip.2"]
    clips[0]["source_range"]["duration"]["value"] = 9999.0
    clips[1]["media_references"]["DEFAULT_MEDIA"]["target_url"] = "file:///does/not/exist.mp4"
    bad = str(tmp_path / "bad.otio")
    json.dump(doc, open(bad, "w", encoding="utf-8"))
    v = B.validate_otio(bad)
    assert not v["ok"] and any("runs past the end" in x for x in v["problems"]) and any("media not found" in x for x in v["problems"])


def test_clips_that_would_overlap_on_one_track_are_moved_and_said_so():
    c = lambda i, s, l: {"id": i, "name": i, "path": "x.mp4", "start": s, "length": l, "src_in": 0.0, "media_s": 10.0}  # noqa: E731
    t, notes = B._track("T", "Video", [c("a", 0, 2), c("b", 1.5, 1)], 24.0, lambda c: "x.mp4")
    clips = [x for x in t["children"] if x["OTIO_SCHEMA"] == "Clip.2"]
    assert len(clips) == 2 and notes and "moved" in notes[0]
    assert not any(x["OTIO_SCHEMA"] == "Gap.1" for x in t["children"])                    # back to back, no overlap, no hole


def test_the_xml_the_app_already_writes_validates_too(project):
    d, film = project
    from pulseframe_analysis import editor_export as X
    r = X.package(d, "resolve", film)
    v = B.validate(r["path"])
    assert v["ok"], v


def test_xml_with_entity_declarations_is_refused_not_expanded(tmp_path):
    p = tmp_path / "evil.xml"
    p.write_text('<?xml version="1.0"?><!DOCTYPE xmeml [<!ENTITY a "aaaa">]><xmeml>&a;</xmeml>', encoding="utf-8")
    v = B.validate(str(p))
    assert not v["ok"] and "entity" in v["problems"][0]


# ---- review fixes (1.131.1) ----
def test_a_utf16_xml_with_entities_is_refused_not_parsed(tmp_path):
    p = tmp_path / "x.xml"
    p.write_bytes('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><xmeml><sequence/></xmeml>'.encode("utf-16"))
    r = B.validate(str(p))
    assert not r["ok"] and "UTF-8" in r["problems"][0]


def test_entity_declarations_are_refused_whatever_the_letter_case(tmp_path):
    p = tmp_path / "x.xml"
    p.write_text('<?xml version="1.0"?><!DOCTYPE x [<!entity a "aaaa">]><xmeml/>', encoding="utf-8")
    assert not B.validate(str(p))["ok"] and "entity" in B.validate(str(p))["problems"][0]


def test_a_manifest_cannot_point_outside_its_package(tmp_path):
    pkg = tmp_path / "pkg"
    pkg.mkdir()
    outside = tmp_path / "secret.bin"
    outside.write_bytes(b"x")
    json.dump({"media": [{"file": "../secret.bin", "bytes": 1, "sha256": "0"}, {"file": str(outside), "bytes": 1, "sha256": "0"}], "timelines": ["../secret.bin"]}, open(pkg / "manifest.json", "w"))
    r = B.validate(str(pkg))
    assert not r["ok"] and sum("outside the package" in p for p in r["problems"]) == 3


def test_an_oversized_otio_is_refused_before_it_is_read_whole(tmp_path, monkeypatch):
    monkeypatch.setattr(B, "MAX_OTIO", 10)
    p = tmp_path / "big.otio"
    p.write_text('{"OTIO_SCHEMA": "Timeline.1", "padding": "' + "x" * 100 + '"}', encoding="utf-8")
    assert "too large" in B.validate_otio(str(p))["problems"][0]


def test_a_marker_that_starts_like_a_formula_is_written_as_text():
    assert B._csv_safe("=HYPERLINK(1)") == "'=HYPERLINK(1)" and B._csv_safe("+1") == "'+1" and B._csv_safe("@x") == "'@x" and B._csv_safe("Verse 1") == "Verse 1"
