"""Motion presets: recipes that make ordinary, editable text and graphics layers from the song. See ADR-13 in docs/architecture/09-decisions.md.

A preset reads the song map once (lyric lines, sections and their energy, hit accents, tempo) and writes normal layers (overlays.json) into a group of its own. They are drawn by the same
overlay engine as every other layer, so the preview and the export agree. Applying a preset again replaces only its own group; every layer can be edited, restyled, reordered or deleted
afterwards; undo is the layers' own undo. Free: nothing here sends anything or costs anything.

  lyrics     one line of lyrics at a time, timed to the song; how each line moves can follow the song's energy
  title      a title card, a lower third, end credits
  structure  a small label at the start of every section of the song

Not here (see ADR-13): per-word timing (the song map times lines, not words), a visualiser drawn from the sound, and turning a sentence into a composition with an AI model.

  python -m pulseframe_analysis.motion <catalog|plan|apply|remove> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import uuid

from . import layerkit as LK, overlays as O
from .projectlock import writes

PREFIX = "motion:"
LYRIC_PREFIX = "motion:lyrics_"
MAX_CREDIT_LINES = 30
MAX_LABELS = 24
SAMPLE = 6

POSITIONS = tuple(LK.Y)
COMMON_LYRICS = [{"key": "position", "label": "Where", "type": "choice", "choices": list(POSITIONS), "default": "bottom"},
                 {"key": "upper", "label": "Capital letters", "type": "bool", "default": False},
                 {"key": "color", "label": "Colour", "type": "colour", "default": "#ffffff"},
                 {"key": "size", "label": "Size", "type": "number", "min": 0.03, "max": 0.15, "default": 0.07}]

PRESETS: list[dict] = [
    {"id": "lyrics_clean", "name": "Lyrics: clean", "kind": "lyrics", "anim": "fade", "description": "Each line fades in and out, simple and easy to read.", "options": COMMON_LYRICS},
    {"id": "lyrics_typewriter", "name": "Lyrics: typewriter", "kind": "lyrics", "anim": "typewriter", "description": "Each line is typed out as it is sung.", "options": COMMON_LYRICS},
    {"id": "lyrics_rise", "name": "Lyrics: rise", "kind": "lyrics", "anim": "rise", "description": "Each line rises into place, slow and poetic.", "options": COMMON_LYRICS},
    {"id": "lyrics_pop", "name": "Lyrics: pop", "kind": "lyrics", "anim": "pop", "description": "Each line pops in, lively and playful.", "options": COMMON_LYRICS},
    {"id": "lyrics_beat", "name": "Lyrics: pulse to the beat", "kind": "lyrics", "anim": "pulse", "description": "Each line breathes with the song's tempo.", "options": COMMON_LYRICS},
    {"id": "lyrics_energy", "name": "Lyrics: follow the song's energy", "kind": "lyrics", "anim": "energy",
     "description": "Quiet sections fade softly, middling ones rise, and the loudest ones hit on the song's strong beats, a little bigger. Decided once from the song map.", "options": COMMON_LYRICS},
    {"id": "title_card", "name": "Title card", "kind": "title", "description": "A big title with a subtitle under it, at the time you choose.",
     "options": [{"key": "title", "label": "Title", "type": "text", "required": True}, {"key": "subtitle", "label": "Subtitle", "type": "text", "default": ""},
                 {"key": "at", "label": "Starts at (seconds)", "type": "number", "min": 0, "max": 86400, "default": 0.5}, {"key": "hold", "label": "Stays for (seconds)", "type": "number", "min": 1, "max": 30, "default": 4},
                 {"key": "color", "label": "Colour", "type": "colour", "default": "#ffffff"}]},
    {"id": "lower_third", "name": "Lower third", "kind": "title", "description": "A name and a line under it that slide in over a thin rule, low on the left.",
     "options": [{"key": "name", "label": "Name", "type": "text", "required": True}, {"key": "role", "label": "Line under it", "type": "text", "default": ""},
                 {"key": "at", "label": "Starts at (seconds)", "type": "number", "min": 0, "max": 86400, "default": 2}, {"key": "hold", "label": "Stays for (seconds)", "type": "number", "min": 1, "max": 30, "default": 4},
                 {"key": "color", "label": "Colour", "type": "colour", "default": "#ffffff"}]},
    {"id": "end_credits", "name": "End credits", "kind": "title", "description": "One credit at a time rising into the middle of the picture, near the end of the song.",
     "options": [{"key": "lines", "label": "Credits (one per line)", "type": "text", "multiline": True, "required": True},
                 {"key": "at", "label": "Starts at (seconds; empty for the end of the song)", "type": "number", "min": 0, "max": 86400, "default": None},
                 {"key": "each", "label": "Each stays for (seconds)", "type": "number", "min": 1, "max": 10, "default": 3}, {"key": "color", "label": "Colour", "type": "colour", "default": "#ffffff"}]},
    {"id": "section_labels", "name": "Section labels", "kind": "structure", "description": "A small label (Verse 1, Chorus...) sliding in at the start of each section of the song.",
     "options": [{"key": "color", "label": "Colour", "type": "colour", "default": "#ffffff"}, {"key": "size", "label": "Size", "type": "number", "min": 0.02, "max": 0.08, "default": 0.035}]},
]
BY_ID = {p["id"]: p for p in PRESETS}


def group_of(pid: str) -> str:
    return PREFIX + pid


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError, RecursionError):
        return default


def _song(d: str) -> dict:
    """The song map with only what this module reads, in shapes it can rely on: a shared project's file may hold anything."""
    sm = _read(os.path.join(d, "songmap.json"), {})
    sm = sm if isinstance(sm, dict) else {}
    secs = []
    for s in sm.get("sections") if isinstance(sm.get("sections"), list) else []:
        if isinstance(s, dict):
            a, b, e = _time(s.get("start")), _time(s.get("end")), _num(s.get("energy"), 0, 10, -1) if s.get("energy") is not None else None
            if a is not None and b is not None and b > a:
                secs.append({"start": a, "end": b, "label": s.get("label"), "group": s.get("group"), "energy": None if e is None or e < 0 else e})
    dur = _time(sm.get("duration"))
    return {"sections": secs, "duration": dur or 0.0, "bpm": sm.get("bpm"), "lyrics": sm.get("lyrics")}


