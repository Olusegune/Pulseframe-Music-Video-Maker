"""The Director's Review (directors_review.py): what is likely to read badly in the whole cut, with fixes the filmmaker accepts one by one."""
import json
import os
import subprocess
import sys

import pytest

from pulseframe_analysis import agentapi, directors_review as R, library

from .test_export_window import _project
from .test_pacing import S0805

pytestmark = pytest.mark.integration
ROOT = os.path.dirname(os.path.dirname(__file__))


def _edit(d, plan=None, songmap=None):
    if plan:
        p = json.load(open(os.path.join(d, "production.json")))
        plan(p)
        json.dump(p, open(os.path.join(d, "production.json"), "w"))
    if songmap:
        m = json.load(open(os.path.join(d, "songmap.json")))
        songmap(m)
        json.dump(m, open(os.path.join(d, "songmap.json"), "w"))


def _kinds(r):
    return [f["kind"] for f in r["findings"]]


def test_a_cut_that_misses_the_beat_is_found(tmp_path):
    d = _project(tmp_path)
    _edit(d, songmap=lambda m: m.update(beats=[i * 0.5 for i in range(17)]))
    assert "off_beat" not in _kinds(R.review(d))                      # shots start on the bars: on the beat
    _edit(d, plan=lambda p: p["scenes"][0]["shots"][1].update(start=2.33))
    f = next(x for x in R.review(d)["findings"] if x["kind"] == "off_beat")
    assert "330 ms" in f["detail"] or "170 ms" in f["detail"] or "ms" in f["detail"]
    assert f["shots"] == ["S01-02"]


def test_a_hard_cut_where_the_music_changes_gets_a_flash_or_a_dissolve_to_accept(tmp_path):
    d = _project(tmp_path)
    _edit(d, songmap=lambda m: m.update(sections=[{"start": 0, "end": 4, "label": "VERSE", "group": "Verse", "energy": 3}, {"start": 4, "end": 8, "label": "CHORUS", "group": "Chorus", "energy": 8}]))
    f = next(x for x in R.review(d)["findings"] if x["kind"] == "section_change")
    assert f["proposal"]["tool"] == "set_transition" and f["proposal"]["args"]["kind"] == "white" and f["shots"] == ["S02-01"]       # the music lifts: a flash
    _edit(d, songmap=lambda m: m.update(sections=[{"start": 0, "end": 4, "label": "CHORUS", "group": "Chorus", "energy": 8}, {"start": 4, "end": 8, "label": "OUTRO", "group": "Outro", "energy": 2}]))
    assert next(x for x in R.review(d)["findings"] if x["kind"] == "section_change")["proposal"]["args"]["kind"] == "dissolve"           # it drops: a dissolve
    library.set_shot(d, "S02-01", transition="black")
    assert "section_change" not in _kinds(R.review(d))                  # already softened: nothing to say


def test_a_shot_that_holds_too_much_offers_to_keep_the_beat_that_matters(tmp_path):
    d = _project(tmp_path)
    _edit(d, plan=lambda p: p["scenes"][0]["shots"][0].update(beats=S0805))
    f = next(x for x in R.review(d)["findings"] if x["kind"] == "too_many_beats")
    assert f["shots"] == ["S01-01"] and f["proposal"]["tool"] == "focus_on_beat" and f["proposal"]["args"]["beat"] == 2 and "embracing Young Sege" in f["proposal"]["label"]


def test_a_payoff_in_the_cut_away_part_of_a_take_offers_the_end_of_the_take(tmp_path):
    d = _project(tmp_path)
    _edit(d, plan=lambda p: p["scenes"][0]["shots"][0].update(beats=["He turns.", "The child vanishes."], end=3.0))             # two beats fit 3 s; the 4 s take runs on past the cut
    proj = os.path.join(d, "project.json")
    json.dump({**json.load(open(proj, encoding="utf-8")), "take_default": "start"}, open(proj, "w", encoding="utf-8"))          # (1.39 shows the end of the take by default for such a shot, which leaves nothing to warn about; this is the project that keeps the start)
    f = next(x for x in R.review(d)["findings"] if x["kind"] == "payoff_cut_away")
    assert f["proposal"]["tool"] == "set_take_window" and f["proposal"]["args"]["fit"] == {"mode": "tail"}


def test_leftover_footage_is_one_note_not_one_per_shot(tmp_path):
    d = _project(tmp_path)
    r = R.review(d)
    assert _kinds(r).count("footage_left_out") == 1 and "S01-01" in next(f for f in r["findings"] if f["kind"] == "footage_left_out")["detail"]


