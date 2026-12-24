"""Close-ups on the beat and a take that switches between takes."""
import json
import os
import subprocess

import pytest

from pulseframe_analysis import beatcuts, editing, export


def _ff(args):
    subprocess.run([export.ffmpeg(), "-nostdin", "-v", "error", "-y", *args], check=True)


def _colours(path):
    """One letter per frame: r, g or b for the colour in the middle of the picture."""
    raw = subprocess.run([export.ffmpeg(), "-v", "error", "-i", path, "-vf", "crop=2:2,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return "".join("rgb"[max(range(3), key=lambda k: raw[i + k])] for i in range(0, len(raw), 3))


def _project(tmp_path):
    d = str(tmp_path)
    os.makedirs(os.path.join(d, "generations"))
    beats = [i * 0.5 for i in range(12)]
    json.dump({"duration": 6.0, "bpm": 120, "beats": beats, "downbeats": beats[::4]}, open(os.path.join(d, "songmap.json"), "w"))
    json.dump({"scenes": [{"number": 1, "start": 0, "end": 4.0, "shots": [{"id": "S01-01", "start": 0.0, "end": 4.0}]}]}, open(os.path.join(d, "production.json"), "w"))
    jobs = []
    for n, colour in enumerate(("red", "blue")):
        rel = f"generations/{colour}.mp4"
        _ff(["-f", "lavfi", "-i", f"color={colour}:s=128x72:r=24", "-frames:v", "96", "-c:v", "libx264", "-pix_fmt", "yuv420p", os.path.join(d, rel)])
        jobs.append({"id": f"job{n}", "shot_id": "S01-01", "plan": "production", "state": "ready", "kind": "video", "media_kind": "video", "output": rel,
                     "provider": "kie", "model": colour, "created": n, "updated": n, "shot_start": 0.0, "shot_end": 4.0, "source_shots": []})
    json.dump({"jobs": jobs}, open(os.path.join(d, "jobs.json"), "w"))
    return d


def test_pieces_never_leave_a_flash():
    assert beatcuts.pieces([0.5, 0.6, 1.0, 1.95], 48) == [(0, 12), (12, 24), (24, 48)]


def test_switching_changes_take_on_each_beat(tmp_path):
    d = _project(tmp_path)
    made = beatcuts.switch_takes(d, "S01-01", ["job0", "job1"], "beat")
    jobs = json.load(open(os.path.join(d, "jobs.json")))["jobs"]
    job = next(j for j in jobs if j["id"] == made["job"])
    assert job["provider"] == "switch" and job["cost"] == 0 and len(jobs) == 3
    assert _colours(os.path.join(d, job["output"])) == ("r" * 12 + "b" * 12) * 4


def test_switching_needs_two_takes_of_the_shot(tmp_path):
    d = _project(tmp_path)
    for bad in (["job0"], ["job0", "nope"], "job0"):
        with pytest.raises(SystemExit):
            beatcuts.switch_takes(d, "S01-01", bad, "beat")


def test_a_close_up_recipe_is_cleaned_kept_and_undone(tmp_path):
    d = _project(tmp_path)
    s = editing.set_recipe(d, "S01-01", punch={"every": "beat", "zoom": 99})
    assert s["recipes"]["S01-01"] == {"punch": {"every": "beat", "zoom": beatcuts.MAX_ZOOM}}
    assert editing.clean_recipe({"punch": {"every": "';rm", "zoom": 2}}) == {}
    assert [(t["output"], t["in_use"]) for t in s["takes"]["S01-01"]] == [("generations/red.mp4", False), ("generations/blue.mp4", True)]
    assert editing.undo(d)["recipes"] == {}


def test_close_ups_alternate_with_the_full_picture(tmp_path):
    d = _project(tmp_path)
    src, out = str(tmp_path / "half.mp4"), str(tmp_path / "out.mp4")
    _ff(["-f", "lavfi", "-i", "color=red:s=128x72:r=24", "-vf", "drawbox=x=40:y=0:w=48:h=72:color=blue:t=fill", "-frames:v", "96", "-c:v", "libx264", "-pix_fmt", "yuv420p", src])
    windows = beatcuts.punch_frames(d, 0.0, 96, "beat")
    assert windows == [(12, 24), (36, 48), (60, 72), (84, 96)]
    _ff(["-i", src, "-vf", beatcuts.punch_filter(windows, 128, 72, 1.6), "-frames:v", "96", "-c:v", "libx264", "-pix_fmt", "yuv420p", out])

    def blue_share(n):
        raw = subprocess.run([export.ffmpeg(), "-v", "error", "-i", out, "-vf", f"select=eq(n\\,{n})", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        return sum(raw[i + 2] > 128 for i in range(0, len(raw), 3)) / (len(raw) / 3)
    assert blue_share(11) < 0.45 < blue_share(12) and blue_share(24) < 0.45


def test_the_export_draws_the_close_ups(tmp_path):
    d = _project(tmp_path)
    _ff(["-f", "lavfi", "-i", "sine=f=220:d=4", os.path.join(d, "song.wav")])
    editing.set_recipe(d, "S01-01", punch={"every": "beat", "zoom": 1.4})
    r = export.build(d, next(iter(export.PRESETS)), size=(320, 180), force=True)
    assert os.path.getsize(r["path"] if os.path.isabs(r["path"]) else os.path.join(d, r["path"])) > 0


def test_close_ups_say_so_when_the_shot_has_no_cut_point(tmp_path):
    d = _project(tmp_path)
    with pytest.raises(SystemExit, match="nowhere to cut"):
        editing.set_recipe(d, "S01-01", punch={"every": "2bars", "zoom": 1.2})
    assert editing.recipe_for(d, "S01-01") == {}


def test_a_damaged_job_record_does_not_break_the_list(tmp_path):
    d = _project(tmp_path)
    jobs = json.load(open(os.path.join(d, "jobs.json")))["jobs"]
    bad = [None, "x", {"shot_id": "S01-01", "plan": "production", "state": "ready", "output": 5},
           {"id": "out", "shot_id": "S01-01", "plan": "production", "state": "ready", "output": "../outside.mp4"}]
    assert [t["id"] for t in beatcuts.switchable(d, "S01-01", "production", bad + jobs)] == ["job0", "job1"]
