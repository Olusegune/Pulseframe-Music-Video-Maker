"""How a performance is played: the kind of moment a shot is, the creative overrides that change it, and the acting rules of the look it is drawn in.

  modes       Each shot is one kind of moment: sing to the camera, sing inside the story, act, instrumental (no vocal), dance, expressive movement (no choreography), dialogue (spoken), or
              stillness. It is worked out from what the project already knows (who sings, what is spoken, the scene's reading, the dance choice) and says why; you can set any shot yourself.
              Dancing is never a default: a shot dances only when it was asked for (by you, the screenplay, the scene's reading).
  overrides   "More restrained", "Longer hesitation", "Less dancing"... are not words added to a prompt. Each one changes named settings (intensity, body movement, hesitation, eye contact,
              vulnerability, tension, exaggeration, framing, dance) at the project, a scene, a character or a shot (shot > scene > character > project), and those settings change the beats and
              the acting profile and dance choice the rest of PULSEFRAME already reads.
  style       The look chosen for the project decides how feeling is acted: photoreal acts with the face; a stylised, drawn, clay or robot character keeps its design and acts with poses, timing and
              selective exaggeration. Emotion never makes a stylised character look photographic.

Kept in performance_director.json next to the emotion map and the beats (see performance_director.py).
"""
from __future__ import annotations

import os
import re

from .projectlock import writes
from .acting import _num, _read, _txt
from .jsoncache import read_only

MODES = ("sing_camera", "sing_world", "acting", "instrumental", "dance", "movement", "dialogue", "still")
MODE_LABEL = {"sing_camera": "Sings to the camera", "sing_world": "Sings inside the story", "acting": "Acting", "instrumental": "Instrumental storytelling", "dance": "Choreographed dance",
              "movement": "Expressive movement", "dialogue": "Spoken dialogue", "still": "Stillness"}
MODE_NOTE = {"sing_camera": "Sings straight into the camera, eyes on the lens.", "sing_world": "Sings inside the scene and does not look at the camera.",
             "instrumental": "Nobody sings in this shot: the story is told by what people do.", "dialogue": "Speaks the lines naturally; nobody sings.",
             "still": "Stays physically still: the performance is in the eyes, the breath and small changes of the face.", "movement": "Expressive, unchoreographed movement, grounded and human."}
NO_DANCE = ("acting", "instrumental", "dialogue", "still", "sing_world", "sing_camera")    # kinds of moment that are never choreographed

# a setting and the values it may take: numbers are small steps either way, words are a choice
KNOBS = {"intensity": ("int", -3, 3), "vulnerability": ("int", -2, 2), "tension": ("int", -2, 2), "exaggeration": ("int", -2, 2), "hesitation": ("sec", 0.0, 3.0),
         "movement": ("enum", ("reduce", "auto", "more")), "eye_contact": ("enum", ("avoid", "auto", "stronger")), "framing": ("enum", ("intimate", "auto", "wider")),
         "dance": ("enum", ("off", "auto", "on"))}
NEUTRAL = {"intensity": 0, "vulnerability": 0, "tension": 0, "exaggeration": 0, "hesitation": 0.0, "movement": "auto", "eye_contact": "auto", "framing": "auto", "dance": "auto"}
# the creative controls: each is a set of changes to the settings above (numbers add, words set)
PRESETS = {
    "more_restrained": {"label": "More restrained", "changes": {"intensity": -2, "exaggeration": -1, "movement": "reduce"}},
    "more_vulnerable": {"label": "More vulnerable", "changes": {"vulnerability": 2, "exaggeration": -1, "eye_contact": "avoid"}},
    "more_tension": {"label": "More tension", "changes": {"tension": 2, "hesitation": 0.5}},
    "less_exaggerated": {"label": "Less exaggerated", "changes": {"exaggeration": -2, "intensity": -1}},
    "longer_hesitation": {"label": "Longer hesitation", "changes": {"hesitation": 1.0}},
    "reduce_body_movement": {"label": "Reduce body movement", "changes": {"movement": "reduce"}},
    "stronger_eye_contact": {"label": "Stronger eye contact", "changes": {"eye_contact": "stronger"}},
    "less_dancing": {"label": "Less dancing", "changes": {"dance": "off"}},
    "more_intimate_framing": {"label": "More intimate framing", "changes": {"framing": "intimate"}},
    "more_expressive": {"label": "More emotionally expressive", "changes": {"intensity": 2, "exaggeration": 1, "movement": "more"}},
}
SCOPES = ("project", "scenes", "characters", "shots")
PROFILE_ORDER = ["restrained", "natural", "expressive", "dramatic", "energetic"]          # performance.PROFILES, quietest first


