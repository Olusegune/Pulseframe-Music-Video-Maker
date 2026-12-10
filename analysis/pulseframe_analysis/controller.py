"""The supervised production controller (PR 4b): it keeps a persistent plan of what still needs making, proposes ONE batch at a time, reserves its money in the ledger, and waits for the filmmaker.

It never queues, renders, sends or charges. A batch it proposes is queued only by the app's existing confirmed path (the price sheet and one-use spend token); the controller is then told which jobs
were made (`record_queued`) and watches them (`observe`). That keeps every protection that already exists for paid work, and adds: a binding agreement, atomic reservations, persistence, restart
without a second submission, stale-plan detection and a limit on retries. Pause stops NEW proposals only: work already queued with a provider carries on and is still charged.

State is `production_run.json`: {run, status active|paused|stopped|done, plan/agreement revisions, steps[], batches[]}. A step is planned | awaiting_approval | queued | done | escalated | uncertain.
`escalated` means a person must decide (retry limit reached, or the outcome of a send is not known); nothing retries it by itself.

  python -m pulseframe_analysis.controller <status|plan|propose|decline|record_queued|observe|pause|resume|stop> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import uuid

from . import ledger
from .projectlock import locked, replace_keeping_damaged

MAX_STEPS = 300


def _p(d: str) -> str:
    return os.path.join(d, "production_run.json")


def _read(path: str, default=None):
    if not os.path.exists(path):
        return default
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        raise SystemExit(f"{os.path.basename(path)} cannot be read, so nothing was changed.") from None


def _save(d: str, r: dict) -> None:
    tmp = f"{_p(d)}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(r, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, _p(d))


def load(d: str) -> dict | None:
    r = _read(_p(d))
    if r is not None and (not isinstance(r, dict) or r.get("schema") != 1 or not isinstance(r.get("steps"), list)):
        raise SystemExit("production_run.json is not in a form this version understands, so nothing was changed.")
    return r


def _need(d: str) -> dict:
    r = load(d)
    if not r:
        raise SystemExit("There is no production run. Make a plan first.")
    return r


def _price(kind: str) -> float:
    from .routing import FALLBACK_USD
    return float(FALLBACK_USD.get(kind, 1.0))        # a provider with no published price is assumed dear, never free; the app's price sheet shows the real estimate before anything is queued


# ---------------------------------------------------------------- planning

def _provider(d: str, a: dict, kind: str) -> str:
    """The service for new work: the project's own pin for this kind if the agreement allows it, else Kie if allowed, else the first allowed. Never "whatever sorts first" (that was fal)."""
    pin = (((_read(os.path.join(d, "project.json"), {}) or {}).get("routing") or {}).get("pins") or {}).get(kind) or {}
    if pin.get("provider") in a["providers"]:
        return pin["provider"]
    return "kie" if "kie" in a["providers"] else a["providers"][0]


def plan(d: str, pricer=None) -> dict:
    """A new run from the coverage plan: every B-roll shot a B-roll interval needs that has no take yet. Needs a signed agreement. Does not reserve or queue anything."""
    from . import coverage, timeline
    with locked(d):
        a = ledger.binding(d)
        if not a:
            raise SystemExit("There is no signed production agreement. Ask the filmmaker to sign it before planning.")
        old = load(d)
        if old and old["status"] in ("active", "paused"):
            raise SystemExit("A production run is already going. Stop it before making a new plan.")
        cov = coverage.load(d)
        st = timeline.state(d)
        price = pricer or (lambda kind: _price(kind))
        kind = "video" if "video" in a["kinds"] else a["kinds"][0]
        prov = _provider(d, a, kind)
        steps, seen = [], set()
        for iv in sorted((i for i in cov["intervals"] if i["purpose"] == "broll"), key=lambda x: x["start"]):
            for c in st["clips"]:
                if c["at_s"] < iv["end"] - 0.001 and c["at_s"] + c["seconds"] > iv["start"] + 0.001 and c["take"] != "ready" and c["source"] not in seen and not c["source_missing"]:
                    seen.add(c["source"])
                    steps.append({"id": f"P{len(steps) + 1:03d}", "shot": c["source"], "interval": iv["id"], "kind": kind, "provider": prov, "est_usd": float(price(kind)),
                                  "state": "planned", "attempts": 0, "reservation": None, "jobs": []})
        if not steps:
            raise SystemExit("There is nothing to make: no B-roll interval has a clip whose shot still needs a take.")
        r = {"schema": 1, "run": uuid.uuid4().hex[:8], "status": "active", "created": int(time.time()), "plan_revision": cov["revision"], "agreement_revision": a["revision"],
             "steps": steps[:MAX_STEPS], "batches": [], "log": [{"t": int(time.time()), "what": f"planned {len(steps)} step(s)"}]}
        _save(d, r)
    return {"run": r["run"], "steps": len(r["steps"]), "estimated_usd": round(sum(s["est_usd"] for s in r["steps"]), 2)}


