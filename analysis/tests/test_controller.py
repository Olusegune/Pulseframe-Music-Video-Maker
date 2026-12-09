"""PR 4b: the supervised production controller. Disposable project, fake jobs, no provider, no key, nothing queued or spent."""
import json
import os
import threading

import pytest

from pulseframe_analysis import controller, coverage, ledger, timeline
from tests.test_timeline import _clip, _job, proj  # noqa: F401

pytestmark = pytest.mark.integration


def _setup(proj, n=3, cap=20.0, batch=3.0, retry=1, margin=1.0):
    ids = []
    for i in range(n):
        sid = timeline.add_source(proj, f"S{i}", f"shot {i}", 2.0)["source"]
        timeline.place(proj, sid, 0.5 + i * 2.5, 2.0)
        ids.append(sid)
    coverage.add(proj, start=0, end=8, purpose="broll")
    ledger.set_terms(proj, "filmmaker", cap_usd=cap, batch_max_usd=batch, retry_limit=retry, margin=margin, providers=["fal"], kinds=["video"])
    ledger.sign(proj)
    return ids


def _jobs(proj):
    return open(os.path.join(proj, "jobs.json")).read()


def _fail(proj, jid, shot):
    _job(proj, shot, jid, state="failed", provider_job_id="pj-" + jid, estimate_usd=1.0, output="x")


def test_planning_needs_a_signed_agreement_and_something_to_make(proj):
    with pytest.raises(SystemExit, match="no signed production agreement"):
        controller.plan(proj)
    ledger.set_terms(proj, cap_usd=10, batch_max_usd=3, providers=["fal"], kinds=["video"])
    ledger.sign(proj)
    with pytest.raises(SystemExit, match="nothing to make"):
        controller.plan(proj)


def test_a_plan_lists_the_shots_without_takes_and_reserves_nothing(proj):
    ids = _setup(proj)
    before = _jobs(proj)
    p = controller.plan(proj)
    assert p["steps"] == 3 and [s["shot"] for s in controller.status(proj)["steps"]] == ids
    assert ledger.status(proj)["held_usd"] == 0 and _jobs(proj) == before
    with pytest.raises(SystemExit, match="already going"):
        controller.plan(proj)


def test_one_batch_waits_at_a_time_reserved_but_never_queued(proj):
    _setup(proj)
    before = _jobs(proj)
    controller.plan(proj)
    b = controller.propose(proj)["batch"]
    assert b["usd"] == pytest.approx(3.0) and len(b["shots"]) == 3 and b["first"] is True
    assert ledger.status(proj)["held_usd"] == pytest.approx(3.0) and _jobs(proj) == before
    with pytest.raises(SystemExit, match="already waiting"):
        controller.propose(proj)