def _time(v) -> float | None:
    """A time in seconds the song map can really hold: a finite number from 0 to a day, or None."""
    try:
        x = float(v)
    except (TypeError, ValueError, OverflowError):
        return None
    return x if math.isfinite(x) and 0 <= x <= 86400 else None


def _num(v, lo: float, hi: float, default: float) -> float:
    try:
        x = float(v)
    except (TypeError, ValueError, OverflowError):
        return default
    return default if not math.isfinite(x) else max(lo, min(hi, x))


def _colour(v, default: str = "#ffffff") -> str:
    s = str(v or "").strip()
    return s if len(s) == 7 and s[0] == "#" and all(c in "0123456789abcdefABCDEF" for c in s[1:]) else default


def _text(v, limit: int = 120) -> str:
    return " ".join(str(v or "").split())[:limit]


# ---------------------------------------------------------------- what the song says

def energy_at(sm: dict, t: float) -> float | None:
    """The energy (1 to 10) of the section the time falls in, or None when the song map has no sections with an energy."""
    for s in sm.get("sections") or []:
        if s["start"] <= t < s["end"] and s.get("energy") is not None:
            return float(s["energy"])
    return None


def mood_of(energy: float | None) -> str:
    """calm, middling or loud: decided from the song's own energy numbers, never guessed from the words."""
    if energy is None:
        return "middling"
    return "loud" if energy >= 7 else "calm" if energy <= 4 else "middling"


LOOK = {"calm": {"anim": "fade", "scale": 0.92}, "middling": {"anim": "rise", "scale": 1.0}, "loud": {"anim": "accent", "scale": 1.12}}


# ---------------------------------------------------------------- building the layers

def _layer(d: str, group: str, spec: dict) -> dict:
    o = O._clean(d, {**spec, "group": group})
    o["id"] = "ov_" + uuid.uuid4().hex[:8]
    return o


def _lyrics(d: str, preset: dict, opt: dict) -> tuple[list[dict], list[str]]:
    lines = LK._lines(d)
    if not lines:
        raise SystemExit("This song has no timed lyric lines yet. Listen to the song with its lyrics first.")
    if len(lines) > O.MAX_OVERLAYS:
        raise SystemExit(f"This song has {len(lines)} lyric lines and a project can have {O.MAX_OVERLAYS} layers at most.")
    sm = _song(d)
    pos = opt.get("position") if opt.get("position") in POSITIONS else "bottom"
    base = {"kind": "text", "color": _colour(opt.get("color")), "size": _num(opt.get("size"), 0.03, 0.15, 0.07), "shadow": True, "x": 0.5, "y": LK.Y[pos]}
    group, notes = group_of(preset["id"]), []
    made = []
    moods = {"calm": 0, "middling": 0, "loud": 0}
    for ln, (start, end) in zip(lines, LK.line_times(lines)):
        text = ln["text"].upper() if opt.get("upper") else ln["text"]
        spec = {**base, "text": text, "start": start, "end": end}
        if preset["anim"] == "energy":
            mood = mood_of(energy_at(sm, ln["start"]))
            moods[mood] += 1
            spec.update(anim=LOOK[mood]["anim"], size=round(min(0.15, base["size"] * LOOK[mood]["scale"]), 4))
        else:
            spec["anim"] = preset["anim"]
        made.append(_layer(d, group, spec))
    if preset["anim"] == "energy":
        if not any(s.get("energy") is not None for s in sm.get("sections") or []):
            notes.append("This song map has no section energy yet, so every line moves the same way (rise).")
        else:
            notes.append(f"{moods['calm']} quiet, {moods['middling']} middling and {moods['loud']} loud lines.")
    if preset["anim"] == "pulse" and not O.beat_grid(d):
        notes.append("This song has no tempo yet, so the lines will not pulse.")
    if any(o.get("group") == LK.GROUP for o in O.load(d)):
        notes.append("You already have kinetic lyrics made from the Layers panel. Both would show at once: remove one.")
    return made, notes


