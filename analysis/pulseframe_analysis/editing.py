"""Editing on the song's grid: rolling edits of the cut between two shots, and a small free recipe for a shot (reverse, freeze). See ADR-12 in docs/architecture/09-decisions.md.

The song is the clock: every shot occupies an exact [start, end) of the master song, in whole frames. So nothing here ripples. A rolling edit moves the cut between two neighbouring shots (one's
end and the other's start move together), which keeps the film's length and the master audio exactly as they were. Cut points can snap to the song's own marks (beats, downbeats, section
starts, lyric lines). A shot's recipe is applied when the film is put together and never touches a take; speed and the take window already live in fit.py and are not repeated here.

  <project>/editing/editing.json  {"schema": 1, "revision": n, "shots": {"S01-01": {"reverse": true, "freeze": {"where": "end", "seconds": 0.8}}}, "history": [...], "redo": [...]}

Every edit writes down what it changed and what it was before, so it can be undone; an undo (or a redo) puts back only what is still as the edit left it, and says so when it is not. Free: nothing
here sends anything or costs anything.

  python -m pulseframe_analysis.editing <state|move_cut|step_cut|set_recipe|clear_recipe|undo|redo> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time

from .projectlock import locked
from .projectlock import writes
from .projectlock import replace_keeping_damaged

SCHEMA = 1
FPS = 24
MIN_SHOT_S = 0.5            # a shot keeps at least this much of the song
SNAP_S = 0.25               # a cut within this of a mark of the song snaps to it, when snapping is on
HISTORY = 60
FREEZE_WHERE = ("start", "end")
UNITS = ("beat", "downbeat", "phrase", "frame")
MIN_FREEZE_S, KEEP_MOVING_S = 0.1, 0.25


def root(d: str) -> str:
    return os.path.join(d, "editing")


def _path(d: str) -> str:
    return os.path.join(root(d), "editing.json")


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError, RecursionError):
        return default


def _write(path: str, data) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    for i in range(40):
        try:
            replace_keeping_damaged(tmp, path)
            return
        except PermissionError:
            if i == 39:
                raise
            time.sleep(0.05)


def _num(v, lo: float, hi: float, default: float) -> float:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return default
    return default if not math.isfinite(x) else max(lo, min(hi, x))


# ---------------------------------------------------------------- the record

def clean_recipe(raw, slot_s: float | None = None) -> dict:
    """A shot's recipe made safe: reverse, freeze and close-ups on the beat, each inside its limits. A freeze never takes more than the shot can spare."""
    raw = raw if isinstance(raw, dict) else {}
    out: dict = {}
    if raw.get("reverse") is True:
        out["reverse"] = True
    fz = raw.get("freeze")
    if isinstance(fz, dict) and fz.get("where") in FREEZE_WHERE:
        top = max(MIN_FREEZE_S, (slot_s - KEEP_MOVING_S) if slot_s else 30.0)
        sec = round(_num(fz.get("seconds"), 0.0, min(top, 30.0), 0.0), 3)
        if sec >= MIN_FREEZE_S:
            out["freeze"] = {"where": fz["where"], "seconds": sec}
    from . import beatcuts
    punch = raw.get("punch")
    if isinstance(punch, dict) and punch.get("every") in beatcuts.EVERY:
        out["punch"] = {"every": punch["every"], "zoom": round(_num(punch.get("zoom"), beatcuts.MIN_ZOOM, beatcuts.MAX_ZOOM, 1.2), 3)}
    return out


