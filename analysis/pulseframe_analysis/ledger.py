"""The production agreement and the budget ledger (PR 4a: no autonomy, no rendering).

AGREEMENT  what the filmmaker allows a supervised production to do: a spending cap, the most one batch may cost, how many retries a shot gets, which services and kinds of work are allowed,
           the margin put on every estimate, and where it must stop and ask. Anyone (an agent too) may PROPOSE terms; only `sign` (the filmmaker, in the app or on the command line) makes them
           binding, and any change after signing makes it a draft again.
LEDGER     reservations. Before anything is queued, the work is RESERVED here: under the project's write lock the ledger adds up what the project has spent, what is queued or being sent, what is
           uncertain and what other open reservations hold, and refuses a reservation that (with the margin) does not fit. Because the check and the write happen inside one lock (across threads and
           processes), two callers cannot both take the last dollar. Nothing here sends, queues, renders or charges: it only says yes or no, in words, and remembers.

An unknown price is never taken as free: the caller must give an estimate, or the answer is "ask". A reservation that is not turned into jobs (a crash between the two) becomes UNCERTAIN: it keeps
holding its money and is never released or repeated by itself; only the filmmaker resolves it. The same idempotency key never reserves twice.

  python -m pulseframe_analysis.ledger <status|get|set|sign|reserve|commit|release|resolve|reconcile> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
import uuid

from .projectlock import locked, replace_keeping_damaged

PROVIDERS = ("fal", "kie", "google", "openai")
KINDS = ("image", "video", "lipsync")
CHECKPOINTS = ("before_first_spend", "each_scene", "before_export")
CAP_RANGE = (1.0, 500.0)
STALE_S = 600           # a reservation that was never turned into jobs for this long is uncertain
MAX_ITEMS = 60
MAX_RESERVATIONS = 2000


def _p(d: str, n: str) -> str:
    return os.path.join(d, n)


def _read(path: str):
    if not os.path.exists(path):
        return None
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        raise SystemExit(f"{os.path.basename(path)} cannot be read, so nothing was changed.") from None


def _write(path: str, data) -> None:
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


# ---------------------------------------------------------------- agreement

TERMS = ("cap_usd", "batch_max_usd", "retry_limit", "providers", "kinds", "margin", "checkpoints")


def _fresh_agreement() -> dict:
    return {"schema": 1, "revision": 0, "status": "draft", "signed_fingerprint": None, "signed_at": None, "who": None,
            "cap_usd": 0.0, "batch_max_usd": 0.0, "retry_limit": 1, "providers": [], "kinds": ["image", "video"], "margin": 1.25, "checkpoints": ["before_first_spend"]}


def _fingerprint(a: dict) -> str:
    return hashlib.sha256(json.dumps({k: a.get(k) for k in TERMS}, sort_keys=True).encode()).hexdigest()[:16]


def agreement(d: str) -> dict:
    a = _read(_p(d, "agreement.json")) or _fresh_agreement()
    if not isinstance(a, dict) or a.get("schema") != 1:
        raise SystemExit("agreement.json is not in a form this version understands, so nothing was changed.")
    return a


def binding(d: str) -> dict | None:
    """The agreement, only if it is signed and its terms are exactly what was signed."""
    a = agreement(d)
    return a if a.get("status") == "signed" and a.get("signed_fingerprint") == _fingerprint(a) else None


def _num(v, lo, hi, what):
    try:
        v = float(v)
    except (TypeError, ValueError):
        raise SystemExit(f"{what} needs a number.") from None
    if not (lo <= v <= hi) or v != v:
        raise SystemExit(f"{what} is between {lo:g} and {hi:g}.")
    return v


def set_terms(d: str, who: str = "filmmaker", **t) -> dict:
    """Propose or change terms. Always leaves the agreement a draft: signing is a separate act."""
    bad = [k for k in t if k not in TERMS]
    if bad:
        raise SystemExit(f"These are not terms of the agreement: {', '.join(bad)}.")
    with locked(d):
        a = agreement(d)
        for k, v in t.items():
            if k == "cap_usd":
                a[k] = _num(v, *CAP_RANGE, "The cap")
            elif k == "batch_max_usd":
                a[k] = _num(v, 0.5, CAP_RANGE[1], "The most one batch may cost")
            elif k == "retry_limit":
                a[k] = int(_num(v, 0, 5, "Retries"))
            elif k == "margin":
                a[k] = _num(v, 1.0, 2.0, "The margin")
            elif k in ("providers", "kinds", "checkpoints"):
                allowed = {"providers": PROVIDERS, "kinds": KINDS, "checkpoints": CHECKPOINTS}[k]
                if not isinstance(v, list) or any(x not in allowed for x in v):
                    raise SystemExit(f"{k} are chosen from: {', '.join(allowed)}.")
                a[k] = sorted(set(v), key=allowed.index)
        if a["batch_max_usd"] > a["cap_usd"] > 0:
            raise SystemExit("One batch cannot be allowed to cost more than the whole cap.")
        a.update(revision=int(a["revision"]) + 1, status="draft", signed_fingerprint=None, signed_at=None, who=str(who)[:40])
        _write(_p(d, "agreement.json"), a)
    return {"revision": a["revision"], "status": "draft", "message": "Not binding yet: the filmmaker must sign it."}


def sign(d: str) -> dict:
    """The filmmaker makes the terms binding. Needs a cap, a batch limit and at least one service."""
    with locked(d):
        a = agreement(d)
        if not (a["cap_usd"] > 0 and a["batch_max_usd"] > 0 and a["providers"]):
            raise SystemExit("Set a cap, the most one batch may cost, and at least one service before signing.")
        a.update(status="signed", signed_fingerprint=_fingerprint(a), signed_at=int(time.time()))
        _write(_p(d, "agreement.json"), a)
    return {"status": "signed", "revision": a["revision"]}


# ---------------------------------------------------------------- the ledger

def _book(d: str) -> dict:
    b = _read(_p(d, "ledger.json")) or {"schema": 1, "reservations": []}
    if not isinstance(b, dict) or not isinstance(b.get("reservations"), list):
        raise SystemExit("ledger.json is damaged, so nothing was changed.")
    return b


def _counts(r: dict) -> bool:
    return r["state"] in ("reserved", "uncertain")


def _money(d: str) -> tuple[float, float]:
    """(charged, committed) over the whole project, jobs only. Unreadable jobs raise: nothing is reserved on a guess."""
    from . import overnight
    try:
        return overnight._ledger(d, {"series": 0})
    except overnight.LedgerUnreadable as e:
        raise SystemExit(str(e)) from None


def status(d: str) -> dict:
    a, b = agreement(d), _book(d)
    charged, committed = _money(d)
    held = round(sum(float(r["usd"]) for r in b["reservations"] if _counts(r)), 2)
    cap = float(a["cap_usd"])
    return {"agreement": {k: a.get(k) for k in ("status", "revision", *TERMS)}, "binding": binding(d) is not None, "charged_usd": charged, "committed_usd": committed, "held_usd": held,
            "room_usd": round(max(0.0, cap - committed - held), 2), "uncertain": [r for r in b["reservations"] if r["state"] == "uncertain"],
            "open": [r for r in b["reservations"] if r["state"] == "reserved"]}


def _coverage_revision(d: str):
    p = _p(d, "coverage.json")
    return (_read(p) or {}).get("revision") if os.path.exists(p) else None


def reserve(d: str, owner: str, items: list[dict], key: str, plan_revision: int | None = None) -> dict:
    """Ask to spend. items: [{shot, kind, provider, est_usd}]. Answers {ok, reservation} or raises with the reason. Nothing is queued."""
    if not isinstance(items, list) or not items or len(items) > MAX_ITEMS:
        raise SystemExit(f"A reservation holds between 1 and {MAX_ITEMS} pieces of work.")
    if not isinstance(key, str) or not (4 <= len(key) <= 80):
        raise SystemExit("A reservation needs an idempotency key of 4 to 80 characters.")
    with locked(d):
        b = _book(d)
        same = next((r for r in b["reservations"] if r["key"] == key), None)
        if same:
            return {"ok": True, "reservation": same, "duplicate": True}
        a = binding(d)
        if not a:
            raise SystemExit("There is no signed production agreement (or its terms changed after signing). Ask the filmmaker to sign it first.")
        if plan_revision is not None and _coverage_revision(d) != plan_revision:
            raise SystemExit("The coverage plan changed after this work was planned, so nothing was reserved. Plan it again.")
        clean, total = [], 0.0
        for it in items:
            if not isinstance(it, dict) or set(it) - {"shot", "kind", "provider", "est_usd"}:
                raise SystemExit("Each piece of work is {shot, kind, provider, est_usd}.")
            shot, kind, prov = str(it.get("shot", ""))[:32], it.get("kind"), it.get("provider")
            if prov not in a["providers"]:
                raise SystemExit(f"{prov} is not a service the agreement allows.")
            if kind not in a["kinds"]:
                raise SystemExit(f"{kind} work is not allowed by the agreement.")
            try:
                est = float(it.get("est_usd"))
            except (TypeError, ValueError):
                est = 0.0
            if not est > 0 or est != est or est == float("inf"):
                raise SystemExit(f"The price of {shot} is not known, so it is not reserved. Ask the filmmaker.")
            clean.append({"shot": shot, "kind": kind, "provider": prov, "est_usd": round(est, 4)})
            total += est
        mine = {}
        for c in clean:
            mine[(c["shot"], c["kind"])] = mine.get((c["shot"], c["kind"]), 0) + 1
        prior = _attempts(d, b)
        for (shot, kind), n in mine.items():
            if prior.get((shot, kind), 0) + n > 1 + int(a["retry_limit"]):
                raise SystemExit(f"{shot} has already been tried {prior.get((shot, kind), 0)} time(s) and the agreement allows {1 + int(a['retry_limit'])}. Ask the filmmaker.")
        need = round(total * float(a["margin"]), 2)
        if need > float(a["batch_max_usd"]) + 1e-9:
            raise SystemExit(f"This batch needs about ${need:.2f} with the margin; the agreement allows ${a['batch_max_usd']:.2f} at a time.")
        _, committed = _money(d)
        held = sum(float(r["usd"]) for r in b["reservations"] if _counts(r))
        if committed + held + need > float(a["cap_usd"]) + 1e-9:
            raise SystemExit(f"It does not fit: ${committed:.2f} is spent or queued and ${held:.2f} is held for other work, so ${need:.2f} more would pass the ${a['cap_usd']:.2f} cap.")
        if len(b["reservations"]) >= MAX_RESERVATIONS:
            b["reservations"] = [r for r in b["reservations"] if _counts(r)] + [r for r in b["reservations"] if not _counts(r)][-500:]
        r = {"id": uuid.uuid4().hex[:10], "key": key, "owner": str(owner)[:40], "items": clean, "usd": need, "state": "reserved", "created": int(time.time()), "plan_revision": plan_revision,
             "agreement_revision": a["revision"], "jobs": []}
        b["reservations"].append(r)
        _write(_p(d, "ledger.json"), b)
    return {"ok": True, "reservation": r, "duplicate": False}


def _attempts(d: str, b: dict) -> dict:
    n: dict = {}
    try:
        jobs = (_read(_p(d, "jobs.json")) or {"jobs": []}).get("jobs", [])
    except AttributeError:
        raise SystemExit("jobs.json is damaged, so what was tried is not known.") from None
    for j in jobs:
        if not isinstance(j, dict) or j.get("provider") in ("comfyui", "own") or (j.get("state") == "dismissed" and not j.get("provider_job_id")):
            continue                                    # free work, and work put away before it was sent, is not a try
        k = (j.get("shot_id"), j.get("kind", "video"))
        n[k] = n.get(k, 0) + 1
    for r in b["reservations"]:
        if r["state"] in ("reserved", "uncertain"):
            for it in r["items"]:
                n[(it["shot"], it["kind"])] = n.get((it["shot"], it["kind"]), 0) + 1
    return n


def _find(b: dict, rid: str) -> dict:
    r = next((x for x in b["reservations"] if x["id"] == rid), None)
    if not r:
        raise SystemExit("There is no such reservation.")
    return r


def commit(d: str, rid: str, jobs: list[str]) -> dict:
    """The work was queued as these jobs: from now the jobs hold the money (not the reservation)."""
    with locked(d):
        b = _book(d)
        r = _find(b, rid)
        if r["state"] != "reserved":
            raise SystemExit(f"That reservation is {r['state']}, so it cannot be committed.")
        r.update(state="committed", jobs=[str(j)[:40] for j in jobs][:MAX_ITEMS], committed=int(time.time()))
        _write(_p(d, "ledger.json"), b)
    return {"committed": rid}


def release(d: str, rid: str, why: str = "") -> dict:
    """Nothing was sent: give the money back. A reservation that might have been sent (uncertain) is not released here."""
    with locked(d):
        b = _book(d)
        r = _find(b, rid)
        if r["state"] != "reserved":
            raise SystemExit(f"That reservation is {r['state']}; only an open one is released here.")
        r.update(state="released", why=str(why)[:200], released=int(time.time()))
        _write(_p(d, "ledger.json"), b)
    return {"released": rid}


def reconcile(d: str, now: float | None = None) -> dict:
    """After a restart (or any time): an open reservation that was never committed within STALE_S may have been sent, so it becomes uncertain. It keeps holding its money and nothing repeats it."""
    t = time.time() if now is None else now
    moved = []
    with locked(d):
        b = _book(d)
        for r in b["reservations"]:
            if r["state"] == "reserved" and t - float(r["created"]) > STALE_S:
                r["state"] = "uncertain"
                moved.append(r["id"])
        if moved:
            _write(_p(d, "ledger.json"), b)
    return {"uncertain": moved}


def resolve(d: str, rid: str, outcome: str) -> dict:
    """The filmmaker says what happened to an uncertain reservation: 'not_sent' (released) or 'sent' (the jobs, or the provider's own record, now hold the money: closed as committed)."""
    if outcome not in ("not_sent", "sent"):
        raise SystemExit("The outcome is not_sent or sent.")
    with locked(d):
        b = _book(d)
        r = _find(b, rid)
        if r["state"] != "uncertain":
            raise SystemExit("Only an uncertain reservation is resolved this way.")
        r.update(state="released" if outcome == "not_sent" else "committed", resolved=int(time.time()), why=f"filmmaker: {outcome}")
        _write(_p(d, "ledger.json"), b)
    return {"resolved": rid, "outcome": outcome}


# ---------------------------------------------------------------- command line

def run(d: str, action: str, x: dict) -> dict:
    if action == "status":
        return status(d)
    if action == "get":
        return agreement(d)
    if action == "set":
        return set_terms(d, "filmmaker", **x)
    if action == "sign":
        return sign(d)
    if action == "reserve":
        return reserve(d, str(x.get("owner", "run")), x.get("items"), x.get("key"), x.get("plan_revision"))
    if action == "commit":
        return commit(d, str(x.get("id")), x.get("jobs") or [])
    if action == "release":
        return release(d, str(x.get("id")), x.get("why", ""))
    if action == "resolve":
        return resolve(d, str(x.get("id")), str(x.get("outcome")))
    if action == "reconcile":
        return reconcile(d)
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-ledger")
    ap.add_argument("action", choices=["status", "get", "set", "sign", "reserve", "commit", "release", "resolve", "reconcile"])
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
