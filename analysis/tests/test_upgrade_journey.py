"""The 1.126 to 1.135 features working together on one real project folder (real ffmpeg, a ready take on disk, no network, nothing paid).

The promise tested here is the one the whole upgrade rests on: everything a person LOOKS at (model advice, visual-DNA drift, generation history, the budget and the
production agreement, enhancement advice, the editor export's price and check) is free, changes nothing in the project, and sends nothing anywhere. Only the things that
are meant to write (the editor export files) write, and only where they were told to."""
import hashlib
import json
import os
import socket

import pytest

from pulseframe_analysis import agentapi, editor_bridge, enhanceadvice, governance, ledger, modelhistory, videodirector, visualdna

from tests.test_editor_export import project  # noqa: F401  (the fixture: a small film with two shot takes and one missing)

pytestmark = pytest.mark.integration


def _fingerprint(d: str) -> dict:
    out = {}
    for root, _dirs, files in os.walk(d):
        for f in files:
            p = os.path.join(root, f)
            out[os.path.relpath(p, d)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
    return out


@pytest.fixture
def no_network(monkeypatch):
    def refuse(*a, **k):
        raise AssertionError("a free read tried to open a network connection")
    monkeypatch.setattr(socket.socket, "connect", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)


def test_looking_at_everything_is_free_changes_nothing_and_sends_nothing(project, no_network):
    d, film = project
    visualdna.findings(d)                    # the very first look at a project made before the library existed adds its library section once (a migration); after that, looking changes nothing
    before = _fingerprint(d)
    reads = {
        "director": lambda: videodirector.direct(d),
        "dna": lambda: visualdna.findings(d),
        "dna_profile": lambda: visualdna.profile(d),
        "history": lambda: modelhistory.history(d),
        "standing": lambda: governance.standing(d),
        "activity": lambda: governance.activity(d),
        "budget": lambda: ledger.status(d),
        "enhance": lambda: enhanceadvice.advise(d),
        "editor_estimate": lambda: editor_bridge.estimate(d, film),
    }
    results = {}
    for name, fn in reads.items():
        results[name] = fn()
        assert results[name] is not None, name
    assert _fingerprint(d) == before, "a read changed the project folder: " + ", ".join(k for k, v in _fingerprint(d).items() if before.get(k) != v)
    assert json.dumps(results, default=str)                                  # every answer can be shown (is plain data)


def test_the_history_and_the_budget_agree_with_the_takes_on_disk(project):
    d, film = project
    jobs = [j for j in json.load(open(os.path.join(d, "jobs.json")))["jobs"] if j.get("provider")]
    h = modelhistory.history(d)
    assert h["total"] == len(jobs) and {r["id"] for r in h["rows"]} == {j["id"] for j in jobs}
    assert h["duplicates"] == [] and h["changes"] == 0
    s = ledger.status(d)
    assert s["binding"] is False and s["room_usd"] >= 0 and s["uncertain"] == []


def test_the_editor_export_writes_only_what_it_was_asked_to_and_checks_itself(project):
    d, film = project
    before = _fingerprint(d)
    r = editor_bridge.write_otio(d, film)
    after = _fingerprint(d)
    new = sorted(set(after) - set(before))
    assert new, "the export wrote nothing"
    assert all(after[k] == before[k] for k in before), "the export changed a file that was already there"
    assert r["files"] and all(f in {os.path.join(d, k) for k in new} or os.path.isfile(f) for f in r["files"])
    assert all(c["ok"] for c in r["check"])


def test_an_agent_can_read_the_budget_and_only_propose_terms(project):
    d, film = project
    room = agentapi.call(d, "get_budget_room", {})
    assert room["binding"] is False and "room_usd" in room
    prop = agentapi.call(d, "propose_agreement_terms", {"cap_usd": 12, "batch_max_usd": 4, "providers": ["kie"], "reason": "test"})
    assert ledger.status(d)["binding"] is False, "an agent's proposal must never make the terms binding"
    assert prop


def test_a_job_that_does_not_say_which_model_made_it_still_shows_in_the_history(project):
    """Regression (found by the journey test): an early or damaged job with a provider but no model crashed the whole history."""
    d, film = project
    p = os.path.join(d, "jobs.json")
    data = json.load(open(p))
    data["jobs"].append({"id": "old1", "shot_id": "S01-01", "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "created": 1, "updated": 1})
    json.dump(data, open(p, "w"))
    h = modelhistory.history(d)
    assert "old1" in {r["id"] for r in h["rows"]}
