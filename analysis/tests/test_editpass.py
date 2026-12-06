"""Edit my film: a plan made by rules from the song and the shots, applied only as the filmmaker ticks it, as one undo step, and never touching what it must not."""
import json
import os
import re

import pytest

from pulseframe_analysis import agentapi, colormatch, directorchat as DC, editing, editpass as E, library, shothistory

from .test_directorchat import Scripted
from .test_export_window import _project as _film

pytestmark = pytest.mark.integration


def _read(d, name):
    return json.load(open(os.path.join(d, name), encoding="utf-8"))


def _write(d, name, data):
    json.dump(data, open(os.path.join(d, name), "w", encoding="utf-8"))


def _setup(tmp_path, off=None):
    """Four shots of two seconds on a 120 bpm song with a beat every half second; the cut between the first two optionally moved off the beat."""
    d = _film(tmp_path)
    sm = _read(d, "songmap.json")
    sm["beats"] = [i * 0.5 for i in range(16)]
    sm["sections"] = [{"start": 0, "end": 4, "label": "INTRO", "energy": 3}, {"start": 4, "end": 8, "label": "CHORUS", "energy": 8}]
    sm["accents"] = []
    _write(d, "songmap.json", sm)
    if off:
        editing.move_cut(d, "S01-01", "S01-02", 2.0 + off, snap=False)
    return d


def _cut_at(d, left):
    return next(c["at"] for c in editing.cuts(d) if c["left"] == left)


def test_the_styles_are_named_and_an_unknown_one_is_refused(tmp_path):
    assert [s["id"] for s in E.styles()["styles"]] == ["sleek", "kinetic", "cinematic", "minimal"]
    d = _setup(tmp_path)
    with pytest.raises(SystemExit, match="Choose sleek"):
        E.plan(d, "everything")


def test_planning_changes_nothing(tmp_path):
    d = _setup(tmp_path, off=0.125)
    names = ["directed.json", "production.json", "shots.json", "songmap.json"]
    before = {n: open(os.path.join(d, n), "rb").read() for n in names if os.path.exists(os.path.join(d, n))}
    E.plan(d, "kinetic")
    assert {n: open(os.path.join(d, n), "rb").read() for n in before} == before


def test_a_cut_off_the_beat_goes_onto_it_and_one_already_on_it_stays(tmp_path):
    d = _setup(tmp_path, off=0.125)
    p = E.plan(d, "sleek")
    cuts = [i for i in p["items"] if i["group"] == "cuts"]
    assert [c["op"]["left"] for c in cuts] == ["S01-01"] and cuts[0]["op"]["to"] == 2.0
    assert p["numbers"]["cuts_on_beat"]["before"] < p["numbers"]["cuts_on_beat"]["after"] == 100


def test_minimal_only_fixes_a_cut_that_clearly_misses(tmp_path):
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    near = E.plan(_setup(tmp_path / "a", off=0.0833), "minimal")
    far = E.plan(_setup(tmp_path / "b", off=0.2083), "minimal")
    assert not [i for i in near["items"] if i["group"] == "cuts"] and [i for i in far["items"] if i["group"] == "cuts"]
    assert not [i for i in far["items"] if i["group"] in ("transitions", "colour")]


def test_a_cut_too_far_from_a_mark_or_leaving_a_shot_too_short_is_left(tmp_path):
    d = _setup(tmp_path, off=0.0)
    editing.move_cut(d, "S01-01", "S01-02", 1.1, snap=False)
    assert not [i for i in E.plan(d, "sleek")["items"] if i["group"] == "cuts" and i["op"]["left"] == "S01-01" and i["op"]["to"] != 1.0]


def test_a_locked_shot_is_never_touched(tmp_path):
    d = _setup(tmp_path, off=0.125)
    library.set_shot(d, "S01-02", locked=True)
    p = E.plan(d, "kinetic")
    assert not [i for i in p["items"] if "S01-02" in i["shots"]] and any(n["kind"] == "locked" for n in p["needs"])


def test_the_scope_keeps_a_pass_to_one_part(tmp_path):
    d = _setup(tmp_path, off=0.125)
    scene = E.plan(d, "sleek")["scenes"][0]
    assert not E.plan(d, "sleek", {"scene": 999})["items"] and E.plan(d, "sleek", {"scene": scene})["items"]
    assert E.plan(d, "sleek", {"scene": "x; rm"})["items"] == E.plan(d, "sleek")["items"]          # anything else is the whole film