# ---------------------------------------------------------------- cleaning

def clean_knobs(raw) -> dict:
    """Only known settings, each inside its range; anything else is dropped, and a setting at its neutral value is not kept."""
    out = {}
    for k, spec in KNOBS.items():
        v = (raw if isinstance(raw, dict) else {}).get(k)
        if v is None:
            continue
        if spec[0] == "enum":
            ok = isinstance(v, str) and v in spec[1]
        else:
            ok = isinstance(v, (int, float)) and not isinstance(v, bool)
        if not ok:
            continue
        val = v if spec[0] == "enum" else (round(_num(v, 0, spec[1], spec[2])) if spec[0] == "int" else round(_num(v, 0, spec[1], spec[2]), 1))
        if val != NEUTRAL[k]:
            out[k] = val
    return out


def clean_overrides(raw) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    out = {"project": clean_knobs(raw.get("project"))}
    for scope in ("scenes", "characters", "shots"):
        out[scope] = {_txt(k, 60): c for k, v in list((raw.get(scope) if isinstance(raw.get(scope), dict) else {}).items())[:400] if (c := clean_knobs(v)) and str(k).strip()}
    return out


def clean_modes(raw) -> dict:
    return {_txt(k, 40): v for k, v in list((raw if isinstance(raw, dict) else {}).items())[:600] if v in MODES and str(k).strip()}


# ---------------------------------------------------------------- reading and changing the settings

def _pd():
    from . import performance_director as pd
    return pd


def _plan(d: str) -> dict:
    for name in ("directed", "production"):
        p = _read(os.path.join(d, f"{name}.json"))
        if isinstance(p, dict) and p.get("scenes"):
            return p
    return {}


def _all_shots(d: str) -> list[dict]:
    return [{**sh, "scene": sc.get("number")} for sc in _plan(d).get("scenes", []) for sh in sc.get("shots", []) if isinstance(sh, dict) and sh.get("id")]


def effective(d: str, shot: dict) -> dict:
    """The settings in force for a shot: the project's, then its characters', its scene's, its own (later wins, setting by setting)."""
    ov = _pd().load(d)["overrides"]
    merged = dict(ov["project"])
    for n in [x for x in shot.get("performers") or [] if isinstance(x, str)]:
        merged.update(ov["characters"].get(n, {}))
    merged.update(ov["scenes"].get(str(shot.get("scene")), {}))
    merged.update(ov["shots"].get(str(shot.get("id")), {}))
    return merged


def _combine(cur: dict, changes: dict) -> dict:
    out = dict(cur)
    for k, v in changes.items():
        spec = KNOBS[k]
        out[k] = (out.get(k, NEUTRAL[k]) + v) if spec[0] in ("int", "sec") else v
    return clean_knobs(out)


def scope_shots(d: str, scope: str, key: str | None) -> list[dict]:
    shots = _all_shots(d)
    if scope == "project":
        return shots
    if scope == "scenes":
        return [s for s in shots if str(s.get("scene")) == str(key)]
    if scope == "characters":
        return [s for s in shots if key in (s.get("performers") or [])]
    return [s for s in shots if str(s.get("id")) == str(key)]


