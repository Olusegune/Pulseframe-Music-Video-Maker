"""S-01: the batch a billable engine command will queue, which the shell binds its one-use spend token to. Nothing here queues or sends anything."""
import json
import os
import re

import pytest

from pulseframe_analysis import budget as BU, handfix as HF, keyframeset as KS, overnight as ON, spendplan as SP, supervisor as SU


def test_free_work_has_no_batch_and_paid_work_lists_every_picture():
    assert SP._batch([]) == {"provider": "comfyui", "kind": "video", "shots": [], "free": True}
    assert SP._batch([("comfyui", "video", "S1")])["free"] is True
    b = SP._batch([("kie", "image", "S2"), ("fal", "video", "S1"), ("comfyui", "video", "S9")])
    assert b == {"provider": "fal+kie", "kind": "image+video", "shots": ["S1", "S2"], "free": False}, "local shots are not charged and not listed"
    assert SP._batch([("kie", "image", "S1")] * 3)["shots"] == ["S1", "S1", "S1"], "three versions are three entries, so a token for one cannot pay for three"


def test_retry_names_the_job_shot_and_kind_not_what_the_screen_claims(tmp_path):
    d = str(tmp_path)
    json.dump({"jobs": [{"id": "j1", "shot_id": "S01-01", "kind": "image", "provider": "kie", "model": "m", "state": "failed"}]}, open(os.path.join(d, "jobs.json"), "w"))
    assert SP.plan(d, "retry_cheaper", "retry", {"job": "j1", "provider": "fal", "model": "x", "shot": "S09-09"}) == {"provider": "fal", "kind": "image", "shots": ["S01-01"], "free": False}
    assert SP.plan(d, "retry_cheaper", "retry", {"job": "j1", "provider": "comfyui", "model": "x"})["free"] is True
    assert SP.plan(d, "retry_cheaper", "options", {"job": "j1"})["free"] is True
    with pytest.raises(SystemExit):
        SP.plan(d, "retry_cheaper", "retry", {"job": "gone", "provider": "fal"})


def test_rerender_counts_its_versions_and_plan_is_free(monkeypatch):
    monkeypatch.setattr(HF, "_model", lambda d, shot, p=None, m=None: {"provider": "kie", "model": "m"})
    assert SP.plan("d", "rerender", "queue", {"shot": "S1", "variants": 2})["shots"] == ["S1", "S1"]
    assert SP.plan("d", "rerender", "queue", {"shot": "S1", "variants": 9})["shots"] == ["S1"] * HF.MAX_VARIANTS
    assert SP.plan("d", "rerender", "plan", {"shot": "S1"})["free"] is True


def test_hand_fix_counts_its_versions(monkeypatch):
    monkeypatch.setattr(HF, "_model", lambda d, shot, p=None, m=None: {"provider": "kie", "model": "kie/img"})
    assert SP.plan("d", "hand_fix", "queue", {"shot": "S1", "variants": 2})["shots"] == ["S1", "S1"]
    assert SP.plan("d", "hand_fix", "queue", {"shot": "S1", "variants": 9})["shots"] == ["S1"] * HF.MAX_VARIANTS
    assert SP.plan("d", "hand_fix", "queue", {"shot": "S1"})["shots"] == ["S1"]
    assert SP.plan("d", "hand_fix", "plan", {"shot": "S1"})["free"] is True and SP.plan("d", "hand_fix", "locate", {"shot": "S1"})["free"] is True


def test_keyframe_remakes_use_the_models_that_made_them(monkeypatch):
    monkeypatch.setattr(KS, "remake_items", lambda d, shots=None: [{"shot": "S2", "provider": "fal"}, {"shot": "S1", "provider": "kie"}, {"shot": "S3", "provider": "comfyui"}])
    assert SP.plan("d", "keyframe_set", "remake_run", {}) == {"provider": "fal+kie", "kind": "image", "shots": ["S1", "S2"], "free": False}
    monkeypatch.setattr(KS, "remodel_plan", lambda d, p=None, m=None: {"target": {"provider": "kie"}, "shots": ["S1", "S2", "S3"]})
    assert SP.plan("d", "keyframe_set", "remodel_run", {})["shots"] == ["S1", "S2", "S3"]
    assert SP.plan("d", "keyframe_set", "remodel_run", {"shots": ["S2"]})["shots"] == ["S2"]
    for a in ("check_plan", "check_run", "remake_plan", "remodel_plan", "swap_status", "swap_apply"):
        assert SP.plan("d", "keyframe_set", a, {})["free"] is True, a