def test_a_change_of_section_gets_the_styles_transition_and_the_filmmakers_own_stays(tmp_path):
    d = _setup(tmp_path)
    t = [i for i in E.plan(d, "kinetic")["items"] if i["group"] == "transitions"]
    assert [(i["op"]["shot"], i["op"]["kind"]) for i in t] == [("S02-01", "white")]
    library.set_shot(d, "S02-01", transition="wipe_left")
    assert not [i for i in E.plan(d, "kinetic")["items"] if i["group"] == "transitions"]
    assert not [i for i in E.plan(d, "minimal")["items"] if i["group"] == "transitions"]


def test_footage_the_film_would_throw_away_is_shown_from_the_end_of_the_take_in_cinematic(tmp_path):
    d = _setup(tmp_path)                                                          # S01-01 holds a 4 s take in a 2 s shot
    f = [i for i in E.plan(d, "cinematic")["items"] if i["group"] == "footage"]
    assert [i["op"] for i in f] == [{"op": "fit", "shot": "S01-01", "fit": {"mode": "tail"}}]
    library.set_shot(d, "S01-01", fit={"mode": "window", "in_s": 1.0})             # the filmmaker chose a window: it stays
    assert not [i for i in E.plan(d, "cinematic")["items"] if i["group"] == "footage"]


def test_apply_is_one_undo_step_and_undo_puts_everything_back(tmp_path):
    d = _setup(tmp_path, off=0.125)
    files = ["directed.json", "production.json", "shots.json"]
    before = {n: open(os.path.join(d, n), "rb").read() for n in files if os.path.exists(os.path.join(d, n))}
    steps = len(shothistory._journal(d)["undo"])
    p = E.make(d, "cinematic")
    ids = [i["id"] for i in p["items"] if i["group"] != "colour"]
    assert {i["group"] for i in p["items"]} >= {"cuts", "footage"}
    r = E.apply(d, p["id"], ids)
    assert r["applied"] == len(ids) and not r["skipped"]
    assert _cut_at(d, "S01-01") == 2.0 and library.shot_state(d)["S01-01"]["fit"] == {"mode": "tail"}
    assert len(shothistory._journal(d)["undo"]) == steps + 1                          # one step for everything about shots
    with pytest.raises(SystemExit, match="already made"):
        E.apply(d, p["id"], ids)
    E.undo(d, p["id"])
    after = {n: _read(d, n) for n in before}
    assert after == {n: json.loads(v) for n, v in before.items()} or all("fit" not in v for v in _read(d, "shots.json").values())
    assert _cut_at(d, "S01-01") == pytest.approx(2.125) and "fit" not in library.shot_state(d).get("S01-01", {})
    with pytest.raises(SystemExit, match="nothing to undo"):
        E.undo(d, p["id"])


def test_only_the_ticked_changes_are_made(tmp_path):
    d = _setup(tmp_path, off=0.125)
    p = E.make(d, "cinematic")
    cut = next(i["id"] for i in p["items"] if i["group"] == "cuts")
    E.apply(d, p["id"], [cut])
    assert _cut_at(d, "S01-01") == 2.0 and "fit" not in library.shot_state(d).get("S01-01", {})
    with pytest.raises(SystemExit, match="Nothing is ticked"):
        E.apply(d, E.make(d, "sleek")["id"], [])


def test_a_pass_made_for_an_older_film_is_refused_and_a_changed_shot_is_skipped(tmp_path):
    d = _setup(tmp_path, off=0.125)
    p = E.make(d, "sleek")
    editing.move_cut(d, "S01-02", "S02-01", 4.5, snap=False)
    with pytest.raises(SystemExit, match="changed since"):
        E.apply(d, p["id"])
    q = E.make(d, "cinematic")
    saved = _read(d, f"agent/passes/{q['id']}.json")
    saved["plan"]["base"] = E.fingerprint(d)
    for it in saved["plan"]["items"]:
        if it["op"]["op"] == "fit":
            library.set_shot(d, it["op"]["shot"], fit={"mode": "head"})             # chosen by hand after the plan was made
    saved["plan"]["base"] = E.fingerprint(d)
    _write(d, f"agent/passes/{q['id']}.json", saved)
    r = E.apply(d, q["id"], [i["id"] for i in q["items"] if i["group"] == "footage"])
    assert r["applied"] == 0 and r["skipped"] and "take window" in r["skipped"][0]["why"]


def test_undo_refuses_when_something_else_was_changed_after(tmp_path):
    d = _setup(tmp_path, off=0.125)
    p = E.make(d, "sleek")
    E.apply(d, p["id"])
    editing.move_cut(d, "S01-02", "S02-01", 4.5, snap=False)
    with pytest.raises(SystemExit, match="Something was changed"):
        E.undo(d, p["id"])
    assert _cut_at(d, "S01-01") == 2.0                                                   # left as it is


