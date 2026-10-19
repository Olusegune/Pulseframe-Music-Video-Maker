"""Pacing (pacing.py): a shot is only asked for what its time can hold, and the model is told the film keeps only the shot's own length of a longer clip.
(Exit Plan S08-05: three beats, the last a child dissolving into light, in 2.5 seconds of a 4 second clip. The dissolve was paced into the part that was cut away.)"""
import json
import os

import pytest

from pulseframe_analysis import agentapi, compose, pacing, shothistory
from pulseframe_analysis import render as R

from .test_export_window import _project

S0805 = ["Close-up of Amara's open hand and Sege covering it.", "Wide shot of the rusted gate opening behind Sege.",
         "Medium shot of adult Sege embracing Young Sege as the child dissolves into light."]


def _field(name, **kw):
    return {"name": name, "type": "string", "items": None, "enum": kw.get("enum"), "default": None, "minimum": None, "maximum": None, "max_items": None, "max_length": None,
            "description": kw.get("description", ""), "required": False}


def _video_model(*clip_lengths):
    return R._finish("fal", "t/v", "Video", "image-to-video", [_field("prompt"), _field("image_url", description="Start image"), _field("duration", enum=list(clip_lengths))])


def _prompt(slot, clips=("4", "6", "8"), **shot):
    s = {"id": "S01-01", "start": 0.0, "end": slot, "performers": [], "beats": ["a thing happens"], **shot}
    return R.compile_request(s, None, {"meta": {}}, {"look": {"style": "auto"}}, _video_model(*clips), [])["prompt"]


def test_a_beat_needs_time_and_a_transformation_needs_more():
    assert pacing.beat_budget(2.5) == 1 and pacing.beat_budget(3.0) == 2 and pacing.beat_budget(4.6) == 3 and pacing.beat_budget(0.5) == 1
    assert pacing.beat_seconds("Sege waves.") == pacing.MIN_BEAT_S
    for t in ("the child dissolves into light", "she vanishes", "he turns to dust", "it fades away", "Young Sege disappears"):
        assert pacing.beat_seconds(t) == pacing.TRANSFORM_BEAT_S, t
    assert pacing.needed_seconds(S0805) == pytest.approx(5.0)


def test_beats_are_read_from_a_list_a_string_or_the_description():
    assert pacing.beats_of({"beats": [" a ", "", "b"]}) == ["a", "b"]
    assert pacing.beats_of({"beats": "one thing"}) == ["one thing"]
    assert pacing.beats_of({"description": "fallback"}) == ["fallback"]
    assert pacing.beats_of({}) == []


def test_the_prompt_says_the_film_keeps_only_the_first_seconds_of_a_longer_clip():
    p = _prompt(2.5)                                               # a 2.5 s shot, the model's shortest clip is 4 s
    assert "only the first 2.5 seconds of this clip are used" in p and "finished" in p and "do not save any action for later" in p
    assert "Timing:" not in _prompt(5.6, ("6",)), "a clip that fits its shot needs no note"
    assert "Timing:" not in _prompt(3.6, ("4",)), "a small difference is not worth a sentence"


def test_the_timing_line_survives_a_short_prompt_limit():
    long = "x" * 4000
    m = R._finish("fal", "t/v", "Video", "image-to-video", [{**_field("prompt"), "max_length": 600}, _field("image_url", description="Start image"), _field("duration", enum=["4"])])
    s = {"id": "S01-01", "start": 0.0, "end": 2.0, "performers": [], "beats": [long], "visual_prompt": long}
    p = R.compile_request(s, None, {"meta": {}}, {"look": {"style": "auto"}}, m, [])["prompt"]
    assert "Timing: only the first 2.0 seconds" in p


def _plan_s0805(d):
    p = json.load(open(os.path.join(d, "production.json")))
    sh = p["scenes"][0]["shots"][0]
    sh.update(beats=S0805, performers=["Sege", "Young Sege"], environment="A rainy train platform at dawn")
    json.dump(p, open(os.path.join(d, "production.json"), "w"))
    return sh["id"]


