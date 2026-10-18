"""Instruments: the picture follows what the music is playing.

When a piano carries a passage, a shot of that passage should be able to show the piano being played, and not a singer with empty hands. The filmmaker says which instruments the song has
(and, if they only play for part of it, from when to when); PULSEFRAME also lists instruments the screenplay and lyrics mention, and the drums and bass it can hear in the separated stems, as
suggestions to confirm. For every shot where a confirmed instrument is playing and the shot does not show it, there is a recommendation: a line for the keyframe image and the video, written for
the shot's framing (hands on the keys in a close shot, the player at the instrument in a medium one). Nothing is applied until it is accepted, and it never goes into a quiet story scene where
the song is only heard over the action.

    project.json   instruments: [{name, from?, to?}]
    shots.json     <shot>.instrument_cue   the accepted line, written into the keyframe and video prompts
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

# name: (player, what a close shot shows, what a medium or wide shot shows, words that name it)
CATALOG: dict[str, tuple[str, str, str, str]] = {
    "piano": ("pianist", "the pianist's hands moving on the piano keys", "the pianist seated at the piano, playing", r"pianos?|pianists?|keys|keyboards?"),
    "guitar": ("guitarist", "the guitarist's fretting hand and strumming hand on the guitar", "the guitarist playing the guitar", r"guitars?|guitarists?"),
    "bass": ("bassist", "the bassist's fingers on the bass guitar strings", "the bassist playing the bass guitar", r"bass guitars?|bassists?|double bass|upright bass"),
    "drums": ("drummer", "the drummer's sticks striking the drums and cymbals", "the drummer at the drum kit, playing", r"drums?|drummers?|drum kit|cymbals?"),
    "saxophone": ("saxophonist", "the saxophonist's fingers on the keys and lips on the mouthpiece", "the saxophonist playing the saxophone", r"saxophones?|saxophonists?|sax"),
    "trumpet": ("trumpeter", "the trumpeter's fingers on the valves, the bell of the trumpet", "the trumpeter playing the trumpet", r"trumpets?|trumpeters?|horns?|brass"),
    "violin": ("violinist", "the violinist's bow drawing across the strings", "the violinist playing the violin", r"violins?|violinists?|strings"),
    "cello": ("cellist", "the cellist's bow and left hand on the cello", "the cellist playing the cello", r"cellos?|cellists?"),
    "flute": ("flautist", "the flautist's fingers and lips on the flute", "the flautist playing the flute", r"flutes?|flautists?"),
    "talking drum": ("drummer", "the drummer's curved stick and squeezing hand on the talking drum", "the drummer playing the talking drum", r"talking drums?|dundun|djembes?|congas?|bongos?|percussion"),
    "organ": ("organist", "the organist's hands on the organ keys", "the organist at the organ", r"organs?|organists?"),
    "harp": ("harpist", "the harpist's fingers on the harp strings", "the harpist playing the harp", r"harps?|harpists?"),
    "accordion": ("accordionist", "the accordionist's hands on the keys and the moving bellows", "the accordionist playing the accordion", r"accordions?"),
}
STEM_HEARD = {"drums": "drums", "bass": "bass"}                 # what the separated stems can tell us on their own
_RX = {k: re.compile(r"\b(" + v[3] + r")\b", re.I) for k, v in CATALOG.items()}
CLOSE = re.compile(r"close|insert|detail|macro|\bcu\b|ecu", re.I)
WIDE = re.compile(r"wide|establishing|long shot|master", re.I)
MAX_NAME = 40


def _plan(d: str) -> tuple[str, dict]:
    for name in ("directed.json", "production.json"):
        p = os.path.join(d, name)
        if os.path.exists(p):
            try:
                return name, json.load(open(p, encoding="utf-8"))
            except (OSError, ValueError):
                break
    return "", {}


def _project(d: str) -> dict:
    try:
        return json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def canonical(name: str) -> str | None:
    """The catalogue name an instrument word means ('pianist' -> 'piano'), or None."""
    n = str(name or "").strip().lower()[:MAX_NAME]
    if n in CATALOG:
        return n
    return next((k for k, rx in _RX.items() if rx.search(n)), None)


def declared(d: str) -> list[dict]:
    out = []
    for x in _project(d).get("instruments") or []:
        k = canonical(x.get("name") if isinstance(x, dict) else x)
        if k:
            out.append({"name": k, "from": x.get("from") if isinstance(x, dict) else None, "to": x.get("to") if isinstance(x, dict) else None})
    return out


def playing(entry: dict, start: float, end: float) -> bool:
    """Whether the instrument is playing during any of [start, end]. Pure."""
    a, b = entry.get("from"), entry.get("to")
    return (a is None or end > float(a)) and (b is None or start < float(b))


def mentioned(d: str) -> list[str]:
    """Instruments the screenplay and lyrics name that are not confirmed yet: suggestions to confirm."""
    text = ""
    for n in ("script.txt", "lyrics.txt"):
        try:
            text += " " + open(os.path.join(d, n), encoding="utf-8", errors="ignore").read()
        except OSError:
            pass
    have = {x["name"] for x in declared(d)}
    return [k for k, rx in _RX.items() if k not in have and rx.search(text)]


def heard(d: str) -> list[str]:
    """Drums and bass, when the separated stems carry real sound. Free; reads the stems only."""
    from .render import _vocal_stem
    out = []
    v = _vocal_stem(d)
    if not v:
        return out
    base = os.path.dirname(v)
    try:
        from .lipsync_check import _samples
        import numpy as np
        for stem, name in STEM_HEARD.items():
            p = os.path.join(base, stem + ".wav")
            if os.path.exists(p):
                y = _samples(p, 0.0, 60.0)
                if len(y) and float(np.sqrt(np.mean(y.astype(float) ** 2))) > 0.02:
                    out.append(name)
    except Exception:                                   # noqa: BLE001
        pass
    return out


def shows(shot: dict, name: str) -> bool:
    text = " ".join(str(shot.get(k, "")) for k in ("visual_prompt", "description", "performance", "note", "instrument_cue")) + " " + " ".join(str(b) for b in shot.get("beats") or []) + " " + " ".join(str(p) for p in shot.get("performers") or [])
    return bool(_RX[name].search(text))


def cue_for(shot: dict, name: str) -> str:
    """The line written for this shot's framing. Pure."""
    player, close, medium, _ = CATALOG[name]
    framing = str(shot.get("framing") or "")
    who = f"Show {close}" if CLOSE.search(framing) else f"Show {medium}" if not WIDE.search(framing) else f"Include {medium}, clearly visible"
    return f"{who}: the {name} the song is playing here is played on screen, with the right hands and the right movements, and nothing is held that is not the {name}."