def _scrim(d: str, group: str, start: float, end: float, opacity: float, name: str = "Dim the picture") -> dict:
    """A black layer over the whole picture at some opacity, so white lettering stays readable over a bright or busy shot. Found when end credits could not be read over the film's last scenes.
    It is an ordinary layer: change its opacity or delete it in the Layers panel."""
    return _layer(d, group, {"kind": "fill", "color": "#000000", "opacity": opacity, "start": round(start, 3), "end": round(end, 3), "fade": 0.7, "name": name})


def _title_card(d: str, opt: dict) -> tuple[list[dict], list[str]]:
    title = _text(opt.get("title"))
    if not title:
        raise SystemExit("Write the title.")
    at, hold, col, g = _num(opt.get("at"), 0, 86400, 0.5), _num(opt.get("hold"), 1, 30, 4), _colour(opt.get("color")), group_of("title_card")
    made = [_scrim(d, g, at, at + hold, 0.35),
            _layer(d, g, {"kind": "text", "text": title, "start": at, "end": at + hold, "x": 0.5, "y": 0.45, "size": 0.11, "color": col, "shadow": True, "anim": "zoom_in", "name": "Title"})]
    if _text(opt.get("subtitle")):
        made.append(_layer(d, g, {"kind": "text", "text": _text(opt.get("subtitle")), "start": at + 0.4, "end": at + hold, "x": 0.5, "y": 0.58, "size": 0.045, "color": col, "shadow": True, "anim": "fade", "name": "Subtitle"}))
    return made, []


def _lower_third(d: str, opt: dict) -> tuple[list[dict], list[str]]:
    name = _text(opt.get("name"), 80)
    if not name:
        raise SystemExit("Write the name.")
    at, hold, col, g = _num(opt.get("at"), 0, 86400, 2), _num(opt.get("hold"), 1, 30, 4), _colour(opt.get("color")), group_of("lower_third")
    made = [_layer(d, g, {"kind": "shape", "shape": "line", "start": at, "end": at + hold, "x": 0.22, "y": 0.8, "width": 0.3, "stroke": col, "anim": "wipe", "name": "Rule"}),
            _layer(d, g, {"kind": "text", "text": name, "start": at + 0.15, "end": at + hold, "x": 0.22, "y": 0.855, "size": 0.05, "color": col, "shadow": True, "anim": "slide_right", "name": "Name"})]
    if _text(opt.get("role"), 80):
        made.append(_layer(d, g, {"kind": "text", "text": _text(opt.get("role"), 80), "start": at + 0.3, "end": at + hold, "x": 0.22, "y": 0.91, "size": 0.032, "color": col, "shadow": True, "anim": "slide_right", "name": "Line"}))
    return made, []


def _end_credits(d: str, opt: dict) -> tuple[list[dict], list[str]]:
    lines = [_text(x, 80) for x in str(opt.get("lines") or "").splitlines()]
    lines = [x for x in lines if x][:MAX_CREDIT_LINES]
    if not lines:
        raise SystemExit("Write at least one credit.")
    each, col, g, notes = _num(opt.get("each"), 1, 10, 3), _colour(opt.get("color")), group_of("end_credits"), []
    dur = float(_song(d)["duration"] or 0)
    at = _num(opt.get("at"), 0, 86400, max(0.0, dur - each * len(lines) - 1.0)) if opt.get("at") not in (None, "") else max(0.0, dur - each * len(lines) - 1.0)
    if dur and at + each * len(lines) > dur + 0.5:
        notes.append("The credits run past the end of the song; the last ones are cut off. Start them earlier or shorten them.")
    made = [_scrim(d, g, at, at + each * len(lines), 0.6)] + [
        _layer(d, g, {"kind": "text", "text": t, "start": round(at + i * each, 3), "end": round(at + (i + 1) * each, 3), "x": 0.5, "y": 0.5, "size": 0.06, "color": col, "shadow": True, "anim": "rise", "name": f"Credit {i + 1}"})
        for i, t in enumerate(lines)]
    return made, notes


