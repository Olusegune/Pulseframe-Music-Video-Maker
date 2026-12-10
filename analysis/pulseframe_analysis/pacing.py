"""Pacing: how much a shot can hold, and what to do when its story holds more.

A video model spreads whatever the prompt describes over its whole clip (4 seconds or more), and the film shows only the shot's own, shorter length. So a shot that lists three
things in 2.5 seconds gets them paced across 4: the third lands after the film has cut away. Three habits keep that from happening:

  * the prompt says how long the shot really is and that everything must be finished inside it (timing_line, added to every video prompt whose clip is longer than its shot);
  * a shot is given about MIN_BEAT_S seconds for each thing that happens in it (beat_budget); the Director is told the same and the plan is checked against it;
  * where a shot holds more than its time can carry, the person sees which beats and chooses: keep the one that matters (focus_beat), give the shot more time, or leave it.

  report(d)                 every shot: what happens in it, what its time can hold, what its take shows, and what to do about it
  focus_beat(d, shot, i)    make beat i the only thing the shot's next take is asked for (the person's own words for that take, one undoable step)

  python -m pulseframe_analysis.pacing <report|focus> <project> [--data JSON]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys

MIN_BEAT_S = 1.5            # seconds a visible action needs to read: a gesture, a look, a change
TRANSFORM_BEAT_S = 2.0      # a transformation (someone vanishes, turns to light) needs longer
CLIP_NOTE_S = 0.75          # a clip this much longer than its shot gets the timing line
TRANSFORM = re.compile(r"\b(dissolv\w*|disappear\w*|vanish\w*|fad(?:e|es|ed|ing) (?:away|out|into)|transform\w*|turn(?:s|ed|ing)? (?:in)?to (?:light|dust|smoke|ash|mist)|melt\w*|evaporat\w*|crumbl\w*)\b", re.I)


def beats_of(shot: dict) -> list[str]:
    b = shot.get("beats")
    if isinstance(b, list):
        out = [str(x).strip() for x in b if str(x).strip()]
    elif isinstance(b, str) and b.strip():
        out = [b.strip()]
    else:
        out = []
    return out or ([str(shot["description"]).strip()] if str(shot.get("description") or "").strip() else [])


def beat_seconds(text: str) -> float:
    return TRANSFORM_BEAT_S if TRANSFORM.search(text or "") else MIN_BEAT_S


def needed_seconds(beats: list[str]) -> float:
    return round(sum(beat_seconds(b) for b in beats), 2)


def beat_budget(slot_s: float) -> int:
    """How many things a shot of this length can show and still read."""
    return max(1, int(slot_s // MIN_BEAT_S))


def timing_line(slot_s: float, clip_s: float, keep_moving: bool = False) -> str:
    """For the prompt of a clip that is longer than its shot: the film keeps only the first part, so the action must be finished inside it."""
    if clip_s - slot_s < CLIP_NOTE_S or slot_s <= 0:
        return ""
    if keep_moving:          # a performance does not "finish": asking it to hold a pose is what made singers freeze
        return (f"Timing: only the first {slot_s:.1f} seconds of this clip are used, so the action starts at once and is at full strength within them. "
                "Keep performing at real speed to the very end; no slow motion and no holding a pose.")
    return (f"Timing: only the first {slot_s:.1f} seconds of this clip are used. Everything described above must happen, and be finished, within those first {slot_s:.1f} seconds, "
            "at a natural pace; do not save any action for later in the clip, and hold the final pose once the action is complete.")


def clip_seconds(value) -> float:
    try:
        return float(str(value).rstrip("s"))
    except (TypeError, ValueError):
        return 0.0


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


OPENS_THE_SHOT = re.compile(r"\bmatch cut\b|\bestablishing\b", re.I)
WIDE_FIRST = re.compile(r"^\s*(extreme )?(wide|long|overhead|aerial|master)\b", re.I)
DETAIL = re.compile(r"\b(close-?up|insert|detail|macro)\b", re.I)


def _which(beats: list[str]) -> int:
    """The beat most worth keeping when only one can stay: a transformation if there is one (the moment the shot exists for); the first when it is the picture that opens the shot (a match cut, or a
    wide establishing view followed by a detail); else the last (where the shot lands)."""
    for i, b in enumerate(beats):
        if TRANSFORM.search(b):
            return i
    if beats and (OPENS_THE_SHOT.search(beats[0]) or (WIDE_FIRST.search(beats[0]) and len(beats) == 2 and DETAIL.search(beats[-1]))):
        return 0
    return len(beats) - 1


def focus_text(shot: dict, index: int, slot_s: float) -> str:
    """The words for a take that shows only one beat of the shot, with the people and place kept."""
    beats = beats_of(shot)
    if not 0 <= index < len(beats):
        raise SystemExit("That shot has no such beat.")
    beat = beats[index].rstrip(". ")
    who = ", ".join(shot.get("performers") or [])
    place = str(shot.get("environment") or "").strip().rstrip(".")
    parts = [beat + "."]
    if who:
        parts.append(f"Characters: {who}.")
    if place:
        parts.append(f"Setting: {place}.")
    parts.append("This is the only thing that happens in the shot: one continuous action from start to finish, nothing before it and nothing after it.")
    if TRANSFORM.search(beat):
        parts.append("Show the change itself clearly and slowly enough to read: it begins, happens in full view, and is complete, with nothing left of it by the end of the shot.")
    return " ".join(parts)


def report(d: str) -> dict:
    from . import fit
    from .library import _plan
    plan = _plan(d)[1]
    rows = {r["shot"]: r for r in fit.analyze(d)["rows"]}
    shots = []
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            slot = float(sh["end"]) - float(sh["start"])
            beats = beats_of(sh)
            budget = beat_budget(slot)
            need = needed_seconds(beats)
            r = rows.get(sh["id"]) or {}
            take = (r.get("take") or {}).get("seconds") or 0.0
            issues = []
            if len(beats) > budget and need > slot + 0.25:
                issues.append("too_many_beats")
            if take and take - slot >= CLIP_NOTE_S:
                issues.append("clip_longer")
            if slot < MIN_BEAT_S - 0.05:
                issues.append("short_shot")
            row = {"shot": sh["id"], "scene": sc.get("number"), "start": round(float(sh["start"]), 3), "seconds": round(slot, 2), "beats": beats, "budget": len(beats) if len(beats) <= budget else budget,
                   "fits": len(beats) <= budget or need <= slot + 0.25, "needs_s": need, "take_seconds": take or None, "issues": issues}
            if "too_many_beats" in issues:
                k = _which(beats)
                row["advice"] = {"focus_beat": k, "focus_text": beats[k], "or_lengthen_to_s": need,
                                 "message": f"{len(beats)} things happen in {slot:.1f} s; about {need:.1f} s would let each read. Keep one (suggested: \"{beats[k][:90]}\"), give the shot more time, or split it."}
            shots.append(row)
    flagged = [s for s in shots if "too_many_beats" in s["issues"]]
    return {"shots": shots, "summary": {"shots": len(shots), "too_many_beats": len(flagged), "clip_longer": sum(1 for s in shots if "clip_longer" in s["issues"]),
                                        "short": sum(1 for s in shots if "short_shot" in s["issues"])}}


def focus_beat(d: str, shot_id: str, index: int) -> dict:
    """Ask for one beat only in this shot's next take: the person's own words for the take, saved as one undoable step. Nothing is rendered or billed."""
    from . import compose
    from .library import _plan
    sh = next((s for sc in _plan(d)[1].get("scenes", []) for s in sc.get("shots", []) if s["id"] == shot_id), None)
    if not sh:
        raise SystemExit(f"There is no shot {shot_id}.")
    text = focus_text(sh, int(index), float(sh["end"]) - float(sh["start"]))
    return {"shot": shot_id, "beat": beats_of(sh)[int(index)], **compose.prompt_set(d, shot_id, {"mode": "mine", "text": text, "only": False})}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-pacing")
    ap.add_argument("action", choices=["report", "focus"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        if not isinstance(x, dict):
            raise SystemExit("Bad request.")
        if a.action == "report":
            res = report(a.project)
        else:
            if not isinstance(x.get("shot"), str) or isinstance(x.get("beat"), bool) or not isinstance(x.get("beat"), int):
                raise SystemExit("Say which shot and which beat.")
            res = focus_beat(a.project, x["shot"], x["beat"])
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