def test_colour_is_switched_on_and_off_again_without_touching_a_take(tmp_path, monkeypatch):
    d = _setup(tmp_path)
    calls, looked = [], []
    monkeypatch.setattr(colormatch, "analyze", lambda d, **k: (calls.append("analyze"), looked.append(1)))
    monkeypatch.setattr(colormatch, "set_options", lambda d, spec: calls.append(spec))
    monkeypatch.setattr(colormatch, "state", lambda d: {"enabled": False, "neutralise": False, "analysed": 1 if looked else None, "cast_found": False})
    p = E.make(d, "sleek")
    assert [i["group"] for i in p["items"] if i["group"] == "colour"] == ["colour"]
    E.apply(d, p["id"], [i["id"] for i in p["items"] if i["group"] == "colour"])
    assert calls == ["analyze", {"enabled": True}]
    E.undo(d, p["id"])
    assert calls[-1] == {"enabled": False, "neutralise": False}


def test_a_pass_file_from_elsewhere_is_trusted_for_nothing(tmp_path):
    d = _setup(tmp_path, off=0.125)
    p = E.make(d, "sleek")
    path = f"agent/passes/{p['id']}.json"
    saved = _read(d, path)
    saved["plan"]["items"] = [{"id": "001", "group": "cuts", "shots": [], "op": {"op": "shell", "cmd": "calc"}},
                              {"id": "002", "group": "transitions", "shots": ["../x"], "op": {"op": "transition", "shot": "../x", "kind": "rm -rf", "seconds": 1}},
                              {"id": "003", "group": "footage", "shots": ["S01-01"], "op": {"op": "fit", "shot": "S01-01", "fit": {"mode": "evil"}}},
                              {"id": "004", "group": "cuts", "shots": ["S01-01"], "op": {"op": "move_cut", "left": "S01-01", "right": "S01-02", "from": 2.12, "to": "NaN"}}]
    _write(d, path, saved)
    with pytest.raises(SystemExit, match="Nothing is ticked"):
        E.apply(d, p["id"])
    for bad in ("../x", "..\\x", "abc", "0123456789a", "0123456789/../.."):
        with pytest.raises(SystemExit, match="no such edit pass"):
            E.load_pass(d, bad)


def test_the_module_cannot_spend_or_send_anything():
    src = open(E.__file__, encoding="utf-8").read()
    assert not re.search(r"enqueue|requests|urllib|subprocess|openai|\bllm\b|import[^\n]*\brender\b", src)


def test_the_assistant_only_suggests_an_edit_and_the_suggestion_is_the_filmmakers_to_review(tmp_path):
    d = _setup(tmp_path, off=0.125)
    m = Scripted([{"reply": "ok", "calls": [("plan_edit", {"style": "sleek"}), ("edit_my_film", {"style": "sleek"})]}, {"reply": "done", "calls": []}])
    out = DC.send(d, "make it sleek and polished", mode="apply", client=m, model="m")
    assert [s["status"] for s in out["steps"]] == ["done", "proposed"] and _cut_at(d, "S01-01") == pytest.approx(2.125)
    shown = agentapi.shown_proposals(d)[-1]
    assert shown["says"].startswith("Edit the film in a sleek style") and shown["args"]["style"] == "sleek"
    result = json.dumps(m.seen[1]["input"][-1])
    assert "cuts_on_beat" in result and "agent/passes" not in result
    agentapi.apply_proposal(d, out["proposals"][0])
    assert _cut_at(d, "S01-01") == 2.0


@pytest.mark.parametrize("args", [{"style": "everything"}, {"style": "sleek", "scene": -1}, {"style": "sleek", "scene": 0}, {"style": "sleek", "scene": "all"}, {"style": "sleek", "steps": [{"op": "move_cut"}]}], ids=["style", "negative", "zero", "text", "own-plan"])
def test_the_assistant_cannot_write_a_plan_or_name_anything_but_a_style_and_a_scene(tmp_path, args):
    d = _setup(tmp_path, off=0.125)
    m = Scripted([{"reply": "ok", "calls": [("edit_my_film", args)]}, {"reply": "done", "calls": []}])
    out = DC.send(d, "edit it", client=m, model="m")
    assert out["steps"][0]["status"] == "refused" and not out["proposals"] and _cut_at(d, "S01-01") == pytest.approx(2.125)
