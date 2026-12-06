"""The agent layer (agentapi.py): what an AI agent may do to a project, and what it may not."""
import io
import json
import os
import subprocess
import sys

import pytest

from pulseframe_analysis import agentapi, fit, shothistory

from .test_export_window import _project

pytestmark = pytest.mark.integration
ROOT = os.path.dirname(os.path.dirname(__file__))


def _shots(d):
    p = os.path.join(d, "shots.json")
    return json.load(open(p)) if os.path.exists(p) else {}


def test_every_tool_is_described_and_tiered():
    for name, t in agentapi.TOOLS.items():
        assert t["tier"] in agentapi.TIERS and t["description"].startswith(f"[{t['tier']}]"), name
        assert t["inputSchema"]["type"] == "object" and t["inputSchema"]["additionalProperties"] is False
    assert not [n for n in agentapi.TOOLS if any(w in n for w in ("delete", "trash", "remove", "queue"))]       # nothing that deletes is offered
    assert {n for n, t in agentapi.TOOLS.items() if "render" in n and t["tier"] != "read"} == {"render_shots"} and agentapi.TOOLS["render_shots"]["tier"] == "spend"       # the one thing that spends is a request the filmmaker must answer


def test_reading_changes_nothing(tmp_path):
    d = _project(tmp_path)
    before = {n: os.path.getmtime(os.path.join(d, n)) for n in os.listdir(d) if os.path.isfile(os.path.join(d, n))}
    s = agentapi.call(d, "project_summary", {})
    assert s["shots"] == 4 and s["with_take"] == 1 and s["footage_left_out_s"] == pytest.approx(2.0, abs=0.1)
    shots = agentapi.call(d, "list_shots", {})["shots"]
    assert shots[0]["shot"] == "S01-01" and shots[0]["has_take"] and shots[0]["footage_left_out_s"] == pytest.approx(2.0, abs=0.1)
    assert agentapi.call(d, "list_shots", {"scene": 2})["shots"][0]["shot"].startswith("S02")
    assert agentapi.call(d, "export_check", {})["level"] == "warn"
    assert agentapi.call(d, "get_take_windows", {"only_flagged": True})["shots"][0]["shot"] == "S01-01"
    assert agentapi.call(d, "suggest_take_windows", {})["shots"][0]["choices"]["tail"]["in_s"] == pytest.approx(2.0, abs=0.1)
    assert before == {n: os.path.getmtime(os.path.join(d, n)) for n in before}


def test_a_write_is_only_a_proposal_until_the_filmmaker_applies_it(tmp_path):
    d = _project(tmp_path)
    r = agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}, "reason": "The action happens at the end of the take."}, mode="propose", who="agent:test")
    assert r["status"] == "pending" and "fit" not in _shots(d).get("S01-01", {})
    assert shothistory.entries(d)["undo_count"] == 0
    listed = agentapi.call(d, "list_proposals", {})["proposals"]
    assert listed[0]["reason"].startswith("The action") and listed[0]["actor"] == "agent:test"
    out = agentapi.apply_proposal(d, r["proposal"])
    assert out["result"]["set"] == ["S01-01"] and _shots(d)["S01-01"]["fit"] == {"mode": "tail"}
    assert shothistory.entries(d)["undo"][0]["actor"] == "agent:test"                               # the undo history says who did it
    with pytest.raises(agentapi.ToolError, match="already applied"):
        agentapi.apply_proposal(d, r["proposal"])


def test_a_proposal_can_be_rejected_and_then_cannot_be_applied(tmp_path):
    d = _project(tmp_path)
    r = agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}})
    agentapi.reject_proposal(d, r["proposal"])
    with pytest.raises(agentapi.ToolError):
        agentapi.apply_proposal(d, r["proposal"])
    assert "fit" not in _shots(d).get("S01-01", {})


def test_a_proposal_goes_stale_when_the_shot_changed_meanwhile(tmp_path):
    d = _project(tmp_path)
    r = agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}})
    fit.set_fit(d, ["S01-01"], {"mode": "window", "in_s": 1})                                      # the filmmaker chose something else in the meantime
    with pytest.raises(agentapi.ToolError, match="changed"):
        agentapi.apply_proposal(d, r["proposal"])
    assert _shots(d)["S01-01"]["fit"]["mode"] == "window"                                          # their choice stands
    assert agentapi.call(d, "list_proposals", {})["proposals"][0]["status"] == "stale"