def _section_labels(d: str, opt: dict) -> tuple[list[dict], list[str]]:
    secs = _song(d)["sections"]
    g, made = group_of("section_labels"), []
    for s in secs:
        a, b = s["start"], s["end"]
        label = _text(s.get("group") or s.get("label"), 40)
        if label and b - a >= 3.0 and len(made) < MAX_LABELS:
            made.append(_layer(d, g, {"kind": "text", "text": label.upper(), "start": round(a + 0.1, 3), "end": round(a + 2.5, 3), "x": 0.13, "y": 0.08, "size": _num(opt.get("size"), 0.02, 0.08, 0.035),
                                      "color": _colour(opt.get("color")), "shadow": True, "anim": "slide_right", "name": label}))
    if not made:
        raise SystemExit("This song has no sections yet. Listen to the song first.")
    return made, ([f"Only the first {MAX_LABELS} sections get a label."] if len(secs) > MAX_LABELS else [])


def build(d: str, pid: str, opt: dict | None) -> tuple[list[dict], list[str]]:
    p = BY_ID.get(str(pid))
    if not p:
        raise SystemExit("That motion preset is not here.")
    opt = opt if isinstance(opt, dict) else {}
    if p["kind"] == "lyrics":
        return _lyrics(d, p, opt)
    return {"title_card": _title_card, "lower_third": _lower_third, "end_credits": _end_credits, "section_labels": _section_labels}[p["id"]](d, opt)


def _replaced(pid: str) -> str:
    """The groups a preset replaces when it is applied: a lyrics look replaces any other lyrics look, a title its own earlier one."""
    return LYRIC_PREFIX if BY_ID[pid]["kind"] == "lyrics" else group_of(pid)


def _is_replaced(o: dict, rule: str) -> bool:
    g = str(o.get("group") or "")
    return g.startswith(rule) if rule.endswith("_") else g == rule


# ---------------------------------------------------------------- the door

def catalog(d: str) -> dict:
    sm = _song(d)
    groups: dict[str, int] = {}
    for o in O.load(d):
        g = str(o.get("group") or "")
        if g.startswith(PREFIX):
            groups[g[len(PREFIX):]] = groups.get(g[len(PREFIX):], 0) + 1
    return {"presets": PRESETS, "applied": groups, "song": {"lines": len(LK._lines(d)), "sections": len(sm["sections"]), "duration": float(sm["duration"] or 0), "tempo": bool(O.beat_grid(d))},
            "layers": len(O.load(d)), "max_layers": O.MAX_OVERLAYS}


def plan(d: str, pid: str, opt: dict | None = None) -> dict:
    made, notes = build(d, pid, opt)
    rule = _replaced(str(pid))
    gone = [o for o in O.load(d) if _is_replaced(o, rule)]
    total = len(O.load(d)) - len(gone) + len(made)
    if total > O.MAX_OVERLAYS:
        raise SystemExit(f"That would make {len(made)} layers and the project would pass {O.MAX_OVERLAYS}. Remove some layers first.")
    return {"preset": pid, "count": len(made), "replaces": len(gone), "notes": notes, "sample": [{"text": o.get("text", ""), "start": o["start"], "end": o["end"], "anim": o["anim"], "kind": o["kind"]} for o in made[:SAMPLE]]}


@writes
def apply(d: str, pid: str, opt: dict | None = None) -> dict:
    made, notes = build(d, pid, opt)
    rule = _replaced(str(pid))
    items = O.load(d)
    keep = [o for o in items if not _is_replaced(o, rule)]
    if len(keep) + len(made) > O.MAX_OVERLAYS:
        raise SystemExit(f"That would make {len(made)} layers and the project would pass {O.MAX_OVERLAYS}. Remove some layers first.")
    O._save(d, keep + made)
    return {"made": len(made), "replaced": len(items) - len(keep), "notes": notes, "layers": O.resolve(d)}


@writes
def remove(d: str, pid: str) -> dict:
    if str(pid) not in BY_ID:
        raise SystemExit("That motion preset is not here.")
    rule = _replaced(str(pid))
    items = O.load(d)
    keep = [o for o in items if not _is_replaced(o, rule)]
    O._save(d, keep)
    return {"removed": len(items) - len(keep), "layers": O.resolve(d)}


ACTIONS = ["catalog", "plan", "apply", "remove"]


def run(d: str, action: str, x: dict) -> dict:
    if action == "catalog":
        return catalog(d)
    if action == "plan":
        return plan(d, str(x.get("preset", "")), x.get("options"))
    if action == "apply":
        return apply(d, str(x.get("preset", "")), x.get("options"))
    if action == "remove":
        return remove(d, str(x.get("preset", "")))
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-motion")
    ap.add_argument("action", choices=["catalog", "plan", "apply", "remove"])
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
        print(json.dumps({"event": "error", "message": f"Motion presets stopped: {str(e)[:160]}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