def load(d: str) -> dict:
    s = _read(_path(d), {})
    s = s if isinstance(s, dict) else {}
    if isinstance(s.get("schema"), int) and not isinstance(s.get("schema"), bool) and s["schema"] > SCHEMA:
        raise SystemExit("This project's edits were made by a newer Pulseframe. Update Pulseframe to open them; nothing has been changed.")
    shots = {str(k)[:40]: r for k, v in (s.get("shots") if isinstance(s.get("shots"), dict) else {}).items() if (r := clean_recipe(v))}
    hist = [h for h in (s.get("history") if isinstance(s.get("history"), list) else []) if isinstance(h, dict)][-HISTORY:]
    redo = [h for h in (s.get("redo") if isinstance(s.get("redo"), list) else []) if isinstance(h, dict)][-HISTORY:]
    rev = s.get("revision")
    ok = isinstance(rev, (int, float)) and not isinstance(rev, bool) and math.isfinite(rev) and 0 <= rev <= 1_000_000_000          # a hostile number must never break the export
    return {"schema": SCHEMA, "revision": int(rev) if ok else 0, "shots": shots, "history": hist, "redo": redo}


def recipe_for(d: str, shot_id: str) -> dict:
    """What the export does to this shot besides playing its take ({} for every shot of every project that was never edited)."""
    if not os.path.isfile(_path(d)):
        return {}
    return load(d)["shots"].get(shot_id, {})


# ---------------------------------------------------------------- the plan and the song

def _plan(d: str) -> tuple[str, dict]:
    from .planio import load_plan
    return load_plan(d)


def _ordered(plan: dict) -> list[tuple[dict, dict]]:
    return sorted(((sh, sc) for sc in plan.get("scenes", []) for sh in sc.get("shots", []) if isinstance(sh, dict) and sh.get("id")), key=lambda x: float(x[0].get("start") or 0))


def _frame(t: float) -> float:
    return round(round(t * FPS) / FPS, 4)


def grid_points(d: str) -> list[dict]:
    """The song's own marks a cut can land on: beats, downbeats, where each section starts and where each lyric line starts. In time order, each with its kind."""
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    pts: dict[float, str] = {}
    for kind, items in (("beat", sm.get("beats")), ("downbeat", sm.get("downbeats"))):
        for t in items if isinstance(items, list) else []:
            if isinstance(t, (int, float)) and not isinstance(t, bool) and math.isfinite(t):
                pts[round(float(t), 3)] = kind
    for kind, items in (("section", sm.get("sections")), ("line", sm.get("lyrics"))):
        for it in items if isinstance(items, list) else []:
            t = it.get("start") if isinstance(it, dict) else None
            if isinstance(t, (int, float)) and not isinstance(t, bool) and math.isfinite(t):
                pts[round(float(t), 3)] = kind
    return [{"t": t, "kind": k} for t, k in sorted(pts.items())]


def snap_to(t: float, pts: list[dict], tol: float = SNAP_S) -> tuple[float, str | None]:
    """The nearest mark of the song within `tol` seconds, or the time itself."""
    best = min(pts, key=lambda p: abs(p["t"] - t), default=None)
    return (best["t"], best["kind"]) if best and abs(best["t"] - t) <= tol else (t, None)


def _pair(plan: dict, left: str, right: str) -> tuple[dict, dict, dict, dict]:
    rows = {sh["id"]: (sh, sc) for sh, sc in _ordered(plan)}
    if left not in rows or right not in rows:
        raise SystemExit("One of those shots is not in the film.")
    (a, sa), (b, sb) = rows[left], rows[right]
    if abs(float(a["end"]) - float(b["start"])) > 0.02 or float(a["start"]) >= float(b["start"]):
        raise SystemExit("Those two shots do not meet: a cut can only move between neighbours.")
    return a, b, sa, sb


def cuts(d: str) -> list[dict]:
    """Every cut between two shots that meet, with the length of each side."""
    _, plan = _plan(d)
    rows = _ordered(plan)
    out = []
    for (a, _sa), (b, _sb) in zip(rows, rows[1:]):
        if abs(float(a["end"]) - float(b["start"])) <= 0.02:
            at = float(b["start"])
            out.append({"left": a["id"], "right": b["id"], "at": round(at, 3), "left_s": round(at - float(a["start"]), 3), "right_s": round(float(b["end"]) - at, 3)})
    return out