@writes
def apply_preset(d: str, preset: str, scope: str = "project", key: str | None = None) -> dict:
    """Apply one creative control to the project, a scene, a character or a shot. It changes the named settings in force there, and it reaches the existing acting profile and dance choice too:
    'more restrained' moves the acting profile one step quieter, 'less dancing' marks the shots in reach as never dancing. Nothing is sent anywhere and nothing is spent."""
    p = PRESETS.get(preset)
    if not p:
        raise SystemExit("Unknown creative control.")
    if scope not in SCOPES or (scope != "project" and not str(key or "").strip()):
        raise SystemExit("Choose what it applies to.")
    if scope != "project" and not scope_shots(d, scope, key):
        raise SystemExit("That " + {"scenes": "scene", "characters": "character", "shots": "shot"}[scope] + " is not in this project.")
    pd = _pd()
    s = pd.load(d)
    ov = s["overrides"]
    if scope == "project":
        ov["project"] = _combine(ov["project"], p["changes"])
        now = ov["project"]
    else:
        k = _txt(key, 60)
        ov[scope][k] = _combine(ov[scope].get(k, {}), p["changes"])
        now = ov[scope][k]
        if not now:
            ov[scope].pop(k, None)
    pd.save(d, s)
    moved = _carry_into_existing(d, p["changes"], scope, key)
    return {"applied": preset, "label": p["label"], "scope": scope, "key": key, "now": now, **moved}


def _carry_into_existing(d: str, changes: dict, scope: str, key: str | None) -> dict:
    """The acting profile and the dance choice are what the rest of PULSEFRAME already reads: change them too, so a control is felt in every prompt and in the dance plan."""
    from . import performance as perf
    shots = scope_shots(d, scope, key)
    out: dict = {}
    if "dance" in changes:
        perf.set_(d, {"dance": {s["id"]: changes["dance"] for s in shots}})
        out["dance_marked"] = len(shots)
    step = (1 if changes.get("intensity", 0) > 0 or changes.get("movement") == "more" else -1 if changes.get("intensity", 0) < 0 or changes.get("movement") == "reduce" else 0)
    if step:
        project = _read(os.path.join(d, "project.json"), {}) or {}
        cur = perf.settings(project)
        now = lambda sc, k: cur[sc].get(k) or cur["default"]                                   # noqa: E731
        if scope == "project":
            moved = {"default": _shift(cur["default"], step)}
        else:
            sc = {"scenes": "scenes", "characters": "characters", "shots": "shots"}[scope]
            moved = {sc: {str(key): _shift(now(sc, str(key)), step)}}
        perf.set_(d, moved)
        out["profile"] = moved
    return out


def _shift(profile: str, step: int) -> str:
    i = PROFILE_ORDER.index(profile) if profile in PROFILE_ORDER else 1
    return PROFILE_ORDER[max(0, min(len(PROFILE_ORDER) - 1, i + step))]


@writes
def reset(d: str, scope: str = "project", key: str | None = None) -> dict:
    pd = _pd()
    s = pd.load(d)
    if scope == "project":
        s["overrides"]["project"] = {}
    elif scope in SCOPES:
        s["overrides"][scope].pop(_txt(key, 60), None)
    else:
        raise SystemExit("Choose what to reset.")
    pd.save(d, s)
    return {"overrides": s["overrides"]}


@writes
def set_mode(d: str, shot_id: str, mode: str | None) -> dict:
    """Choose a shot's kind of moment yourself (or, with None, go back to the automatic one). Yours always wins."""
    if mode is not None and mode not in MODES:
        raise SystemExit("Unknown kind of moment.")
    pd = _pd()
    s = pd.load(d)
    if mode is None:
        s["modes"].pop(str(shot_id), None)
    else:
        s["modes"][str(shot_id)] = mode
    pd.save(d, s)
    return {"modes": s["modes"]}


