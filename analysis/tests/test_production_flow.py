"""Integration across the whole production stack: an agent plans, the timeline places, the agreement and ledger guard the money, the run proposes, jobs arrive, the film is exported and the Guardian checks it.
And hostile or absurd input to every new entry point. Fake providers only: nothing is sent, nothing is spent."""
import json
import math
import os
import time

import pytest

from pulseframe_analysis import agentapi, controller, coverage, export, guardian, ledger, timeline
from tests.test_timeline import _clip, _job, proj  # noqa: F401

pytestmark = pytest.mark.integration


def test_a_whole_supervised_production_from_plan_to_film(proj):
    # 1. the agent plans B-roll (proposals applied by the filmmaker, as in the app)
    for tool, args in (("create_broll_source", {"name": "Rain", "description": "Rain on a window at night", "seconds": 2}),
                       ("create_broll_source", {"name": "Moth", "description": "A moth at a streetlight", "seconds": 2})):
        agentapi.apply_proposal(proj, agentapi.call(proj, tool, args)["proposal"])
    srcs = [s["id"] for s in timeline.source_shots(proj)]
    for i, s in enumerate(srcs):
        agentapi.call(proj, "place_clip", {"source": s, "at": 1.0 + i * 3, "seconds": 2}, mode="apply")
    agentapi.call(proj, "edit_coverage_interval", {"action": "add", "start": 0, "end": 8, "purpose": "broll", "brief": "cutaways"}, mode="apply")
    assert {f["code"] for f in guardian.check(proj)["findings"]} >= {"broll_no_take"}          # the Guardian already says the film would show slates
    # 2. the agent can draft the agreement but not sign it; the filmmaker signs
    r = agentapi.call(proj, "propose_agreement_terms", {"cap_usd": 30, "batch_max_usd": 4, "providers": ["fal"], "kinds": ["video"], "retry_limit": 1})
    agentapi.apply_proposal(proj, r["proposal"])
    with pytest.raises(SystemExit):
        controller.plan(proj)                                                                  # still a draft
    ledger.sign(proj)
    # 3. the run proposes a batch and holds its money; nothing is queued
    jobs0 = open(os.path.join(proj, "jobs.json")).read()
    controller.plan(proj)
    b = controller.propose(proj)["batch"]
    assert sorted(b["shots"]) == sorted(srcs) and open(os.path.join(proj, "jobs.json")).read() == jobs0
    assert agentapi.call(proj, "get_production_status", {})["waiting_batch"]["n"] == b["n"]
    # 4. the filmmaker queues it through the price sheet (here: fake jobs), the run notices, then the takes arrive
    for s in srcs:
        _clip(os.path.join(proj, "generations", f"{s}.mp4"), "white", 3)
        _job(proj, s, f"j-{s}", shot_id=s, state="queued", estimate_usd=1.0, output=f"generations/{s}.mp4")
    assert controller.observe(proj)["counts"] == {"queued": 2}
    jobs = json.load(open(os.path.join(proj, "jobs.json")))
    for j in jobs["jobs"]:
        if j["id"].startswith("j-B"):
            j["state"] = "ready"
    json.dump(jobs, open(os.path.join(proj, "jobs.json"), "w"))
    st = controller.observe(proj)
    assert st["status"] == "done" and st["counts"] == {"done": 2} and st["money"]["held_usd"] == 0
    # 5. the film has the B-roll, and the Guardian is satisfied
    assert "broll_no_take" not in {f["code"] for f in guardian.check(proj)["findings"]}
    out = export.build(proj, "youtube", size=(320, 180), force=True, name="flow")["path"]
    assert os.path.exists(out)


HOSTILE_IDS = ["../x", "..\\x", "B01-01/../../etc", "B01-01\x00", "", " ", "x" * 500, "C0001; rm -rf", "con", "B99-99"]


@pytest.mark.security
@pytest.mark.parametrize("bad", HOSTILE_IDS)
def test_hostile_ids_are_refused_by_every_timeline_entry_point_and_write_nothing(proj, bad):
    src = timeline.add_source(proj, "ok", "ok shot", 2)["source"]
    timeline.place(proj, src, 1.0, 1.0)
    before = {n: open(os.path.join(proj, n), "rb").read() for n in ("timeline.json", "broll.json")}
    for action, data in (("place", {"source": bad, "at": 1}), ("move", {"clip": bad, "at": 1}), ("trim", {"clip": bad, "head": 0.1}), ("split", {"clip": bad, "at": 2}), ("remove", {"clip": bad}),
                         ("set_clip", {"clip": bad, "opacity": .5}), ("set_track", {"track": bad, "visible": False}), ("duplicate", {"clip": bad, "at": 3}), ("copy", {"clip": bad, "at": 3}),
                         ("remove_track", {"track": bad}), ("lock", {"clip": bad, "value": True})):
        with pytest.raises((SystemExit, ValueError, TypeError)):
            timeline.run(proj, action, data)
    assert {n: open(os.path.join(proj, n), "rb").read() for n in before} == before
    assert not any(os.path.exists(os.path.join(proj, x)) for x in ("x", "etc"))


