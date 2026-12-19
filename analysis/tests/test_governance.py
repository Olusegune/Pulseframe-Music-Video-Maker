"""AI governance: the registry names every part that can spend or reach a provider, standing and activity only read, and the numbers they show come from the project's own records."""
import json
import os
import re

import pytest

from pulseframe_analysis import governance as G

ENGINE = os.path.dirname(G.__file__)


def _modules_with(pattern: str) -> set[str]:
    rx = re.compile(pattern, re.M)
    out = set()
    for fn in os.listdir(ENGINE):
        if fn.endswith(".py") and rx.search(open(os.path.join(ENGINE, fn), encoding="utf-8").read()):
            out.add(fn[:-3])
    return out


def test_every_module_that_can_queue_paid_work_is_in_the_registry():
    queues = _modules_with(r"\benqueue\(")
    listed = {m for r in G.REGISTRY for m in r["modules"]}
    assert queues <= listed, f"add these to governance.REGISTRY (what they may do, what they send, how a person stays in charge): {sorted(queues - listed)}"


def test_every_module_that_talks_to_a_provider_says_where():
    talks = _modules_with(r"^\s*(?:import|from) (?:requests|urllib\.request|httpx|http\.client)|urlopen\(|requests\.(?:get|post)")
    known = set(G.NETWORK) | set(G.OTHER_NETWORK)
    assert talks <= known, f"say where these send (governance.NETWORK): {sorted(talks - known)}"


def test_every_part_is_fully_described_and_money_is_never_silent():
    for r in G.REGISTRY:
        for k in ("id", "label", "what", "sends", "changes", "spends", "spend_note", "approval", "undo", "log", "modules"):
            assert r.get(k), (r["id"], k)
        assert r["spends"] in ("never", "price first", "automatic, inside the budget", "inside a signed cap, pictures only"), r["id"]
        assert r["modules"] and all(os.path.exists(os.path.join(ENGINE, m + ".py")) for m in r["modules"]), r["id"]
    assert len({r["id"] for r in G.REGISTRY}) == len(G.REGISTRY)


def test_the_assistant_and_outside_agents_cannot_spend_without_a_price_first():
    by = {r["id"]: r for r in G.REGISTRY}
    assert by["assistant"]["spends"] == "never" and by["agent_api"]["spends"] == "price first"
    assert by["autonomy"]["spends"].endswith("pictures only")                       # the engine refuses video there too (autonomy.AUTONOMOUS_KINDS)
    from pulseframe_analysis import autonomy
    assert list(autonomy.AUTONOMOUS_KINDS) == ["image"]


def test_the_film_leaves_the_computer_in_one_place_only():
    leaving = [r["id"] for r in G.REGISTRY if r["sends"].startswith("The film itself")]
    assert leaving == ["watch_film"]


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    (d / "agent").mkdir(parents=True)
    json.dump({"title": "T"}, open(d / "project.json", "w"))
    json.dump({"jobs": [
        {"id": "j1", "shot_id": "S01-01", "kind": "image", "provider": "kie", "model": "x/y", "state": "ready", "created": 100, "cost": 0.04, "origin": "render"},
        {"id": "j2", "shot_id": "S01-01", "kind": "video", "provider": "fal", "model": "a/b", "state": "ready", "created": 300, "cost": 1.2, "origin": "autonomy"}]}, open(d / "jobs.json", "w"))
    with open(d / "agent" / "log.jsonl", "w") as f:
        f.write(json.dumps({"t": 200, "actor": "chat", "tool": "set_take_window", "args": "{}", "outcome": "proposed"}) + "\n")
        f.write("not json\n")
    json.dump([{"id": "p1", "tool": "render_shots", "actor": "agent:claude", "created": 250, "status": "pending", "reason": "retake", "cost": {"usd": 0.5}}], open(d / "agent" / "proposals.json", "w"))
    json.dump([{"id": "u1", "kind": "take", "shot": "S01-01", "tool": "kie-topaz-video", "state": "ready", "created": 400, "cost": 0.32}], open(d / "upscales.json", "w"))
    return str(d)


def test_activity_is_one_timeline_newest_first_with_who_and_price(proj):
    a = G.activity(proj)
    assert [r["t"] for r in a["rows"]] == [400, 300, 250, 200, 100]
    by = {r["source"]: r for r in a["rows"]}
    assert by["generation"]["who"] in ("an unattended run", "you, on a screen") and by["agent"]["who"] == "chat"
    assert by["proposal"]["usd"] == 0.5 and by["proposal"]["detail"].startswith("pending")
    assert a["recorded_usd"] == pytest.approx(0.04 + 1.2 + 0.32)                    # proposals are not spent money


def test_standing_reads_the_agreement_proposals_and_unattended_state(proj):
    s = G.standing(proj)
    assert s["agreement"]["signed"] is False and s["unattended"]["on"] is False
    assert s["proposals_waiting"] == 1 and s["last_agent"] == "chat" and s["last_agent_call"] == 200


def test_it_only_reads(proj):
    before = {p: os.path.getmtime(os.path.join(proj, p)) for p in ("jobs.json", "upscales.json", "agent/log.jsonl", "agent/proposals.json")}
    G.standing(proj), G.activity(proj), G.registry()
    assert {p: os.path.getmtime(os.path.join(proj, p)) for p in before} == before
    assert not os.path.exists(os.path.join(proj, "autonomy.json")) and not os.path.exists(os.path.join(proj, "ledger.json"))


def test_an_empty_project_is_answered_not_an_error(tmp_path):
    d = tmp_path / "e"
    d.mkdir()
    assert G.activity(str(d))["rows"] == [] and G.standing(str(d))["proposals_waiting"] == 0


def test_the_command_line_speaks_the_engine_event_format(proj, capsys):
    assert G.main(["activity", proj, "--data", '{"limit": 2}']) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["event"] == "result" and len(out["data"]["rows"]) == 2
    assert G.main(["registry", proj]) == 0
