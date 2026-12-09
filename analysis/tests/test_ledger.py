"""PR 4a: the production agreement and the budget ledger. Disposable projects, fake jobs, no provider, no key, no spend. Races are real (threads and processes)."""
import json
import os
import subprocess
import sys
import threading
import time

import pytest

from pulseframe_analysis import agentapi, ledger

pytestmark = pytest.mark.integration


@pytest.fixture
def d(tmp_path):
    p = tmp_path / "P"
    p.mkdir()
    (p / "project.json").write_text(json.dumps({"title": "P"}))
    (p / "songmap.json").write_text(json.dumps({"duration": 60.0}))
    (p / "jobs.json").write_text(json.dumps({"jobs": []}))
    return str(p)


def _job(d, **kw):
    j = {"id": f"j{time.time_ns()}", "shot_id": "S01-01", "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "model": "m", "estimate_usd": 1.0, "created": time.time(), "updated": time.time()}
    j.update(kw)
    p = os.path.join(d, "jobs.json")
    jobs = json.load(open(p))
    jobs["jobs"].append(j)
    json.dump(jobs, open(p, "w"))


def _signed(d, cap=10.0, batch=5.0, retry=1, margin=1.0, providers=("fal",), kinds=("image", "video")):
    ledger.set_terms(d, "filmmaker", cap_usd=cap, batch_max_usd=batch, retry_limit=retry, margin=margin, providers=list(providers), kinds=list(kinds))
    ledger.sign(d)


def _item(shot="S01-01", est=1.0, kind="video", provider="fal"):
    return {"shot": shot, "kind": kind, "provider": provider, "est_usd": est}


def test_nothing_is_reserved_without_a_signed_agreement_and_editing_unsigns_it(d):
    with pytest.raises(SystemExit, match="no signed production agreement"):
        ledger.reserve(d, "run", [_item()], "key-0001")
    _signed(d)
    assert ledger.reserve(d, "run", [_item()], "key-0001")["ok"]
    ledger.set_terms(d, "agent", cap_usd=500)                        # any change after signing makes it a draft again
    assert ledger.status(d)["binding"] is False
    with pytest.raises(SystemExit, match="no signed production agreement"):
        ledger.reserve(d, "run", [_item("S02-01")], "key-0002")


def test_signing_needs_a_cap_a_batch_limit_and_a_service(d):
    with pytest.raises(SystemExit, match="before signing"):
        ledger.sign(d)
    with pytest.raises(SystemExit, match="more than the whole cap"):
        ledger.set_terms(d, cap_usd=5, batch_max_usd=6)
    with pytest.raises(SystemExit, match="not terms"):
        ledger.set_terms(d, colour="red")
    with pytest.raises(SystemExit, match="between"):
        ledger.set_terms(d, margin=5)


def test_a_hand_edited_signed_file_is_not_binding(d):
    _signed(d)
    p = os.path.join(d, "agreement.json")
    a = json.load(open(p))
    a["cap_usd"] = 500.0                                            # someone raises the cap in the file without signing
    json.dump(a, open(p, "w"))
    assert ledger.binding(d) is None
    with pytest.raises(SystemExit, match="no signed production agreement"):
        ledger.reserve(d, "run", [_item()], "key-0003")


def test_the_cap_counts_spend_queued_work_and_other_reservations_with_the_margin(d):
    _signed(d, cap=10, batch=5, margin=1.5)
    _job(d, estimate_usd=3.0)                                       # spent
    _job(d, state="queued", estimate_usd=2.0, shot_id="S02-01")     # committed, not yet sent
    ledger.reserve(d, "a", [_item("S03-01", 1.0)], "key-0004")      # holds 1.5 with the margin
    assert ledger.status(d)["room_usd"] == pytest.approx(3.5)
    with pytest.raises(SystemExit, match="does not fit"):
        ledger.reserve(d, "b", [_item("S04-01", 2.5)], "key-0005")  # needs 3.75
    assert ledger.reserve(d, "b", [_item("S04-01", 2.0)], "key-0006")["ok"]   # 3.0 fits


def test_one_batch_cannot_pass_its_limit_and_an_unknown_price_is_never_free(d):
    _signed(d, cap=50, batch=3)
    with pytest.raises(SystemExit, match="allows \\$3.00 at a time"):
        ledger.reserve(d, "r", [_item(est=2.0), _item("S02-01", 2.0)], "key-0007")
    for bad in (None, 0, -1, "free", float("nan")):
        with pytest.raises(SystemExit, match="not known"):
            ledger.reserve(d, "r", [_item(est=bad)], "key-0008")
    with pytest.raises(SystemExit, match="not a service"):
        ledger.reserve(d, "r", [_item(provider="kie")], "key-0009")
    with pytest.raises(SystemExit, match="not allowed"):
        ledger.reserve(d, "r", [_item(kind="lipsync")], "key-0010")


def test_threads_cannot_both_take_the_last_dollar(d):
    _signed(d, cap=10, batch=5)
    won, lost = [], []

    def go(i):
        try:
            ledger.reserve(d, "t", [_item(f"S{i:02d}-01", 1.0)], f"thread-key-{i}")
            won.append(i)
        except SystemExit:
            lost.append(i)
    ts = [threading.Thread(target=go, args=(i,)) for i in range(30)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert len(won) == 10 and len(lost) == 20
    assert ledger.status(d)["held_usd"] == pytest.approx(10.0) and ledger.status(d)["room_usd"] == 0


def test_processes_cannot_overspend_either(d):
    _signed(d, cap=6, batch=5)
    code = ("import sys\nfrom pulseframe_analysis import ledger\nok=0\n"
            "for i in range(8):\n    try:\n        ledger.reserve(sys.argv[1], 'p', [{'shot':'S%s-%02d'%(sys.argv[2],i),'kind':'video','provider':'fal','est_usd':1.0}], 'proc-%s-%02d'%(sys.argv[2],i)); ok+=1\n"
            "    except SystemExit: pass\nprint(ok)")
    procs = [subprocess.Popen([sys.executable, "-c", code, d, str(n)], stdout=subprocess.PIPE, text=True, env={**os.environ, "PYTHONPATH": os.pathsep.join(sys.path)}) for n in range(4)]
    total = sum(int(p.communicate(timeout=120)[0].strip().splitlines()[-1]) for p in procs)
    assert total == 6 and ledger.status(d)["held_usd"] == pytest.approx(6.0)


def test_the_same_key_never_reserves_twice_even_from_a_new_process(d):
    _signed(d)
    first = ledger.reserve(d, "run", [_item()], "same-key-1")
    again = ledger.reserve(d, "run", [_item()], "same-key-1")
    assert again["duplicate"] is True and again["reservation"]["id"] == first["reservation"]["id"] and ledger.status(d)["held_usd"] == pytest.approx(1.0)
    out = subprocess.run([sys.executable, "-m", "pulseframe_analysis.ledger", "reserve", d, "--data", json.dumps({"owner": "run", "items": [_item()], "key": "same-key-1"})],
                         capture_output=True, text=True, env={**os.environ, "PYTHONPATH": os.pathsep.join(sys.path)}).stdout
    assert json.loads(out.strip().splitlines()[-1])["data"]["duplicate"] is True


def test_a_crash_between_reserving_and_queuing_leaves_an_uncertain_hold_that_is_never_repeated(d):
    _signed(d, cap=3, batch=3)
    r = ledger.reserve(d, "run", [_item(est=2.0)], "crash-key-1")["reservation"]
    assert ledger.reconcile(d)["uncertain"] == []                                     # fresh: still open
    assert ledger.reconcile(d, now=time.time() + ledger.STALE_S + 5)["uncertain"] == [r["id"]]
    s = ledger.status(d)
    assert s["held_usd"] == pytest.approx(2.0) and s["uncertain"][0]["id"] == r["id"]    # the money stays held
    with pytest.raises(SystemExit, match="only an open one"):
        ledger.release(d, r["id"])                                                    # nothing releases it by itself
    with pytest.raises(SystemExit, match="does not fit"):
        ledger.reserve(d, "run", [_item("S09-01", 2.0)], "crash-key-2")
    assert ledger.reserve(d, "run", [_item(est=2.0)], "crash-key-1")["duplicate"] is True      # the restarted run does not reserve it again
    ledger.resolve(d, r["id"], "not_sent")
    assert ledger.status(d)["held_usd"] == 0 and ledger.reserve(d, "run", [_item("S09-01", 2.0)], "crash-key-2")["ok"]


def test_committing_hands_the_money_to_the_jobs_and_release_gives_it_back(d):
    _signed(d)
    a = ledger.reserve(d, "r", [_item(est=2.0)], "commit-key-1")["reservation"]["id"]
    b = ledger.reserve(d, "r", [_item("S02-01", 3.0)], "commit-key-2")["reservation"]["id"]
    ledger.commit(d, a, ["jobA"])
    _job(d, state="queued", estimate_usd=2.0, id="jobA")
    ledger.release(d, b, "plan changed")
    s = ledger.status(d)
    assert s["held_usd"] == 0 and s["committed_usd"] == pytest.approx(2.0) and s["room_usd"] == pytest.approx(8.0)       # no double count
    with pytest.raises(SystemExit, match="cannot be committed"):
        ledger.commit(d, b, [])


def test_the_retry_limit_stops_endless_regeneration_and_escalates(d):
    _signed(d, retry=1)                                              # one try plus one retry
    _job(d, state="failed", provider_job_id="x1")
    assert ledger.reserve(d, "r", [_item()], "retry-key-1")["ok"]    # the second try
    with pytest.raises(SystemExit, match="Ask the filmmaker"):
        ledger.reserve(d, "r", [_item()], "retry-key-2")             # a third is refused: the filmmaker decides
    assert ledger.reserve(d, "r", [_item("S02-01")], "retry-key-3")["ok"]      # another shot is unaffected


def test_a_plan_that_changed_since_it_was_made_cannot_reserve(d):
    _signed(d)
    json.dump({"schema": 1, "revision": 4, "brief": "", "interpretation": "mixed", "next": 1, "intervals": []}, open(os.path.join(d, "coverage.json"), "w"))
    with pytest.raises(SystemExit, match="plan changed"):
        ledger.reserve(d, "r", [_item()], "plan-key-1", plan_revision=3)
    assert ledger.reserve(d, "r", [_item()], "plan-key-2", plan_revision=4)["ok"]


def test_an_unreadable_job_list_stops_everything_rather_than_guessing(d):
    _signed(d)
    open(os.path.join(d, "jobs.json"), "w").write("{broken")
    with pytest.raises(SystemExit):
        ledger.reserve(d, "r", [_item()], "broken-key-1")
    assert open(os.path.join(d, "jobs.json")).read() == "{broken"


def test_the_ledger_sends_nothing_and_writes_no_job(d):
    _signed(d)
    before = open(os.path.join(d, "jobs.json")).read()
    ledger.reserve(d, "r", [_item()], "pure-key-1")
    assert open(os.path.join(d, "jobs.json")).read() == before


@pytest.mark.security
def test_an_agent_can_only_propose_terms_and_cannot_sign_or_reserve(d):
    names = [n for n in agentapi.TOOLS if "agreement" in n or "budget" in n or "ledger" in n or "reserve" in n or "sign" in n]
    assert sorted(names) == ["get_budget_room", "get_production_agreement", "propose_agreement_terms"]
    r = agentapi.call(d, "propose_agreement_terms", {"cap_usd": 20, "batch_max_usd": 5, "providers": ["fal"]}, mode="apply")     # even in apply mode it only proposes
    assert r["status"] == "pending" and ledger.agreement(d)["cap_usd"] == 0
    agentapi.apply_proposal(d, r["proposal"])
    assert ledger.agreement(d)["cap_usd"] == 20 and ledger.status(d)["binding"] is False          # applied terms are still a draft until the filmmaker signs
    room = agentapi.call(d, "get_budget_room", {})
    assert room["binding"] is False and room["room_usd"] == 20
    with pytest.raises(agentapi.ToolError):
        agentapi.call(d, "propose_agreement_terms", {"cap_usd": 5000}, mode="apply")


def test_the_ledger_module_never_calls_the_renderer_or_a_provider():
    src = open(ledger.__file__, encoding="utf-8").read()
    code = "\n".join(l for l in src.splitlines() if not l.strip().startswith("#"))
    for word in ("import render", "from . import render", "requests", "subprocess", "enqueue", "submit"):
        assert word not in code.split('"""', 2)[2], word
