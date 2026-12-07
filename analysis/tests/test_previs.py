"""A shot's rough animation: looked at without changing anything, attached with earlier versions kept, and never queuing or pricing a render."""
import hashlib
import json
import os
import subprocess
import zipfile

import pytest

from pulseframe_analysis import previs as PV
from pulseframe_analysis import render
from pulseframe_analysis.export import ffmpeg


def clip(path, frames=3, size="128x72", rate=24, audio=False):
    sound = ["-f", "lavfi", "-i", "sine=duration=1", "-shortest"] if audio else []
    subprocess.run([ffmpeg(), "-y", "-v", "error", "-f", "lavfi", "-i", f"testsrc=size={size}:rate={rate}", *sound,
                    "-frames:v", str(frames), "-pix_fmt", "yuv420p", str(path)], check=True)
    return str(path)


def package(tmp_path, name="a.shotbridge", frames=3, change=None):
    from PIL import Image
    video = clip(tmp_path / "preview.mp4", frames=frames)
    still = tmp_path / "first.png"
    Image.new("RGB", (16, 16)).save(still)
    entry = lambda p, n: {"file": n, "size": os.path.getsize(p), "sha256": hashlib.sha256(open(p, "rb").read()).hexdigest()}
    m = {"format": "pulseframe-shotbridge", "schemaVersion": 1, "packageId": "p1", "shot": {"id": "S01-01"}, "createdBy": {"tool": "test"},
         "video": entry(video, "preview.mp4"), "resolution": {"width": 128, "height": 72, "pixelAspect": {"num": 1, "den": 1}},
         "frameRate": {"num": 24, "den": 1}, "frames": {"start": 1, "end": 3}, "song": {"startSeconds": 0},
         "assignments": [{"objectName": "SegeProxy", "assetId": "unknown", "role": "character"}],
         "stills": [{**entry(still, "first.png"), "frame": 1}]}
    if change:
        change(m)
    path = tmp_path / name
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("manifest.json", json.dumps(m))
        z.write(video, "preview.mp4")
        z.write(still, "first.png")
    return str(path)


