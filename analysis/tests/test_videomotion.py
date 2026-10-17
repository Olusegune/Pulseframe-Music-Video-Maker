"""How a take moves: the mouth against the voice (early or late), and dance takes where nobody moved. Measured on real small videos made for the test."""
import json
import os
import subprocess

import numpy as np
import pytest

from pulseframe_analysis import checkup, videomotion as VM
from pulseframe_analysis.export import NO_WINDOW, ffmpeg

pytestmark = pytest.mark.unit
FPS = 24


def make_video(path: str, amplitude, seconds: float = 6.0):
    """A video whose frame-to-frame change at each moment is `amplitude(t)` (0 for a held picture). Noise stands in for a moving mouth."""
    rng = np.random.default_rng(3)
    base = rng.integers(60, 190, size=(54, 96)).astype("float32")
    frames = []
    for i in range(int(seconds * FPS)):
        a = amplitude(i / FPS)
        frames.append(np.clip(base + rng.normal(0, 1, base.shape) * 255 * a, 0, 255).astype("uint8"))
    p = subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray", "-s", "96x54", "-r", str(FPS), "-i", "-",
                        "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p", path], input=b"".join(f.tobytes() for f in frames), capture_output=True, creationflags=NO_WINDOW)
    assert p.returncode == 0, p.stderr[-300:]


def envelope(seconds=6.0, fps=VM.MOTION_FPS):
    """A vocal-like loudness line: words and pauses."""
    t = np.arange(int(seconds * fps)) / fps
    return np.clip(np.sin(2 * np.pi * 0.9 * t) + 0.6 * np.sin(2 * np.pi * 2.3 * t + 1) + 0.2, 0, None)


def test_a_mouth_that_trails_the_voice_is_found_and_its_lag_is_positive():
    v = envelope()
    late = np.roll(v, 3)                                   # three steps at 12 per second: a quarter of a second late
    r = VM.lag_between(late, v)
    assert r["verdict"] == "ok" and r["lag_s"] == pytest.approx(0.25, abs=0.09) and r["r"] > 0.8
    early = VM.lag_between(np.roll(v, -3), v)
    assert early["verdict"] == "ok" and early["lag_s"] == pytest.approx(-0.25, abs=0.09)
    assert abs(VM.lag_between(v, v)["lag_s"]) < 0.09


def test_unrelated_movement_is_not_taken_for_a_mouth():
    rng = np.random.default_rng(9)
    r = VM.lag_between(rng.random(72), envelope())
    assert r["verdict"] == "unclear"
    assert VM.lag_between(np.zeros(72), envelope())["verdict"] == "flat" and VM.lag_between(np.ones(5), np.ones(5))["verdict"] == "short"


def test_the_movement_in_a_real_video_follows_what_was_drawn(tmp_path):
    path = str(tmp_path / "v.mp4")
    make_video(path, lambda t: 0.25 if 2 <= t < 4 else 0.0)
    line = VM.motion_line(VM.frames_gray(path))
    still, busy = line[: int(1.5 * VM.MOTION_FPS)].mean(), line[int(2.2 * VM.MOTION_FPS):int(3.8 * VM.MOTION_FPS)].mean()
    assert busy > 10 * still and busy > 0.05


def test_the_lag_in_a_real_video_is_measured_end_to_end(tmp_path):
    v = envelope()
    path = str(tmp_path / "talk.mp4")
    delay = 0.25
    make_video(path, lambda t: 0.3 * float(np.interp(t - delay, np.arange(len(v)) / VM.MOTION_FPS, v)) / max(v.max(), 1e-9))
    motion = VM.motion_line(VM.frames_gray(path))
    r = VM.lag_between(motion, v[: len(motion)])
    assert r["verdict"] == "ok" and r["lag_s"] == pytest.approx(delay, abs=0.12)


def test_a_held_take_barely_moves_and_a_dancing_one_does_(tmp_path):
    held, dancing = str(tmp_path / "held.mp4"), str(tmp_path / "dance.mp4")
    make_video(held, lambda t: 0.0)
    make_video(dancing, lambda t: 0.12)
    assert VM.motion_level(held)["mean"] <= VM.STILL < VM.motion_level(dancing)["mean"]
    assert VM.motion_level(dancing)["active"] > 0.9
    with pytest.raises(SystemExit, match="could not be read"):
        VM.frames_gray(str(tmp_path / "missing.mp4"))


@pytest.fixture
def project(tmp_path, monkeypatch):
    d = tmp_path / "p"
    (d / "generations").mkdir(parents=True)
    make_video(str(d / "generations" / "held.mp4"), lambda t: 0.0, 3.0)
    make_video(str(d / "generations" / "dance.mp4"), lambda t: 0.12, 3.0)
    json.dump({"title": "T"}, open(d / "project.json", "w"))
    shots = [{"id": "S01", "scene": 1, "number": 1, "start": 0, "end": 3, "performers": ["A"], "beats": ["x"]},
             {"id": "S02", "scene": 1, "number": 2, "start": 3, "end": 6, "performers": ["A"], "beats": ["y"]}]
    json.dump({"scenes": [{"number": 1, "shots": shots}]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    from pulseframe_analysis import dance, library
    monkeypatch.setattr(dance, "is_dancing", lambda dd, sh: True)
    monkeypatch.setattr(library, "chosen_take", lambda dd, sid, plan, jobs, state=None: {"output": f"generations/{'held' if sid == 'S01' else 'dance'}.mp4", "media_kind": "video", "provider": "kie"})
    return str(d)


def test_dance_takes_where_nobody_moved_are_listed_and_remembered(project):
    assert VM.dance_motion(project) == [{"shot": "S01", "mean": pytest.approx(0.0, abs=0.004)}]
    assert os.path.exists(os.path.join(project, "cache", "motion.json"))
    assert VM.dance_motion(project)[0]["shot"] == "S01"                          # the second look reads the remembered answer


def test_check_my_video_reports_a_dance_take_that_barely_moves(project):
    item = [i for i in checkup.run(project)["items"] if i["id"] == "dance_still"]
    assert item and item[0]["shots"] == ["S01"] and "barely moves" in item[0]["title"]