# ---------------------------------------------------------------- what kind of moment is this shot?

def _vocal_share(d: str, shot: dict) -> tuple[float, float]:
    """(seconds of lyrics heard under the shot, the share of them that are spoken)."""
    from .singers import spoken_share
    sm = read_only(os.path.join(d, "songmap.json"), {}) or {}
    heard = 0.0
    for l in sm.get("lyrics") or []:
        if isinstance(l, dict) and l.get("start") is not None:
            a = _num(l["start"], 0.0, 0.0, 36000.0)
            heard += max(0.0, min(_num(l.get("end") or l["start"], a, 0.0, 36000.0), shot["end"]) - max(a, shot["start"]))
    try:
        return heard, (spoken_share(d, shot) if heard else 0.0)
    except (TypeError, ValueError, AttributeError):      # a songmap with a damaged line (the older reader is not hardened against one): not spoken, rather than a crash
        return heard, 0.0


def mode_for_shot(d: str, shot: dict) -> dict:
    """{mode, label, source: 'you'|'auto', why}. The automatic answer follows what is already known: yours first, then the knobs, then the scene's reading, then who sings."""
    from .onboarding import dance_override
    from .render import sing_setting
    stored = _pd().load(d)["modes"].get(str(shot.get("id")))
    if stored:
        return {"mode": stored, "label": MODE_LABEL[stored], "source": "you", "why": "You chose this."}
    if "start" not in shot or "end" not in shot:
        return {"mode": "acting", "label": MODE_LABEL["acting"], "source": "auto", "why": "No timing for this shot yet."}
    knobs = effective(d, {**shot, "scene": shot.get("scene")})
    marked = dance_override(d, shot.get("id"))
    if knobs.get("dance") == "off":
        marked = "off"
    elif knobs.get("dance") == "on" and marked == "auto":
        marked = "on"
    heard, spoken = _vocal_share(d, shot)
    scene_mode = None
    try:
        from .direction import mode_of_scene
        scene_mode = mode_of_scene(d, shot.get("scene"))
    except Exception:
        pass

    def done(m: str, why: str) -> dict:
        return {"mode": m, "label": MODE_LABEL[m], "source": "auto", "why": why}
    if marked == "on":
        return done("dance", "You asked for dancing in this shot.")
    if heard and spoken >= 0.6:
        return done("dialogue", "Most of the words under this shot are spoken.")
    if marked != "off" and scene_mode in ("full", "symbolic"):
        return done("dance", f"The scene is read as {'full choreography' if scene_mode == 'full' else 'a symbolic dance'}.")
    if scene_mode == "restrained" and not heard:
        return done("still", "The scene is held back and no one sings here: stillness is the performance.")
    if not heard:
        return done("instrumental", "No vocal is heard under this shot.")
    if sing_setting(d, shot.get("id")) == "off":
        return done("acting", "The vocal here is a voice-over or a memory, so nobody on screen sings it.")
    if scene_mode == "expressive" and marked != "off":
        return done("movement", "The scene asks for open, readable movement without a set dance.")
    if scene_mode == "restrained":
        return done("still", "The scene is held back; a sung line is carried by the face, not the body.")
    return done("sing_world", "Someone on screen sings this line. Choose 'sings to the camera' if they should look into the lens.")


# ---------------------------------------------------------------- the acting rules of the look