@pytest.mark.parametrize("v", [float("nan"), float("inf"), -1, 1e18, "abc", None, True, [], {}])
def test_absurd_numbers_are_refused_not_stored(proj, v):
    src = timeline.add_source(proj, "ok", "ok shot", 2)["source"]
    for call in (lambda: timeline.place(proj, src, v, 1.0), lambda: timeline.place(proj, src, 1.0, v)):
        try:
            call()
        except (SystemExit, ValueError, TypeError, OverflowError):
            continue
        else:                                                        # accepted: it must be a sane, in-song clip (True is 1.0 s, which is fine)
            for c in timeline.state(proj)["clips"]:
                assert 0 <= c["at_s"] and c["at_s"] + c["seconds"] <= 8.0 and math.isfinite(c["at_s"])
            timeline.remove(proj, timeline.state(proj)["clips"][0]["id"])
    c = timeline.load(proj)
    assert all(isinstance(x["at"], int) and 0 <= x["at"] for x in c["clips"])


def test_the_ledger_refuses_absurd_money_and_keys(proj):
    ledger.set_terms(proj, cap_usd=10, batch_max_usd=5, providers=["fal"], kinds=["video"])
    ledger.sign(proj)
    for est in (float("nan"), float("inf"), -5, 0, "x", None, 1e308):
        with pytest.raises(SystemExit):
            ledger.reserve(proj, "r", [{"shot": "S01-01", "kind": "video", "provider": "fal", "est_usd": est}], "key-absurd-1")
    for key in ("", "abc", "x" * 200, None, 7):
        with pytest.raises(SystemExit):
            ledger.reserve(proj, "r", [{"shot": "S01-01", "kind": "video", "provider": "fal", "est_usd": 1.0}], key)
    for terms in ({"cap_usd": float("nan")}, {"cap_usd": -1}, {"cap_usd": 1e9}, {"margin": 0.5}, {"retry_limit": 99}, {"providers": ["evil"]}, {"kinds": "video"}):
        with pytest.raises(SystemExit):
            ledger.set_terms(proj, **terms)


def test_every_new_state_file_is_protected_from_being_written_over_when_damaged(proj):
    from pulseframe_analysis import projectlock
    for n in ("timeline.json", "broll.json", "coverage.json", "agreement.json", "ledger.json", "production_run.json"):
        assert n in projectlock.STATE_FILES, n
    for n, call in (("agreement.json", lambda: ledger.set_terms(proj, cap_usd=5)), ("ledger.json", lambda: ledger.status(proj)), ("coverage.json", lambda: coverage.set_brief(proj, "x")),
                    ("production_run.json", lambda: controller.status(proj))):
        open(os.path.join(proj, n), "w").write("{broken")
        with pytest.raises(SystemExit):
            call()
        assert open(os.path.join(proj, n)).read() == "{broken", n
        os.remove(os.path.join(proj, n))


def test_a_copied_project_does_not_carry_a_waiting_batch_money_into_another_folder_silently(proj, tmp_path):
    """A copy of a project folder keeps its ledger (it is the record of what was promised). The copy has its own lock and jobs, so it cannot spend the original's reservation twice: a key that was
    reserved before is found again (no second hold), and a new key is checked against the copy's own spend."""
    import shutil
    ledger.set_terms(proj, cap_usd=10, batch_max_usd=5, providers=["fal"], kinds=["video"])
    ledger.sign(proj)
    ledger.reserve(proj, "r", [{"shot": "S01-01", "kind": "video", "provider": "fal", "est_usd": 3.0}], "copy-key-001")
    dup = str(tmp_path / "Copy")
    shutil.copytree(proj, dup)
    again = ledger.reserve(dup, "r", [{"shot": "S01-01", "kind": "video", "provider": "fal", "est_usd": 3.0}], "copy-key-001")
    assert again["duplicate"] is True and ledger.status(dup)["held_usd"] == pytest.approx(ledger.status(proj)["held_usd"])