def test_threads_proposing_at_once_make_exactly_one_batch(proj):
    _setup(proj)
    controller.plan(proj)
    won = []

    def go():
        try:
            controller.propose(proj)
            won.append(1)
        except SystemExit:
            pass
    ts = [threading.Thread(target=go) for _ in range(10)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert len(won) == 1 and ledger.status(proj)["held_usd"] == pytest.approx(3.0)


def test_declining_releases_the_money_and_recording_a_queue_hands_it_to_the_jobs(proj):
    ids = _setup(proj, batch=2.0)
    base = ledger.status(proj)["committed_usd"]          # the project's earlier work already counts
    controller.plan(proj)
    b = controller.propose(proj)["batch"]
    assert len(b["shots"]) == 2
    controller.decline(proj, b["n"], "not now")
    assert ledger.status(proj)["held_usd"] == 0
    b2 = controller.propose(proj)["batch"]
    jobs = {s: f"job-{s}" for s in b2["shots"]}
    for s, j in jobs.items():
        _job(proj, s, j, state="queued", estimate_usd=1.0)
    with pytest.raises(SystemExit, match="one job for each shot"):
        controller.record_queued(proj, b2["n"], {"nope": "x"})
    controller.record_queued(proj, b2["n"], jobs)
    s = ledger.status(proj)
    assert s["held_usd"] == 0 and s["committed_usd"] == pytest.approx(base + 2.0)
    with pytest.raises(SystemExit, match="cannot be recorded again"):
        controller.record_queued(proj, b2["n"], jobs)


def test_a_crash_after_reserving_does_not_hold_the_money_twice_on_restart(proj):
    ids = _setup(proj)
    controller.plan(proj)
    run = controller.load(proj)["run"]
    ledger.reserve(proj, "run", [{"shot": s, "kind": "video", "provider": "fal", "est_usd": 1.0} for s in ids], f"{run}:batch1:try0", plan_revision=coverage.load(proj)["revision"])
    controller.propose(proj)                                         # the run file never heard of that reservation: the same key finds it
    assert ledger.status(proj)["held_usd"] == pytest.approx(3.0) and len(ledger._book(proj)["reservations"]) == 1


def test_a_failed_job_is_proposed_again_until_the_retry_limit_then_a_person_decides(proj):
    ids = _setup(proj, n=1, retry=1)
    controller.plan(proj)
    for attempt in (1, 2):
        b = controller.propose(proj)["batch"]
        jid = f"j{attempt}"
        controller.record_queued(proj, b["n"], {ids[0]: jid})
        _fail(proj, jid, ids[0])
        st = controller.observe(proj)
    assert st["steps"][0]["state"] == "escalated" and st["needs_a_person"] == [f"{ids[0]}: retry limit reached"]
    with pytest.raises(SystemExit, match="need a person"):
        controller.propose(proj)
    assert ledger.status(proj)["held_usd"] == 0


def test_a_take_made_by_hand_meanwhile_is_not_paid_for_again(proj):
    ids = _setup(proj, n=2)
    controller.plan(proj)
    _clip(os.path.join(proj, "generations", "hand.mp4"), "white", 3)
    _job(proj, ids[0], "hand", shot_id=ids[0], output="generations/hand.mp4")
    st = controller.observe(proj)
    assert [s["state"] for s in st["steps"]] == ["done", "planned"]
    assert controller.propose(proj)["batch"]["shots"] == [ids[1]]


def test_editing_the_coverage_plan_or_the_agreement_makes_the_run_stale(proj):
    _setup(proj)
    controller.plan(proj)
    coverage.add(proj, start=6, end=7, purpose="graphics")
    assert controller.status(proj)["stale"] and "coverage plan was edited" in controller.status(proj)["stale"][0]
    with pytest.raises(SystemExit, match="Plan again"):
        controller.propose(proj)
    controller.stop(proj)
    controller.plan(proj)
    ledger.set_terms(proj, cap_usd=50)
    with pytest.raises(SystemExit, match="Plan again"):
        controller.propose(proj)


def test_pause_stops_new_proposals_and_stop_releases_a_waiting_batch(proj):
    _setup(proj)
    controller.plan(proj)
    assert "carries on and is still charged" in controller.pause(proj)["message"]
    with pytest.raises(SystemExit, match="is paused"):
        controller.propose(proj)
    controller.resume(proj)
    controller.propose(proj)
    assert ledger.status(proj)["held_usd"] == pytest.approx(3.0)
    controller.stop(proj)
    assert ledger.status(proj)["held_usd"] == 0 and controller.status(proj)["status"] == "stopped"
    with pytest.raises(SystemExit, match="already stopped"):
        controller.stop(proj)


def test_an_uncertain_reservation_stops_its_steps_for_a_person(proj, monkeypatch):
    _setup(proj)
    controller.plan(proj)
    controller.propose(proj)
    monkeypatch.setattr(ledger, "STALE_S", -1)
    st = controller.observe(proj)
    assert {s["state"] for s in st["steps"]} == {"uncertain"} and len(st["needs_a_person"]) == 3 and ledger.status(proj)["held_usd"] == pytest.approx(3.0)
    with pytest.raises(SystemExit):
        controller.propose(proj)


def test_a_batch_that_one_step_alone_cannot_fit_says_so(proj):
    _setup(proj, batch=0.5)
    ledger.set_terms(proj, batch_max_usd=0.5)
    ledger.sign(proj)
    controller.plan(proj)
    with pytest.raises(SystemExit, match="alone costs more than one batch"):
        controller.propose(proj)


def test_a_damaged_run_file_is_refused_and_left_alone(proj):
    _setup(proj)
    open(os.path.join(proj, "production_run.json"), "w").write("{nope")
    with pytest.raises(SystemExit):
        controller.plan(proj)
    assert open(os.path.join(proj, "production_run.json")).read() == "{nope"


def test_the_controller_never_calls_the_renderer_or_a_provider():
    src = open(controller.__file__, encoding="utf-8").read().split('"""', 2)[2]
    code = "\n".join(l for l in src.splitlines() if not l.strip().startswith("#"))
    for word in ("import render", "from . import render", "requests", "subprocess", "enqueue", "queueRender"):
        assert word not in code, word


def test_a_batch_queued_from_the_price_sheet_is_recognised_without_any_screen_telling_the_run(proj):
    ids = _setup(proj, batch=3.0)
    base = ledger.status(proj)["committed_usd"]
    controller.plan(proj)
    b = controller.propose(proj)["batch"]
    for s in b["shots"][:2]:
        _job(proj, s, f"q-{s}", shot_id=s, state="queued", estimate_usd=1.0)
    st = controller.observe(proj)
    assert st["waiting_batch"]["n"] == b["n"] and st["steps"][0]["state"] == "awaiting_approval"        # only two of three: still waiting, hold kept
    assert ledger.status(proj)["held_usd"] == pytest.approx(3.0)
    _job(proj, b["shots"][2], f"q-{b['shots'][2]}", shot_id=b["shots"][2], state="queued", estimate_usd=1.0)
    st = controller.observe(proj)
    assert st["waiting_batch"] is None and {s["state"] for s in st["steps"]} == {"queued"}
    s = ledger.status(proj)
    assert s["held_usd"] == 0 and s["committed_usd"] == pytest.approx(base + 3.0)
    assert controller.observe(proj)["counts"] == {"queued": 3}                                      # idempotent


def test_a_job_on_another_service_or_from_before_the_batch_is_not_taken_for_it(proj):
    ids = _setup(proj, n=1)
    controller.plan(proj)
    b = controller.propose(proj)["batch"]
    _job(proj, ids[0], "other", shot_id=ids[0], state="queued", provider="kie", estimate_usd=1.0)
    _job(proj, ids[0], "old", shot_id=ids[0], state="queued", created=1.0, estimate_usd=1.0)
    assert controller.observe(proj)["waiting_batch"]["n"] == b["n"]


def test_new_work_goes_to_the_pinned_service_else_kie_never_just_the_first(proj):
    _setup(proj)
    ledger.set_terms(proj, "filmmaker", providers=["fal", "kie"])           # fal sorts first
    ledger.sign(proj)
    controller.plan(proj)
    assert {s["provider"] for s in controller.status(proj)["steps"]} == {"kie"}
    controller.stop(proj)
    p = json.load(open(os.path.join(proj, "project.json")))
    p["routing"] = {"pins": {"video": {"provider": "fal", "model": "x"}}}
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    controller.plan(proj)
    assert {s["provider"] for s in controller.status(proj)["steps"]} == {"fal"}      # an explicit pin is respected