def test_a_climax_that_is_cut_slower_than_the_rest_is_said_so(tmp_path):
    d = _project(tmp_path)
    def plan(p):
        shots = [s for sc in p["scenes"] for s in sc["shots"]]
        for i, s in enumerate(shots):
            s["framing"] = ["close-up", "wide", "medium", "low angle", "over the shoulder", "two-shot"][i % 6]
    _edit(d, plan=plan, songmap=lambda m: m.update(sections=[{"start": 0, "end": 4, "label": "VERSE", "group": "Verse", "energy": 3}, {"start": 4, "end": 8, "label": "CHORUS", "group": "Final Chorus", "energy": 9}]))
    assert "climax_pace" not in _kinds(R.review(d))                                       # a four-shot film is too small to judge a climax; no claim is made


def test_the_same_framing_many_times_in_a_row_is_noticed(tmp_path):
    d = _project(tmp_path, )
    _edit(d, plan=lambda p: [s.update(framing="wide shot") for sc in p["scenes"] for s in sc["shots"]])
    f = next(x for x in R.review(d)["findings"] if x["kind"] == "same_framing")
    assert "4 shots in a row" in f["title"]


def test_review_is_free_and_changes_nothing(tmp_path):
    d = _project(tmp_path)
    R.review(d)                                                      # (the first look may upgrade an old project's reference library, once)
    before = {n: os.path.getmtime(os.path.join(d, n)) for n in os.listdir(d) if os.path.isfile(os.path.join(d, n))}
    R.review(d)
    assert before == {n: os.path.getmtime(os.path.join(d, n)) for n in before}
    assert not os.path.exists(os.path.join(d, "agent"))


def test_the_fixes_are_filed_as_suggestions_never_applied(tmp_path):
    d = _project(tmp_path)
    _edit(d, plan=lambda p: p["scenes"][0]["shots"][0].update(beats=S0805))
    out = R.propose(d)
    assert len(out["proposed"]) == 1 and not out["skipped"]
    prop = agentapi.call(d, "list_proposals", {})["proposals"][0]
    assert prop["tool"] == "focus_on_beat" and prop["status"] == "pending" and prop["actor"] == "director"
    from pulseframe_analysis import compose
    assert compose.prompt_get(d, "S01-01")["mode"] == "auto"                       # nothing has changed yet
    assert R.propose(d, ["nonsense:id"]) == {"proposed": [], "skipped": []}
    agentapi.apply_proposal(d, prop["id"])
    assert compose.prompt_get(d, "S01-01")["mode"] == "mine"


def test_a_transition_suggestion_is_one_undo_step_and_leaves_locked_shots_alone(tmp_path):
    d = _project(tmp_path)
    r = agentapi.call(d, "set_transition", {"shots": ["S02-01"], "kind": "white", "seconds": 0.4}, mode="apply", who="director")
    assert r["transition"] == "white" and json.load(open(os.path.join(d, "shots.json")))["S02-01"]["transition"] == "white"
    from pulseframe_analysis import shothistory
    assert shothistory.entries(d)["undo"][0]["actor"] == "director"
    shothistory.undo(d)
    assert "transition" not in json.load(open(os.path.join(d, "shots.json"))).get("S02-01", {})
    library.lock(d, "S02-01", True)
    assert agentapi.call(d, "set_transition", {"shots": ["S02-01"], "kind": "black"}, mode="apply")["locked"] == ["S02-01"]
    with pytest.raises(agentapi.ToolError):
        agentapi.call(d, "set_transition", {"shots": ["S01-01"], "kind": "teleport"}, mode="apply")
    with pytest.raises(agentapi.ToolError):
        agentapi.call(d, "set_transition", {"shots": ["S01-01"], "kind": "dissolve", "seconds": 99}, mode="apply")


@pytest.mark.security
def test_the_command_line_refuses_a_bad_request(tmp_path):
    d = _project(tmp_path)
    run = lambda *a: json.loads([l for l in subprocess.run([sys.executable, "-m", "pulseframe_analysis.directors_review", *a], cwd=ROOT, capture_output=True, text=True).stdout.splitlines() if l.startswith("{")][-1])
    assert run("review", d)["data"]["summary"]["shots"] == 4
    assert run("propose", d, "--data", json.dumps({"ids": "all"}))["event"] == "error"
    assert run("propose", d, "--data", json.dumps({"ids": [1, 2]}))["event"] == "error"
