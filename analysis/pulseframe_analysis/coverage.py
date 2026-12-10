"""The coverage plan: an editable brief and, for each stretch of the song, what is meant to be on screen (the performance, B-roll, graphics or a composite), kept as data.

It is a plan, not a program: nothing here renders, charges, places or runs anything. The text a person or an AI writes into it (a brief, a purpose, a note) is stored and shown, and is never
read as an instruction. Turning an interval into B-roll shots and clips is done by the timeline tools, one reviewed step at a time. `validate` says where the plan and the timeline disagree.

  python -m pulseframe_analysis.coverage <get|set_brief|add|update|remove|validate> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from .projectlock import locked, replace_keeping_damaged

PURPOSES = ("performance", "broll", "graphics", "composite")
INTERPRETATIONS = ("literal", "symbolic", "mixed")
MAX_INTERVALS = 300
FPS = 24


def _p(d: str) -> str:
    return os.path.join(d, "coverage.json")


def _write(d: str, data: dict) -> None:
    tmp = f"{_p(d)}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, _p(d))


def load(d: str) -> dict:
    if not os.path.exists(_p(d)):
        return {"schema": 1, "revision": 0, "brief": "", "interpretation": "mixed", "next": 1, "intervals": []}
    try:
        with open(_p(d), encoding="utf-8") as f:
            c = json.load(f)
    except (OSError, ValueError):
        raise SystemExit("This project's coverage plan cannot be read, so nothing was changed.") from None
    if not isinstance(c, dict) or c.get("schema") != 1 or not isinstance(c.get("intervals"), list):
        raise SystemExit("This project's coverage plan is not in a form this version understands, so nothing was changed.")
    return c


def _text(v, n: int) -> str:
    return " ".join(str(v or "").split())[:n]


def _duration(d: str) -> float:
    try:
        with open(os.path.join(d, "songmap.json"), encoding="utf-8") as f:
            return float(json.load(f)["duration"])
    except (OSError, ValueError, KeyError, TypeError):
        raise SystemExit("This project needs a song map before it has a coverage plan.") from None


def _clean(d: str, f: dict, old: dict | None = None) -> dict:
    o = dict(old or {})
    for k, v in f.items():
        if k in ("start", "end", "anchor_s"):
            try:
                o[k] = round(float(v), 3)
            except (TypeError, ValueError):
                raise SystemExit(f"{k} needs a number of seconds.") from None
        elif k == "purpose":
            if v not in PURPOSES:
                raise SystemExit(f"purpose is one of {', '.join(PURPOSES)}.")
            o[k] = v
        elif k == "interpretation":
            if v not in INTERPRETATIONS:
                raise SystemExit(f"interpretation is one of {', '.join(INTERPRETATIONS)}.")
            o[k] = v
        elif k in ("brief", "camera", "action", "note"):
            o[k] = _text(v, 600)
        elif k in ("assets", "depends_on", "sources"):
            o[k] = [_text(x, 60) for x in (v if isinstance(v, list) else [])][:12]
        else:
            raise SystemExit(f"{k} is not a coverage field.")
    dur = _duration(d)
    if "start" in o and "end" in o and not (0 <= o["start"] < o["end"] <= dur + 0.001):
        raise SystemExit(f"An interval runs from 0 to {dur:.1f} s and must end after it starts.")
    return o


def get(d: str) -> dict:
    c = load(d)
    return {**{k: v for k, v in c.items() if k != "next"}, "duration": _duration(d)}


def set_brief(d: str, brief: str | None = None, interpretation: str | None = None) -> dict:
    """The editable brief and how lyrics are read: literal (what the words say), symbolic (what they mean) or mixed."""
    with locked(d):
        c = load(d)
        if brief is not None:
            c["brief"] = _text(brief, 4000)
        if interpretation is not None:
            if interpretation not in INTERPRETATIONS:
                raise SystemExit(f"interpretation is one of {', '.join(INTERPRETATIONS)}.")
            c["interpretation"] = interpretation
        c["revision"] += 1
        _write(d, c)
    return {"revision": c["revision"]}


def add(d: str, **f) -> dict:
    with locked(d):
        c = load(d)
        if len(c["intervals"]) >= MAX_INTERVALS:
            raise SystemExit("That is as many intervals as one plan holds.")
        if "start" not in f or "end" not in f or "purpose" not in f:
            raise SystemExit("An interval needs start, end and purpose.")
        iv = _clean(d, f)
        iv.setdefault("interpretation", c["interpretation"])
        iv["id"] = f"V{int(c.get('next', 1)):03d}"
        c["next"] = int(c.get("next", 1)) + 1
        c["intervals"].append(iv)
        c["intervals"].sort(key=lambda x: (x["start"], x["id"]))
        c["revision"] += 1
        _write(d, c)
    return {"interval": iv["id"], "revision": c["revision"]}


def update(d: str, iid: str, base_revision: int | None = None, **f) -> dict:
    """Change one interval. `base_revision` is the plan's revision the caller read: if the plan has changed since, nothing is changed (a stale plan never overwrites a newer edit)."""
    with locked(d):
        c = load(d)
        if base_revision is not None and int(base_revision) != c["revision"]:
            raise SystemExit("The coverage plan changed after you read it, so nothing was changed. Read it again.")
        iv = next((x for x in c["intervals"] if x["id"] == iid), None)
        if not iv:
            raise SystemExit("There is no such interval.")
        iv.update(_clean(d, f, iv))
        c["intervals"].sort(key=lambda x: (x["start"], x["id"]))
        c["revision"] += 1
        _write(d, c)
    return {"interval": iid, "revision": c["revision"]}