STYLE_RULES = {
    "stylized_3d": "Keep the stylised 3D look: show the feeling with clear poses, timing and a slightly pushed brow and mouth; never make the faces photorealistic.",
    "2d": "Act in the drawn style: strong key poses, held expressions and simple changes of brow, eyes and mouth; no photographic skin texture.",
    "anime": "Anime acting: held poses, changes of the eyes and brows, selective exaggeration and stillness for weight; stay cel-drawn, never photographic.",
    "stopmotion": "Stop-motion acting: small deliberate pose changes with slightly stepped timing; keep the handmade material, never smooth photographic skin.",
    "anthro": "Keep the animal's own design: show feeling with ears, tail, eyes and posture as well as the face, and do not give it a human face.",
    "robot": "Keep it a machine: show feeling through posture, head tilt, light and small mechanical motion, with no human skin.",
    "creature": "Keep the creature's own anatomy: show feeling through its eyes, posture and the parts that are its own, without a human face.",
}
LOOK_KIND = {"stylized_3d": ("feature-3d", "stylized-3d", "cel-shaded-3d", "low-poly", "mixed-media"), "anime": ("anime",),
             "stopmotion": ("stop-motion", "claymation", "puppet", "paper-stop-motion", "brickfilm", "diorama"),
             "2d": ("2-5d", "hand-drawn-2d", "digital-2d", "western-tv", "rubber-hose", "limited", "painterly", "afrofuturist", "motion-comic", "cutout", "paint-on-glass", "sand",
                    "silhouette", "pixel-art", "motion-graphics", "whiteboard")}
LOOK_OF = {look: kind for kind, looks in LOOK_KIND.items() for look in looks}
CREATURE = re.compile(r"\b(robot|android|mech\w*|machine|cyborg)\b|\b(animal|fox|lion|cat|dog|rabbit|bear|wolf|bird|owl|elephant|anthropomorphic|furry|creature|dragon|monster|alien)\b", re.I)
ROBOT = re.compile(r"\b(robot|android|mech\w*|machine|cyborg)\b", re.I)
ANIMAL = re.compile(r"\b(animal|fox|lion|cat|dog|rabbit|bear|wolf|bird|owl|elephant|anthropomorphic|furry)\b", re.I)


def style_kind(d: str, shot: dict) -> str | None:
    """How this shot is acted, from its look: None for live-action or photoreal (and when the look follows the reference pictures), else the family of look. A character who is a robot, an animal or a
    creature keeps its own design whatever the look."""
    from .render import resolve_look
    project = _read(os.path.join(d, "project.json"), {}) or {}
    look = resolve_look(project, shot.get("scene"), shot.get("id"))
    return LOOK_OF.get(look.get("id"))


def character_kind(d: str, name: str) -> str | None:
    c = next((c for c in _plan(d).get("characters", []) if isinstance(c, dict) and c.get("name") == name), {})
    text = f"{c.get('appearance') or ''} {c.get('description') or ''}"
    if ROBOT.search(text):
        return "robot"
    if ANIMAL.search(text):
        return "anthro"
    return "creature" if CREATURE.search(text) else None


def style_rule(d: str, shot: dict) -> str | None:
    people = [x for x in shot.get("performers") or [] if isinstance(x, str)]
    for n in people:
        k = character_kind(d, n)
        if k:
            return STYLE_RULES[k]
    k = style_kind(d, shot)
    return STYLE_RULES.get(k) if k else None


# ---------------------------------------------------------------- how things move in each look

_SMOOTH_3D = "Movement: fluid, weighty animation close to motion capture, with anticipation, follow-through on hair and cloth, and no slow motion unless asked for."
_DRAWN = "Movement: drawn animation on twos, strong key poses with quick spacing between them and held frames; no smooth 3D or live-action motion."
_STOPPED = "Movement: stop motion, stepped at about 12 poses a second with small jumps between poses and a slight flicker of the handmade surface; never smooth or fluid."
MOTION = {
    "stylized_3d": _SMOOTH_3D,
    "anime": "Movement: anime timing, held poses and moving holds, short fast bursts on threes and twos, drifting hair and cloth; no motion-capture smoothness.",
    "stopmotion": _STOPPED,
    "2d": _DRAWN,
}
MOTION_OF_LOOK = {                                                       # looks whose movement is their own
    "rubber-hose": "Movement: 1930s rubber-hose animation, bouncing in time with the beat, limbs bending like hoses, looping and elastic.",
    "limited": "Movement: limited animation, mostly held poses with only mouths, eyes and one gesture moving, then a clean snap to the next pose.",
    "pixel-art": "Movement: pixel-art sprite animation, few frames per action, whole-pixel steps and looping cycles; no smooth blending.",
    "cutout": _STOPPED, "silhouette": _DRAWN,
    "motion-graphics": "Movement: motion graphics, shapes that ease in, slide and snap to the beat; flat layers, no character-style acting.",
    "paint-on-glass": "Movement: paint-on-glass animation, the picture smearing and reforming as it moves, soft and flowing, stepped.",
    "sand": "Movement: sand animation, forms gathering and scattering as if moved by hand, stepped.",
    "cinematic-storybook-25d": "Movement: gentle storybook animation, layered parallax with soft, unhurried character movement.",
}


