"""Phases 3 and 4 of the dance engine: accents on counts, the dance review in Check my video, the 8-count sheet, reference clips and the genre presets."""
import json
import os

import pytest

from pulseframe_analysis import checkup, dance_plan as P, dance_sheet, songgen
from pulseframe_analysis import moves as L
from tests.test_moves import proj  # noqa: F401  the same little song and shot plan

pytestmark = pytest.mark.unit


def test_accents_are_turned_into_counts():
    assert P.accent_counts({"accents": [8.0, 9.0, 10.0, 99.0]}, 8.0, 16.0, 120) == [1, 3, 5]
    assert P.accent_counts({}, 0, 8, 120) == []
    assert P.accent_counts({"accents": [1, 2, 3, 4, 5, 6]}, 0, 10, 120, limit=2) == [3, 5]


def test_the_plan_tells_the_move_where_the_song_hits(proj):
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["accents"] = [16.0, 17.0]
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    plan = P.plan(proj, ["afrobeats"], seed=1, scope="all")["plan"]
    assert "strongest hits land on counts" in plan["shots"]["S01-03"]["motion"]
    assert "strongest hits" not in plan["shots"]["S01-01"]["motion"]


def test_a_dance_that_fits_the_song_has_nothing_to_report(proj):
    assert P.review(proj) == []                                  # nothing designed: nothing to say
    P.plan(proj, ["afrobeats"], seed=1, scope="all")
    assert [f for f in P.review(proj) if f["level"] != "note"] == []


def test_the_review_notices_a_new_tempo_and_a_new_chorus_shot(proj):
    P.plan(proj, ["afrobeats"], seed=1, scope="all")
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["bpm"] = 140
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    d = json.load(open(os.path.join(proj, "directed.json")))
    d["scenes"][0]["shots"].append({"id": "S01-06", "start": 40, "end": 46, "performers": ["Amara"], "beats": ["More."]})
    json.dump(d, open(os.path.join(proj, "directed.json"), "w"))
    ids = {f["id"] for f in P.review(proj)}
    assert "dance:tempo" in ids and "dance:new" in ids


def test_check_my_video_includes_the_dance(proj):
    P.plan(proj, ["afrobeats"], seed=1, scope="all")
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["bpm"] = 150
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    res = checkup.run(proj)
    dance = [i for i in res["items"] if i["kind"] == "dance"]
    assert dance and dance[0]["open"] == "dance" and "Dance" in [r["name"] for r in res["ran"]]


def test_the_sheet_is_written_from_the_design(proj):
    with pytest.raises(SystemExit, match="Design the dance"):
        dance_sheet.write(proj)
    P.plan(proj, ["afrobeats", "neo-soul"], seed=1, scope="all")
    out = dance_sheet.write(proj)
    text = open(out["path"], encoding="utf-8").read()
    assert out["file"] == "dance_sheet.md" and out["moves"] >= 5 and "108 BPM" in text and "## Chorus 1" in text and "### S01-03" in text and "reviewed by dancers" in text


def test_a_reference_clip_is_copied_into_the_project(proj, tmp_path):
    clip = tmp_path / "teacher.mp4"
    clip.write_bytes(b"x" * 100)
    r = L.add_ref(proj, "shaku-shaku", str(clip), "from my teacher")
    assert r["refs"][0]["file"] == "moves_refs/shaku-shaku-1.mp4" and os.path.isfile(os.path.join(proj, r["refs"][0]["file"])) and clip.exists()
    assert L.refs(proj)["shaku-shaku"][0]["note"] == "from my teacher"
    P.plan(proj, ["afrobeats"], seed=1, signature="shaku-shaku", scope="all")
    assert "moves_refs/shaku-shaku-1.mp4" in open(dance_sheet.write(proj)["path"], encoding="utf-8").read()
    L.remove_ref(proj, "shaku-shaku", "moves_refs/shaku-shaku-1.mp4")
    assert L.refs(proj)["shaku-shaku"] == [] and not os.path.exists(os.path.join(proj, "moves_refs/shaku-shaku-1.mp4"))


def test_reference_clips_are_checked(proj, tmp_path):
    bad = tmp_path / "x.exe"
    bad.write_bytes(b"x")
    with pytest.raises(SystemExit, match="video"):
        L.add_ref(proj, "shaku-shaku", str(bad))
    with pytest.raises(SystemExit, match="not in the library"):
        L.add_ref(proj, "nope", str(bad))
    with pytest.raises(SystemExit, match="can't be found"):
        L.add_ref(proj, "shaku-shaku", str(tmp_path / "missing.mp4"))


def test_removing_a_reference_never_deletes_a_file_outside_the_folder_it_made(proj, tmp_path):
    keep = tmp_path / "precious.mp4"
    keep.write_bytes(b"x")
    json.dump({"shaku-shaku": [{"file": "../precious.mp4", "note": ""}]}, open(os.path.join(proj, "moves_refs.json"), "w"))
    L.remove_ref(proj, "shaku-shaku", "../precious.mp4")
    assert keep.exists()


def test_genre_presets_are_ready_to_use():
    ps = songgen.presets()
    assert len(ps) >= 10 and len({p["id"] for p in ps}) == len(ps)
    assert all(p["style"] and p["prompt"] and 60 <= p["bpm"] <= 140 for p in ps)
    assert all(len(p["prompt"]) < songgen.MAX_PROMPT and len(songgen.tags(p["style"])) <= songgen.MAX_TAGS for p in ps)