def test_the_report_finds_the_shot_that_holds_too_much_and_suggests_the_beat_that_matters(tmp_path):
    d = _project(tmp_path)
    sid = _plan_s0805(d)
    r = pacing.report(d)
    row = next(s for s in r["shots"] if s["shot"] == sid)
    assert "too_many_beats" in row["issues"] and row["fits"] is False
    assert row["advice"]["focus_beat"] == 2 and "dissolves into light" in row["advice"]["focus_text"] and row["advice"]["or_lengthen_to_s"] == pytest.approx(5.0)
    assert "clip_longer" in row["issues"]                           # the take is 4 s in a 2 s shot
    assert r["summary"]["too_many_beats"] == 1
    others = [s for s in r["shots"] if s["shot"] != sid]
    assert all("too_many_beats" not in s["issues"] for s in others)


def test_focusing_on_a_beat_writes_the_filmmakers_words_for_the_take_and_is_undoable(tmp_path):
    d = _project(tmp_path)
    sid = _plan_s0805(d)
    out = pacing.focus_beat(d, sid, 2)
    assert out["mode"] == "mine" and "only thing that happens" in out["text"] and "dissolves into light" in out["text"] and "Sege, Young Sege" in out["text"]
    assert "close-up" not in out["text"].lower()                    # the other beats are gone from this take's prompt
    assert "slowly enough to read" in out["text"]                   # a transformation is asked for plainly
    assert compose.prompt_get(d, sid)["mode"] == "mine"
    shothistory.undo(d)
    assert compose.prompt_get(d, sid)["mode"] == "auto"
    with pytest.raises(SystemExit):
        pacing.focus_beat(d, sid, 9)
    with pytest.raises(SystemExit):
        pacing.focus_beat(d, "S99-99", 0)


def test_an_agent_can_read_the_pacing_and_propose_a_focus_but_not_apply_it_itself(tmp_path):
    d = _project(tmp_path)
    sid = _plan_s0805(d)
    seen = agentapi.call(d, "pacing_report", {})
    assert [s["shot"] for s in seen["shots"] if "too_many_beats" in s["issues"]] == [sid]
    r = agentapi.call(d, "focus_on_beat", {"shot": sid, "beat": 2, "reason": "The dissolve is the point of the shot."}, who="agent:test")
    assert r["status"] == "pending" and compose.prompt_get(d, sid)["mode"] == "auto"
    agentapi.apply_proposal(d, r["proposal"])
    assert compose.prompt_get(d, sid)["mode"] == "mine"
    with pytest.raises(agentapi.ToolError):
        agentapi.call(d, "focus_on_beat", {"shot": sid, "beat": -1}, mode="apply")
    with pytest.raises(agentapi.ToolError):
        agentapi.call(d, "focus_on_beat", {"shot": sid, "beat": "2"}, mode="apply")


def test_a_proposal_about_a_prompt_goes_stale_when_the_prompt_changed(tmp_path):
    d = _project(tmp_path)
    sid = _plan_s0805(d)
    r = agentapi.call(d, "focus_on_beat", {"shot": sid, "beat": 2})
    compose.prompt_set(d, sid, {"mode": "mine", "text": "my own words"})
    with pytest.raises(agentapi.ToolError, match="changed"):
        agentapi.apply_proposal(d, r["proposal"])
    assert compose.prompt_get(d, sid)["text"] == "my own words"


def test_the_command_line(tmp_path):
    import subprocess, sys
    d = _project(tmp_path)
    sid = _plan_s0805(d)
    root = os.path.dirname(os.path.dirname(__file__))
    run = lambda *a: json.loads([l for l in subprocess.run([sys.executable, "-m", "pulseframe_analysis.pacing", *a], cwd=root, capture_output=True, text=True).stdout.splitlines() if l.startswith("{")][-1])
    assert run("report", d)["data"]["summary"]["too_many_beats"] == 1
    assert run("focus", d, "--data", json.dumps({"shot": sid, "beat": 2}))["data"]["mode"] == "mine"
    assert run("focus", d, "--data", json.dumps({"shot": sid, "beat": True}))["event"] == "error"