def suggest(d: str) -> dict:
    """{declared[], to_confirm[], heard[], shots[{shot, scene, start, end, instrument, cue, reason, applied}], skipped[{shot, why}]}"""
    from .direction import quiet_story_scene
    from .library import shot_state
    _, plan = _plan(d)
    inst = declared(d)
    state = shot_state(d)
    shots, skipped = [], []
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            s, e = float(sh["start"]), float(sh["end"])
            act = [x for x in inst if playing(x, s, e)]
            if not act:
                continue
            if quiet_story_scene(d, sh.get("scene", sc.get("number"))):
                skipped.append({"shot": sh["id"], "why": "A quiet story scene: the song is heard over it, nobody plays."})
                continue
            applied = (state.get(sh["id"]) or {}).get("instrument_cue")
            for x in act:
                if shows(sh, x["name"]):
                    continue
                shots.append({"shot": sh["id"], "scene": sc.get("number"), "start": round(s, 2), "end": round(e, 2), "instrument": x["name"], "cue": cue_for(sh, x["name"]),
                              "reason": f"The {x['name']} is playing under this shot and the shot does not show it.", "applied": bool(applied)})
    return {"declared": inst, "to_confirm": mentioned(d), "heard": heard(d), "shots": shots, "skipped": skipped}


def set_declared(d: str, items: list) -> dict:
    """Replace the instrument list. Each item: a name, or {name, from, to}."""
    from .projectlock import locked
    clean = []
    for x in items or []:
        k = canonical(x.get("name") if isinstance(x, dict) else x)
        if not k:
            raise SystemExit(f"'{x.get('name') if isinstance(x, dict) else x}' is not an instrument PULSEFRAME knows. Known: {', '.join(CATALOG)}.")
        e = {"name": k}
        if isinstance(x, dict):
            for t in ("from", "to"):
                if x.get(t) not in (None, ""):
                    e[t] = max(0.0, float(x[t]))
        clean.append(e)
    with locked(d):
        p = _project(d)
        p["instruments"] = clean
        tmp = os.path.join(d, f"project.json.{os.getpid()}.tmp")
        json.dump(p, open(tmp, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
        os.replace(tmp, os.path.join(d, "project.json"))
    return suggest(d)


def apply(d: str, shots: list[str] | None = None) -> dict:
    """Keep the recommended line on these shots (all when none are named). It is used in every later keyframe and video prompt of the shot."""
    from .library import set_shot
    n = 0
    for r in suggest(d)["shots"]:
        if shots is None or r["shot"] in shots:
            set_shot(d, r["shot"], instrument_cue=r["cue"])
            n += 1
    out = suggest(d)
    out["applied_now"] = n
    return out


def clear(d: str, shots: list[str]) -> dict:
    from .library import set_shot
    for s in shots:
        set_shot(d, s, instrument_cue=None)
    return suggest(d)


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-instruments")
    ap.add_argument("action", choices=["read", "set", "apply", "clear"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        shots = x.get("shots")
        if shots is not None and not (isinstance(shots, list) and all(isinstance(s, str) for s in shots)):
            raise SystemExit("Bad request.")
        res = {"read": lambda: suggest(a.project), "set": lambda: set_declared(a.project, x.get("instruments") or []), "apply": lambda: apply(a.project, shots),
               "clear": lambda: clear(a.project, shots or [])}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