# ---------------------------------------------------------------- one edit, recorded

def _record(cur: dict, entry: dict) -> None:
    cur["redo"] = []
    cur["revision"] += 1
    cur["history"] = (cur["history"] + [{"rev": cur["revision"], "at": int(time.time()), **entry}])[-HISTORY:]


def _set_cut(plan: dict, a: dict, b: dict, sa: dict, sb: dict, t: float) -> None:
    now = int(time.time())
    a["end"], b["start"] = t, t
    for sh in (a, b):
        if "duration_seconds" in sh:
            sh["duration_seconds"] = round(float(sh["end"]) - float(sh["start"]), 3)
        sh["revised"] = now
    if sa is not sb:                                  # a cut between two scenes moves the scenes' edges with it
        sa["end"], sb["start"] = t, t


def move_cut(d: str, left: str, right: str, to: float, snap: bool = True) -> dict:
    """A rolling edit: the cut between two neighbouring shots goes to `to` (snapped to a mark of the song if asked, in whole frames, and never leaving either shot under half a second).
    The film's length and the song are untouched."""
    try:
        want = float(to)
    except (TypeError, ValueError):
        raise SystemExit("Say where the cut should go, in seconds.")
    if not math.isfinite(want):
        raise SystemExit("Say where the cut should go, in seconds.")
    with locked(d):
        name, plan = _plan(d)
        a, b, sa, sb = _pair(plan, str(left), str(right))
        old = float(a["end"])
        mark = None
        if snap:
            want, mark = snap_to(want, grid_points(d))
        lo, hi = float(a["start"]) + MIN_SHOT_S, float(b["end"]) - MIN_SHOT_S
        if lo > hi:
            raise SystemExit("These two shots are too short to move the cut between them.")
        t = _frame(max(lo, min(hi, want)))
        if abs(t - old) < 1e-6:
            return state(d)
        total = float(b["end"]) - float(a["start"])
        _set_cut(plan, a, b, sa, sb, t)
        assert abs((float(b["end"]) - float(a["start"])) - total) < 1e-6          # a rolling edit never changes what the two shots hold between them
        _write(os.path.join(d, f"{name}.json"), plan)
        cur = load(d)
        _record(cur, {"kind": "cut", "left": a["id"], "right": b["id"], "before": round(old, 4), "after": t, "mark": mark,
                      "what": f"moved the cut between {a['id']} and {b['id']} to {t:.2f} s"})
        _write(_path(d), cur)
    return state(d)


def step_cut(d: str, left: str, right: str, direction: int, unit: str = "beat") -> dict:
    """Move a cut to the next mark of the song before or after it (`unit` beat, downbeat, phrase) or by one frame."""
    if unit not in UNITS:
        raise SystemExit("Step by a beat, a bar (downbeat), a phrase or a frame.")
    step = -1 if direction < 0 else 1
    _, plan = _plan(d)
    a, b, _sa, _sb = _pair(plan, str(left), str(right))
    now = float(a["end"])
    if unit == "frame":
        return move_cut(d, left, right, now + step / FPS, snap=False)
    kinds = {"beat": ("beat", "downbeat"), "downbeat": ("downbeat",), "phrase": ("section", "line")}[unit]
    pts = [p["t"] for p in grid_points(d) if p["kind"] in kinds]
    cand = [t for t in pts if (t > now + 0.02 if step > 0 else t < now - 0.02)]
    if not cand:
        raise SystemExit("There is no further mark of the song in that direction.")
    return move_cut(d, left, right, min(cand) if step > 0 else max(cand), snap=False)