def _log(r: dict, what: str) -> None:
    r["log"] = (r.get("log", []) + [{"t": int(time.time()), "what": what[:200]}])[-200:]


def _stale(d: str, r: dict) -> list[str]:
    from . import coverage
    out = []
    if coverage.load(d)["revision"] != r["plan_revision"]:
        out.append("The coverage plan was edited after this run was planned.")
    a = ledger.binding(d)
    if not a:
        out.append("The production agreement is no longer signed.")
    elif a["revision"] != r["agreement_revision"]:
        out.append("The production agreement was changed and signed again after this run was planned.")
    return out


# ---------------------------------------------------------------- batches

def propose(d: str) -> dict:
    """The next batch, reserved and waiting for the filmmaker. Only one batch waits at a time. Nothing is queued."""
    with locked(d):
        r = _need(d)
        observe_locked(d, r)
        if r["status"] != "active":
            raise SystemExit(f"The run is {r['status']}, so nothing new is proposed.")
        why = _stale(d, r)
        if why:
            raise SystemExit(" ".join(why) + " Plan again.")
        if any(b["state"] == "awaiting" for b in r["batches"]):
            raise SystemExit("A batch is already waiting for the filmmaker's answer.")
        a = ledger.binding(d)
        todo = [s for s in r["steps"] if s["state"] == "planned"]
        if not todo:
            _save(d, r)
            raise SystemExit("Nothing is left to propose" + (": some steps need a person's decision." if any(s["state"] in ("escalated", "uncertain") for s in r["steps"]) else "."))
        chosen, total = [], 0.0
        for s in todo:
            if total + s["est_usd"] * float(a["margin"]) > float(a["batch_max_usd"]) + 1e-9:
                continue
            chosen.append(s)
            total += s["est_usd"]
        if not chosen:
            raise SystemExit("The next step alone costs more than one batch may under the agreement. Ask the filmmaker to raise the batch limit or change the plan.")
        n = len(r["batches"]) + 1
        key = f"{r['run']}:batch{n}:try{sum(s['attempts'] for s in chosen)}"
        res = ledger.reserve(d, f"run {r['run']}", [{"shot": s["shot"], "kind": s["kind"], "provider": s["provider"], "est_usd": s["est_usd"]} for s in chosen], key, plan_revision=r["plan_revision"])
        rid = res["reservation"]["id"]
        for s in chosen:
            s.update(state="awaiting_approval", reservation=rid)
        b = {"n": n, "state": "awaiting", "steps": [s["id"] for s in chosen], "reservation": rid, "usd": res["reservation"]["usd"],
             "created": int(time.time()), "first": n == 1 and "before_first_spend" in a["checkpoints"], "provider": chosen[0]["provider"], "kind": chosen[0]["kind"], "shots": [s["shot"] for s in chosen]}
        r["batches"].append(b)
        _log(r, f"proposed batch {n}: {len(chosen)} step(s), about ${b['usd']:.2f} held")
        _save(d, r)
    return {"batch": b, "message": "Reserved, not queued. Queue it from the app's price sheet; nothing is sent until you confirm there."}


def _batch(r: dict, n: int) -> dict:
    b = next((x for x in r["batches"] if x["n"] == int(n)), None)
    if not b:
        raise SystemExit("There is no such batch.")
    return b


