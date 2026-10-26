"""Check my video: every free check in one list, worst first, costing nothing and sending nothing."""
import json
import os

import pytest

from pulseframe_analysis import checkup, agentapi

from .test_export_window import _project

pytestmark = pytest.mark.integration


def _edit(d, plan):
    p = json.load(open(os.path.join(d, "production.json")))
    plan(p)
    json.dump(p, open(os.path.join(d, "production.json"), "w"))


def test_the_list_is_worst_first_and_counts_what_it_found(tmp_path):
    d = _project(tmp_path)
    r = checkup.run(d)
    assert [x["level"] for x in r["items"]] == sorted((x["level"] for x in r["items"]), key=checkup.ORDER.get)
    assert r["summary"] == {lv: sum(1 for x in r["items"] if x["level"] == lv) for lv in ("fix", "look", "note")}
    assert all(p["ok"] for p in r["ran"]) and [p["name"] for p in r["ran"]] == ["Export check", "Pacing", "Director's review", "Dance", "Dance takes", "Shot actions", "Added frames", "Look of the keyframes", "Voices", "Lip-sync", "Supervisor"]


def test_footage_left_out_is_one_item_with_the_shots_and_where_to_deal_with_it(tmp_path):
    d = _project(tmp_path)                                  # a 4 s take for a 2 s shot
    item = next(x for x in checkup.run(d)["items"] if x["id"] == "footage")
    assert item["level"] == "look" and item["shots"] == ["S01-01"] and item["open"] == "export" and "2 s of footage" in item["title"]


def test_a_missing_song_is_something_to_fix(tmp_path):
    d = _project(tmp_path)
    os.remove(os.path.join(d, "song.wav"))
    fix = [x for x in checkup.run(d)["items"] if x["level"] == "fix"]
    assert fix and fix[0]["id"] == "no_song" and fix[0]["open"] == "project"


def test_crowded_shots_are_one_item_and_not_one_per_shot(tmp_path):
    d = _project(tmp_path)
    _edit(d, lambda p: [s.update(beats=["He turns.", "The child vanishes."]) for sc in p["scenes"] for s in sc["shots"][:3]])
    items = checkup.run(d)["items"]
    crowded = [x for x in items if x["id"] == "crowded"]
    assert len(crowded) == 1 and crowded[0]["shots"] == ["S01-01", "S01-02", "S02-01", "S02-02"] and crowded[0]["open"] == "export"
    assert not [x for x in items if x["kind"] == "too_many_beats"]           # the review's own copies of it are left out


def test_one_check_failing_does_not_hide_the_others(tmp_path, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr(checkup, "PARTS", (("Broken", lambda d: (_ for _ in ()).throw(RuntimeError("boom"))), ("Export check", checkup._guardian)))
    r = checkup.run(d)
    assert r["ran"][0] == {"name": "Broken", "ok": False, "error": "RuntimeError: boom"} and r["ran"][1]["ok"] and r["items"]


def test_it_changes_nothing_in_the_project(tmp_path):
    d = _project(tmp_path)
    from pulseframe_analysis import library
    library.load(d)                                         # (opening a project the first time sets up its library: that is the app opening it, not the check)
    before = {n: os.path.getmtime(os.path.join(d, n)) for n in os.listdir(d) if os.path.isfile(os.path.join(d, n)) and n != "durations.json"}
    checkup.run(d)
    assert before == {n: os.path.getmtime(os.path.join(d, n)) for n in before}


def test_an_agent_can_ask_for_it_and_it_is_a_read_tool(tmp_path):
    d = _project(tmp_path)
    assert agentapi.TOOLS["checkup"]["tier"] == "read"
    r = agentapi.call(d, "checkup", {})
    assert r["summary"]["look"] >= 1 and r["items"][0]["level"] in ("fix", "look", "note")


def test_the_command_line_prints_the_result(tmp_path, capsys):
    d = _project(tmp_path)
    assert checkup.main(["run", d]) == 0
    out = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert out["event"] == "result" and "items" in out["data"]


def test_a_look_problem_in_the_keyframes_is_raised_before_video_and_goes_quiet_once_fixed(tmp_path):
    from pulseframe_analysis import keyframecheck as K
    from .test_keyframecheck import YELLOW, project
    d = project(tmp_path, {f"S{i}": YELLOW for i in range(4)})
    item = next(x for x in checkup.run(d)["items"] if x["id"] == "look:cast")
    assert item["level"] == "look" and item["open"] == "keyframes" and len(item["shots"]) == 4 and "leans" in item["title"]
    K.fix(d, "neutralise")
    assert not [x for x in checkup.run(d)["items"] if x["id"].startswith("look:")]


def test_a_project_with_no_keyframes_has_no_look_items(tmp_path):
    d = _project(tmp_path)
    r = checkup.run(d)
    assert not [x for x in r["items"] if x["id"].startswith("look:")] and next(p for p in r["ran"] if p["name"] == "Look of the keyframes")["ok"]