def set_recipe(d: str, shot_id: str, reverse=None, freeze=None, punch=None) -> dict:
    """A shot's recipe: play its take in reverse, and/or hold the picture still for a while at the start or the end. Replaces what was there; pass nothing to leave a part as it is."""
    with locked(d):
        _, plan = _plan(d)
        row = next((sh for sh, _sc in _ordered(plan) if sh["id"] == shot_id), None)
        if row is None:
            raise SystemExit("That shot is not in the film.")
        slot = float(row["end"]) - float(row["start"])
        cur = load(d)
        old = dict(cur["shots"].get(shot_id, {}))
        new = dict(old)
        if reverse is not None:
            new.pop("reverse", None)
            new.update({"reverse": True} if reverse else {})
        if freeze is not None:
            new.pop("freeze", None)
            if freeze:
                new.update(clean_recipe({"freeze": freeze}, slot))
        if punch is not None:
            new.pop("punch", None)
            if punch:
                new.update(clean_recipe({"punch": punch}))
                from . import beatcuts
                if "punch" in new and not beatcuts.punch_frames(d, float(row["start"]), int(round(slot * FPS)), new["punch"]["every"]):
                    raise SystemExit("No mark of the song falls inside this shot, so there is nowhere to cut. Cut on each beat instead, or pick a longer shot.")
        new = clean_recipe(new, slot)
        if new == old:
            return state(d)
        if new:
            cur["shots"][shot_id] = new
        else:
            cur["shots"].pop(shot_id, None)
        _record(cur, {"kind": "recipe", "shot": shot_id, "before": old, "after": new, "what": f"changed the treatment of {shot_id}"})
        _write(_path(d), cur)
    return state(d)


def clear_recipe(d: str, shot_id: str) -> dict:
    return set_recipe(d, shot_id, reverse=False, freeze={}, punch={})


# ---------------------------------------------------------------- undo and redo

def _finite(v) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


@writes
def _apply(d: str, entry: dict, which: str, other: str) -> None:
    """Put `which` ('before' or 'after') back, but only where the project is still as `other` left it. The record may have come from a shared project, so every value is checked as if it were new."""
    if entry.get("kind") == "cut":
        name, plan = _plan(d)
        a, b, sa, sb = _pair(plan, str(entry.get("left")), str(entry.get("right")))
        was, back = _finite(entry.get(other)), _finite(entry.get(which))
        if was is None or back is None:
            raise SystemExit("That step in the record is damaged and cannot be put back.")
        if abs(float(a["end"]) - was) > 0.02:
            raise SystemExit(f"The cut between {a['id']} and {b['id']} has been moved again since, so it is left where it is now.")
        if not (float(a["start"]) + MIN_SHOT_S - 0.02 <= back <= float(b["end"]) - MIN_SHOT_S + 0.02):
            raise SystemExit("That step would leave a shot too short, so it is not put back.")
        _set_cut(plan, a, b, sa, sb, round(back, 4))                      # exactly what it was: a plan's times need not fall on a frame, and undo must not nudge them
        _write(os.path.join(d, f"{name}.json"), plan)
    elif entry.get("kind") == "recipe":
        cur = load(d)
        sid = str(entry.get("shot"))[:40]
        row = next((sh for sh, _sc in _ordered(_plan(d)[1]) if sh["id"] == sid), None)
        if row is None:
            raise SystemExit("That shot is not in the film any more, so its treatment is not put back.")
        slot = float(row["end"]) - float(row["start"])
        if cur["shots"].get(sid, {}) != clean_recipe(entry.get(other), slot):
            raise SystemExit(f"The treatment of {sid} has been changed again since, so it is left as it is now.")
        val = clean_recipe(entry.get(which), slot)
        if val:
            cur["shots"][sid] = val
        else:
            cur["shots"].pop(sid, None)
        _write(_path(d), cur)
    else:
        raise SystemExit("That step cannot be put back.")