def test_supervisor_plans_fix_and_regenerate_only(monkeypatch):
    items = [{"id": "a", "shot": "S1", "kind": "video"}, {"id": "b", "shot": "S2", "kind": "lipsync"}, {"id": "c", "shot": "S3", "kind": "weird"}]
    monkeypatch.setattr(SU, "collect", lambda d: items)
    assert SP.plan("d", "supervisor", "decide", {"item": "a", "action": "fix", "provider": "fal"}) == {"provider": "fal", "kind": "video", "shots": ["S1"], "free": False}
    assert SP.plan("d", "supervisor", "decide", {"item": "b", "action": "regenerate", "provider": "fal"})["kind"] == "lipsync"
    many = SP.plan("d", "supervisor", "decide_many", {"items": ["a", "c", "missing"], "action": "regenerate", "provider": "kie"})
    assert many["shots"] == ["S1", "S3"] and many["kind"] == "video"
    for act in ("accept", "recheck", "reopen", "title", None):
        assert SP.plan("d", "supervisor", "decide", {"item": "a", "action": act, "provider": "fal"})["free"] is True, act
    assert SP.plan("d", "supervisor", "list", {})["free"] is True
    with pytest.raises(SystemExit):
        SP.plan("d", "supervisor", "decide", {"item": "a", "action": "fix"})


def test_compose_overnight_and_reroute(monkeypatch):
    assert SP.plan("d", "compose", "queue_motion", {"shot": "S1", "provider": "kie", "model": "m"}) == {"provider": "kie", "kind": "video", "shots": ["S1"], "free": False}
    assert SP.plan("d", "compose", "queue_motion", {"shot": "S1", "provider": "comfyui", "model": "m"})["free"] is True
    assert SP.plan("d", "compose", "state", {"shot": "S1", "provider": "kie"})["free"] is True
    monkeypatch.setattr(ON, "start_plan", lambda d: (None, None, {"provider": "kie"}, ["S1", "S2"]))
    assert SP.plan("d", "overnight", "start", {}) == {"provider": "kie", "kind": "image", "shots": ["S1", "S2"], "free": False}
    monkeypatch.setattr(ON, "start_plan", lambda d: (None, None, {"provider": "comfyui", "free": True}, ["S1"]))
    assert SP.plan("d", "overnight", "start", {})["free"] is True
    assert SP.plan("d", "overnight", "status", {})["free"] is True
    monkeypatch.setattr(BU, "reroute_plan", lambda d, p, to=None: [({"shot_id": "S1", "kind": "video"}, {"provider": "kie"}), ({"shot_id": "S2"}, {"provider": "comfyui"})])
    assert SP.plan("d", "budget", "reroute", {"provider": "fal"}) == {"provider": "kie", "kind": "video", "shots": ["S1"], "free": False}
    assert SP.plan("d", "budget", "status", {})["free"] is True
    with pytest.raises(SystemExit):
        SP.plan("d", "nope", "x", {})


def test_the_cli_prints_the_plan(tmp_path, capsys):
    assert SP.main(["compose", "queue_motion", str(tmp_path), "--data", json.dumps({"shot": "S1", "provider": "fal"})]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["event"] == "result" and out["data"]["shots"] == ["S1"]
    assert SP.main(["nope", "x", str(tmp_path)]) == 1


# Every module that queues renders, and who answers for it. A new file that calls enqueue must be added here on purpose, with a spendplan entry or a reason.
ENQUEUE_CALLERS = {
    "agentapi.py": "agent apply: the shell redeems a token against the request's own shots (lib.rs agent)",
    "autonomy.py": "run by itself (4c): no price sheet by design; the filmmaker's typed authorization, pictures only, limits and expiry are the consent (lib.rs autonomy checks the phrase and keys)",
    "budget.py": "reroute: spendplan budget",
    "compose.py": "queue_motion: spendplan compose",
    "handfix.py": "queue: spendplan hand_fix",
    "rerender.py": "queue: spendplan rerender",
    "keyframeset.py": "remake_run / remodel_run: spendplan keyframe_set",
    "overnight.py": "start: spendplan overnight; advance() only queues free ComfyUI videos",
    "render.py": "queue_render: the shell redeems a token (lib.rs queue_render)",
    "retrycheap.py": "retry: spendplan retry_cheaper; after_failure is the project's own opt-in setting, runs in the renderer",
    "stills.py": "after_still re-makes a failed keyframe once, inside a render the person already confirmed (R3 in docs/architecture/11-risks-and-debt.md)",
    "supervisor.py": "decide / decide_many: spendplan supervisor",
}


def test_no_new_module_queues_renders_without_being_listed():
    here = os.path.join(os.path.dirname(__file__), "..", "pulseframe_analysis")
    found = set()
    for f in sorted(os.listdir(here)):
        if f.endswith(".py") and f != "spendplan.py":
            src = open(os.path.join(here, f), encoding="utf-8").read()
            if re.search(r"(?<![\w])(render\.)?enqueue\(", re.sub(r"^\s*def enqueue\(.*$", "", src, flags=re.M)):
                found.add(f)
    assert found - set(ENQUEUE_CALLERS) == set(), "a module queues renders without an S-01 decision: add it to spendplan (and the shell) or give the reason in ENQUEUE_CALLERS"
