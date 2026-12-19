"""The agent's budget tools and the generation history: read-only, honest, and an agent can only PROPOSE terms (only the filmmaker signs)."""
import json
import os

import pytest

from pulseframe_analysis import agentapi, ledger, modelhistory


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "aspect_ratio": "16:9"}, open(d / "project.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    return str(d)


def _jobs(d, *jobs):
    json.dump({"jobs": list(jobs)}, open(os.path.join(d, "jobs.json"), "w"))


def _job(i, shot="S01-01", model="m/a", created=1000, state="ready", **k):
    return {"id": i, "shot_id": shot, "plan": "production", "provider": "kie", "model": model, "kind": "video", "state": state, "created": created, "updated": created, **k}


# ---------------------------------------------------------------- the agent's budget tools

def test_the_budget_tools_are_registered_and_the_proposal_is_a_write_that_always_proposes():
    for n in ("get_production_agreement", "get_budget_room", "get_production_status", "propose_agreement_terms"):
        assert n in agentapi.TOOLS, n
    assert agentapi.TOOLS["propose_agreement_terms"]["tier"] == "write"
    assert "propose_agreement_terms" in agentapi.ALWAYS_PROPOSE
    assert agentapi.TOOLS["get_budget_room"]["tier"] == "read" and agentapi.TOOLS["get_production_agreement"]["tier"] == "read"


def test_reading_the_agreement_and_the_room_is_free_and_changes_no_project_file(proj):
    before = {f: open(os.path.join(proj, f), "rb").read() for f in os.listdir(proj)}
    a = agentapi.call(proj, "get_production_agreement", {})
    r = agentapi.call(proj, "get_budget_room", {})
    assert a["binding"] is False and r["binding"] is False
    assert set(r) >= {"charged_usd", "committed_usd", "held_usd", "room_usd", "uncertain", "open_reservations"}
    assert all(open(os.path.join(proj, f), "rb").read() == v for f, v in before.items())          # (the agent's own activity log is the one new thing, by design)


def test_an_agent_can_draft_terms_but_cannot_make_them_binding(proj):
    out = agentapi.call(proj, "propose_agreement_terms", {"cap_usd": 20, "batch_max_usd": 5, "providers": ["kie"], "kinds": ["image"], "reason": "keyframes only"})
    assert out is not None
    assert ledger.status(proj)["binding"] is False
    with pytest.raises(Exception):
        agentapi.call(proj, "propose_agreement_terms", {"cap_usd": 5000})                 # beyond the tool's own limit
    with pytest.raises(Exception):
        agentapi.call(proj, "propose_agreement_terms", {"providers": ["somewhere-else"]})        # only the known services
    with pytest.raises(Exception):
        agentapi.call(proj, "propose_agreement_terms", {"sign": True})                  # there is no way to sign through this tool
    assert ledger.status(proj)["binding"] is False


# ---------------------------------------------------------------- the generation history

def test_the_history_lists_newest_first_and_flags_a_change_of_model_for_the_same_shot(proj):
    _jobs(proj, _job("a", model="m/a", created=1000), _job("b", model="m/b", created=5000), _job("c", shot="S01-02", model="m/a", created=6000))
    h = modelhistory.history(proj)
    assert [r["id"] for r in h["rows"]] == ["c", "b", "a"]
    assert h["total"] == 3 and h["changes"] == 1
    assert next(r for r in h["rows"] if r["id"] == "b")["changed_model"] is True
    assert next(r for r in h["rows"] if r["id"] == "c")["changed_model"] is False


def test_two_finished_jobs_for_the_same_shot_and_model_a_moment_apart_are_a_possible_double_charge(proj):
    _jobs(proj, _job("a", created=1000, cost=0.5), _job("b", created=1030, cost=0.5), _job("c", created=90000, cost=0.5))
    d = modelhistory.history(proj)["duplicates"]
    assert len(d) == 1 and d[0]["jobs"] == ["a", "b"] and d[0]["cost"] == pytest.approx(1.0)


def test_a_failed_job_is_not_a_double_charge_and_filters_narrow_the_list(proj):
    _jobs(proj, _job("a", created=1000, state="failed"), _job("b", created=1010), _job("c", shot="S01-02", created=1020, kind="image"))
    h = modelhistory.history(proj)
    assert h["duplicates"] == []
    assert [r["id"] for r in modelhistory.history(proj, shot="S01-02")["rows"]] == ["c"]
    assert [r["id"] for r in modelhistory.history(proj, kind="image")["rows"]] == ["c"]
    assert modelhistory.history(proj, limit=1)["total"] == 3 and len(modelhistory.history(proj, limit=1)["rows"]) == 1


def test_the_history_never_changes_the_jobs_file_and_survives_a_missing_or_damaged_one(proj):
    _jobs(proj, _job("a"))
    raw = open(os.path.join(proj, "jobs.json"), "rb").read()
    modelhistory.history(proj)
    assert open(os.path.join(proj, "jobs.json"), "rb").read() == raw
    open(os.path.join(proj, "jobs.json"), "w").write("{not json")
    assert modelhistory.history(proj)["rows"] == []
    os.remove(os.path.join(proj, "jobs.json"))
    assert modelhistory.history(proj)["total"] == 0