def decline(d: str, n: int, why: str = "") -> dict:
    """The filmmaker said no: the money is released and the steps go back to planned."""
    with locked(d):
        r = _need(d)
        b = _batch(r, n)
        if b["state"] != "awaiting":
            raise SystemExit(f"That batch is {b['state']}, so it cannot be declined.")
        ledger.release(d, b["reservation"], why or "declined")
        b["state"] = "declined"
        for s in r["steps"]:
            if s["id"] in b["steps"]:
                s.update(state="planned", reservation=None)
        _log(r, f"batch {n} declined")
        _save(d, r)
    return {"declined": n}


def record_queued(d: str, n: int, jobs: dict) -> dict:
    """The app queued this batch through its confirmed path. `jobs` maps each shot to the job id that was made. The reservation's money now belongs to those jobs."""
    with locked(d):
        r = _need(d)
        b = _batch(r, n)
        if b["state"] != "awaiting":
            raise SystemExit(f"That batch is {b['state']}, so it cannot be recorded again.")
        if not isinstance(jobs, dict) or set(jobs) != set(b["shots"]):
            raise SystemExit("Give one job for each shot of the batch.")
        ledger.commit(d, b["reservation"], [str(v) for v in jobs.values()])
        b["state"] = "queued"
        for s in r["steps"]:
            if s["id"] in b["steps"]:
                s.update(state="queued", jobs=s["jobs"] + [str(jobs[s["shot"]])], attempts=s["attempts"] + 1)
        _log(r, f"batch {n} queued")
        _save(d, r)
    return {"recorded": n}


