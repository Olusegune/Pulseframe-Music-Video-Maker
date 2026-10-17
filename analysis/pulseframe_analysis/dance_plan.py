"""The beat-aware dance planner: turns the Move Library into a plan for THIS song, with no AI call and no cost.

It listens to the song map (tempo, sections, energy) and the shot plan and, for every shot, picks a move that fits the tempo and the section's energy from the traditions the filmmaker chose:
  - one SIGNATURE move for the whole video, danced in every chorus, hook or drop so the audience learns it;
  - quieter grooves in verses, bigger moves as the energy climbs, never the same move in neighbouring shots;
  - the shot's length in 8-counts (at this song's tempo), so a long shot gets a phrase of two or four moves, not one;
  - the group's shape in each section (a line, a V, a circle...) and how they relate (in unison, mirrored, or one after another);
  - ceremonial and sacred moves are never picked.
The result is written in the same `plan` format the Choreography Engine uses, so every prompt already carries it. With `pose_to_pose` the move's last pose is also set as the shot's end
picture (when the shot has none of its own), so the video model moves from the start pose to that pose instead of improvising.

  python -m pulseframe_analysis.dance_plan plan <project> [--traditions afrobeats,neo-soul] [--seed 1] [--pose-to-pose]
"""
from __future__ import annotations

import argparse
import json
import os
import random
import sys
import time

from . import moves as lib
from .choreo import numbered_sections, section_at, _plan, _read
from .onboarding import choreo_get, HOOK_SECTION

FORMATIONS = ["in a line facing the camera", "in a V with the lead at the point", "in a circle facing in", "in two staggered rows", "in a diagonal line",
              "spread out in a loose cluster", "in a wide arc"]
RELATIONS = [(8, "all in unison"), (5, "mirrored left and right"), (0, "one after another, each starting a beat after the last (a canon)")]
MAX_PHRASE = 4


def _energy(secs: list[dict]) -> list[float]:
    """Each section's energy on 2..9, spread over what this song actually does (a quiet song still has its loudest part)."""
    raw = [float(s["energy"]) if isinstance(s.get("energy"), (int, float)) else 0.5 for s in secs]
    lo, hi = min(raw, default=0), max(raw, default=1)
    return [round(2 + 7 * ((r - lo) / (hi - lo) if hi > lo else 0.5), 1) for r in raw]


def _score(m: dict, bpm: float, energy: float, group: bool, rng: random.Random) -> float:
    s = -abs(m["energy"] - energy)
    s += 1.5 if lib._fits_tempo(m, bpm) else -4
    if group:
        s += 1 if m.get("mode") in ("group", "both") else -3
    else:
        s += 1 if m.get("mode") in ("solo", "both") else -3
    return s + rng.random() * 0.6


def _pool(d: str, trads: list[str]) -> list[dict]:
    pool = [m for m in lib.all_moves(d) if not m.get("restricted") and (not trads or m["tradition"] in trads)]
    if not pool:
        raise SystemExit("No moves in those traditions. Choose others, or add your own in Dance Studio.")
    return pool


def _pick(pool, bpm, energy, group, rng, avoid):
    ranked = sorted(pool, key=lambda m: -_score(m, bpm, energy, group, rng))
    for m in ranked:
        if m["id"] not in avoid:
            return m
    return ranked[0]


