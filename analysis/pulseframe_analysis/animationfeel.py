"""Animation feel and movement cycles: how a drawn film MOVES, chosen once for the project, and a walk or dance loop for a single shot.

Feel is a handful of settings (a personality is only a starting set of them; every number can be changed on its own):

  feel = {personality, cadence 1|2|3, squash, anticipation, overshoot, smear, comic_pause, face}   each control 0 (off) to 3 (strong)

A cycle is the repeating movement of one shot: a walk (Walk, Sneak, Strut, March, Run, Skip, Tiptoe, Limp) or a dance loop (Bounce, Sway, Step-touch, Head nod, Two-step, Shoulder roll).

Both become words in the prompt of a VIDEO take only; they never change a picture, never queue or charge anything, and results vary by model. What makes it fit a music video is the tempo:
a cycle is given the song's own beat ("one step on every beat at 112 BPM, about 0.54 s apart"), and Comic pause becomes "land each move on a beat, then hold the pose for a count".
The words are fixed onto the job when it is queued, so a retry or a later change cannot alter a take already asked for.

State is in project.json: look.feel (absent = Off, requests unchanged) and look.cycles = {shot id: cycle name}.

  python -m pulseframe_analysis.stylebible feel_options|feel_get <project>
  python -m pulseframe_analysis.stylebible feel_set <project> --data '{"personality": "Bouncy"}'
  python -m pulseframe_analysis.stylebible feel_cycle <project> --data '{"shot": "S01-02", "cycle": "Strut"}'     (cycle "" clears it)
"""
from __future__ import annotations

import os
import re

from .projectlock import writes

LEVELS = ("Off", "Light", "Clear", "Strong")
CADENCES = {1: "on ones (smooth, every frame drawn)", 2: "on twos (a new drawing every second frame, the classic look)", 3: "on threes (a stepped, limited look)"}
MAX_TEXT = 420
HOLD_COUNTS = (0, 1, 2, 4)                      # counts of stillness for comic pause 0..3

CONTROLS = {
    "squash": ("Squash and stretch", ["", "a little squash and stretch on landings and jumps", "clear squash and stretch: bodies flatten on impact and stretch in fast motion",
                                    "strong, rubbery squash and stretch: bodies flatten and stretch far past realistic, keeping their volume"]),
    "anticipation": ("Anticipation", ["", "a short preparing move before each action", "a clear wind-up in the opposite direction before each action",
                                    "a big, held wind-up before each action, the pose coiled before it releases"]),
    "overshoot": ("Overshoot and settle", ["", "a small overshoot, then settle", "a clear overshoot past the final pose, then settle back",
                                         "a big overshoot that wobbles several times before it settles"]),
    "smear": ("Smear frames", ["", "a motion smear on the fastest frame only", "smear frames on fast moves: the limb is stretched along its path",
                              "strong smear frames and multiples on fast moves, the drawing stretched across its whole path"]),
    "comic_pause": ("Held poses on the beat", ["", "land each move on a beat, then hold the pose for one count",
                                              "land each move on a beat, then hold the pose for two counts before the next move",
                                              "land each move on a beat, then freeze for a full bar before the next move"]),
    "face": ("Face deformation", ["", "slightly stretched, expressive faces", "faces that stretch and squash with the emotion: wide eyes, big mouths",
                                "extreme face deformation: eyes bulge, jaws drop, features spring far off the face and back"]),
}
PERSONALITIES = {
    "Snappy": dict(cadence=2, squash=1, anticipation=2, overshoot=1, smear=2, comic_pause=0, face=1),
    "Bouncy": dict(cadence=2, squash=3, anticipation=2, overshoot=3, smear=1, comic_pause=1, face=2),
    "Rubbery": dict(cadence=1, squash=3, anticipation=1, overshoot=2, smear=3, comic_pause=1, face=3),
    "Deadpan": dict(cadence=3, squash=0, anticipation=1, overshoot=0, smear=0, comic_pause=3, face=1),
    "Frantic": dict(cadence=1, squash=2, anticipation=1, overshoot=2, smear=3, comic_pause=0, face=3),
    "Gentle": dict(cadence=2, squash=1, anticipation=2, overshoot=1, smear=0, comic_pause=1, face=1),
}
WALKS = {"Walk": "an even walk cycle", "Sneak": "a low, slow sneaking walk cycle, weight on the toes", "Strut": "a proud strut, chest out, exaggerated hip swing",
         "March": "a stiff march, arms swinging straight", "Run": "a running cycle with a lean and a flight phase", "Skip": "a light skipping cycle with a bounce",
         "Tiptoe": "an on-tiptoe walk, arms balancing", "Limp": "a limping walk cycle, weight favouring one leg"}
DANCES = {"Bounce": "a steady knee bounce, the whole body dropping and rising with the beat", "Sway": "a slow side-to-side sway, the weight moving from foot to foot",
          "Step-touch": "a step-touch loop: step out, bring the other foot to touch, and back", "Head nod": "a head nod on every beat, the shoulders loose",
          "Two-step": "a two-step loop: two steps left, two steps right, the arms swinging", "Shoulder roll": "a rolling shoulder move, one shoulder after the other"}
CYCLES = {**WALKS, **DANCES}
KIND = {**{k: "walk" for k in WALKS}, **{k: "dance" for k in DANCES}}


def _project(d: str) -> dict:
    from .stylebible import _project as p
    return p(d)