def undo(d: str) -> dict:
    with locked(d):
        cur = load(d)
        if not cur["history"]:
            raise SystemExit("There is nothing to undo.")
        entry = cur["history"][-1]
        _apply(d, entry, "before", "after")
        cur = load(d)                                       # a recipe undo rewrote the file: read it again before noting the step
        cur["history"] = cur["history"][:-1]
        cur["redo"] = (cur["redo"] + [entry])[-HISTORY:]
        cur["revision"] = max(0, cur["revision"] - 1)
        _write(_path(d), cur)
    return state(d)


def redo(d: str) -> dict:
    with locked(d):
        cur = load(d)
        if not cur["redo"]:
            raise SystemExit("There is nothing to do again.")
        entry = cur["redo"][-1]
        _apply(d, entry, "after", "before")
        cur = load(d)
        cur["redo"] = cur["redo"][:-1]
        cur["history"] = (cur["history"] + [entry])[-HISTORY:]
        cur["revision"] += 1
        _write(_path(d), cur)
    return state(d)


# ---------------------------------------------------------------- what the screen shows

def state(d: str) -> dict:
    takes: dict = {}
    try:
        from .beatcuts import switchable
        from .library import chosen_take
        name, plan = _plan(d)
        jobs = (_read(os.path.join(d, "jobs.json"), {}) or {}).get("jobs") or []
        for sh, _sc in _ordered(plan):
            found = switchable(d, sh["id"], name, jobs)
            if len(found) > 1:
                used = chosen_take(d, sh["id"], name, [t["job"] for t in found])
                takes[sh["id"]] = [{"id": t["id"], "model": t["model"], "created": t["created"], "output": t["job"]["output"], "in_use": bool(used) and used["id"] == t["id"]} for t in found]
    except SystemExit:
        takes = {}
    try:
        rows = cuts(d)
        shots = [{"id": sh["id"], "start": round(float(sh["start"]), 3), "end": round(float(sh["end"]), 3), "scene": sc.get("number")} for sh, sc in _ordered(_plan(d)[1])]
    except SystemExit:
        rows, shots = [], []
    cur = load(d)
    return {"takes": takes, "revision": cur["revision"], "cuts": rows, "shots": shots, "recipes": cur["shots"], "grid": grid_points(d) if rows else [],
            "history": [{"rev": h.get("rev"), "at": h.get("at"), "what": h.get("what")} for h in cur["history"]][-10:], "can_undo": bool(cur["history"]), "can_redo": bool(cur["redo"]),
            "snap_s": SNAP_S, "min_shot_s": MIN_SHOT_S, "total_s": round(max((s["end"] for s in shots), default=0.0), 3)}


ACTIONS = ["state", "move_cut", "step_cut", "set_recipe", "clear_recipe", "switch_takes", "undo", "redo"]


def run(d: str, action: str, x: dict) -> dict:
    if action == "state":
        return state(d)
    if action == "move_cut":
        return move_cut(d, str(x.get("left", "")), str(x.get("right", "")), x.get("to"), x.get("snap", True) is not False)
    if action == "step_cut":
        return step_cut(d, str(x.get("left", "")), str(x.get("right", "")), int(x.get("direction", 1) or 1), str(x.get("unit", "beat")))
    if action == "set_recipe":
        return set_recipe(d, str(x.get("shot", "")), x.get("reverse"), x.get("freeze"), x.get("punch"))
    if action == "clear_recipe":
        return clear_recipe(d, str(x.get("shot", "")))
    if action == "switch_takes":
        from .beatcuts import switch_takes
        made = switch_takes(d, str(x.get("shot", "")), x.get("takes"), str(x.get("every", "bar")))
        return {**state(d), "made": made}
    if action == "undo":
        return undo(d)
    if action == "redo":
        return redo(d)
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-editing")
    ap.add_argument("action", choices=["state", "move_cut", "step_cut", "set_recipe", "clear_recipe", "switch_takes", "undo", "redo"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        print(json.dumps({"event": "result", "data": run(a.project, a.action, x if isinstance(x, dict) else {})}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"Editing stopped: {str(e)[:160]}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
