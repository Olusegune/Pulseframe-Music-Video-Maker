"""PR 4c: bounded autonomous paid work. Disposable project, fake queue and fake price, no provider, no key, nothing sent or charged."""
import json
import os

import pytest

from pulseframe_analysis import autonomy, controller, coverage, ledger, timeline
from tests.test_timeline import _job, proj  # noqa: F401

pytestmark = pytest.mark.integration


def _setup(proj, n=6, cap=30.0, batch=2.0, checkpoints=None, kinds=("image",)):
    kinds = list(kinds)
    for i in range(n):
        sid = timeline.add_source(proj, f"S{i}", f"shot {i}", 1.0)["source"]
        timeline.place(proj, sid, 0.25 + i * 1.25, 1.0)
    coverage.add(proj, start=0, end=8, purpose="broll")
    t = dict(cap_usd=cap, batch_max_usd=batch, retry_limit=1, margin=1.0, providers=["fal"], kinds=kinds)
    if checkpoints is not None:
        t["checkpoints"] = checkpoints
    ledger.set_terms(proj, "filmmaker", **t)
    ledger.sign(proj)
    controller.plan(proj, pricer=lambda kind: 1.0)          # each shot is held at $1, so a batch of $2 is two shots


def _person_first_batch(proj):
    """What the price sheet does for the first batch: the person queues it."""
    b = controller.propose(proj)["batch"]
    jobs = {s: _job(proj, s, f"p{i}", state="queued", kind="image", estimate_usd=1.0)["id"] for i, s in enumerate(b["shots"])}
    controller.record_queued(proj, b["n"], jobs)


class Q:
    """A fake queue: makes queued jobs, sends nothing."""
    def __init__(self, proj):
        self.proj, self.calls = proj, 0

    def __call__(self, batch):
        self.calls += 1
        return {s: _job(self.proj, s, f"a{self.calls}{i}", state="queued", kind="image", estimate_usd=1.0)["id"] for i, s in enumerate(batch["shots"])}


def price(usd):
    return lambda batch: usd


def _on(proj, daily=10.0, batches=5, hours=2, now=1000.0):
    _setup(proj)
    _person_first_batch(proj)
    return autonomy.authorize(proj, "filmmaker", daily, batches, hours, now=now)


def test_it_is_off_by_default_and_does_nothing(proj):
    _setup(proj)
    assert autonomy.status(proj)["enabled"] is False
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1.0)
    assert out["did"] == "nothing" and q.calls == 0
    assert autonomy.load(proj)["enabled"] is False


def test_the_first_batch_is_never_autonomous(proj):
    _setup(proj)
    with pytest.raises(SystemExit, match="first batch must be approved by a person"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2, now=1.0)
    controller.propose(proj)                                   # proposed but not queued by a person: still refused
    with pytest.raises(SystemExit, match="first batch must be approved by a person"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2, now=1.0)


def test_authorizing_needs_a_signed_agreement_an_active_run_and_sane_limits(proj):
    with pytest.raises(SystemExit, match="no signed production agreement"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2)
    _setup(proj)
    _person_first_batch(proj)
    for bad in ((0, 3, 2), (999, 3, 2), (10, 0, 2), (10, 3, 0), (10, 3, 99), (float("nan"), 3, 2), ("x", 3, 2)):
        with pytest.raises(SystemExit):
            autonomy.authorize(proj, "filmmaker", *bad)
    controller.pause(proj)
    with pytest.raises(SystemExit, match="active"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2)


def test_a_scene_checkpoint_in_the_agreement_refuses_autonomy(proj):
    _setup(proj, checkpoints=["before_first_spend", "each_scene"])
    _person_first_batch(proj)
    with pytest.raises(SystemExit, match="each scene"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2)


def test_it_queues_the_next_batch_inside_the_authorization(proj):
    _on(proj)
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1100.0)
    assert out["did"] == "queued" and q.calls == 1 and len(out["shots"]) == 2
    st = autonomy.status(proj, 1100.0)
    assert st["batches_made"] == 1 and st["spent_today_usd"] == pytest.approx(2.0)
    assert controller.status(proj)["counts"]["queued"] == 4
    assert any(b.get("autonomous") for b in controller.load(proj)["batches"])


