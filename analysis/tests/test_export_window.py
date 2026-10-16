"""The footage-loss regression, with real ffmpeg: a take longer than its shot must show the part of the take the take window says, and the Export Guardian must see it.

The clip is time-coded: its left quarter is a grey level that rises with time (one step every 1/8 s) and the rest changes block by block, so any frame of the film can be
read back to "this is the take at X seconds" and compared with where the plan says it should come from. (Exit Plan 1.36: every shot showed the take's first seconds and
the action that happened later in the take was cut away without a word.)"""
import json
import os
import subprocess
import time

import pytest
from PIL import Image

from pulseframe_analysis import export, fit, guardian, media

pytestmark = pytest.mark.integration
STEP = 6                                   # grey levels per 1/8 s in the clip's left quarter
LEVEL_PER_STEP = STEP * 255 / 219          # the same step after the film's studio-range colour is turned back into a picture


def _make_clip(path, seconds=4):
    expr = "if(lt(X,W/4),16+floor(T*8)*%d,mod(floor(X/40)*83+floor(Y/45)*57+floor(T*8)*131,256))" % STEP
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"nullsrc=s=320x180:r=24:d={seconds},format=yuv420p,geq=lum='{expr}':cb=128:cr=128",
                    "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "12", str(path)], check=True)


def _project(tmp_path, take_seconds=4):
    d = tmp_path / "Song"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"title": "Song", "song": "song.wav"}))
    (d / "songmap.json").write_text(json.dumps({"duration": 8.0, "bpm": 120, "downbeats": [0, 2, 4, 6],
                                                "sections": [{"start": 0, "end": 4, "label": "INTRO"}, {"start": 4, "end": 8, "label": "CHORUS"}]}))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    media.plan_from_song(str(d), bars=1)
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=8", str(d / "song.wav")], check=True)
    os.makedirs(d / "generations")
    _make_clip(d / "generations" / "S01-01__a.mp4", take_seconds)
    now = int(time.time())
    job = {"id": "a", "shot_id": "S01-01", "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "model": "test/model",
           "output": "generations/S01-01__a.mp4", "created": now, "updated": now, "shot_start": 0.0, "shot_end": 2.0}
    (d / "jobs.json").write_text(json.dumps({"jobs": [job]}))
    return str(d)


def _source_time_at(film, t, tmp_path):
    """Which second of the time-coded take the film shows at film time t, read from the left quarter's grey level."""
    png = str(tmp_path / f"f{t}.png")
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", film, "-frames:v", "1", png], check=True)
    im = Image.open(png).convert("L")
    w, h = im.size
    level = im.getpixel((w // 8, h // 2))
    return round(level / LEVEL_PER_STEP) / 8


def _film(d):
    return export.build(d, "preview")


def test_default_shows_the_start_of_the_take_and_the_guardian_says_what_is_left_over(tmp_path):
    d = _project(tmp_path)
    r = _film(d)
    assert _source_time_at(r["path"], 1.0, tmp_path) == pytest.approx(1.0, abs=0.3)
    g = r["guardian"]
    unused = [f for f in g["findings"] if f["code"] == "footage_unused"]
    assert len(unused) == 1 and unused[0]["shot"] == "S01-01" and unused[0]["unused_s"] == pytest.approx(2.0, abs=0.1)
    assert g["wrong_shots"] == 0 and g["checked_shots"] >= 1 and os.path.exists(g["report"])


def test_tail_shows_the_end_of_the_take(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    r = _film(d)
    assert _source_time_at(r["path"], 1.0, tmp_path) == pytest.approx(3.0, abs=0.3)      # without the window it would read 1.0: the action in the last seconds was lost
    assert r["guardian"]["wrong_shots"] == 0
    assert not [f for f in r["guardian"]["findings"] if f["code"] == "footage_unused"]


def test_window_starts_where_asked(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "window", "in_s": 1.0})
    r = _film(d)
    assert _source_time_at(r["path"], 0.5, tmp_path) == pytest.approx(1.5, abs=0.3)
    assert _source_time_at(r["path"], 1.5, tmp_path) == pytest.approx(2.5, abs=0.3)


def test_speed_fits_the_whole_take_into_the_shot(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "speed"})
    r = _film(d)
    assert _source_time_at(r["path"], 1.0, tmp_path) == pytest.approx(2.0, abs=0.35)      # twice as fast: one second of film is two seconds of take
    assert _source_time_at(r["path"], 1.9, tmp_path) == pytest.approx(3.8, abs=0.4)
    assert r["guardian"]["wrong_shots"] == 0


def test_changing_the_window_makes_the_piece_again_instead_of_reusing_the_old_one(tmp_path):
    d = _project(tmp_path)
    a = _film(d)
    assert _source_time_at(a["path"], 1.0, tmp_path) == pytest.approx(1.0, abs=0.3)
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    time.sleep(1.1)                                                                    # the file name carries the minute; a new film has its own name
    b = _film(d)
    assert _source_time_at(b["path"], 1.0, tmp_path) == pytest.approx(3.0, abs=0.3)


def test_the_guardian_notices_footage_from_the_wrong_part_of_a_take(tmp_path):
    d = _project(tmp_path)
    film = _film(d)["path"]
    clip = os.path.join(d, "generations", "S01-01__a.mp4")
    right = guardian.match_shot(film, 0.0, 2.0, clip, fit.plan(2.0, 4.0), 640, 360)
    assert right and abs(right["delta"]) <= 0.3
    wrong = guardian.match_shot(film, 0.0, 2.0, clip, fit.plan(2.0, 4.0, {"mode": "tail"}), 640, 360)       # the plan claims the end of the take; the film shows its start
    assert wrong and wrong["delta"] == pytest.approx(-2.0, abs=0.35)


def test_a_short_take_is_reported_as_held(tmp_path):
    d = _project(tmp_path, take_seconds=1)
    r = _film(d)
    held = [f for f in r["guardian"]["findings"] if f["code"] == "footage_frozen"]
    assert held and held[0]["frozen_s"] == pytest.approx(1.0, abs=0.1)


def test_the_guardian_stops_an_export_that_cannot_work(tmp_path):
    d = _project(tmp_path)
    os.remove(os.path.join(d, "song.wav"))
    with pytest.raises(SystemExit, match="stopped"):
        export.build(d, "preview")
    with pytest.raises(RuntimeError):                                                  # `force` goes past the Guardian (here ffmpeg then has no song to use, which is its own error)
        export.build(d, "preview", force=True)