def test_apply_mode_changes_at_once_as_one_undo_step_marked_as_the_agent(tmp_path):
    d = _project(tmp_path)
    agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}}, mode="apply", who="agent:test")
    assert _shots(d)["S01-01"]["fit"] == {"mode": "tail"}
    e = shothistory.entries(d)
    assert e["undo_count"] == 1 and e["undo"][0]["actor"] == "agent:test"


def test_undo_my_changes_never_undoes_the_filmmakers_work(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-02"], {"mode": "tail"})                                                    # the person's change, first
    agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}}, mode="apply", who="agent:test")
    agentapi.call(d, "set_take_window", {"shots": ["S02-01"], "fit": {"mode": "tail"}}, mode="apply", who="agent:test")
    out = agentapi.call(d, "undo_my_changes", {}, who="agent:test")
    assert len(out["undone"]) == 2
    st = _shots(d)
    assert "fit" not in st.get("S01-01", {}) and "fit" not in st.get("S02-01", {})
    assert st["S01-02"]["fit"] == {"mode": "tail"}                                                  # theirs is still there
    assert agentapi.call(d, "undo_my_changes", {}, who="agent:test")["undone"] == []


@pytest.mark.security
@pytest.mark.parametrize("name,args", [
    ("set_take_window", {"shots": ["../../etc/passwd"], "fit": {"mode": "tail"}}),
    ("set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail", "path": "C:/x"}}),
    ("set_take_window", {"shots": ["S01-01"], "fit": {"mode": "rm -rf"}}),
    ("set_take_window", {"shots": ["S01-01"], "fit": {"mode": "window", "in_s": -5}}),
    ("set_take_window", {"shots": ["S01-01"], "fit": {"mode": "window", "in_s": float("nan")}}),
    ("set_take_window", {"shots": "S01-01", "fit": {"mode": "tail"}}),
    ("set_take_window", {"shots": ["S99-99"], "fit": {"mode": "tail"}}),
    ("set_take_window", {"fit": {"mode": "tail"}}),
    ("set_take_window", {"shots": ["S01-01"] * 500, "fit": {"mode": "tail"}}),
    ("list_shots", {"project": "C:/Users/other"}),
    ("list_shots", {"scene": "1; drop"}),
    ("export_film", {"format": "../../x"}),
    ("approve_take", {"shot": "S01-01", "take_id": "x" * 500}),
    ("delete_project", {}),
    ("render_shots", {"shots": ["S01-01"]}),
])
def test_what_an_agent_may_not_send_is_refused(tmp_path, name, args):
    d = _project(tmp_path)
    for mode in ("propose", "apply"):
        with pytest.raises(agentapi.ToolError):
            agentapi.call(d, name, args, mode=mode)
    assert "fit" not in _shots(d).get("S01-01", {}) and not os.path.exists(os.path.join(d, "agent", "proposals.json"))


@pytest.mark.security
def test_an_agent_cannot_choose_a_hostile_name_or_flood_the_queue(tmp_path, monkeypatch):
    d = _project(tmp_path)
    for who in ("a" * 80, "x\ny", "../../z", ""):
        with pytest.raises(agentapi.ToolError):
            agentapi.call(d, "project_summary", {}, who=who)
    monkeypatch.setattr(agentapi, "MAX_PENDING", 3)
    for _ in range(3):
        agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}})
    with pytest.raises(agentapi.ToolError, match="too many"):
        agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}})


@pytest.mark.security
def test_a_locked_shot_cannot_be_changed_by_an_agent(tmp_path):
    d = _project(tmp_path)
    json.dump({"S01-01": {"locked": True}}, open(os.path.join(d, "shots.json"), "w"))
    out = agentapi.call(d, "set_take_window", {"shots": ["S01-01"], "fit": {"mode": "tail"}}, mode="apply")
    assert out["locked"] == ["S01-01"] and "fit" not in _shots(d)["S01-01"]


def test_every_call_is_written_down(tmp_path):
    d = _project(tmp_path)
    agentapi.call(d, "project_summary", {}, who="agent:test")
    with pytest.raises(agentapi.ToolError):
        agentapi.call(d, "set_take_window", {"shots": ["S99-99"], "fit": {"mode": "tail"}}, mode="apply", who="agent:test")
    lines = [json.loads(l) for l in open(os.path.join(d, "agent", "log.jsonl"))]
    assert lines[0]["tool"] == "project_summary" and lines[0]["actor"] == "agent:test"