def plan(d: str, traditions: list[str] | None = None, seed: int = 1, pose_to_pose: bool = False, signature: str | None = None) -> dict:
    sm = _read(os.path.join(d, "songmap.json"))
    if not sm:
        raise SystemExit("PULSEFRAME needs to listen to the song first.")
    _, production = _plan(d)
    shots = [s for sc in production.get("scenes", []) for s in sc.get("shots", [])]
    if not shots:
        raise SystemExit("Plan the shots first (a script or a creative direction); choreography is placed shot by shot.")
    bpm = float(sm.get("bpm") or 120)
    eight = 8 * 60 / bpm
    secs = numbered_sections(sm)
    en = dict(zip((s["name"] for s in secs), _energy(secs)))
    pool = _pool(d, traditions or [])
    rng = random.Random(f"{seed}:{os.path.basename(d)}:{bpm:.0f}")

    hooks = [s for s in secs if HOOK_SECTION.search(s["base"])]
    hook_e = max((en[s["name"]] for s in hooks), default=8)
    sig = next((m for m in pool if m["id"] == signature), None) or _pick([m for m in pool if "signature" in m.get("tags", [])] or pool, bpm, hook_e, True, rng, set())

    form_of: dict[str, str] = {}
    rel_of: dict[str, str] = {}
    out_shots, used, prev, picks = {}, [], None, []
    for shot in shots:
        sec = section_at(secs, (shot["start"] + shot["end"]) / 2)
        if not sec:
            continue
        name, e = sec["name"], en[sec["name"]]
        group = len(shot.get("performers") or []) > 1
        is_hook = bool(HOOK_SECTION.search(sec["base"]))
        if name not in form_of:
            form_of[name] = FORMATIONS[len(form_of) % len(FORMATIONS)]
            rel_of[name] = next(t for lim, t in RELATIONS if e >= lim)
        length = max(1, min(MAX_PHRASE, round((shot["end"] - shot["start"]) / eight)))
        phrase: list[dict] = []
        for k in range(length):
            if is_hook and k % 2 == 0:
                m = sig
            else:
                avoid = {x["id"] for x in phrase} | ({prev} if prev else set()) | (set() if is_hook else {sig["id"]})
                m = _pick(pool, bpm, e, group, rng, avoid)
            phrase.append(m)
        prev = phrase[-1]["id"]
        used += [m["id"] for m in phrase]
        first, last = phrase[0], phrase[-1]
        steps = " then ".join(f"{m['name']} ({m['motion'].rstrip('.')})" for m in phrase)
        where = f"{form_of[name]}, {rel_of[name]}" if group else ""
        motion = f"{steps}{'; ' + where if where else ''}. Each move lasts about {eight:.1f} s (one 8-count at {bpm:.0f} BPM)."
        out_shots[shot["id"]] = {"dancing": True, "pose": first["start_pose"], "motion": motion[:1100], "energy": int(round(e)),
                                 "moves": [m["id"] for m in phrase], "end_pose": last["end_pose"]}
        picks.append((shot, last))

    dancing = {section_at(secs, (s["start"] + s["end"]) / 2)["name"] for s, _ in picks}
    plan_ = {"concept": f"Library dance: {sig['name']} is the signature move of the chorus; other moves follow the song's energy.",
             "dancers": sorted({p for s in shots for p in (s.get("performers") or [])}),
             "sections": [{"name": s["name"], "energy": en[s["name"]], "formation": form_of.get(s["name"], ""), "relation": rel_of.get(s["name"], "")} for s in secs if s["name"] in dancing],
             "shots": out_shots, "bpm": round(bpm, 1), "model": "move library", "made": int(time.time()), "source": "library",
             "signature": sig["id"], "traditions": traditions or []}
    c = choreo_get(d)
    c["plan"] = plan_
    if c.get("mode") in (None, "none"):
        c["mode"] = "ai"
    tmp = os.path.join(d, f"choreography.json.{os.getpid()}.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(c, f, ensure_ascii=False, indent=1)
    os.replace(tmp, os.path.join(d, "choreography.json"))

    ptp = _set_end_poses(d, picks) if pose_to_pose else 0
    return {"plan": plan_, "signature": {"id": sig["id"], "name": sig["name"]}, "shots": len(out_shots), "end_poses": ptp,
            "moves_used": len(set(used)), "seconds_per_8_count": round(eight, 2)}


def _set_end_poses(d: str, picks: list) -> int:
    """Set each dance shot's last pose as its end picture's description, unless the filmmaker already wrote one or the shot is locked or flows into the next. Never overwrites."""
    from . import frames
    n = 0
    state = frames.get(d, [s["id"] for s, _ in picks])
    for shot, move in picks:
        cur = state.get(shot["id"]) or {}
        if cur.get("end_state") or cur.get("end_mode") in ("own", "next") or not move.get("end_pose"):
            continue
        try:
            frames.set_(d, shot["id"], {"end_mode": "own", "end_state": f"The same performer(s), now in the final pose of the move: {move['end_pose']}. Same place, same light."})
            n += 1
        except SystemExit:
            continue
    return n


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-dance-plan")
    ap.add_argument("action", choices=["plan"])
    ap.add_argument("project")
    ap.add_argument("--traditions", default="")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--signature", default="")
    ap.add_argument("--pose-to-pose", action="store_true")
    a = ap.parse_args(argv)
    try:
        res = plan(a.project, [t for t in a.traditions.split(",") if t], a.seed, a.pose_to_pose, a.signature or None)
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