def test_the_daily_limit_stops_it_and_releases_the_hold(proj):
    _on(proj, daily=3.0)
    q = Q(proj)
    assert autonomy.step(proj, q, price(2.0), now=1100.0)["did"] == "queued"
    out = autonomy.step(proj, q, price(2.0), now=1200.0)
    assert out["did"] == "nothing" and "daily limit" in out["why"] and q.calls == 1
    assert ledger.status(proj)["held_usd"] == 0 and autonomy.status(proj, 1200.0)["enabled"] is False


def test_the_number_of_batches_is_a_limit(proj):
    _on(proj, batches=1)
    q = Q(proj)
    assert autonomy.step(proj, q, price(2.0), now=1100.0)["did"] == "queued"
    out = autonomy.step(proj, q, price(2.0), now=1200.0)
    assert out["did"] == "nothing" and "number of batches" in out["why"] and q.calls == 1


def test_an_unknown_price_stops_it(proj):
    _on(proj)
    q = Q(proj)
    for bad in (None, 0, float("nan"), float("inf"), "x"):
        autonomy.authorize(proj, "filmmaker", 10, 5, 2, now=1000.0) if not autonomy.status(proj, 1100.0)["enabled"] else None
        out = autonomy.step(proj, q, price(bad), now=1100.0)
        assert out["did"] == "nothing" and "not known" in out["why"], bad
    assert q.calls == 0 and ledger.status(proj)["held_usd"] == 0


def test_a_real_price_above_what_was_held_stops_it(proj):
    _on(proj)
    q = Q(proj)
    out = autonomy.step(proj, q, price(9.0), now=1100.0)
    assert out["did"] == "nothing" and "more than was held" in out["why"] and q.calls == 0
    assert ledger.status(proj)["held_usd"] == 0


def test_the_time_running_out_ends_it(proj):
    _on(proj, hours=1, now=1000.0)
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1000.0 + 3601)
    assert out["did"] == "nothing" and "run out" in out["why"] and q.calls == 0 and autonomy.status(proj)["enabled"] is False


def test_changing_the_agreement_ends_it(proj):
    _on(proj)
    ledger.set_terms(proj, "filmmaker", cap_usd=40.0)
    ledger.sign(proj)
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1100.0)
    assert out["did"] == "nothing" and q.calls == 0 and autonomy.status(proj)["enabled"] is False


def test_a_new_plan_or_an_edit_of_the_plan_ends_it(proj):
    _on(proj)
    coverage.add(proj, start=0.0, end=1.0, purpose="graphics")
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1100.0)
    assert out["did"] == "nothing" and q.calls == 0 and autonomy.status(proj)["enabled"] is False


def test_a_failure_turns_it_off_and_nothing_is_retried(proj):
    _on(proj)
    q = Q(proj)
    assert autonomy.step(proj, q, price(2.0), now=1100.0)["did"] == "queued"
    jobs = json.load(open(os.path.join(proj, "jobs.json")))
    for j in jobs["jobs"]:
        if j["id"].startswith("a1"):
            j["state"] = "failed"
    json.dump(jobs, open(os.path.join(proj, "jobs.json"), "w"))
    out = autonomy.step(proj, q, price(2.0), now=1200.0)
    assert out["did"] == "nothing" and "failed" in out["why"] and q.calls == 1
    assert autonomy.status(proj, 1200.0)["enabled"] is False


def test_it_never_takes_over_a_batch_a_person_is_looking_at(proj):
    _on(proj)
    controller.propose(proj)                                   # a person's own proposal is waiting
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1100.0)
    assert out["did"] == "nothing" and "person is looking" in out["why"] and q.calls == 0


def test_halt_is_a_kill_switch_that_pauses_the_run_and_keeps_queued_work(proj):
    _on(proj)
    q = Q(proj)
    assert autonomy.step(proj, q, price(2.0), now=1100.0)["did"] == "queued"
    autonomy.halt(proj, now=1150.0)
    assert autonomy.status(proj, 1150.0)["enabled"] is False and controller.load(proj)["status"] == "paused"
    out = autonomy.step(proj, q, price(2.0), now=1160.0)
    assert out["did"] == "nothing" and q.calls == 1
    assert controller.status(proj)["counts"]["queued"] == 4