@pytest.fixture
def project(tmp_path, monkeypatch):
    d = tmp_path / "project"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"library": {"items": [{"id": "r1", "kind": "character", "name": "Sege"}]}}), encoding="utf-8")
    (d / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": [{"id": "S01-01", "start": 0, "end": 2}]}]}), encoding="utf-8")
    (d / "jobs.json").write_text(json.dumps({"jobs": [{"id": "j", "shot_id": "S01-01", "state": "ready", "created": 1}]}), encoding="utf-8")

    def forbidden(*a, **k):
        raise AssertionError("a rough animation must never queue or price a render")

    monkeypatch.setattr(render, "enqueue", forbidden)
    monkeypatch.setattr(render, "estimate", forbidden, raising=False)
    return str(d)


def snapshot(d):
    return {os.path.relpath(os.path.join(r, f), d): open(os.path.join(r, f), "rb").read() for r, _, files in os.walk(d) for f in files}


def test_looking_changes_nothing_and_says_what_differs(project, tmp_path):
    before = snapshot(project)
    info = PV.inspect(project, "S01-01", package(tmp_path))
    assert snapshot(project) == before
    assert info["frames"] == 3 and info["camera"] is False and info["assignments"][0]["item"] == "r1"
    assert any("Nothing is stretched" in w for w in info["warnings"])


def test_attaching_keeps_earlier_versions_and_flags_older_takes(project, tmp_path):
    jobs = open(os.path.join(project, "jobs.json"), "rb").read()
    first = PV.attach(project, "S01-01", package(tmp_path))
    assert first["current"] == 1 and first["olderTakes"] == 1 and not first["versions"][0]["missing"]
    second = PV.attach(project, "S01-01", clip(tmp_path / "rough.mp4", frames=48, audio=True), None)
    assert [v["v"] for v in second["versions"]] == [1, 2] and second["current"] == 2
    assert second["versions"][1]["source"] == "video" and any("sound" in w for w in second["versions"][1]["warnings"])
    assert os.path.isfile(os.path.join(project, second["versions"][0]["video"]))
    assert PV.choose(project, "S01-01", 1)["current"] == 1
    none = PV.choose(project, "S01-01", None)
    assert none["current"] is None and none["olderTakes"] == 0 and len(none["versions"]) == 2
    assert open(os.path.join(project, "jobs.json"), "rb").read() == jobs


def test_assets_can_be_linked_or_unlinked_only_to_real_ones(project, tmp_path):
    path = package(tmp_path)
    with pytest.raises(SystemExit, match="not in this project"):
        PV.attach(project, "S01-01", path, {"SegeProxy": "nobody"})
    assert PV.status(project, "S01-01")["versions"] == []
    assert PV.attach(project, "S01-01", path, {"SegeProxy": None})["versions"][0]["assignments"][0]["item"] is None
    assert PV.remap(project, "S01-01", 1, {"SegeProxy": "r1"})["versions"][0]["assignments"][0]["item"] == "r1"


@pytest.mark.parametrize("change,words", [
    (lambda m: m["resolution"].update(width=256), "not the size"),
    (lambda m: m["frames"].update(end=4), "frames"),
    (lambda m: m["frameRate"].update(num=30), "frame rate"),
])
def test_a_package_that_disagrees_with_its_video_is_not_attached(project, tmp_path, change, words):
    with pytest.raises(SystemExit, match=words):
        PV.attach(project, "S01-01", package(tmp_path, change=change))
    assert not os.path.exists(os.path.join(project, "previs.json"))
    assert not [f for f in os.listdir(os.path.join(project, "cache")) if f.startswith("previs-")]


@pytest.mark.parametrize("name,content", [("a.mp4", b"\x00\x00\x00\x18ftypisom" + b"x" * 500), ("list.mp4", b"#EXTM3U\nfile:///etc/passwd\n"), ("a.exe", b"MZ")])
def test_what_is_not_a_video_is_refused(project, tmp_path, name, content):
    (tmp_path / name).write_bytes(content)
    with pytest.raises(SystemExit):
        PV.inspect(project, "S01-01", str(tmp_path / name))


def test_rehearsing_places_it_on_the_song_and_changes_nothing(project, tmp_path):
    with pytest.raises(SystemExit, match="Attach"):
        PV.rehearse(project, "S01-01")
    with open(os.path.join(project, "songmap.json"), "w", encoding="utf-8") as f:
        json.dump({"duration": 60, "lyrics": [{"start": 0.5, "end": 1.5, "text": "under it"}, {"start": 30, "end": 31, "text": "elsewhere"}, {"text": "no time"}]}, f)
    PV.attach(project, "S01-01", package(tmp_path, change=lambda m: (m["song"].update(startSeconds=5), m.update(cues=[{"frame": 3, "text": "turn"}]))))
    before = snapshot(project)
    r = PV.rehearse(project, "S01-01")
    assert snapshot(project) == before
    assert (r["start"], r["end"], r["planned"]) == (0, 2, 5) and r["lyrics"] == [{"start": 0.5, "end": 1.5, "text": "under it"}]
    assert r["cues"] == [{"t": 0.083, "text": "turn"}] and r["stills"][0]["t"] == 0
    assert any("no rough picture" in n for n in r["notes"]) and any("planned to start" in n for n in r["notes"])


def test_an_unknown_shot_is_refused_and_outside_paths_are_not_handed_out(project, tmp_path):
    with pytest.raises(SystemExit):
        PV.inspect(project, "../x", package(tmp_path))
    with pytest.raises(SystemExit, match="not in this project"):
        PV.inspect(project, "S09-09", package(tmp_path))
    with open(os.path.join(project, "previs.json"), "w", encoding="utf-8") as f:
        json.dump({"shots": {"S01-01": {"current": 1, "versions": [{"v": 1, "video": "../../secret.mp4", "stills": [{"file": "C:/x.png", "frame": 1}]}]}}}, f)
    v = PV.status(project, "S01-01")["versions"][0]
    assert v["missing"] and v["video"] == "" and v["stills"] == []


def test_an_asset_typed_by_name_is_matched_to_it(project, tmp_path):
    path = package(tmp_path, change=lambda m: m["assignments"][0].update(objectName="Cube", assetId="se-ge"))
    assert PV.inspect(project, "S01-01", path)["assignments"][0]["item"] == "r1"