def observe_locked(d: str, r: dict) -> None:
    """Bring the steps up to date with the jobs, the takes and the ledger. Never queues or retries anything: a failed step is made ready to PROPOSE again, or escalated."""
    from . import timeline
    a = ledger.binding(d)
    limit = int(a["retry_limit"]) if a else 0
    ledger.reconcile(d)
    book = ledger._book(d)
    state_of = {x["id"]: x["state"] for x in book["reservations"]}
    try:
        jobs = {j["id"]: j for j in (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", []) if isinstance(j, dict)}
    except AttributeError:
        raise SystemExit("jobs.json is damaged, so the run cannot be brought up to date.") from None
    _adopt_queued(d, r, jobs)                          # a batch the filmmaker queued from the price sheet is recognised by its jobs: no screen has to tell the run
    ready_now = {c["source"] for c in timeline.state(d)["clips"] if c["take"] == "ready"}
    for s in r["steps"]:
        if s["state"] in ("done", "escalated"):
            continue
        if s["shot"] in ready_now and s["state"] != "queued":
            s["state"] = "done"                                              # someone made it already: nothing is spent on it
            continue
        if s["state"] == "awaiting_approval" and state_of.get(s["reservation"]) == "uncertain":
            s["state"] = "uncertain"
        elif s["state"] == "queued":
            js = [jobs.get(j) for j in s["jobs"]]
            last = js[-1] if js else None
            if last and last.get("state") == "ready":
                s["state"] = "done"
            elif last and last.get("state") in ("failed", "dismissed"):
                if s["attempts"] > limit:
                    s["state"] = "escalated"
                    _log(r, f"{s['shot']}: tried {s['attempts']} time(s); a person must decide")
                else:
                    s.update(state="planned", reservation=None)
    if r["status"] == "active" and all(s["state"] == "done" for s in r["steps"]):
        r["status"] = "done"
        _log(r, "all steps done")


def _adopt_queued(d: str, r: dict, jobs: dict) -> None:
    """A waiting batch whose every shot now has a job (same service and kind, made after the batch was proposed, not failed) was queued by the filmmaker through the confirmed path. Record it: the
    reservation's money passes to those jobs. A batch only partly queued stays waiting (its hold keeps counting, which is the cautious side)."""
    used = {j for s in r["steps"] for j in s["jobs"]}
    for b in r["batches"]:
        if b["state"] != "awaiting":
            continue
        found = {}
        for shot in b["shots"]:
            hit = [j for j in jobs.values() if j.get("shot_id") == shot and j.get("provider") == b["provider"] and j.get("kind", "video") == b["kind"] and j["id"] not in used
                   and j.get("state") in ("queued", "submitting", "submitted", "ready") and float(j.get("created") or 0) >= float(b.get("created", 0)) - 1]
            if hit:
                found[shot] = max(hit, key=lambda j: float(j.get("created") or 0))["id"]
        b["queued_so_far"] = len(found)
        if len(found) != len(b["shots"]):
            continue
        ledger.commit(d, b["reservation"], list(found.values()))
        b["state"] = "queued"
        for s in r["steps"]:
            if s["id"] in b["steps"]:
                s.update(state="queued", jobs=s["jobs"] + [found[s["shot"]]], attempts=s["attempts"] + 1)
        used.update(found.values())
        _log(r, f"batch {b['n']} was queued from the price sheet")


def observe(d: str) -> dict:
    with locked(d):
        r = _need(d)
        observe_locked(d, r)
        _save(d, r)
    return status(d)


def _set_status(d: str, to: str, allowed: tuple) -> dict:
    with locked(d):
        r = _need(d)
        if r["status"] not in allowed:
            raise SystemExit(f"The run is {r['status']}; this cannot be done now.")
        r["status"] = to
        _log(r, to)
        _save(d, r)
    return {"status": to}


def pause(d: str) -> dict:
    out = _set_status(d, "paused", ("active",))
    return out | {"message": "No new batch will be proposed. Work already queued with a provider carries on and is still charged."}


def resume(d: str) -> dict:
    return _set_status(d, "active", ("paused",))


def stop(d: str) -> dict:
    """End the run. An awaiting batch is declined (its money released); queued work is not touched."""
    with locked(d):
        r = _need(d)
        if r["status"] in ("stopped", "done"):
            raise SystemExit(f"The run is already {r['status']}.")
        for b in r["batches"]:
            if b["state"] == "awaiting":
                ledger.release(d, b["reservation"], "run stopped")
                b["state"] = "declined"
        r["status"] = "stopped"
        _log(r, "stopped")
        _save(d, r)
    return {"status": "stopped"}


# ---------------------------------------------------------------- the dashboard

def status(d: str) -> dict:
    r = load(d)
    led = ledger.status(d)
    base = {"money": {k: led[k] for k in ("charged_usd", "committed_usd", "held_usd", "room_usd")}, "agreement_binding": led["binding"]}
    if not r:
        return {"run": None, **base}
    counts: dict = {}
    for s in r["steps"]:
        counts[s["state"]] = counts.get(s["state"], 0) + 1
    waiting = next((b for b in r["batches"] if b["state"] == "awaiting"), None)
    needs = [f"{s['shot']}: {'retry limit reached' if s['state'] == 'escalated' else 'the outcome of a send is not known'}" for s in r["steps"] if s["state"] in ("escalated", "uncertain")]
    return {"run": r["run"], "status": r["status"], "counts": counts, "steps": r["steps"], "waiting_batch": waiting, "needs_a_person": needs, "stale": _stale(d, r) if r["status"] in ("active", "paused") else [],
            "log": r["log"][-12:], **base}


def run(d: str, action: str, x: dict) -> dict:
    if action == "status":
        return status(d)
    if action == "plan":
        return plan(d)
    if action == "propose":
        return propose(d)
    if action == "decline":
        return decline(d, int(x.get("batch")), str(x.get("why", "")))
    if action == "record_queued":
        return record_queued(d, int(x.get("batch")), x.get("jobs"))
    if action == "observe":
        return observe(d)
    if action == "pause":
        return pause(d)
    if action == "resume":
        return resume(d)
    if action == "stop":
        return stop(d)
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-controller")
    ap.add_argument("action", choices=["status", "plan", "propose", "decline", "record_queued", "observe", "pause", "resume", "stop"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        if not isinstance(x, dict):
            raise SystemExit("Bad request.")
        print(json.dumps({"event": "result", "data": run(a.project, a.action, x)}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except (ValueError, TypeError, OverflowError):
        print(json.dumps({"event": "error", "message": "Bad request."}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
