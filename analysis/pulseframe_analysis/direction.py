"""Scene readings: the emotional direction of every scene, kept in one place for everything that follows it.

Built from the screenplay's own words, the lyrics sung under the scene, the song's energy there and the acting default, then the filmmaker's choices on top. For each scene: the dominant and secondary
emotion, what the character wants and what is held back (the subtext), tension and vulnerability, how loud the music is against how loud the feeling is, and the MODE the scene is played in:

  naturalistic   truthful everyday acting                       restrained     held back; stillness is the performance
  expressive     open, readable movement, still grounded        symbolic       dance as a metaphor (a memory, a dream), not a performance
  full           full choreography

Precedence (what wins): a shot or scene the filmmaker marked, then the screenplay's explicit instructions, then the acting profile, then the words of the scene, then the song. Every reading carries
its reasons in plain words. The reading is read by the dance planner, shown to the Director with each scene, and can be applied to the Acting panel; it never changes the plan by itself.

  python -m pulseframe_analysis.direction <read|set|apply> <project> [--data '{...}']
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

from .emotion import DANCE_ASK, HOOK, LOUD_PROFILES, MIN_ENERGY_RESTRAINED, QUIET_PROFILES, RESTRAIN, STORY, _hits, shot_text
from .projectlock import writes
from .projectlock import replace_keeping_damaged

MODES = ("naturalistic", "restrained", "expressive", "symbolic", "full")
MODE_LABEL = {"naturalistic": "Naturalistic acting", "restrained": "Restrained, held back", "expressive": "Expressive movement", "symbolic": "Symbolic dance", "full": "Full choreography"}
MODE_PROFILE = {"naturalistic": "natural", "restrained": "restrained", "expressive": "expressive", "symbolic": "dramatic", "full": "energetic"}      # the acting profile (performance.py) each mode uses
MODE_DANCE = {"naturalistic": False, "restrained": False, "expressive": None, "symbolic": True, "full": True}                                          # None: only where a shot asks or the song is a loud hook
INTENSITY = {"naturalistic": 2, "restrained": 1, "expressive": 6, "symbolic": 6, "full": 9}
EMOTIONS = {
    "grief": r"grie\w*|mourn\w*|loss|lost|goodbye|farewell|funeral|death|dies|tears?|weep\w*|cr(?:y|ies|ied|ying)",
    "fear": r"fear\w*|afraid|frighten\w*|anxi\w*|panic|dread|hypervigil\w*|alarm|exits?|escape|flee|trauma\w*|trembl\w*|tense",
    "tenderness": r"embrac\w*|hug\w*|comfort\w*|gentl\w*|soft\w*|kneel\w*|holds?|rests? (?:his|her|their) head|safe",
    "anger": r"ang(?:er|ry)|argu\w*|shout\w*|fight\w*|furious|rage|slam\w*|storm\w*",
    "joy": r"joy\w*|celebrat\w*|laugh\w*|smil\w*|danc\w*|party|cheer\w*|toast",
    "longing": r"long\w*|miss\w*|yearn\w*|romanc\w*|kiss\w*|candle\w*|desire",
    "hope": r"hope\w*|heal\w*|forgive\w*|prayer|prays?|trust|learn\w*|begin\w*|dawn|new day",
    "shame": r"shame\w*|ashamed|guilt\w*|apolog\w*|confess\w*|secret|hiding|vulnerab\w*",
    "memory": r"memor(?:y|ies)|remember\w*|flashback|childhood|past|younger|little \w+",
    "tension": r"suspens\w*|waits?|silence|silent|stares?|doorway|keys?|bag|packs?|suitcase|argument|unfinished",
}
SUBTEXT = re.compile(r"[^.!?]*\b(?:does not|doesn't|never|instead|but|without|cannot|can't|refuses?|hides?|pretends?|avoids?)\b[^.!?]*[.!?]", re.I)
MOTIVE = re.compile(r"[^.!?]*\b(?:wants?|needs?|tries|trying|decides?|begins? to|hopes?|must|has to|ready to)\b[^.!?]*[.!?]", re.I)
SYMBOLIC = re.compile(r"\b(memory space|dream|dreamlike|abstract|metaphor\w*|symbolic|surreal|ritual|spirit|ghost|imagin\w*)\b", re.I)


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def path(d: str) -> str:
    return os.path.join(d, "direction.json")


def load(d: str) -> dict:
    x = _read(path(d), {})
    return x if isinstance(x, dict) else {}


def _save(d: str, data: dict) -> None:
    tmp = f"{path(d)}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path(d))


def _scale(hits: int) -> int:
    """How many words of a kind became a 0 to 10 feeling: it climbs quickly at first and never saturates (thirty words is not ten times three)."""
    return round(10 * hits / (hits + 10))


def _emotions(text: str, mood: str = "") -> list[tuple[str, int]]:
    scores = {k: len(re.findall(rf"\b(?:{rx})\b", text, re.I)) for k, rx in EMOTIONS.items()}
    if re.search(r"joy|upbeat|celebrat", mood, re.I):
        scores["joy"] += 1
    if re.search(r"intimate|romantic|tender", mood, re.I):
        scores["longing"] += 1
    return sorted(((k, v) for k, v in scores.items() if v), key=lambda kv: -kv[1])


def read_scenes(d: str) -> dict:
    """{project: {profile}, song: {bpm, moods}, scenes: [{scene, heading, start, end, section, mode, auto_mode, overridden, dominant, secondary, motivation, subtext, tension, vulnerability, energy, dance, intensity, why[]}]}"""
    from .choreo import numbered_sections
    from .dance_plan import _energy
    from .onboarding import dance_override
    from .performance import settings as perf_settings
    from .singers import spoken_share
    prod = _read(os.path.join(d, "directed.json")) or _read(os.path.join(d, "production.json")) or {}
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    project = _read(os.path.join(d, "project.json"), {}) or {}
    over = load(d).get("overrides") or {}
    profile = perf_settings(project)["default"]
    secs = numbered_sections(sm) if sm.get("sections") else []
    en = dict(zip((s["name"] for s in secs), _energy(secs))) if secs else {}
    lyrics = sm.get("lyrics") or []
    out = []
    for sc in prod.get("scenes", []):
        shots = sc.get("shots") or []
        a, b = float(sc.get("start") or 0), float(sc.get("end") or 0)
        text = " ".join([str(sc.get("heading") or ""), " ".join(str(v) for v in (sc.get("notes") or {}).values()), " ".join(str(v) for v in (sc.get("fields") or {}).values())] + [shot_text(s) for s in shots])
        sung = " ".join(str(x.get("text") or "") for x in lyrics if x.get("start") is not None and a <= float(x["start"]) < b)
        over_secs = [s for s in secs if s["start"] < b and s["end"] > a]
        energy = max((en.get(s["name"], 5.0) for s in over_secs), default=5.0)
        hook = any(HOOK.search(s["base"]) for s in over_secs)
        emo = _emotions(text + " " + sung, " ".join(str(s.get("mood") or "") for s in over_secs))
        story, asked, stop = len(STORY.findall(text)), len(DANCE_ASK.findall(text)), _hits(RESTRAIN, text)
        spoken = sum(spoken_share(d, s) for s in shots if "start" in s and "end" in s) / max(1, len(shots))
        marked_on = sum(1 for s in shots if dance_override(d, s.get("id")) == "on")
        why: list[str] = []
        if marked_on:
            mode = "full"
            why.append("You marked shots in this scene to dance.")
        elif stop and not asked:
            mode = "restrained"
            why.append(f"The screenplay asks for restraint ({', '.join(stop)}).")
        elif SYMBOLIC.search(text) and asked:
            mode = "symbolic"
            why.append("The scene is a memory or a dream and the script asks for movement: dance as a symbol, not as a performance.")
        elif asked >= 2 or (hook and energy >= MIN_ENERGY_RESTRAINED and story == 0 and (profile in LOUD_PROFILES or asked)):
            mode = "full"
            why.append("The script asks for dancing here." if asked >= 2 else "A loud chorus with nothing quiet in the scene.")
        elif story >= 2 and not asked:
            mode = "restrained" if (profile in QUIET_PROFILES or story >= 4) else "naturalistic"
            why.append(f"The scene is built from quiet story moments ({story} of them).")
        elif asked or (profile in LOUD_PROFILES and energy >= 6):
            mode = "expressive"
            why.append("The movement is open and readable but grounded.")
        else:
            mode = "restrained" if profile == "restrained" else "naturalistic"
            why.append(f"The acting default is {profile} and nothing in the scene asks for more.")
        if spoken >= 0.6:
            why.append("Most of the words here are spoken, so it is acted.")
            if mode in ("full", "symbolic", "expressive"):
                mode = "naturalistic"
        auto_mode = mode
        o = over.get(str(sc.get("number"))) or {}
        if o.get("mode") in MODES:
            mode = o["mode"]
            why.insert(0, f"You chose {MODE_LABEL[mode].lower()} for this scene.")
        subtext = next((m.group(0).strip() for m in SUBTEXT.finditer(text)), "")
        motive = next((m.group(0).strip() for m in MOTIVE.finditer(text)), "")
        out.append({"scene": sc.get("number"), "heading": sc.get("heading"), "start": round(a, 2), "end": round(b, 2), "section": str(over_secs[0].get("name") or "") if over_secs else "", "mode": mode, "auto_mode": auto_mode, "overridden": mode != auto_mode,
                    "dominant": emo[0][0] if emo else "", "secondary": emo[1][0] if len(emo) > 1 else "", "motivation": motive[:240], "subtext": subtext[:240],
                    "tension": _scale(sum(v for k, v in emo if k in ("fear", "tension", "anger"))), "vulnerability": _scale(sum(v for k, v in emo if k in ("grief", "shame", "tenderness", "fear"))),
                    "energy": round(energy, 1), "dance": MODE_DANCE[mode], "intensity": INTENSITY[mode], "why": why})
    return {"project": {"profile": profile}, "song": {"bpm": round(float(sm.get("bpm") or 0)), "moods": sorted({str(s.get("mood") or "").strip().lower() for s in sm.get("sections") or [] if str(s.get("mood") or "").strip()})},
            "scenes": out, "made": int(time.time())}


@writes
def set_override(d: str, scene: int, mode: str | None) -> dict:
    """Choose how a scene is played, or None to go back to the reading. Kept in direction.json; never touches the plan."""
    if mode is not None and mode not in MODES:
        raise SystemExit("Choose naturalistic, restrained, expressive, symbolic dance or full choreography.")
    data = load(d)
    over = dict(data.get("overrides") or {})
    if mode is None:
        over.pop(str(scene), None)
    else:
        over[str(scene)] = {"mode": mode, "at": int(time.time())}
    data["overrides"] = over
    _save(d, data)
    return read_scenes(d)


def apply_to_acting(d: str, only: list[int] | None = None) -> dict:
    """Use the scenes' modes as their acting profiles (the Acting panel): restrained scenes underplay, symbolic ones heighten. A scene whose profile the filmmaker already chose is left alone."""
    from .performance import PROFILES, set_ as perf_set
    have = dict(((_read(os.path.join(d, "project.json"), {}) or {}).get("performance") or {}).get("scenes") or {})
    scenes, kept = {}, []
    for r in read_scenes(d)["scenes"]:
        if only is not None and r["scene"] not in only:
            continue
        if str(r["scene"]) in have and have[str(r["scene"])] in PROFILES:
            kept.append(r["scene"])
            continue
        scenes[str(r["scene"])] = MODE_PROFILE[r["mode"]]
    if scenes:
        perf_set(d, {"scenes": scenes})
    return {"applied": scenes, "kept": kept}