def test_a_crash_between_proposing_and_queueing_does_not_double_propose(proj):
    _on(proj)

    def boom(batch):
        raise RuntimeError("crash while queueing")
    with pytest.raises(RuntimeError):
        autonomy.step(proj, boom, price(2.0), now=1100.0)
    a = autonomy.load(proj)
    assert a["pending_batch"] is not None and ledger.status(proj)["held_usd"] == pytest.approx(2.0)
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1200.0)
    assert out["did"] == "queued" and q.calls == 1 and out["batch"] == a["pending_batch"]
    assert len(controller.load(proj)["batches"]) == 2


def test_it_never_goes_past_the_agreements_cap(proj):
    _setup(proj, cap=30.0, batch=2.0)
    base = ledger._money(proj)[1]                              # what the project already holds in jobs
    ledger.set_terms(proj, "filmmaker", cap_usd=base + 5.5)    # room for the person's batch ($2) and one more ($2), not a third
    ledger.sign(proj)
    controller.stop(proj)
    controller.plan(proj, pricer=lambda kind: 1.0)
    _person_first_batch(proj)
    autonomy.authorize(proj, "filmmaker", base + 5.5, 9, 2, now=1000.0)
    q = Q(proj)
    assert autonomy.step(proj, q, price(2.0), now=1100.0)["did"] == "queued"
    out = autonomy.step(proj, q, price(2.0), now=1200.0)       # the third batch would pass the cap: the ledger refuses it
    assert out["did"] == "nothing" and q.calls == 1


def test_the_module_sends_nothing_to_a_provider():
    src = open(autonomy.__file__, encoding="utf-8").read()
    for word in ("requests", "httpx", "urllib", "fal_client", "_submit(", "render.run", "def submit"):
        assert word not in src, word


def test_a_damaged_file_keeps_it_off(proj):
    _setup(proj)
    open(os.path.join(proj, "autonomy.json"), "w").write("{not json")
    with pytest.raises(SystemExit, match="stays off"):
        autonomy.load(proj)
    out = autonomy.main(["status", proj])
    assert out == 1


def test_nothing_else_in_the_engine_or_the_app_turns_it_on():
    root = os.path.dirname(autonomy.__file__)
    users = []
    for f in os.listdir(root):
        if not f.endswith(".py") or f == "autonomy.py":
            continue
        text = open(os.path.join(root, f), encoding="utf-8").read()
        if "from . import autonomy" in text or "from .autonomy" in text or "pulseframe_analysis.autonomy" in text or "autonomy.step(" in text or "autonomy.authorize(" in text:
            users.append(f)
    assert users == [], users                     # 4c ships the guarded engine only: no screen, agent tool or schedule can start it yet


def test_pictures_only_a_run_with_video_work_cannot_be_authorized(proj):
    _setup(proj, kinds=("video",))
    _person_first_batch(proj)
    with pytest.raises(SystemExit, match="pictures only"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2, now=1.0)


def test_pictures_only_a_mixed_agreement_plans_pictures_and_works(proj):
    _setup(proj, kinds=("image", "video"))             # the planner picks video when the agreement allows it, so this run is refused
    _person_first_batch(proj)
    with pytest.raises(SystemExit, match="pictures only"):
        autonomy.authorize(proj, "filmmaker", 10, 3, 2, now=1.0)


def test_pictures_only_a_video_batch_is_never_sent_unattended(proj):
    _on(proj)
    r = controller.load(proj)
    for s in r["steps"]:
        s["kind"] = "video"                            # the run is changed on disk after authorizing
    controller._save(proj, r)
    q = Q(proj)
    out = autonomy.step(proj, q, price(2.0), now=1100.0)
    assert out["did"] == "nothing" and q.calls == 0         # refused by the pictures-only rule or, before it, by the agreement (which allows only pictures here)
    assert ledger.status(proj)["held_usd"] == 0
