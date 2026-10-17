"""Two things seen in The Family Circus: instruments appearing in hands, and lip-sync early or late (a take window that shows a later part of a take than the one the voice was made for)."""
import json
import os

import pytest

from pulseframe_analysis import anatomy as ANAT, checkup, fit, render as R

pytestmark = pytest.mark.unit


# ---------------------------------------------------------------- hands

def test_empty_hands_are_asked_for_when_the_shot_names_no_instrument():
    assert ANAT.hands_guard({"performers": ["Amara"], "beats": ["Amara sings to the camera"]})
    assert not ANAT.hands_guard({"performers": ["Amara"], "beats": ["Amara plays the guitar"]})
    assert not ANAT.hands_guard({"performers": ["Sege"], "visual_prompt": "Sege at a microphone"})
    assert not ANAT.hands_guard({"performers": ["Sege"], "beats": ["x"]}, has_prop_refs=True)           # a prop reference is in the shot
    assert not ANAT.hands_guard({"performers": [], "beats": ["an empty room"]})


def test_a_move_named_for_an_instrument_does_not_switch_the_guard_off():
    assert ANAT.hands_guard({"performers": ["Amara"], "beats": ["They dance"], "movement": "Talking-drum sway: answer the drummer's calls"})


def _manifest(negative=False):
    fields = [{"name": "prompt", "type": "string", "description": ""}]
    if negative:
        fields.append({"name": "negative_prompt", "type": "string", "description": "What to avoid."})
    return R._finish("fal", "v", "V", "", fields)


SHOT = {"id": "S01-01", "start": 0, "end": 4, "performers": ["Amara"], "beats": ["Amara sings"], "visual_prompt": "Amara in a kitchen", "framing": "medium"}


def test_the_prompt_says_the_hands_are_empty():
    out = R.compile_request(SHOT, None, {"meta": {}}, {"look": {"style": "auto"}}, _manifest(), [])
    assert "no musical instruments, no microphones" in json.dumps(out)


def test_a_model_with_a_negative_prompt_is_also_told_what_to_leave_out():
    out = R.compile_request(SHOT, None, {"meta": {}}, {"look": {"style": "auto"}}, _manifest(True), [])
    assert "musical instruments" in json.dumps(out) and "negative_prompt" in json.dumps(out)


def test_a_shot_that_names_an_instrument_is_not_told_to_leave_it_out():
    shot = {**SHOT, "beats": ["Amara plays a drum"], "visual_prompt": "Amara with a djembe"}
    assert "no musical instruments" not in json.dumps(R.compile_request(shot, None, {"meta": {}}, {"look": {"style": "auto"}}, _manifest(True), []))


# ---------------------------------------------------------------- lip-sync


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "song": "s.wav"}, open(d / "project.json", "w"))
    json.dump({"bpm": 100, "duration": 20, "sections": [], "lyrics": [{"section": "V", "text": "I am your mother", "start": 1.0, "end": 4.0}]}, open(d / "songmap.json", "w"))
    shots = [{"id": "S01", "scene": 1, "number": 1, "start": 0.0, "end": 5.0, "performers": ["Mama"], "framing": "close-up", "beats": ["Mama sings, then walks away"]},
             {"id": "S02", "scene": 1, "number": 2, "start": 8.0, "end": 12.0, "performers": ["Mama"], "framing": "wide", "beats": ["Mama walks away"]}]
    json.dump({"characters": [{"name": "Mama"}], "scenes": [{"number": 1, "start": 0, "end": 12, "shots": shots}]}, open(d / "directed.json", "w"))
    return str(d)


def test_a_synced_mouth_never_gets_the_end_of_the_take_by_default(proj):
    sh = {"id": "S01", "beats": ["Mama sings, then walks away"], "performers": ["Mama"], "start": 0.0, "end": 5.0, "framing": "close-up"}
    assert fit.lip_synced(proj, sh)
    assert fit.auto_fit(sh, {}, proj) is None                                               # the payoff words would have chosen the end of the take
    assert fit.auto_fit(sh, {}, None) == {"mode": "tail"}                                   # and still do for a shot with no mouth to sync
    quiet = {"id": "S02", "beats": ["Mama walks away"], "performers": ["Mama"], "start": 8.0, "end": 12.0, "framing": "wide"}
    assert not fit.lip_synced(proj, quiet) and fit.auto_fit(quiet, {}, proj) == {"mode": "tail"}


def test_a_nudge_moves_the_take_later_or_holds_the_first_picture():
    base = {"mode": "head", "in_s": 0.0, "speed": 1.0, "used_s": 4.0, "unused_s": 1.0, "frozen_s": 0.0}
    late = fit.with_nudge(base, 0.2)
    early = fit.with_nudge(base, -0.3)
    assert late["in_s"] == 0.2 and not late.get("lead_s") and early["in_s"] == 0.0 and early["lead_s"] == 0.3
    assert fit.with_nudge(base, 0) is base and fit.with_nudge(None, 0.2) is None
    assert fit.with_nudge(base, 9)["in_s"] == fit.MAX_NUDGE and fit.with_nudge(base, "x") == base


def test_a_nudge_is_saved_clamped_and_refused_for_a_locked_shot(proj):
    assert fit.set_nudge(proj, "S01", 0.2) == {"shot": "S01", "seconds": 0.2} and fit.get_nudge(proj, "S01") == 0.2
    assert fit.set_nudge(proj, "S01", 3)["seconds"] == fit.MAX_NUDGE
    with pytest.raises(SystemExit, match="no shot"):
        fit.set_nudge(proj, "S99", 0.1)
    from pulseframe_analysis.library import set_shot
    set_shot(proj, "S02", locked=True)
    with pytest.raises(SystemExit, match="locked"):
        fit.set_nudge(proj, "S02", 0.1)


def test_check_my_video_notices_a_window_that_puts_the_mouth_out_of_time(proj, monkeypatch):
    take = {"id": "t1", "output": "generations/a.mp4", "provider": "fal", "model": "m", "kind": "video"}
    monkeypatch.setattr(fit, "analyze", lambda d: {"rows": [{"shot": "S01", "take": {**take, "kind": "video", "seconds": 8.0}, "plan": {"in_s": 3.0, "speed": 1.0}},
                                                           {"shot": "S02", "take": {**take, "seconds": 8.0}, "plan": {"in_s": 3.0, "speed": 1.0}}]})
    bad = fit.lip_issues(proj)
    assert bad == [{"shot": "S01", "offset_s": 3.0, "why": "window"}]                      # S02 sings nothing: a later part of its take is fine
    item = [i for i in checkup.run(proj)["items"] if i["id"] == "lip_window"]
    assert item and "3.0 s in S01" in item[0]["detail"] and item[0]["shots"] == ["S01"]


def test_the_command_line_nudges_and_reads_it_back(proj, capsys):
    assert fit.main(["nudge", proj, "--data", json.dumps({"shot": "S01", "seconds": -0.1})]) == 0
    assert json.loads(capsys.readouterr().out)["data"] == {"shot": "S01", "seconds": -0.1}
    assert fit.main(["nudge", proj, "--data", json.dumps({"shot": "S01"})]) == 0
    assert json.loads(capsys.readouterr().out)["data"]["seconds"] == -0.1
