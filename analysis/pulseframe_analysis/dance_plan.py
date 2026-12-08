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
from .singers import SPOKEN_SHARE, spoken_share
from . import emotion
from .projectlock import replace_keeping_damaged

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


def accent_counts(sm: dict, start: float, end: float, bpm: float, limit: int = 3) -> list[int]:
    """The counts (1 to 8, counted from the shot's first beat) the song's strongest hits land on, so a move can be told to hit them."""
    step = 60.0 / bpm
    out: list[int] = []
    for a in sm.get("accents") or []:
        if isinstance(a, (int, float)) and start <= a < end:
            c = int(round((a - start) / step)) % 8 + 1
            if c not in out:
                out.append(c)
        if len(out) >= limit:
            break
    return sorted(out)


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


def _calls(d: str, shots: list[dict], secs: list[dict], en: dict, production: dict, scope: str = "story") -> dict[str, dict]:
    """For every shot, whether the story calls for a dance (emotion.dance_call) and why. With scope "all" every shot is given one unless its words are spoken or the filmmaker said no."""
    from .onboarding import dance_override
    from .performance import resolve
    project = _read(os.path.join(d, "project.json"), {}) or {}
    scene_text = {sc.get("number"): " ".join([str(sc.get("heading") or "")] + [str(v) for v in (sc.get("notes") or {}).values()]) for sc in production.get("scenes", [])}
    out = {}
    from . import direction
    read = {r["scene"]: r for r in direction.read_scenes(d)["scenes"]} if scope != "all" else {}
    for shot in shots:
        sec = section_at(secs, (shot["start"] + shot["end"]) / 2)
        sp = spoken_share(d, shot)
        if scope == "all":
            ov = dance_override(d, shot["id"])
            dance = ov != "off" and sp < SPOKEN_SHARE
            out[shot["id"]] = {"dance": dance, "why": "Every shot was asked to dance." if dance else ("You marked this shot not to dance." if ov == "off" else "The words under this shot are spoken, so it is acted.")}
            continue
        prof, src = resolve(project, shot)
        scene_read = read.get(shot.get("scene"))
        if scene_read and src == "project":                  # no acting profile was chosen for this shot, scene or character: the scene's reading decides how it is played
            prof = direction.MODE_PROFILE[scene_read["mode"]]
        out[shot["id"]] = emotion.dance_call(shot, profile=prof, override=dance_override(d, shot["id"]), energy=en.get(sec["name"], 5.0) if sec else 5.0,
                                              section=sec["base"] if sec else "", spoken=sp, scene_text=scene_text.get(shot.get("scene"), ""))
    return out


