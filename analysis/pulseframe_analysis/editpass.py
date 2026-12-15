"""Edit my film: one reviewed editing pass over the whole film, made by rules from the song and the shots, never by an AI model.

It reads the song map (beats, downbeats, sections with their energy, accents), every shot's time, take and settings, and a style (sleek, kinetic, cinematic, minimal: a short list of habits, named for
a craft and never for a person). It writes a PLAN: a list of small changes, each one a free change the app already makes, with its reason and its before and after:

  cuts         a cut moved onto the beat or the bar (a rolling edit: the film and the song keep their length, and no shot is left under 0.8 s or longer than its take can fill)
  transitions  how a shot enters, chosen from the change of energy between the song's sections (what the filmmaker set by hand is kept)
  footage      which part of a take a shot shows, where the film would leave footage out (the end of the take where it holds the payoff)
  colour       colour matching across the shots, and the cast fix, switched on

What it never touches: locked shots, the song, the order or the number of shots, the film's length, a take or a picture, anything that costs money. What it cannot change is listed as "needs you".
The plan is only a plan until the filmmaker applies it (all or some of it), and then it is ONE undo step. The assistant never writes a plan: it names a style from a fixed list, and the engine
makes everything else.

  python -m pulseframe_analysis.editpass <styles|plan|apply|undo> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import math
import os
import re
import sys
import time
import uuid

from .projectlock import locked
from .projectlock import replace_keeping_damaged

MIN_SHOT_S = 0.8               # a pass never leaves a shot shorter than this
ALREADY_ON_MARK_S = 0.04       # a cut this close to a mark of the song is already on it
MAX_ITEMS = 400
MAX_PASSES = 20
SCOPE_KEYS = ("scene", "section")
ID = re.compile(r"[0-9a-f]{10}")

# A style is data. marks: which of the song's marks a cut may land on. move_s: how far a cut may move. flash/dip/dissolve: what a change of energy between sections gets.
STYLES: dict[str, dict] = {
    "sleek": {"label": "Sleek", "blurb": "Cuts on the beat. Dissolves only where the song changes section. Nothing showy.",
              "marks": ("beat", "downbeat", "section"), "move_s": 0.25, "up": ("dissolve", 0.3), "down": ("dissolve", 0.6), "quiet": None, "accent": None, "colour": True, "footage": "gentle"},
    "kinetic": {"label": "Kinetic", "blurb": "Cuts on the bar. A flash where the music lifts, a whip on a loud accent, a dissolve where it drops.",
                "marks": ("downbeat", "beat", "section"), "move_s": 0.25, "up": ("white", 0.2), "down": ("dissolve", 0.3), "quiet": None, "accent": ("whip", 0.25), "colour": True, "footage": "gentle"},
    "cinematic": {"label": "Cinematic", "blurb": "Fewer, longer cuts on the bar. Slow dissolves where the music changes or is quiet. Shots end on their last frame.",
                  "marks": ("downbeat", "section"), "move_s": 0.25, "up": ("dissolve", 0.5), "down": ("dissolve", 0.9), "quiet": ("dissolve", 0.6), "accent": None, "colour": True, "footage": "tail"},
    "minimal": {"label": "Minimal", "blurb": "Fix only what is wrong: cuts that clearly miss the beat, and footage the film throws away. Adds nothing.",
                "marks": ("beat", "downbeat"), "move_s": 0.25, "only_if_off_s": 0.15, "up": None, "down": None, "quiet": None, "accent": None, "colour": False, "footage": "gentle"},
}
ENERGY_JUMP = 3
QUIET_ENERGY = 4
LOUD_ENERGY = 7
MAX_WHIP_SHARE = 6             # at most one whip for this many cuts


def styles() -> dict:
    return {"styles": [{"id": k, "label": v["label"], "blurb": v["blurb"]} for k, v in STYLES.items()]}


# ---------------------------------------------------------------- reading the project

def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, data) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _num(v, default=None):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else default


def _times(items) -> list[float]:
    return sorted(t for t in (_num(x) for x in (items if isinstance(items, list) else [])) if t is not None)


def _clean_scope(scope) -> dict:
    """A part of the film: {"scene": n} or {"section": i}, or {} for all of it. Anything else is the whole film."""
    if isinstance(scope, dict):
        for k in SCOPE_KEYS:
            v = scope.get(k)
            if isinstance(v, int) and not isinstance(v, bool) and (1 if k == "scene" else 0) <= v <= 10000:
                return {k: v}
    return {}


def _near(times: list[float], t: float) -> float:
    i = bisect.bisect_left(times, t)
    return min((abs(times[j] - t) for j in (i - 1, i) if 0 <= j < len(times)), default=9.0)


def fingerprint(d: str) -> str:
    """Changes whenever the cuts, a shot's settings, a colour switch or the song's marks change: a plan made before is then out of date."""
    from . import editing
    parts = []
    for name in ("directed.json", "production.json", "shots.json", "songmap.json"):
        p = os.path.join(d, name)
        parts.append(hashlib.sha1(open(p, "rb").read(), usedforsecurity=False).hexdigest() if os.path.isfile(p) else "-")
    from . import colormatch
    parts.append(str(bool(colormatch.load(d)["enabled"])))                      # whether matching is on, not what looking at the takes wrote
    parts.append(str(editing.load(d)["revision"]))
    return hashlib.sha1("|".join(parts).encode(), usedforsecurity=False).hexdigest()[:16]


# ---------------------------------------------------------------- the plan

def _item(items: list, group: str, shots: list[str], what: str, why: str, op: dict, before: str, after: str, gain_s: float = 0.0) -> dict:
    it = {"id": f"{len(items) + 1:03d}", "group": group, "shots": shots, "what": what[:160], "why": why[:200], "op": op, "before": before[:80], "after": after[:80], "gain_s": round(gain_s, 2)}
    items.append(it)
    return it


def _section_of(sections: list[dict], t: float) -> int | None:
    for i, s in enumerate(sections):
        if s["start"] <= t < s["end"]:
            return i
    return len(sections) - 1 if sections and t >= sections[-1]["end"] else None


def _imported_frames(d: str) -> dict[str, str]:
    """For a project made from a finished video: each shot -> how the video enters it ("cut", "dissolve" or "dip" as found when it was imported). Empty for every other project."""
    rec = _read(os.path.join(d, "import.json"))
    if not isinstance(rec, dict):
        return {}
    kinds = {int(c["frame"]): str(c.get("kind", "cut")) for c in rec.get("cuts") or [] if isinstance(c, dict) and "frame" in c}
    doc = _read(os.path.join(d, "production.json"), {}) or {}
    out: dict[str, str] = {}
    for sc in doc.get("scenes", []):
        for sh in sc.get("shots", []):
            fr = sh.get("imported_frames")
            if isinstance(fr, list) and len(fr) == 2:
                out[sh["id"]] = kinds.get(int(fr[0]), "cut")
    return out


def plan(d: str, style: str = "sleek", scope=None) -> dict:
    """The plan for this film in this style. Reads only; changes nothing."""
    from . import editing, fit, pacing
    from .library import shot_state
    if style not in STYLES:
        raise SystemExit("Choose sleek, kinetic, cinematic or minimal.")
    st = STYLES[style]
    scope = _clean_scope(scope)
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    beats, downs = _times(sm.get("beats")), _times(sm.get("downbeats"))
    sections = [{"start": a, "end": b, "energy": _num(s.get("energy"), 0.0), "name": str(s.get("group") or s.get("label") or "")[:40]}
                for s in (sm.get("sections") if isinstance(sm.get("sections"), list) else []) if isinstance(s, dict)
                for a, b in [(_num(s.get("start")), _num(s.get("end")))] if a is not None and b is not None]
    accents = _times([a.get("t") if isinstance(a, dict) else a for a in (sm.get("accents") if isinstance(sm.get("accents"), list) else [])])
    pts = {k: [p["t"] for p in editing.grid_points(d) if p["kind"] == k] for k in ("beat", "downbeat", "section")}
    ons = sorted(set(beats) | set(downs))
    _, doc = editing._plan(d)
    rows = editing._ordered(doc)
    if not rows:
        raise SystemExit("This project has no shots yet.")
    state = shot_state(d)
    fits = {r["shot"]: r for r in fit.analyze(d)["rows"]}
    by_id = {sh["id"]: (i, sh, sc) for i, (sh, sc) in enumerate(rows)}

    def in_scope(shot_ids: list[str]) -> bool:
        if not scope:
            return True
        for sid in shot_ids:
            _, sh, sc = by_id[sid]
            if "scene" in scope and sc.get("number") == scope["scene"]:
                return True
            if "section" in scope:
                k = scope["section"]
                if 0 <= k < len(sections) and sections[k]["start"] - 0.01 <= float(sh["start"]) < sections[k]["end"]:
                    return True
        return False

    def locked_(sid: str) -> bool:
        return bool(state.get(sid, {}).get("locked"))

    imported = _imported_frames(d)       # a video brought in as one finished recording: its picture and its sound are one thing, so a cut is not moved and a cut that already holds a dissolve gets no second one
    baked = {sid for sid, kind in imported.items() if kind in ("dissolve", "dip")}

    items: list[dict] = []
    needs: list[dict] = []
    starts = [float(sh["start"]) for sh, _ in rows]
    new_cut: dict[int, float] = {}          # cut i (between shot i and i + 1) -> where the plan puts it

    # ---- cuts, from the first to the last, each checked against what the one before it left
    for i in range(len(rows) - 1):
        (a, _), (b, _) = rows[i], rows[i + 1]
        at = float(b["start"])
        if abs(float(a["end"]) - at) > 0.02 or locked_(a["id"]) or locked_(b["id"]) or not in_scope([a["id"], b["id"]]):
            continue
        if a["id"] in imported or b["id"] in imported:
            continue
        marks = [t for k in st["marks"] for t in pts[k]]
        if not marks:
            continue
        marks.sort()
        if _near(ons, at) <= ALREADY_ON_MARK_S:
            continue
        if st.get("only_if_off_s") and _near(ons, at) < st["only_if_off_s"]:
            continue
        j = bisect.bisect_left(marks, at)
        cands = [marks[k] for k in (j - 1, j) if 0 <= k < len(marks)]
        to = min(cands, key=lambda t: abs(t - at))
        if abs(to - at) > st["move_s"]:
            continue
        to = editing._frame(to)
        left_start = new_cut.get(i - 1, starts[i])
        right_end = float(b["end"])
        if to - left_start < MIN_SHOT_S or right_end - to < MIN_SHOT_S:
            continue
        # a longer shot must still be covered by its take (a held last frame is not an edit)
        grows = a["id"] if to > at else b["id"]
        r = fits.get(grows)
        slot_after = (to - left_start) if grows == a["id"] else (right_end - to)
        if r and r.get("take") and r["take"]["kind"] == "video" and r["take"]["seconds"] and slot_after > r["take"]["seconds"] + 0.02:
            continue
        new_cut[i] = to
        starts[i + 1] = to
        _item(items, "cuts", [a["id"], b["id"]], f"Move the cut between {a['id']} and {b['id']} from {at:.2f} s to {to:.2f} s",
              f"It lands on {'the bar' if _near(downs, to) < 0.02 else 'the beat' if _near(beats, to) < 0.02 else 'the start of a section'} ({abs(to - at) * 1000:.0f} ms away).",
              {"op": "move_cut", "left": a["id"], "right": b["id"], "from": round(at, 3), "to": to}, f"{at:.2f} s", f"{to:.2f} s")

    # ---- footage: the part of a take the film shows
    after_slot = {}
    for i, (sh, _) in enumerate(rows):
        s0 = new_cut.get(i - 1, float(sh["start"])) if i else float(sh["start"])
        e0 = new_cut.get(i, float(sh["end"])) if i < len(rows) - 1 else float(sh["end"])
        after_slot[sh["id"]] = e0 - s0
    for sh, _ in rows:
        sid = sh["id"]
        r = fits.get(sid)
        if not r or locked_(sid) or not r.get("take") or r["take"]["kind"] != "video" or not r["take"]["seconds"] or not in_scope([sid]):
            continue
        if r["fit"]:                                           # the filmmaker chose a window: it stays
            continue
        slot, take = after_slot[sid], float(r["take"]["seconds"])
        if take - slot <= fit.TOLERANCE_S:
            continue
        beats_ = pacing.beats_of(sh)
        payoff = bool(beats_ and (pacing.TRANSFORM.search(beats_[-1]) or fit.RESOLVES_AT_END.search(beats_[-1])))
        if payoff or st["footage"] == "tail":
            choice = {"mode": "tail"}
            why = "the last thing in the shot is its payoff, so the film shows the end of the take" if payoff else "the shot ends on the take's last frame"
        elif take / slot <= 1.25:
            choice = {"mode": "speed"}
            why = "the take is only a little longer, so it plays a touch faster and shows all of it"
        else:
            continue
        p = fit.plan(slot, take, choice)
        _item(items, "footage", [sid], f"{sid}: {'show the end of the take' if choice['mode'] == 'tail' else 'play the whole take'}",
              f"{why.capitalize()}. " + (f"{r['leftover_s']:.1f} s of footage is left out now; {p['unused_s']:.1f} s after." if r["leftover_s"] - p["unused_s"] > 0.05 else "The same amount of footage is left out; it is the start of the take instead."),
              {"op": "fit", "shot": sid, "fit": choice}, f"{r['leftover_s']:.1f} s left out", f"{p['unused_s']:.1f} s left out", gain_s=max(0.0, r["leftover_s"] - p["unused_s"]))

    # ---- transitions, from the change of energy between sections
    first_of: dict[int, str] = {}
    for i, (sh, _) in enumerate(rows):
        k = _section_of(sections, float(new_cut.get(i - 1, sh["start"])) if i else float(sh["start"]))
        if k is not None and i:
            first_of.setdefault(k, sh["id"])
    whips = 0
    cuts_total = max(1, len(rows) - 1)
    wanted: dict[str, tuple] = {}
    for k, sid in first_of.items():
        if k == 0:
            continue
        jump = sections[k]["energy"] - sections[k - 1]["energy"]
        rule = st["up"] if jump >= ENERGY_JUMP else st["down"] if jump <= -ENERGY_JUMP else None
        if rule is None and st["quiet"] and sections[k]["energy"] <= QUIET_ENERGY:
            rule = st["quiet"]
        if rule:
            wanted[sid] = (rule[0], rule[1], f"The music {'lifts' if jump >= ENERGY_JUMP else 'drops' if jump <= -ENERGY_JUMP else 'changes'} here (energy {sections[k - 1]['energy']:.0f} to {sections[k]['energy']:.0f}).")
    if st["accent"] and accents:
        for i, (sh, _) in enumerate(rows):
            if i == 0 or sh["id"] in wanted or whips * MAX_WHIP_SHARE >= cuts_total:
                continue
            t = new_cut.get(i - 1, float(sh["start"]))
            k = _section_of(sections, t)
            if k is not None and sections[k]["energy"] >= LOUD_ENERGY and _near(accents, t) <= 0.1:
                whips += 1
                wanted[sh["id"]] = ("whip_left" if whips % 2 else "whip_right", st["accent"][1], "A loud accent lands exactly here.")
    for sid, (kind, secs, why) in wanted.items():
        i, sh, _ = by_id[sid]
        if i == 0 or locked_(sid) or not in_scope([sid]) or sid in baked:
            continue
        now = str(state.get(sid, {}).get("transition") or "cut")
        if now != "cut":                                         # the filmmaker's own choice stays
            continue
        _item(items, "transitions", [sid], f"{sid}: {kind.replace('_', ' ')} in ({secs:g} s)", why, {"op": "transition", "shot": sid, "kind": kind, "seconds": secs, "was": now}, "cut", kind.replace("_", " "))

    # ---- colour
    if st["colour"] and len(rows) >= 2 and not scope:          # colour is one switch for the whole film
        from . import colormatch
        cm = colormatch.state(d)
        if not cm["enabled"]:
            _item(items, "colour", [], "Match the colour of the shots to each other",
                  "AI takes of one scene differ in brightness and tint. Matching is worked out from the takes and applied only when the film is made; no take is changed.",
                  {"op": "colour", "enabled": True, "neutralise": bool(cm.get("cast_found")) or None}, "off", "on")

    # ---- what it cannot change
    pr = pacing.report(d)
    busy = [s for s in pr["shots"] if "too_many_beats" in s["issues"]]
    if busy:
        needs.append({"kind": "busy", "title": f"{len(busy)} shot{'s' if len(busy) != 1 else ''} ask more than their time can show", "shots": [s["shot"] for s in busy[:8]], "open": "pacing"})
    nothing = [r["shot"] for r in fits.values() if not r.get("take")]
    if nothing:
        needs.append({"kind": "no_take", "title": f"{len(nothing)} shot{'s' if len(nothing) != 1 else ''} have no take yet", "shots": nothing[:8], "open": "render"})
    try:
        from . import continuity
        issues = [i for i in continuity.check(d).get("issues", []) if i.get("severity") == "warning"]
        if issues:
            needs.append({"kind": "continuity", "title": f"{len(issues)} continuity warning{'s' if len(issues) != 1 else ''} (a character may look different between shots)", "shots": [i["shot"] for i in issues[:8]], "open": "continuity"})
    except Exception:                                           # noqa: BLE001  a project without continuity data has none of these
        pass
    skipped_locked = [sid for sid in by_id if locked_(sid)]
    if skipped_locked:
        needs.append({"kind": "locked", "title": f"{len(skipped_locked)} locked shot{'s' if len(skipped_locked) != 1 else ''} left exactly as they are", "shots": skipped_locked[:8], "open": None})

    items = items[:MAX_ITEMS]
    cut_before = [float(rows[i + 1][0]["start"]) for i in range(len(rows) - 1)]
    cut_after = [new_cut.get(i, cut_before[i]) for i in range(len(rows) - 1)]
    pct = lambda xs: round(100 * sum(1 for t in xs if _near(ons, t) <= 0.06) / len(xs)) if xs and ons else None
    left_now = sum(r["leftover_s"] for r in fits.values() if r.get("leftover_s"))
    gained = sum(i["gain_s"] for i in items if i["group"] == "footage")
    kinds_before = {str(state.get(s, {}).get("transition") or "cut") for s in by_id} - {"cut"}
    kinds_after = kinds_before | {i["op"]["kind"] for i in items if i["group"] == "transitions"}
    numbers = {"cuts_on_beat": {"before": pct(cut_before), "after": pct(cut_after)}, "footage_left_out_s": {"before": round(left_now, 1), "after": round(max(0.0, left_now - gained), 1)},
               "transition_kinds": {"before": len(kinds_before), "after": len(kinds_after)}}
    groups = {g: len([i for i in items if i["group"] == g]) for g in ("cuts", "transitions", "footage", "colour")}
    return {"style": style, "label": st["label"], "scope": scope, "items": items, "needs": needs, "numbers": numbers, "groups": groups,
            "sections": [{"i": i, "name": s["name"], "start": round(s["start"], 1)} for i, s in enumerate(sections)],
            "scenes": sorted({sc.get("number") for _, sc in rows if isinstance(sc.get("number"), int)}), "base": fingerprint(d)}


# ---------------------------------------------------------------- saving, applying, undoing

def _pdir(d: str) -> str:
    return os.path.join(d, "agent", "passes")


def _pfile(d: str, pid: str) -> str:
    if not ID.fullmatch(str(pid)):
        raise SystemExit("There is no such edit pass.")
    return os.path.join(_pdir(d), f"{pid}.json")


def _prune(d: str) -> None:
    try:
        files = sorted((os.path.join(_pdir(d), f) for f in os.listdir(_pdir(d)) if f.endswith(".json")), key=os.path.getmtime)
        for p in files[:-MAX_PASSES]:
            os.remove(p)
    except OSError:
        pass


def make(d: str, style: str = "sleek", scope=None) -> dict:
    """Plan and keep the plan (so Apply does exactly what was shown). Returns the plan with its id."""
    p = plan(d, style, scope)
    pid = uuid.uuid4().hex[:10]
    _write(_pfile(d, pid), {"id": pid, "created": int(time.time()), "plan": p, "applied": None})
    _prune(d)
    return {**p, "id": pid}


def _valid_item(it) -> bool:
    op = it.get("op") if isinstance(it, dict) else None
    if not isinstance(op, dict) or it.get("group") not in ("cuts", "transitions", "footage", "colour"):
        return False
    from . import fit, transitions
    kind = op.get("op")
    if kind == "move_cut":
        return all(isinstance(op.get(k), str) for k in ("left", "right")) and _num(op.get("to")) is not None and _num(op.get("from")) is not None
    if kind == "transition":
        return isinstance(op.get("shot"), str) and op.get("kind") in transitions.CATALOG and _num(op.get("seconds")) is not None
    if kind == "fit":
        return isinstance(op.get("shot"), str) and fit.clean(op.get("fit")) is not None
    if kind == "colour":
        return True
    return False


def load_pass(d: str, pid: str) -> dict:
    saved = _read(_pfile(d, pid))
    if not isinstance(saved, dict) or not isinstance(saved.get("plan"), dict):
        raise SystemExit("There is no such edit pass.")
    saved["plan"]["items"] = [it for it in saved["plan"].get("items") or [] if _valid_item(it)][:MAX_ITEMS]
    return saved


def apply(d: str, pid: str, only: list[str] | None = None, proposal: str | None = None) -> dict:
    """Make the planned changes (all, or the ones named in `only`) as one undo step. Each is checked again against the film as it is now; one that no longer fits is skipped and listed."""
    from . import colormatch, editing, fit, media, shothistory
    from .library import shot_state
    saved = load_pass(d, pid)
    if any(i["op"]["op"] == "colour" and (only is None or i["id"] in only) for i in saved["plan"]["items"]) and not colormatch.state(d).get("analysed"):
        try:
            colormatch.analyze(d)                  # looking at every take takes a while: done before the project is held, never inside it
        except SystemExit:
            pass                                    # said again below, where the change is skipped with its reason
    with locked(d):
        saved = load_pass(d, pid)
        if saved.get("applied"):
            raise SystemExit("This edit pass was already made.")
        if saved["plan"].get("base") != fingerprint(d):
            raise SystemExit("The film has changed since this pass was made. Make it again to see what it would do now.")
        chosen = [it for it in saved["plan"]["items"] if only is None or it["id"] in only]
        if not chosen:
            raise SystemExit("Nothing is ticked.")
        applied, skipped = [], []
        ed0 = editing.load(d)
        sh0 = shothistory._journal(d)["undo"]
        colour_before = None
        for it in (i for i in chosen if i["op"]["op"] == "move_cut"):                              # cuts first: the other changes are measured on the new shots
            op = it["op"]
            try:
                name, doc = editing._plan(d)
                a, b, _sa, _sb = editing._pair(doc, op["left"], op["right"])
                st = shot_state(d)
                if st.get(a["id"], {}).get("locked") or st.get(b["id"], {}).get("locked"):
                    raise SystemExit("A shot beside the cut is locked.")
                if abs(float(a["end"]) - op["from"]) > 0.02:
                    raise SystemExit("The cut has been moved since.")
                editing.move_cut(d, op["left"], op["right"], op["to"], snap=False)
                applied.append(it["id"])
            except SystemExit as e:
                skipped.append({"id": it["id"], "why": str(e)[:160]})
        ids = sorted({s for it in chosen for s in it.get("shots") or [] if isinstance(s, str)})

        @shothistory.tracked("Edit pass", lambda d, *a, **k: ids)
        def settings(d: str) -> None:
            st = shot_state(d)
            known = {s["id"] for sc in editing._plan(d)[1].get("scenes", []) for s in sc.get("shots", [])}
            for it in (i for i in chosen if i["op"]["op"] in ("fit", "transition")):
                op = it["op"]
                sid = str(op["shot"])
                try:
                    if sid not in known:
                        raise SystemExit("That shot is not in the film.")
                    if st.get(sid, {}).get("locked"):
                        raise SystemExit(f"{sid} is locked.")
                    if op["op"] == "fit":
                        if st.get(sid, {}).get("fit"):
                            raise SystemExit(f"{sid} was given a take window since.")
                        fit.set_fit(d, [sid], op["fit"])
                    else:
                        if str(st.get(sid, {}).get("transition") or "cut") != "cut":
                            raise SystemExit(f"{sid} was given a transition since.")
                        media.set_transition(d, [sid], op["kind"], op["seconds"])
                    applied.append(it["id"])
                except SystemExit as e:
                    skipped.append({"id": it["id"], "why": str(e)[:160]})

        settings(d)
        for it in (i for i in chosen if i["op"]["op"] == "colour"):
            op = it["op"]
            try:
                before = colormatch.state(d)
                colour_before = {"enabled": bool(before["enabled"]), "neutralise": bool(before["neutralise"])}
                if not before.get("analysed"):
                    raise SystemExit("The colour of the takes could not be looked at yet.")
                spec = {"enabled": True}
                if op.get("neutralise") is not None:
                    spec["neutralise"] = bool(op["neutralise"])
                colormatch.set_options(d, spec)
                applied.append(it["id"])
            except SystemExit as e:
                skipped.append({"id": it["id"], "why": str(e)[:160]})
        ed1, sh1 = editing.load(d), shothistory._journal(d)["undo"]
        record = {"at": int(time.time()), "items": applied, "cuts": int(ed1["revision"] - ed0["revision"]),
                  "editing_revision": ed1["revision"], "shot_entry": sh1[-1]["id"] if len(sh1) > len(sh0) or (sh1 and sh0 and sh1[-1]["id"] != sh0[-1]["id"]) else None, "colour_before": colour_before}
        saved["applied"] = record
        _write(_pfile(d, pid), saved)
    if proposal:
        _settle(d, proposal)
    return {"id": pid, "applied": len(applied), "skipped": skipped, "can_undo": bool(applied)}


def _settle(d: str, proposal: str) -> None:
    """The suggestion that asked for this pass is answered by making it."""
    from . import agentapi
    try:
        with locked(d):
            pend = agentapi._proposals(d)
            p = next((x for x in pend if x["id"] == proposal and x["status"] == "pending" and x["tool"] == "edit_my_film"), None)
            if p:
                p["status"], p["applied"] = "applied", int(time.time())
                agentapi._write(agentapi._ppath(d), pend)
    except OSError:
        pass


def undo(d: str, pid: str) -> dict:
    """Put back everything the pass made, but only if nothing else has been changed since (otherwise it says so and leaves the film as it is)."""
    from . import colormatch, editing, shothistory
    with locked(d):
        saved = load_pass(d, pid)
        rec = saved.get("applied")
        if not isinstance(rec, dict) or rec.get("undone"):
            raise SystemExit("There is nothing to undo for this pass.")
        ed = editing.load(d)
        top = shothistory._journal(d)["undo"]
        n = _num(rec.get("cuts"), 0.0)
        moved = int(min(max(n, 0.0), MAX_ITEMS))                      # a pass file may come from anywhere: a count is a small whole number or nothing
        if ed["revision"] != rec.get("editing_revision") or (rec.get("shot_entry") and (not top or top[-1].get("id") != rec["shot_entry"])):
            raise SystemExit("Something was changed after this pass, so it cannot be undone as one step. Use Undo in Edit cuts and in the shot's history to step back one change at a time.")
        if rec.get("shot_entry"):
            shothistory.undo(d)
        for _ in range(moved):
            editing.undo(d)
        cb = rec.get("colour_before")
        if isinstance(cb, dict):
            colormatch.set_options(d, {"enabled": bool(cb.get("enabled")), "neutralise": bool(cb.get("neutralise"))})
        rec["undone"] = int(time.time())
        _write(_pfile(d, pid), saved)
    return {"id": pid, "undone": True}


def run(d: str, action: str, x: dict) -> dict:
    only = x.get("only")
    only = [str(i) for i in only][:MAX_ITEMS] if isinstance(only, list) else None
    if action == "styles":
        return styles()
    if action == "plan":
        return make(d, str(x.get("style", "sleek")), x.get("scope"))
    if action == "apply":
        return apply(d, str(x.get("id", "")), only, str(x["proposal"]) if isinstance(x.get("proposal"), str) and ID.fullmatch(x["proposal"]) else None)
    if action == "undo":
        return undo(d, str(x.get("id", "")))
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-editpass")
    ap.add_argument("action", choices=["styles", "plan", "apply", "undo"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        print(json.dumps({"event": "result", "data": run(a.project, a.action, x if isinstance(x, dict) else {})}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