def _clean_level(v, name):
    if type(v) is not int or not 0 <= v <= 3:
        raise SystemExit(f"{CONTROLS[name][0]} is a number from 0 to 3.")
    return v


def clean(feel) -> dict:
    """The settings, checked. An unknown personality or an out-of-range number is refused; a personality alone fills in its own numbers."""
    if not isinstance(feel, dict):
        raise SystemExit("The feel of the film is a set of settings.")
    out: dict = {}
    pers = feel.get("personality")
    if pers not in (None, "", "Custom"):
        if pers not in PERSONALITIES:
            raise SystemExit("Choose an Animation Personality from the list.")
        out.update(PERSONALITIES[pers])
        out["personality"] = pers
    for k in CONTROLS:
        if k in feel:
            out[k] = _clean_level(feel[k], k)
            if pers in PERSONALITIES and out[k] != PERSONALITIES[pers][k]:
                out["personality"] = "Custom"
    if "cadence" in feel:
        if type(feel["cadence"]) is not int or feel["cadence"] not in CADENCES:
            raise SystemExit("Cadence is on ones, twos or threes.")
        out["cadence"] = feel["cadence"]
        if pers in PERSONALITIES and out["cadence"] != PERSONALITIES[pers]["cadence"]:
            out["personality"] = "Custom"
    for k in CONTROLS:
        out.setdefault(k, 0)
    out.setdefault("cadence", 2)
    out.setdefault("personality", "Custom")
    return out


def options() -> dict:
    return {"levels": list(LEVELS), "controls": [{"id": k, "name": v[0], "words": v[1]} for k, v in CONTROLS.items()],
            "personalities": {k: dict(v) for k, v in PERSONALITIES.items()}, "cadences": {str(k): v for k, v in CADENCES.items()},
            "cycles": [{"name": k, "kind": KIND[k], "words": v} for k, v in CYCLES.items()]}


def get(d: str) -> dict:
    look = _project(d).get("look")
    look = look if isinstance(look, dict) else {}
    feel = look.get("feel") if isinstance(look.get("feel"), dict) else None
    cycles = look.get("cycles") if isinstance(look.get("cycles"), dict) else {}
    return {"feel": clean(feel) if feel else None, "cycles": {k: v for k, v in cycles.items() if v in CYCLES}}


@writes
def set_feel(d: str, feel) -> dict:
    """Set the film's feel; None (or an empty set) turns it off again."""
    from . import stylebible
    project = _project(d)
    lk = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    if not feel:
        lk.pop("feel", None)
    else:
        lk["feel"] = clean(feel)
    project["look"] = lk
    stylebible._write(d, project)                                           # noqa: SLF001
    return get(d)


@writes
def set_cycle(d: str, shot: str, cycle: str | None) -> dict:
    from . import stylebible
    from .safe import ID
    if not isinstance(shot, str) or not ID.fullmatch(shot):
        raise SystemExit("Choose a shot.")
    if cycle and cycle not in CYCLES:
        raise SystemExit("Choose a cycle from the list.")
    project = _project(d)
    lk = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    cyc = dict(lk.get("cycles") or {})
    if cycle:
        cyc[shot] = cycle
    else:
        cyc.pop(shot, None)
    if cyc:
        lk["cycles"] = cyc
    else:
        lk.pop("cycles", None)
    project["look"] = lk
    stylebible._write(d, project)                                           # noqa: SLF001
    return get(d)


def _tempo(d: str) -> float:
    from .dance import _grid, _read
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    return _grid(sm)[0]


def text(feel: dict | None, cycle: str | None, bpm: float, performers: bool = True) -> str:
    """The movement words for one video take. '' when nothing is set. Pure."""
    parts: list[str] = []
    f = feel or {}
    if cycle in CYCLES:
        line = f"The movement is {CYCLES[cycle]}, repeating cleanly"
        if bpm > 0:
            line += f", one step on every beat at {round(bpm)} BPM (a beat about every {60.0 / bpm:.2f} s)"
        parts.append(line)
    for k, (_, lines) in CONTROLS.items():
        lvl = f.get(k, 0)
        if not lvl:
            continue
        if k == "face" and not performers:
            continue
        parts.append(lines[lvl])
    if f.get("cadence") == 3:
        parts.append("limited animation: held drawings with crisp changes")
    elif f.get("cadence") == 2 and f:
        parts.append("animated on twos: a new drawing every second frame")
    out: list[str] = []
    for p in (x.strip().rstrip(".") for x in parts if x):                  # whole clauses only: the later, smaller ones are the first to go when the words get long
        if len(". ".join(out + [p])) + 1 > MAX_TEXT:
            break
        out.append(p)
    return (". ".join(out) + ".") if out else ""


def for_shot(d: str, project: dict, shot: dict) -> dict | None:
    """The words to keep on a video job for this shot, or None when the project has no feel and the shot no cycle (requests stay exactly as they were)."""
    look = project.get("look") if isinstance(project.get("look"), dict) else {}
    feel = look.get("feel") if isinstance(look.get("feel"), dict) else None
    cycle = (look.get("cycles") or {}).get(shot.get("id")) if isinstance(look.get("cycles"), dict) else None
    if not feel and cycle not in CYCLES:
        return None
    t = text(clean(feel) if feel else None, cycle, _tempo(d), bool(shot.get("performers")))
    return {"text": t, "cycle": cycle if cycle in CYCLES else None} if t else None
