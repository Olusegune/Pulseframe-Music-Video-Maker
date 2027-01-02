"""The golden path for an agent: the same steps as the line above the player, one next thing, who does it, and nothing changed by asking."""
import json

import pytest

from pulseframe_analysis import agentapi

PLAN = {"scenes": [{"number": 1, "shots": [{"id": "S01-01", "start": 0, "end": 4}, {"id": "S01-02", "start": 4, "end": 8}]}], "characters": []}


@pytest.fixture
def d(tmp_path):
    (tmp_path / "project.json").write_text("{}", encoding="utf-8")
    return tmp_path


def put(d, name, data):
    (d / name).write_text(json.dumps(data), encoding="utf-8")


def job(d, i, shot, kind):
    (d / f"{i}.png").write_bytes(b"x")
    return {"id": i, "shot_id": shot, "plan": "production", "kind": kind, "state": "ready", "output": f"{i}.png", "model": "m", "provider": "kie", "created": 1}


def ask(d):
    return agentapi.call(str(d), "whats_next", {})


def test_it_walks_from_the_song_to_the_export(d):
    assert (ask(d)["next"]["step"], ask(d)["next"]["who"]) == ("song", "filmmaker")
    put(d, "songmap.json", {"duration": 8})
    assert ask(d)["next"]["step"] == "plan"
    put(d, "production.json", PLAN)
    r = ask(d)["next"]
    assert r["step"] == "keyframes" and r["shots"] == ["S01-01", "S01-02"] and "price is shown first" in r["what"]
    jobs = [job(d, "k1", "S01-01", "image"), job(d, "k2", "S01-02", "image")]
    put(d, "jobs.json", {"jobs": jobs})
    assert ask(d)["next"]["what"].startswith("Choose a keyframe for 2 shots")
    put(d, "keyframes.json", {"production": {"S01-01": "project:k1.png", "S01-02": "project:k2.png"}})
    r = ask(d)["next"]
    assert (r["step"], r["who"]) == ("video", "agent") and "ONE shot first" in r["what"]
    put(d, "jobs.json", {"jobs": [*jobs, job(d, "v1", "S01-01", "video")]})
    assert "ONE shot" not in ask(d)["next"]["what"]
    put(d, "jobs.json", {"jobs": [*jobs, job(d, "v1", "S01-01", "video"), job(d, "v2", "S01-02", "video")]})
    r = ask(d)
    assert r["next"]["step"] == "export" and [s["done"] for s in r["steps"] if s["step"] == "video"] == [2]


def test_every_tool_it_names_exists_and_nothing_here_spends(d):
    from pulseframe_analysis import agent_path
    steps = lambda kf, v: [{"step": n, "done": a, "of": b, "costs_money": False} for n, a, b in (("song", 1, 1), ("plan", 1, 1), ("references", 0, 0), ("keyframes", kf, 1), ("video", v, 1), ("export", 0, 1))]      # noqa: E731
    named = {t for kf, v in ((1, 0), (1, 1)) for t in agent_path._next(steps(kf, v), {}).get("tools", [])}
    assert named and named <= set(agentapi.TOOLS)


def test_it_says_what_is_waiting_and_is_the_first_thing_an_agent_is_told(d):
    put(d, "songmap.json", {"duration": 8})
    put(d, "production.json", PLAN)
    agentapi.call(str(d), "render_shots", {"shots": ["S01-01"], "provider": "kie", "reason": "A test."})
    assert len(ask(d)["waiting_for_the_filmmaker"]) == 1
    hello = agentapi.handle(str(d), {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}, "propose", "agent")
    assert "whats_next" in hello["result"]["instructions"]


def test_it_counts_the_people_with_a_picture_and_writes_nothing(d):
    put(d, "project.json", {"library": {"items": [{"id": "a", "kind": "character", "files": ["a.png"]}, {"id": "b", "kind": "character", "files": []}, {"id": "c", "kind": "character", "sheet": True, "files": ["c.png"]}, {"id": "s", "kind": "set", "files": []}]}})
    before = (d / "project.json").read_bytes()
    assert next(s for s in ask(d)["steps"] if s["step"] == "references") == {"step": "references", "done": 1, "of": 2, "costs_money": False}
    assert (d / "project.json").read_bytes() == before
