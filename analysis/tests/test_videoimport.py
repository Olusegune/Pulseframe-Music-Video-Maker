"""Importing a finished video: finding its shots, rebuilding it as a project, and proving the rebuild shows the video exactly."""
from __future__ import annotations

import json
import os
import subprocess

import numpy as np
import pytest

av = pytest.importorskip("av")
from pulseframe_analysis import videoimport as vi          # noqa: E402

W, H = 320, 180


def _scene(seed: int, frame: int, dark: float = 1.0) -> np.ndarray:
    """A picture of scene `seed`, slowly moving. Frame number `frame` is also painted into 16 black or white blocks, so any decoded frame can name itself."""
    rng = np.random.default_rng(seed)
    base = np.array([(220, 40, 40), (40, 200, 60), (50, 60, 220), (230, 220, 60), (200, 60, 200), (40, 220, 220)][seed % 6], dtype=np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = base[None, None, :] * (0.55 + 0.45 * np.sin((xx + frame * 0.35) / (14 + seed % 7)))[..., None]
    img += 40 * np.cos((yy - frame * 0.25) / (11 + seed % 5))[..., None] * np.array([1, -1, 0.5], dtype=np.float32)
    img = np.clip(img * dark, 0, 255)
    return img


def _stamp(img: np.ndarray, n: int) -> np.ndarray:
    for b in range(16):
        img[0:16, b * 16:(b + 1) * 16, :] = 255.0 if (n >> b) & 1 else 0.0
    return img


def _read_stamp(arr: np.ndarray, scale: int = 1) -> int:
    n = 0
    u = 16 * scale
    for b in range(16):
        if arr[2 * scale:14 * scale, b * u + 2 * scale:(b + 1) * u - 2 * scale, :].mean() > 127:
            n |= 1 << b
    return n


def make_video(path: str, plan: list[tuple], fps: int = 24, sound: bool = True) -> int:
    """plan: ("scene", seed, frames) | ("dissolve", seed_a, seed_b, frames) | ("dip", seed_a, seed_b, frames). Returns the frame count."""
    tmp = path + ".silent.mp4"
    out = av.open(tmp, "w")
    s = out.add_stream("libx264", rate=fps)
    s.width, s.height, s.pix_fmt = W, H, "yuv420p"
    s.options = {"crf": "10", "preset": "ultrafast", "g": "12", "bf": "0"}
    n = 0

    def put(img):
        nonlocal n
        fr = av.VideoFrame.from_ndarray(_stamp(img, n).astype(np.uint8), format="rgb24")
        for p in s.encode(fr):
            out.mux(p)
        n += 1

    for part in plan:
        if part[0] == "scene":
            for k in range(part[2]):
                put(_scene(part[1], n))
        elif part[0] == "dissolve":
            for k in range(part[3]):
                t = (k + 1) / (part[3] + 1)
                put((1 - t) * _scene(part[1], n) + t * _scene(part[2], n))
        elif part[0] == "dip":
            half = part[3] // 2
            for k in range(half):
                put(_scene(part[1], n, 1 - (k + 1) / half))
            for k in range(part[3] - half):
                put(_scene(part[2], n, k / (part[3] - half)))
    for p in s.encode():
        out.mux(p)
    out.close()
    if sound:
        subprocess.run([vi.ffmpeg(), "-v", "error", "-y", "-i", tmp, "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000", "-shortest",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", path], check=True)
        os.remove(tmp)
    else:
        os.replace(tmp, path)
    return n


PLAN = [("scene", 1, 60), ("scene", 2, 48), ("dissolve", 2, 3, 8), ("scene", 3, 55), ("dip", 3, 4, 14), ("scene", 4, 70), ("scene", 5, 40)]
# 295 frames: a hard cut at 60; a dissolve over 108-115 (middle about 112); a dip to black over 171-184 (middle about 178); a hard cut at 255


@pytest.fixture(scope="module")
def video(tmp_path_factory):
    p = str(tmp_path_factory.mktemp("vid") / "film.mp4")
    return p, make_video(p, PLAN)


def test_inspect_reads_the_file(video):
    p, n = video
    i = vi.inspect(p)
    assert (i["width"], i["height"], i["fps"], i["frames"]) == (W, H, 24.0, n)
    assert i["audio"]["rate"] == 48000 and not i["needs_conversion"] and not i["irregular_frames"]
    assert any("titles, effects" in w for w in i["warnings"])


def test_inspect_refuses_what_is_not_a_video(tmp_path):
    (tmp_path / "a.mp4").write_bytes(b"not a video at all")
    (tmp_path / "b.txt").write_text("hi")
    with pytest.raises(SystemExit):
        vi.inspect(str(tmp_path / "a.mp4"))
    with pytest.raises(SystemExit, match="video file"):
        vi.inspect(str(tmp_path / "b.txt"))
    with pytest.raises(SystemExit, match="can't be found"):
        vi.inspect(str(tmp_path / "none.mp4"))


def test_scan_finds_the_cuts_the_dissolve_and_the_dip(video):
    p, n = video
    r = vi.scan(p, progress=False)
    assert r["frames"] == n and r["decoded_matches_header"]
    by = {c["frame"]: c for c in r["cuts"]}
    assert 60 in by and by[60]["kind"] == "cut"                     # hard cuts land on exactly the first frame of the new shot
    assert 255 in by and by[255]["kind"] == "cut"
    assert any(c["kind"] == "dissolve" and 107 <= c["frame"] <= 117 for c in r["cuts"]), r["cuts"]
    assert any(c["kind"] == "dip" and 174 <= c["frame"] <= 182 for c in r["cuts"]), r["cuts"]
    assert len(r["cuts"]) == 4, r["cuts"]                           # nothing invented inside a shot
    json.dumps(r)                                                    # plain numbers, so it can travel to the app


def test_detect_ignores_a_steady_picture_and_a_flash():
    n = 200
    d1 = np.full(n, 1.5)
    dk = np.full(n, 4.0)
    luma = np.full(n, 90.0)
    d1[50] = 30.0                                                    # a real cut
    d1[120] = 30.0                                                   # another one only 70 frames on: fine
    d1[122] = 30.0                                                   # two frames after it: a flash, not a shot
    cuts = vi._detect(d1, dk, luma)
    assert [c["frame"] for c in cuts] == [50, 120]
    assert vi._detect(np.full(n, 1.5), dk, luma) == []


def test_a_conversion_is_offered_for_an_uneven_or_other_rate(tmp_path):
    p = str(tmp_path / "ntsc.mp4")
    make_video(p, [("scene", 1, 60), ("scene", 2, 60)], fps=30, sound=False)
    i = vi.inspect(p)
    assert i["needs_conversion"] and any("30.000 frames" in w for w in i["warnings"])


def _project(tmp_path, video_path, sections=None):
    d = str(tmp_path / "proj")
    for sub in ("assets", "generations", "thumbnails", "cache", "exports"):
        os.makedirs(os.path.join(d, sub))
    vi.extract_audio(video_path, os.path.join(d, "song.wav"))
    with open(os.path.join(d, "project.json"), "w") as f:
        json.dump({"schema_version": 1, "title": "t", "song": "song.wav", "state": "new", "look": {"style": "auto"}}, f)
    if sections:
        with open(os.path.join(d, "songmap.json"), "w") as f:
            json.dump(sections, f)
    return d


def test_the_rebuilt_project_covers_the_video_exactly(video, tmp_path):
    p, n = video
    cuts = [c["frame"] for c in vi.scan(p, progress=False)["cuts"]]
    d = _project(tmp_path, p, {"duration": n / 24, "bpm": 120, "sections": [{"start": 0.0, "end": 5.0, "label": "VERSE", "group": "Verse"},
                                                                         {"start": 5.0, "end": n / 24, "label": "CHORUS", "group": "Chorus"}]})
    res = vi.build(d, p, cuts)
    assert res["shots"] == len(cuts) + 1 and res["scenes"] == 2 and res["pictures"] == res["shots"] and not res["converted"]
    v = vi.verify(d)
    assert v["ok"] and v["covered_frames"] == n and v["repeated_frames"] == 0 and not v["problems"]
    assert os.path.getsize(os.path.join(d, res["take"])) == os.path.getsize(p)      # the video is kept whole, not cut
    rec = json.load(open(os.path.join(d, "import.json")))
    assert len(rec["original_sha256"]) == 64 and rec["frames"] == n
    with pytest.raises(SystemExit, match="already has a shot plan"):
        vi.build(d, p, cuts)


def test_verify_names_a_gap_an_overlap_and_a_wrong_window(video, tmp_path):
    p, n = video
    d = _project(tmp_path, p)
    vi.build(d, p, [60, 108])
    plan = json.load(open(os.path.join(d, "production.json")))
    shots = plan["scenes"][0]["shots"]
    shots[1]["start"] += 0.5                                          # a gap
    shots[2]["start"] -= 0.25                                         # an overlap
    json.dump(plan, open(os.path.join(d, "production.json"), "w"))
    st = json.load(open(os.path.join(d, "shots.json")))
    st[shots[0]["id"]]["fit"]["in_s"] = 3.0                           # a shot reading the wrong part of the video
    json.dump(st, open(os.path.join(d, "shots.json"), "w"))
    v = vi.verify(d)
    text = " ".join(v["problems"])
    assert not v["ok"] and "gap of" in text and "before the previous shot ended" in text and "own frames" in text


def test_the_export_shows_each_shot_from_its_own_frames(video, tmp_path):
    """The whole claim, end to end: export the rebuilt project and read the frame number painted into every frame of the result."""
    from pulseframe_analysis import export
    p, n = video
    cuts = [60, 108, 150, 255]                                        # the app's shots: 0-59, 60-107, 108-149, 150-254, 255-end
    d = _project(tmp_path, p, {"duration": n / 24, "bpm": 120, "sections": [{"start": 0.0, "end": n / 24, "label": "SONG", "group": "Song"}]})
    vi.build(d, p, cuts)
    out = export.build(d, "preview", force=True)
    path = out["path"] if isinstance(out, dict) else out
    path = path if os.path.isabs(path) else os.path.join(d, path)
    seen = []
    with av.open(path) as c:
        for fr in c.decode(c.streams.video[0]):
            seen.append(_read_stamp(fr.to_ndarray(width=640, height=360, format="rgb24"), 2))
    assert len(seen) == n                                             # same number of frames as the video
    assert seen == list(range(n)), [(i, s) for i, s in enumerate(seen) if s != i][:6]       # and each is the very frame it should be: none repeated, none lost


def test_a_long_imported_take_is_checked_near_its_window_and_a_wrong_window_is_still_found(video, tmp_path, monkeypatch):
    """Every shot of an imported video reads the same long file; the film check must not decode all of it per shot, and must still catch a shot showing the wrong part."""
    from pulseframe_analysis import guardian
    p, n = video
    monkeypatch.setattr(guardian, "LONG_TAKE_S", 5.0)                    # the test video is 12 s: treat it as long
    grey_calls = []
    real = guardian._grey
    monkeypatch.setattr(guardian, "_grey", lambda path, ss, t, *a, **k: grey_calls.append((path, ss, t)) or real(path, ss, t, *a, **k))
    plan = {"in_s": 6.25, "speed": 1.0}                                   # shot 150-254 of the video
    right = guardian.match_shot(p, 6.25, 105 / 24, p, plan, 320, 180)
    assert right is not None and abs(right["delta"]) < 0.2
    take_reads = [c for c in grey_calls if c[0] == p][1::2]
    assert take_reads and all(abs(ss - 2.25) < 1e-6 and abs(t - (105 / 24 + 8.0)) < 1e-6 for _, ss, t in take_reads)      # a window of the file around the plan (4 s either side), not the whole of it
    wrong = guardian.match_shot(p, 6.25, 105 / 24, p, {"in_s": 6.25 + 1.5, "speed": 1.0}, 320, 180)       # the plan claims 1.5 s later than what the film shows
    assert wrong is not None and abs(wrong["delta"]) > guardian.MATCH_TOLERANCE_S


def test_a_shot_that_starts_between_two_exact_times_still_starts_on_its_own_frame(video, tmp_path):
    """Frame 10 of 24 fps is 0.41666 s: written as 0.4167 it is later than the frame, and a seek to it would start the shot one frame late (as it did on a real film)."""
    from pulseframe_analysis import export
    p, n = video
    cuts = [10, 70, 130, 205, 255]
    d = _project(tmp_path, p, {"duration": n / 24, "bpm": 120, "sections": [{"start": 0.0, "end": n / 24, "label": "SONG", "group": "Song"}]})
    vi.build(d, p, cuts)
    out = export.build(d, "preview", force=True)
    seen = []
    with av.open(out["path"]) as c:
        for fr in c.decode(c.streams.video[0]):
            seen.append(_read_stamp(fr.to_ndarray(width=640, height=360, format="rgb24"), 2))
    assert seen == list(range(n)), [(i, s) for i, s in enumerate(seen) if s != i][:6]