def test_export_through_the_agent_returns_the_guardians_findings(tmp_path):
    d = _project(tmp_path)
    r = agentapi.call(d, "export_film", {"format": "youtube"}, who="agent:test")
    assert os.path.exists(r["path"]) and r["guardian_level"] == "warn" and any("never shown" in p for p in r["problems"])
    assert r["validation"]["status"] in ("pass", "warn", "fail") and set(r["validation"]["checks"]) == {"duration", "ledger", "lost", "picture", "black", "frozen", "media", "sync"}


def _mcp(d, *msgs, mode="propose"):
    stdin = "\n".join(json.dumps(m) if isinstance(m, dict) else m for m in msgs) + "\n"
    out = io.StringIO()
    agentapi.serve(d, mode, "agent:test", io.StringIO(stdin), out)
    return [json.loads(l) for l in out.getvalue().splitlines()]


def test_the_mcp_server_speaks_the_protocol(tmp_path):
    d = _project(tmp_path)
    r = _mcp(d, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-03-26"}},
             {"jsonrpc": "2.0", "method": "notifications/initialized"},
             {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
             {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "project_summary", "arguments": {}}},
             {"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "set_take_window", "arguments": {"shots": ["S01-01"], "fit": {"mode": "tail"}}}},
             {"jsonrpc": "2.0", "id": 5, "method": "tools/call", "params": {"name": "set_take_window", "arguments": {"shots": ["x/../y"], "fit": {"mode": "tail"}}}},
             {"jsonrpc": "2.0", "id": 6, "method": "nope"}, "not json", {"jsonrpc": "2.0", "id": 7, "method": "ping"})
    by = {m.get("id"): m for m in r}
    assert by[1]["result"]["protocolVersion"] == "2025-03-26" and "tools" in by[1]["result"]["capabilities"] and "proposals" in by[1]["result"]["instructions"]
    assert {t["name"] for t in by[2]["result"]["tools"]} == set(agentapi.TOOLS) - set(agentapi.PICTURE_TOOLS)          # pictures are only given to the assistant in the app
    assert json.loads(by[3]["result"]["content"][0]["text"])["shots"] == 4 and by[3]["result"]["isError"] is False
    assert json.loads(by[4]["result"]["content"][0]["text"])["status"] == "pending"
    assert by[5]["result"]["isError"] is True and "shot name" in by[5]["result"]["content"][0]["text"]
    assert by[6]["error"]["code"] == -32601 and by[7]["result"] == {} and by[None]["error"]["code"] == -32700
    assert len(r) == 8                                                                              # seven requests and the unreadable line were answered; the notification was not


def test_the_mcp_server_keeps_engine_output_off_the_protocol_channel(tmp_path):
    d = _project(tmp_path)
    proc = subprocess.run([sys.executable, "-m", "pulseframe_analysis.agentapi", "serve", d, "--actor", "agent:test"], cwd=ROOT, text=True, capture_output=True,
                          input=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "export_film", "arguments": {"format": "youtube"}}}) + "\n", timeout=300)
    lines = [l for l in proc.stdout.splitlines() if l.strip()]
    assert len(lines) == 1 and json.loads(lines[0])["result"]["isError"] is False                   # the export's own progress lines went to stderr, not here


def test_the_command_line_is_the_filmmakers_side(tmp_path):
    d = _project(tmp_path)
    def run(*a):
        out = subprocess.run([sys.executable, "-m", "pulseframe_analysis.agentapi", *a], cwd=ROOT, text=True, capture_output=True).stdout
        return json.loads([l for l in out.splitlines() if l.startswith("{")][-1])
    pid = run("call", d, "set_take_window", "--data", json.dumps({"shots": ["S01-01"], "fit": {"mode": "tail"}}))["data"]["proposal"]
    assert run("proposals", d)["data"]["proposals"][0]["id"] == pid
    assert run("apply", d, pid)["data"]["applied"] == pid and _shots(d)["S01-01"]["fit"] == {"mode": "tail"}
    assert run("apply", d, pid)["event"] == "error"
    assert run("call", "C:/nowhere", "project_summary")["event"] == "error"
