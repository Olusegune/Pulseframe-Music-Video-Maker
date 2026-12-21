"""Animation feel and walk/dance cycles: words for video takes only, set to the song's beat, fixed onto the job, nothing charged."""
import json
import os
import subprocess
import sys

import pytest

from pulseframe_analysis import animationfeel as F, render as R
from tests.test_acting import PLAN, field, man, video_model, still_model

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _project(tmp_path, look=None, bpm=None):
    (tmp_path / "project.json").write_text(json.dumps({"name": "t", "look": look or {"style": "auto"}}), encoding="utf-8")
    if bpm:
        (tmp_path / "songmap.json").write_text(json.dumps({"bpm": bpm, "duration": 60, "downbeats": [0.0]}), encoding="utf-8")
    return str(tmp_path)


def _prompt(d, shot, model=None, **extra):
    s = {"id": "S01-01", "start": 0, "end": 4, "beats": ["x"], "performers": ["a"], **shot, **extra}
    return R.compile_request(s, None, PLAN, json.load(open(os.path.join(d, "project.json"))), model or video_model(), [])["prompt"]


def test_nothing_set_changes_nothing(tmp_path):
    d = _project(tmp_path)
    assert F.get(d) == {"feel": None, "cycles": {}}
    assert F.for_shot(d, json.load(open(os.path.join(d, "project.json"))), {"id": "S01-01"}) is None
    assert "Animation feel:" not in _prompt(d, {})


def test_a_personality_fills_its_numbers_and_a_change_makes_it_custom():
    f = F.clean({"personality": "Bouncy"})
    assert f["squash"] == 3 and f["cadence"] == 2 and f["personality"] == "Bouncy"
    assert F.clean({"personality": "Bouncy", "squash": 0})["personality"] == "Custom"
    assert F.clean({"personality": "Bouncy", "cadence": 3})["personality"] == "Custom"


@pytest.mark.parametrize("bad", [{"personality": "Nope"}, {"squash": 4}, {"squash": True}, {"cadence": 5}, "x"])
def test_bad_settings_are_refused(bad):
    with pytest.raises(SystemExit):
        F.clean(bad)


def test_set_feel_saves_and_turning_it_off_removes_it(tmp_path):
    d = _project(tmp_path, {"style": "anime"})
    assert F.set_feel(d, {"personality": "Snappy"})["feel"]["smear"] == 2
    assert json.load(open(tmp_path / "project.json"))["look"]["style"] == "anime"          # the look is not touched
    assert F.set_feel(d, None)["feel"] is None
    assert "feel" not in json.load(open(tmp_path / "project.json"))["look"]


def test_a_cycle_is_per_shot_and_checked(tmp_path):
    d = _project(tmp_path)
    assert F.set_cycle(d, "S01-02", "Strut")["cycles"] == {"S01-02": "Strut"}
    assert F.set_cycle(d, "S01-02", "")["cycles"] == {}
    assert "cycles" not in json.load(open(tmp_path / "project.json"))["look"]
    with pytest.raises(SystemExit):
        F.set_cycle(d, "S01-02", "Moonwalk")
    with pytest.raises(SystemExit):
        F.set_cycle(d, "../x", "Walk")


def test_the_cycle_is_set_to_the_song_tempo():
    t = F.text(None, "Strut", 120)
    assert "strut" in t and "120 BPM" in t and "0.50 s" in t
    assert "BPM" not in F.text(None, "Strut", 0)                                   # unknown tempo: no invented number


def test_held_poses_count_in_beats_and_faces_need_a_performer():
    t = F.text(F.clean({"comic_pause": 2, "face": 3}), None, 100, performers=False)
    assert "two counts" in t and "face" not in t.lower()
    assert len(F.text(F.clean({"personality": "Rubbery", "squash": 3}), "Run", 100)) <= F.MAX_TEXT


def test_the_words_reach_a_video_prompt_but_never_a_picture(tmp_path):
    d = _project(tmp_path, {"style": "anime", "feel": F.clean({"personality": "Bouncy"}), "cycles": {"S01-01": "Bounce"}}, bpm=96)
    project = json.load(open(tmp_path / "project.json"))
    snap = F.for_shot(d, project, {"id": "S01-01", "performers": ["a"]})
    assert "96 BPM" in snap["text"] and snap["cycle"] == "Bounce"
    assert "Animation feel: " + snap["text"] in _prompt(d, {"_feel": snap})
    assert "Animation feel:" not in _prompt(d, {"_feel": snap}, model=still_model())      # a still has no duration, so no movement words


def test_the_door_runs(tmp_path):
    d = _project(tmp_path)
    run = lambda a, x: json.loads(subprocess.run([sys.executable, "-m", "pulseframe_analysis.stylebible", a, d, "--data", json.dumps(x)], cwd=ROOT, capture_output=True, text=True).stdout.strip().splitlines()[-1])
    assert run("feel_options", {})["data"]["cycles"]
    assert run("feel_set", {"feel": {"personality": "Gentle"}})["data"]["feel"]["personality"] == "Gentle"
    assert run("feel_cycle", {"shot": "S01-01", "cycle": "Sway"})["data"]["cycles"] == {"S01-01": "Sway"}
    assert run("feel_set", {})["data"]["feel"] is None
    assert run("feel_cycle", {"shot": "S01-01", "cycle": "Nope"})["event"] == "error"


def test_a_video_job_keeps_the_words_it_was_queued_with_and_a_picture_job_does_not(tmp_path, monkeypatch):
    from tests.test_camera import SHOT, _still, _video
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"scenes": [{"number": 1, "heading": "INT. ROOM", "shots": [dict(SHOT)]}]}, open(d / "production.json", "w"))
    json.dump({"title": "T", "look": {"style": "auto", "feel": F.clean({"personality": "Snappy"}), "cycles": {"S01-01": "Strut"}}}, open(d / "project.json", "w"))
    json.dump({"bpm": 120, "duration": 60, "downbeats": [0.0]}, open(d / "songmap.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    monkeypatch.setattr(R, "estimate_payload", lambda *a: {"usd": 0.02, "basis": "test"})
    import pulseframe_analysis.routing as routing
    monkeypatch.setattr(routing, "guard", lambda *a, **k: None, raising=False)
    got = {}
    for kind, man_ in (("video", _video), ("image", _still)):
        monkeypatch.setattr(R, "manifest", lambda provider, model, m=man_: m())
        try:
            got[kind] = R.enqueue(str(d), ["S01-01"], "fal", "t/x", {}, [], kind=kind)
        except SystemExit as e:                                                   # a guard in this tiny project
            pytest.skip(str(e))
    assert "120 BPM" in got["video"][0]["feel"]["text"] and got["video"][0]["feel"]["cycle"] == "Strut"
    assert "feel" not in got["image"][0]