def motion_rule(look_id: str) -> str | None:
    """How a video take in this look should move; None for live action, photoreal and a look that follows the reference pictures."""
    return MOTION_OF_LOOK.get(look_id) or MOTION.get(LOOK_OF.get(look_id))


# ---------------------------------------------------------------- the settings, as they change the beats

def played(beat: dict, knobs: dict) -> dict:
    """A copy of a beat as the settings play it: how big (intensity, exaggeration), how long it waits (hesitation holds the first moment longer), and what is held."""
    b = dict(beat)
    b["intensity"] = max(0, min(10, b["intensity"] + knobs.get("intensity", 0) + (knobs.get("exaggeration", 0) if knobs.get("exaggeration", 0) < 0 else 0)))
    if knobs.get("hesitation") and not b["hold"]:
        b["duration"] = round(b["duration"] + knobs["hesitation"], 2)
    return b


def clauses(knobs: dict, mode: str) -> list[str]:
    """Short, observable directions the settings add, most important first (at most three: a few relevant details, not a pile of micro-actions)."""
    out = []
    if knobs.get("hesitation", 0) >= 0.5:
        out.append(f"a visible pause of about {knobs['hesitation']:g} s before the first action")
    if knobs.get("movement") == "reduce":
        out.append("keep body movement minimal")
    elif knobs.get("movement") == "more":
        out.append("let the body move more openly")
    if knobs.get("eye_contact") == "stronger":
        out.append("hold eye contact")
    elif knobs.get("eye_contact") == "avoid":
        out.append("avoid direct eye contact")
    if knobs.get("exaggeration", 0) < 0:
        # from the restrained block of the filmmaker's own prompt library: a quiet performance shows its peaks in the body, not the face
        out.append("small, understated expressions; a peak shows in the body (a tightened grip, a held breath), not the face" if knobs.get("intensity", 0) <= -2 else "small, understated expressions")
    elif knobs.get("exaggeration", 0) > 0:
        out.append("clearly readable expressions")
    if knobs.get("vulnerability", 0) > 0:
        out.append("let the guard slip for a moment")
    elif knobs.get("vulnerability", 0) < 0:
        out.append("keep the guard up")
    if knobs.get("tension", 0) > 0:
        out.append("tension held in the shoulders and jaw")
    elif knobs.get("tension", 0) < 0:
        out.append("relaxed shoulders and breath")
    if knobs.get("intensity", 0) <= -2 and not any("minimal" in c for c in out):
        out.append("contained, quiet energy")
    return out[:3]


def framing_hint(knobs: dict) -> str | None:
    return {"intimate": "closer, intimate framing", "wider": "a wider frame that gives them space"}.get(knobs.get("framing", ""))


def mode_text(mode: dict) -> str | None:
    note = MODE_NOTE.get(mode["mode"])
    if mode["mode"] in NO_DANCE:
        note = f"{note + ' ' if note else ''}Keep movement natural and grounded."       # said positively: a model can act on a negated word ("do not dance")
    return note