def remove(d: str, iid: str) -> dict:
    with locked(d):
        c = load(d)
        if not any(x["id"] == iid for x in c["intervals"]):
            raise SystemExit("There is no such interval.")
        c["intervals"] = [x for x in c["intervals"] if x["id"] != iid]
        c["revision"] += 1
        _write(d, c)
    return {"removed": iid, "revision": c["revision"]}


def validate(d: str) -> dict:
    """Where the plan and the film disagree. Free; changes nothing: [{level, interval, message}] plus a summary of the work each B-roll interval implies."""
    from . import timeline
    c, dur = load(d), _duration(d)
    st = timeline.state(d)
    out, work = [], []
    ivs = sorted(c["intervals"], key=lambda x: x["start"])
    for a, b in zip(ivs, ivs[1:]):
        if b["start"] < a["end"] - 0.001 and a["purpose"] == b["purpose"]:
            out.append({"level": "warn", "interval": b["id"], "message": f"Overlaps {a['id']} with the same purpose ({a['purpose']})."})
    cur = 0.0
    for iv in ivs:
        if iv["start"] > cur + 0.5:
            out.append({"level": "info", "interval": None, "message": f"Nothing is planned from {cur:.1f} s to {iv['start']:.1f} s."})
        cur = max(cur, iv["end"])
    if cur < dur - 0.5 and ivs:
        out.append({"level": "info", "interval": None, "message": f"Nothing is planned from {cur:.1f} s to the end ({dur:.1f} s)."})
    for iv in ivs:
        if iv["purpose"] != "broll":
            continue
        clips = [x for x in st["clips"] if x["at_s"] < iv["end"] - 0.001 and x["at_s"] + x["seconds"] > iv["start"] + 0.001]
        sources = {x["source"] for x in clips}
        no_take = sorted({x["source"] for x in clips if x["take"] != "ready"})
        covered = sum(min(x["at_s"] + x["seconds"], iv["end"]) - max(x["at_s"], iv["start"]) for x in clips)
        work.append({"interval": iv["id"], "seconds": round(iv["end"] - iv["start"], 2), "clips": len(clips), "sources": len(sources), "sources_without_take": no_take,
                     "seconds_not_covered": round(max(0.0, iv["end"] - iv["start"] - covered), 2)})
        if not clips:
            out.append({"level": "warn", "interval": iv["id"], "message": "A B-roll interval with no clip on the timeline yet."})
        elif no_take:
            out.append({"level": "info", "interval": iv["id"], "message": f"Clips here use shots with no take yet: {', '.join(no_take)}. Making a take shows its price first."})
    return {"revision": c["revision"], "findings": out, "work": work, "spends_nothing": True}


def run(d: str, action: str, x: dict) -> dict:
    if action == "get":
        return get(d)
    if action == "set_brief":
        return set_brief(d, x.get("brief"), x.get("interpretation"))
    if action == "add":
        return add(d, **x)
    if action == "update":
        return update(d, str(x.get("id")), x.get("base_revision"), **{k: v for k, v in x.items() if k not in ("id", "base_revision")})
    if action == "remove":
        return remove(d, str(x.get("id")))
    if action == "validate":
        return validate(d)
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-coverage")
    ap.add_argument("action", choices=["get", "set_brief", "add", "update", "remove", "validate"])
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
