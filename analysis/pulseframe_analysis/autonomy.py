"""Bounded autonomous paid work (PR 4c): OFF unless the filmmaker explicitly authorizes it, for a short time, with its own smaller limits.

The supervised controller (4b) proposes a batch and waits for a person. This module may, only inside a written authorization, queue the NEXT batch without waiting. Every rule below
makes it stop earlier, never later:

  * it is off by default and nothing enables it but `authorize`, which needs a signed agreement, an active run and a person's own go-ahead on the FIRST batch (the first money is never autonomous);
  * the authorization names the run and the agreement revision: a new plan, a changed agreement or an expired clock ends it;
  * it has its own daily cap and a batch count, both inside the agreement's cap (the agreement still binds: the ledger refuses anything over it);
  * the price must be known (a number from the price check); an unknown price stops it, it never guesses;
  * one trouble (a failed or uncertain step, a step at its retry limit, a partly queued batch) turns it off for a person to look at; it never retries anything itself;
  * agreements that ask for a checkpoint at each scene refuse autonomy;
  * PICTURES ONLY: video prices are not yet trusted, so autonomy refuses a run with any video or lip-sync step and stops at a batch of any kind but "image";
  * `halt` is the kill switch and also pauses the run: no new batch is proposed, work already with a provider carries on.

It does not submit anything to a provider. It calls an injected `queue` function (by default the existing `render.enqueue`, with its own Local First and budget guards) that only makes QUEUED jobs;
the app's existing runner sends them, exactly as for a batch confirmed on the price sheet. State is `autonomy.json`.

  python -m pulseframe_analysis.autonomy <status|authorize|halt|step> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import contextlib
import json
import os
import sys
import time

from . import controller, ledger
from .projectlock import _release, _try, locked, replace_keeping_damaged

AUTONOMOUS_KINDS = ("image",)          # only the cheap, well-priced work may run unattended; widen this only once a kind's price is verified
MAX_HOURS = 12.0
DEFAULT_HOURS = 4.0
DAY_S = 86400


def _p(d: str) -> str:
    return os.path.join(d, "autonomy.json")


def _fresh() -> dict:
    return {"schema": 1, "enabled": False, "who": None, "run": None, "agreement_revision": None, "authorized_at": None, "expires": None,
            "daily_cap_usd": 0.0, "max_batches": 0, "spent": [], "pending_batch": None, "ended": None, "home": None}


def _home(d: str) -> str:
    from .render import _home as home            # the same mark a waiting render carries: this folder on this computer
    return home(d)


def load(d: str) -> dict:
    p = _p(d)
    if not os.path.exists(p):
        return _fresh()
    try:
        with open(p, encoding="utf-8") as f:
            a = json.load(f)
    except (OSError, ValueError):
        raise SystemExit("autonomy.json cannot be read, so autonomous work stays off.") from None
    if not isinstance(a, dict) or a.get("schema") != 1 or not isinstance(a.get("spent"), list):
        raise SystemExit("autonomy.json is not in a form this version understands, so autonomous work stays off.")
    return a


def _save(d: str, a: dict) -> None:
    tmp = f"{_p(d)}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(a, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, _p(d))


def _num(v, lo, hi, what):
    try:
        v = float(v)
    except (TypeError, ValueError):
        raise SystemExit(f"{what} needs a number.") from None
    if not (lo <= v <= hi) or v != v:
        raise SystemExit(f"{what} is between {lo:g} and {hi:g}.")
    return v


def _end(a: dict, why: str, now: float) -> None:
    a.update(enabled=False, pending_batch=None, ended={"t": int(now), "why": why[:200]})


# ---------------------------------------------------------------- authorizing

def _why_not(d: str) -> str | None:
    """Why autonomy cannot be allowed right now, in words; None when it can. Reads only."""
    ag = ledger.binding(d)
    if not ag:
        return "There is no signed production agreement, so autonomous work cannot be allowed."
    if "each_scene" in ag["checkpoints"]:
        return "The agreement asks for the filmmaker's look at each scene, which autonomous work would skip. Change the agreement first."
    r = controller.load(d)
    if not r or r["status"] != "active":
        return "Autonomous work needs a production run that is active."
    if controller._stale(d, r):
        return "The run is out of date with the plan or the agreement. Plan again first."
    other = sorted({s["kind"] for s in r["steps"]} - set(AUTONOMOUS_KINDS))
    if other:
        return f"Autonomous work is for pictures only. This run has {', '.join(other)} work, so every batch needs a person. Plan a pictures-only run."
    if not any(b["state"] == "queued" and not b.get("autonomous") for b in r["batches"]):
        return "The first batch must be approved by a person on the price sheet before anything can run by itself."
    return None


def authorize(d: str, who: str, daily_cap_usd, max_batches, hours=DEFAULT_HOURS, now: float | None = None) -> dict:
    """The filmmaker allows bounded autonomous batches for a few hours. Refused unless everything it rests on is in place."""
    now = time.time() if now is None else now
    with locked(d):
        why = _why_not(d)
        if why:
            raise SystemExit(why)
        ag, r = ledger.binding(d), controller.load(d)
        cap = _num(daily_cap_usd, 0.5, float(ag["cap_usd"]), "The daily limit")
        n = int(_num(max_batches, 1, 50, "The number of batches"))
        h = _num(hours, 0.25, MAX_HOURS, "The time allowed (hours)")
        a = _fresh()
        a.update(enabled=True, home=_home(d), who=str(who)[:40], run=r["run"], agreement_revision=ag["revision"], authorized_at=int(now), expires=int(now + h * 3600), daily_cap_usd=cap, max_batches=n)
        _save(d, a)
    return {"enabled": True, "expires": a["expires"], "daily_cap_usd": cap, "max_batches": n,
            "message": "Autonomous batches are allowed until the time runs out, a limit is reached, or anything goes wrong. Halt turns it off at once."}


def halt(d: str, why: str = "halted by the filmmaker", now: float | None = None) -> dict:
    """The kill switch. Turns autonomy off and pauses the run so nothing new is proposed. Work already queued carries on and is still charged."""
    now = time.time() if now is None else now
    with locked(d):
        a = load(d)
        _end(a, why, now)
        _save(d, a)
    r = controller.load(d)
    if r and r["status"] == "active":
        controller.pause(d)
    return {"enabled": False, "message": "Off. Nothing new will be proposed. Work already with a provider carries on and is still charged."}


# ---------------------------------------------------------------- checking and stepping

def _spent_today(a: dict, now: float) -> float:
    return round(sum(float(x["usd"]) for x in a["spent"] if now - float(x["t"]) < DAY_S), 4)


def _trouble(r: dict) -> str | None:
    for s in r["steps"]:
        if s["state"] in ("escalated", "uncertain"):
            return f"{s['shot']} needs a person's decision."
        if s["state"] == "planned" and s["attempts"] > 0:
            return f"{s['shot']} failed and would have to be sent again."
    for b in r["batches"]:
        if b["state"] == "awaiting" and int(b.get("queued_so_far") or 0) > 0:
            return f"batch {b['n']} was only partly queued."
    return None


def check(d: str, now: float | None = None) -> dict:
    """Is autonomous work allowed right now? {ok, why}. Reads only."""
    now = time.time() if now is None else now
    a = load(d)
    if not a["enabled"]:
        return {"ok": False, "why": "Autonomous work is off."}
    if a.get("home") != _home(d):
        return {"ok": False, "why": "This project folder was copied or moved after autonomous work was allowed. Allow it again here if you want it."}
    if now >= float(a["expires"] or 0):
        return {"ok": False, "why": "The time allowed has run out."}
    ag = ledger.binding(d)
    if not ag:
        return {"ok": False, "why": "The agreement is no longer signed."}
    if ag["revision"] != a["agreement_revision"]:
        return {"ok": False, "why": "The agreement was changed after autonomy was allowed."}
    r = controller.load(d)
    if not r or r["run"] != a["run"]:
        return {"ok": False, "why": "This is not the run autonomy was allowed for."}
    if r["status"] != "active":
        return {"ok": False, "why": f"The run is {r['status']}."}
    why = controller._stale(d, r)
    if why:
        return {"ok": False, "why": " ".join(why)}
    return {"ok": True, "why": ""}


def _default_queue(d: str):
    def q(batch: dict) -> dict:
        from . import render
        jobs = render.enqueue(d, list(batch["shots"]), batch["provider"], None, {}, None, batch["kind"])
        by = {}
        for j in jobs:
            by.setdefault(j["shot_id"], j["id"])
        return by
    return q


def _default_pricer(d: str):
    def price(batch: dict):
        from . import render
        return render.estimate(d, list(batch["shots"]), batch["provider"], None, batch["kind"]).get("usd")
    return price


@contextlib.contextmanager
def _one_stepper(d: str):
    """True for the one caller, in any thread or process, that may step this project now. The system lets go of it if the process dies."""
    folder = os.path.join(d, "cache")
    try:
        os.makedirs(folder, exist_ok=True)
        f = open(os.path.join(folder, ".autonomy.lock"), "a+b")
        if f.tell() == 0:
            f.write(b"0")
            f.flush()
    except OSError:
        yield False                                   # no way to be sure we are alone, so nothing is sent
        return
    mine = _try(f)
    try:
        yield mine
    finally:
        if mine:
            _release(f)
        else:
            f.close()


def step(d: str, queue=None, pricer=None, now: float | None = None) -> dict:
    """Do at most one autonomous thing: propose the next batch and queue it, if every rule allows. Returns {did, why}. Never raises for 'not allowed': it says why and, for trouble, turns itself off.
    Only one step runs at a time: a second caller (another window, a timer that fired again while a price was being fetched) does nothing."""
    with _one_stepper(d) as mine:
        if not mine:
            return {"did": "nothing", "why": "Another check of this run is already under way."}
        return _step(d, queue, pricer, now)


def _step(d: str, queue, pricer, now: float | None) -> dict:
    now = time.time() if now is None else now
    queue = queue or _default_queue(d)
    pricer = pricer or _default_pricer(d)
    ok = check(d, now)
    if not ok["ok"]:
        with locked(d):
            a = load(d)
            if a["enabled"]:
                _end(a, ok["why"], now)
                _save(d, a)
        return {"did": "nothing", "why": ok["why"]}
    controller.observe(d)                                  # adopts what was queued, reads the jobs, escalates failures: it never retries
    r = controller.load(d)
    trouble = _trouble(r)
    with locked(d):
        a = load(d)
        if trouble:
            _end(a, trouble, now)
            _save(d, a)
            return {"did": "nothing", "why": trouble + " Autonomous work is off; a person decides."}
        if r["status"] == "done":
            _end(a, "all steps are done", now)
            _save(d, a)
            return {"did": "nothing", "why": "Everything planned is made."}
        if any(b["state"] == "awaiting" and b["n"] != a["pending_batch"] for b in r["batches"]):
            return {"did": "nothing", "why": "A batch is waiting for a person; autonomy never takes over a batch a person is looking at."}
        if len(a["spent"]) >= int(a["max_batches"]):
            _end(a, "the number of batches allowed was reached", now)
            _save(d, a)
            return {"did": "nothing", "why": "The number of batches allowed was reached."}
    waiting = next((b for b in r["batches"] if b["state"] == "awaiting"), None)
    if waiting is not None and waiting["kind"] not in AUTONOMOUS_KINDS:
        with locked(d):
            a = load(d)
            _end(a, f"{waiting['kind']} work is not allowed to run unattended", now)
            _save(d, a)
        return {"did": "nothing", "why": f"{waiting['kind']} work is not allowed to run unattended. Autonomous work is off; a person decides."}
    if waiting is None:
        try:
            waiting = controller.propose(d)["batch"]
        except SystemExit as e:
            return {"did": "nothing", "why": str(e)}
        if waiting["kind"] not in AUTONOMOUS_KINDS:                  # belt and braces: authorize already refuses such a run
            controller.decline(d, waiting["n"], "autonomy: pictures only")
            with locked(d):
                a = load(d)
                _end(a, "only pictures may run unattended", now)
                _save(d, a)
            return {"did": "nothing", "why": "Only pictures may run unattended. Autonomous work is off; the money held was released."}
        with locked(d):
            a = load(d)
            a["pending_batch"] = waiting["n"]               # recorded before queueing: a crash now leaves a batch autonomy owns, which the next step finishes without a second proposal
            _save(d, a)
    real = pricer(waiting)
    with locked(d):
        a = load(d)
        why = None
        try:
            real = float(real) if real is not None else None
        except (TypeError, ValueError):
            real = None
        if real is None or not real > 0 or real != real or real == float("inf"):
            why = "The price of this batch is not known, so it was not sent."
        elif real * float(ledger.binding(d)["margin"]) > float(waiting["usd"]) + 1e-9:
            why = f"The real price (about ${real:.2f}) is more than was held for this batch (${waiting['usd']:.2f}), so it was not sent."
        elif _spent_today(a, now) + real > float(a["daily_cap_usd"]) + 1e-9:
            why = f"This batch (about ${real:.2f}) would pass the daily limit of ${a['daily_cap_usd']:.2f}."
        if why:
            _end(a, why, now)
            _save(d, a)
    if why:
        with contextlib.suppress(SystemExit):                # already released by Stop
            controller.decline(d, waiting["n"], "autonomy: " + why)
        return {"did": "nothing", "why": why + " Autonomous work is off; the money held was released."}
    with locked(d):
        # The price check took time. Halt, Pause, Stop or an edit may have come in, so everything is asked again, and the lock is held until the batch is recorded:
        # whatever the person presses from here on is applied after this batch, never in the middle of it.
        still = next((b for b in controller.load(d)["batches"] if b["n"] == waiting["n"] and b["state"] == "awaiting"), None)
        ok = check(d, now)
        if not ok["ok"] or still is None:
            why = ok["why"] or "The batch is no longer waiting."
            a = load(d)
            if a["enabled"]:
                _end(a, why, now)
                _save(d, a)
            if still is not None:
                controller.decline(d, waiting["n"], "autonomy: " + why)
            return {"did": "nothing", "why": why + " Nothing was sent."}
        jobs = queue(waiting)
        controller.record_queued(d, waiting["n"], jobs)
        a = load(d)
        a["spent"].append({"t": now, "usd": real, "batch": waiting["n"]})
        a["pending_batch"] = None
        _save(d, a)
        rr = controller.load(d)
        for b in rr["batches"]:
            if b["n"] == waiting["n"]:
                b["autonomous"] = True
        controller._save(d, rr)
    return {"did": "queued", "batch": waiting["n"], "shots": waiting["shots"], "usd": round(real, 2), "why": "Queued without waiting, inside the authorization."}


def status(d: str, now: float | None = None) -> dict:
    now = time.time() if now is None else now
    a = load(d)
    return {"enabled": bool(a["enabled"]), "who": a["who"], "expires": a["expires"], "daily_cap_usd": a["daily_cap_usd"], "max_batches": a["max_batches"], "batches_made": len(a["spent"]),
            "spent_today_usd": _spent_today(a, now), "ended": a["ended"], "now_allowed": check(d, now), "can_authorize": {"ok": (w := _why_not(d)) is None, "why": w or ""},
            "kinds": list(AUTONOMOUS_KINDS), "max_hours": MAX_HOURS, "default_hours": DEFAULT_HOURS}


def run(d: str, action: str, x: dict) -> dict:
    if action == "status":
        return status(d)
    if action == "authorize":
        return authorize(d, str(x.get("who") or "filmmaker"), x.get("daily_cap_usd"), x.get("max_batches"), x.get("hours", DEFAULT_HOURS))
    if action == "halt":
        return halt(d, str(x.get("why") or "halted by the filmmaker"))
    if action == "step":
        return step(d)
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-autonomy")
    ap.add_argument("action", choices=["status", "authorize", "halt", "step"])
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