def direction_of(d: str) -> dict[int, dict]:
    """The reading of each scene as the Director should see it ({scene number: {mode, emotions, whether it may dance, why}}), or {} (never an error)."""
    try:
        return {r["scene"]: {"mode": r["mode"], "dominant": r["dominant"], "secondary": r["secondary"], "may_dance": r["dance"], "subtext": r["subtext"], "why": r["why"][0] if r["why"] else ""}
                for r in read_scenes(d)["scenes"]}
    except Exception:                                   # noqa: BLE001
        return {}


_cache: dict[str, tuple] = {}
_quiet: dict[str, dict] = {}


def quiet_story_scene(d: str, scene) -> bool:
    """True when there is positive evidence the scene is a quiet story one (the filmmaker chose it, or the screenplay is built from quiet moments or asks for restraint), not merely a default."""
    return mode_of_scene(d, scene) in ("restrained", "naturalistic") and bool(_quiet.get(d, {}).get(scene))


def mode_of_scene(d: str, scene) -> str | None:
    """The mode a scene is played in (read once and remembered until a file it was read from changes): for the dance planner and for deciding whether a mouth is synced to the vocal."""
    names = ("directed.json", "production.json", "songmap.json", "project.json", "direction.json")
    try:
        stamp = tuple(os.path.getmtime(os.path.join(d, n)) if os.path.exists(os.path.join(d, n)) else 0 for n in names)
        hit = _cache.get(d)
        if not hit or hit[0] != stamp:
            rows = read_scenes(d)["scenes"]
            _cache[d] = hit = (stamp, {r["scene"]: r["mode"] for r in rows})
            _quiet[d] = {r["scene"]: bool(r["overridden"] or not any("nothing in the scene asks" in w for w in r["why"])) for r in rows}
        return hit[1].get(scene)
    except Exception:                                   # noqa: BLE001
        return None


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-direction")
    ap.add_argument("action", choices=["read", "set", "apply"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = read_scenes(a.project) if a.action == "read" else set_override(a.project, int(x.get("scene")), x.get("mode") or None) if a.action == "set" else apply_to_acting(a.project, x.get("scenes"))
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