def plan(d: str, traditions: list[str] | None = None, seed: int = 1, pose_to_pose: bool = False, signature: str | None = None, scope: str = "story") -> dict:
    """Design the dance. scope "story" (the default) gives a dance only to the shots the story calls for (see emotion.py) and keeps the reason for every shot; "all" dances every shot that is not spoken."""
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
    calls = _calls(d, shots, secs, en, production, scope)
    skipped: dict[str, str] = {}
    for shot in shots:
        sec = section_at(secs, (shot["start"] + shot["end"]) / 2)
        if not sec:
            continue
        if not calls[shot["id"]]["dance"]:                   # the story does not call for it (or the words are spoken): the shot is acted, not danced
            skipped[shot["id"]] = calls[shot["id"]]["why"]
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
        hits = accent_counts(sm, shot["start"], shot["end"], bpm)
        if hits:
            motion = motion[:-1 if motion.endswith(".") else None] + f". The song's strongest hits land on counts {', '.join(map(str, hits))}: land a clear accent there."
        out_shots[shot["id"]] = {"dancing": True, "pose": first["start_pose"], "motion": motion[:1100], "energy": int(round(e)),
                                 "moves": [m["id"] for m in phrase], "end_pose": last["end_pose"], "why": calls[shot["id"]]["why"]}
        picks.append((shot, last))

    dancing = {section_at(secs, (s["start"] + s["end"]) / 2)["name"] for s, _ in picks}
    plan_ = {"concept": f"Library dance: {sig['name']} is the signature move of the chorus; other moves follow the song's energy.",
             "dancers": sorted({p for s in shots for p in (s.get("performers") or [])}),
             "sections": [{"name": s["name"], "energy": en[s["name"]], "formation": form_of.get(s["name"], ""), "relation": rel_of.get(s["name"], "")} for s in secs if s["name"] in dancing],
             "shots": out_shots, "bpm": round(bpm, 1), "model": "move library", "made": int(time.time()), "source": "library",
             "signature": sig["id"], "traditions": traditions or [], "scope": scope, "skipped": skipped}
    c = choreo_get(d)
    c["plan"] = plan_
    if c.get("mode") in (None, "none"):
        c["mode"] = "ai"
    tmp = os.path.join(d, f"choreography.json.{os.getpid()}.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(c, f, ensure_ascii=False, indent=1)
    replace_keeping_damaged(tmp, os.path.join(d, "choreography.json"))

    ptp = _set_end_poses(d, picks) if pose_to_pose else 0
    return {"plan": plan_, "signature": {"id": sig["id"], "name": sig["name"]}, "shots": len(out_shots), "skipped": len(skipped), "end_poses": ptp,
            "moves_used": len(set(used)), "seconds_per_8_count": round(eight, 2)}


def unfit(d: str) -> dict[str, str]:
    """Shots that have a dance in the designed plan but that the story reads as quiet or restrained: {shot id: why}. Only reasons from the story count (a calm part of the song alone does not)."""
    c = choreo_get(d)
    planned = (c.get("plan") or {}).get("shots") or {}
    if not planned:
        return {}
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    _, production = _plan(d)
    shots = [s for sc in production.get("scenes", []) for s in sc.get("shots", []) if s["id"] in planned]
    secs = numbered_sections(sm) if sm.get("sections") else []
    en = dict(zip((s["name"] for s in secs), _energy(secs))) if secs else {}
    out = {}
    for sid, call in _calls(d, shots, secs, en, production, "story").items() if secs else []:
        if not call["dance"] and (call.get("story") or call.get("restrained_by")) and not call.get("asked"):
            out[sid] = call["why"]
    return out


def clear_unfit(d: str) -> dict:
    """Take the dance off the shots `unfit` names (the plan is kept for the rest); the moves are never deleted from the library."""
    bad = unfit(d)
    if not bad:
        return {"cleared": 0, "shots": []}
    c = choreo_get(d)
    plan_ = c["plan"]
    for sid in bad:
        plan_["shots"].pop(sid, None)
        plan_.setdefault("skipped", {})[sid] = bad[sid]
    tmp = os.path.join(d, f"choreography.json.{os.getpid()}.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(c, f, ensure_ascii=False, indent=1)
    replace_keeping_damaged(tmp, os.path.join(d, "choreography.json"))
    return {"cleared": len(bad), "shots": sorted(bad)}


def review(d: str) -> list[dict]:
    """What is wrong with the designed dance, for Check my video: [{id, level, title, detail, shots}]. Free; reads files only. Nothing is reported when no dance was designed here."""
    c = choreo_get(d)
    plan_ = c.get("plan") or {}
    if plan_.get("source") != "library":
        return []
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    _, production = _plan(d)
    shots = [s for sc in production.get("scenes", []) for s in sc.get("shots", [])]
    out: list[dict] = []
    bpm = float(sm.get("bpm") or 0)
    if bpm and abs(bpm - float(plan_.get("bpm") or bpm)) > 3:
        out.append({"id": "dance:tempo", "level": "look", "title": "The dance was designed for a different tempo",
                    "detail": f"It was designed at {plan_.get('bpm')} BPM and the song is now {bpm:.0f} BPM. Design it again so the counts and the end poses fit.", "shots": []})
    planned = plan_.get("shots") or {}
    bad = unfit(d)
    if bad:
        out.append({"id": "dance:unfit", "level": "fix", "title": f"{len(bad)} {'shot has' if len(bad) == 1 else 'shots have'} a dance that the story does not call for",
                    "detail": "These read as quiet or restrained story moments (" + "; ".join(sorted(set(w.rstrip('.') for w in bad.values()))[:2]) + "). Open Dance Studio and press Take the dance off these shots.", "shots": sorted(bad)})
    new = [s["id"] for s in shots if s["id"] not in planned and s.get("performers") and len(s.get("performers") or []) > 0 and s["end"] - s["start"] >= 2][:50]
    secs = numbered_sections(sm) if sm.get("sections") else []
    new = [i for i in new if (lambda sh: bool(HOOK_SECTION.search((section_at(secs, (sh["start"] + sh["end"]) / 2) or {}).get("base", ""))))(next(s for s in shots if s["id"] == i))]
    if new:
        out.append({"id": "dance:new", "level": "look", "title": f"{len(new)} chorus {'shot was' if len(new) == 1 else 'shots were'} added since the dance was designed",
                    "detail": "They have no move. Design the dance again to include them.", "shots": new})
    short = [s["id"] for s in shots if s["id"] in planned and s["end"] - s["start"] < 2]
    if short:
        out.append({"id": "dance:short", "level": "note", "title": f"{len(short)} dance {'shot is' if len(short) == 1 else 'shots are'} under 2 seconds",
                    "detail": "A move needs about two seconds to read. Lengthen the shot, or let it be a quick cutaway.", "shots": short})
    sig = plan_.get("signature")
    miss = [s["id"] for s in shots if s["id"] in planned and sig and sig not in planned[s["id"]].get("moves", [])
            and HOOK_SECTION.search((section_at(secs, (s["start"] + s["end"]) / 2) or {}).get("base", ""))]
    if miss:
        out.append({"id": "dance:signature", "level": "note", "title": f"{len(miss)} chorus {'shot does' if len(miss) == 1 else 'shots do'} not show the signature move",
                    "detail": "The chorus is where the audience learns the move. That is fine if the shot is a cutaway.", "shots": miss})
    return out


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
    ap.add_argument("--scope", default="story")
    a = ap.parse_args(argv)
    try:
        res = plan(a.project, [t for t in a.traditions.split(",") if t], a.seed, a.pose_to_pose, a.signature or None, a.scope if a.scope in ("story", "all") else "story")
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
