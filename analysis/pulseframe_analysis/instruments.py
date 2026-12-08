"""Instruments: the picture follows what the music is playing.

When a piano carries a passage, a shot of that passage should be able to show the piano being played, and not a singer with empty hands. The filmmaker says which instruments the song has
(and, if they only play for part of it, from when to when); PULSEFRAME also lists instruments the screenplay and lyrics mention, and the drums and bass it can hear in the separated stems, as
suggestions to confirm. For every shot where a confirmed instrument is playing and the shot does not show it, there is a recommendation: a line for the keyframe image and the video, written for
the shot's framing (hands on the keys in a close shot, the player at the instrument in a medium one). Nothing is applied until it is accepted, and it never goes into a quiet story scene where
the song is only heard over the action.

    project.json   instruments: [{name, from?, to?, player?}]     player: the cast member who plays it (any, when not said)
    shots.json     <shot>.instrument_cue   the accepted line, written into the keyframe and video prompts
    instrument_inserts.json   {rejected: ["S01-02|bass"], added: {"S01-02|bass": "S01-02b"}}   the cutaways you accepted or refused

Listening (instrument_ear.py): once the song has been separated, which of drums, bass, guitar and piano plays in each shot is measured, so a shot is only recommended when the
instrument is really playing there, and an instrument nobody listed is found. A cutaway is the better fix than a prompt line: a short close-up of the player's hands, added next
to the shot as an ordinary frame (customframe.py), made by a cast member. Something playing that is not one of the four is reported as `unnamed`, for you to name.
"""
from __future__ import annotations

import argparse
import json
import os
import hashlib
import re
import sys
from .projectlock import replace_keeping_damaged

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
STEM_OF = {"drums": "drums", "bass": "bass", "guitar": "guitar", "piano": "piano"}      # the instruments a separated stem can tell us on its own
CANDIDATES = ("saxophone", "trumpet", "flute", "violin", "cello", "organ", "accordion", "harp", "talking drum")      # what "something else" is likely to be
INSERT_FILE = "instrument_inserts.json"
INSERT_LEN, INSERT_MIN_SHOT = 2.5, 3.5          # seconds: a cutaway is short, and the shot it sits next to must be able to give it room
MAX_INSERTS, PER_INSTRUMENT, APART = 8, 3, 20.0  # at most this many suggested cutaways in all, per instrument, and this far apart in the song (seconds)
HEARD_UNLISTED = 0.40                            # an instrument nobody listed is recommended only where it is clearly playing
UNNAMED_LEVEL = 0.50                             # "something else" carries the shot at least this much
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
            out.append({"name": k, "from": x.get("from") if isinstance(x, dict) else None, "to": x.get("to") if isinstance(x, dict) else None,
                    **({"player": x["player"]} if isinstance(x, dict) and x.get("player") else {})})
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
    """Drums, bass, guitar and piano, when the song has been listened to and a stem carries real sound. Free; reads the stems only."""
    from . import instrument_ear
    return instrument_ear.heard(d)


def shows(shot: dict, name: str) -> bool:
    text = " ".join(str(shot.get(k, "")) for k in ("visual_prompt", "description", "performance", "note", "instrument_cue")) + " " + " ".join(str(b) for b in shot.get("beats") or []) + " " + " ".join(str(p) for p in shot.get("performers") or [])
    return bool(_RX[name].search(text))


def cue_for(shot: dict, name: str) -> str:
    """The line written for this shot's framing. Pure."""
    player, close, medium, _ = CATALOG[name]
    framing = str(shot.get("framing") or "")
    who = f"Show {close}" if CLOSE.search(framing) else f"Show {medium}" if not WIDE.search(framing) else f"Include {medium}, clearly visible"
    return f"{who}: the {name} the song is playing here is played on screen, with the right hands and the right movements, and nothing is held that is not the {name}."


def _stem_of(name: str) -> str | None:
    return next((s for s, n in STEM_OF.items() if n == name), None)


def _read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _inserts(d: str) -> dict:
    x = _read(os.path.join(d, INSERT_FILE), {}) or {}
    return {"rejected": [k for k in x.get("rejected", []) if isinstance(k, str)], "added": {k: v for k, v in (x.get("added") or {}).items() if isinstance(v, str)}}


def _write_inserts(d: str, x: dict) -> None:
    p = os.path.join(d, INSERT_FILE)
    tmp = f"{p}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(x, f, indent=2)
    replace_keeping_damaged(tmp, p)


def _cast(plan: dict) -> list[dict]:
    return [c for c in plan.get("characters", []) if c.get("name")]


def pick_player(d: str, plan: dict, name: str, inst: list[dict]) -> str | None:
    """Who plays this instrument on screen: the cast member you named, else one whose notes say they play it, else one chosen once for the whole video (the same person every time). None with no cast."""
    cast = _cast(plan)
    if not cast:
        return None
    names = [c["name"] for c in cast]
    said = next((x.get("player") for x in inst if x["name"] == name and x.get("player") in names), None)
    if said:
        return said
    player, _, _, words = CATALOG[name]
    rx = re.compile(r"\b(" + words + "|" + re.escape(player) + r")\b", re.I)
    for c in cast:
        if rx.search(" ".join(str(c.get(k, "")) for k in ("appearance", "motivation", "acting_notes", "role", "notes"))):
            return c["name"]
    h = int(hashlib.sha1(f"{os.path.basename(os.path.normpath(d))}|{name}".encode(), usedforsecurity=False).hexdigest()[:8], 16)
    return sorted(names)[h % len(names)]


def insert_prompt(name: str, player: str | None) -> str:
    """What a cutaway of the player's hands shows. Pure."""
    who, close, _, _ = CATALOG[name]
    detail = close.replace(f"the {who}'s ", "", 1)
    owner = f"{player}'s" if player else f"the {who}'s"
    same = f"The hands, skin tone and sleeves match {player} in the reference picture. " if player else ""
    return (f"Extreme close-up of {owner} hands playing the {name}: {detail}. Only the hands and the instrument are in the frame, no face. "
            f"{same}The fingers move in time with the music, with the right movements for a {name}.")


def _pick_inserts(cands: list[dict]) -> set[tuple[str, str]]:
    """Which recommended shots also get a suggested cutaway: the clearest ones, a few per instrument, spread through the song. Cutaways already added count first. Pure."""
    chosen = [c for c in cands if c["insert"] is not None and c["insert"]["state"] == "added"]
    todo = [c for c in cands if c["insert"] is not None and c["insert"]["state"] == "suggested"]
    for r in sorted(todo, key=lambda c: -(c["level"] if c["level"] is not None else 0.5)):
        if len(chosen) >= MAX_INSERTS:
            break
        mine = [c for c in chosen if c["instrument"] == r["instrument"]]
        if len(mine) >= PER_INSTRUMENT or any(abs(c["start"] - r["start"]) < APART for c in mine):
            continue
        chosen.append(r)
    return {(c["shot"], c["instrument"]) for c in chosen}


def suggest(d: str) -> dict:
    """{declared[], to_confirm[], heard[], listened, shots[{shot, scene, start, end, instrument, cue, reason, applied, source, level, insert}], unnamed[], name_candidates[], skipped[{shot, why}]}"""
    from . import instrument_ear
    from .direction import quiet_story_scene
    from .library import shot_state
    _, plan = _plan(d)
    inst = declared(d)
    state = shot_state(d)
    ins = _inserts(d)
    every = [(sc, sh) for sc in plan.get("scenes", []) for sh in sc.get("shots", [])]
    ear = instrument_ear.activity(d, {sh["id"]: (float(sh["start"]), float(sh["end"])) for _, sh in every})
    declared_names = {x["name"] for x in inst}
    shots, skipped, unnamed = [], [], []
    for sc, sh in every:
        s, e = float(sh["start"]), float(sh["end"])
        if sh.get("instrument_insert"):
            continue                                              # a cutaway made here is the answer, not a question
        lv = (ear or {}).get(sh["id"]) or {}
        act: list[tuple[str, str, float | None]] = []
        for x in inst:
            if not playing(x, s, e):
                continue
            if ear is not None:
                level = lv.get(_stem_of(x["name"]) or "other", 0.0)
                if not instrument_ear.playing(level):
                    continue                                      # you listed it, but it is not audible in this shot
                act.append((x["name"], "declared", level))
            else:
                act.append((x["name"], "declared", None))
        if ear is not None:
            for stem, name in STEM_OF.items():
                if name not in declared_names and lv.get(stem, 0.0) >= HEARD_UNLISTED:
                    act.append((name, "heard", lv[stem]))
            if lv.get("other", 0.0) >= UNNAMED_LEVEL and not any(_stem_of(n) is None for n, _, _ in act):
                unnamed.append({"shot": sh["id"], "start": round(s, 2), "end": round(e, 2), "level": lv["other"]})
        if not act:
            continue
        if quiet_story_scene(d, sh.get("scene", sc.get("number"))):
            skipped.append({"shot": sh["id"], "why": "A quiet story scene: the song is heard over it, nobody plays."})
            continue
        applied = (state.get(sh["id"]) or {}).get("instrument_cue")
        for name, source, level in act:
            if shows(sh, name):
                continue
            key = f"{sh['id']}|{name}"
            player = pick_player(d, plan, name, inst)
            st = "added" if key in ins["added"] else "rejected" if key in ins["rejected"] else "suggested"
            room = (e - s) >= INSERT_MIN_SHOT
            insert = ({"state": st, "player": player, "players": [c["name"] for c in _cast(plan)], "length": max(0.5, min(INSERT_LEN, round(e - s - 1.0, 2))),
                       "prompt": insert_prompt(name, player), "frame": ins["added"].get(key)} if (room or st == "added") else None)
            why = (f"The {name} is playing under this shot and the shot does not show it." if source == "declared"
                   else f"The {name} is clearly playing here, and nobody in the shot is shown playing it.")
            shots.append({"shot": sh["id"], "scene": sc.get("number"), "start": round(s, 2), "end": round(e, 2), "instrument": name, "cue": cue_for(sh, name), "reason": why,
                          "applied": bool(applied), "source": source, "level": level, "insert": insert})
    picked = _pick_inserts(shots)
    for r in shots:
        if r["insert"] is not None and r["insert"]["state"] == "suggested" and (r["shot"], r["instrument"]) not in picked:
            r["insert"] = None                                    # too many, or too close to another: the prompt line is all that is offered for this shot
    said = mentioned(d)
    return {"declared": inst, "to_confirm": said, "heard": heard(d), "listened": ear is not None, "shots": shots, "unnamed": unnamed,
            "name_candidates": [k for k in CANDIDATES if k in said] + [k for k in CANDIDATES if k not in said], "skipped": skipped}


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
            if x.get("player"):
                if str(x["player"]) not in [c["name"] for c in _cast(_plan(d)[1])]:
                    raise SystemExit(f"'{x['player']}' is not in the cast.")
                e["player"] = str(x["player"])
        clean.append(e)
    with locked(d):
        p = _project(d)
        p["instruments"] = clean
        tmp = os.path.join(d, f"project.json.{os.getpid()}.tmp")
        json.dump(p, open(tmp, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
        replace_keeping_damaged(tmp, os.path.join(d, "project.json"))
    return suggest(d)


def _find(d: str, shot: str, instrument: str) -> dict:
    name = canonical(instrument)
    r = next((x for x in suggest(d)["shots"] if x["shot"] == shot and x["instrument"] == name), None)
    if not r or not r["insert"]:
        raise SystemExit("There is no cutaway to suggest for that shot and instrument.")
    return r


def insert_add(d: str, shot: str, instrument: str, player: str | None = None, length: float | None = None) -> dict:
    """Accept a cutaway: add a short close-up of the player's hands next to the shot, as an ordinary frame. Nothing is made or charged here; the frame is made like any other (price shown first)."""
    from . import customframe
    from .projectlock import locked
    r = _find(d, shot, instrument)
    if r["insert"]["state"] == "added":
        raise SystemExit("That cutaway is already added.")
    players = r["insert"]["players"]
    who = player if player else r["insert"]["player"]
    if who is not None and who not in players:
        raise SystemExit(f"'{who}' is not in the cast.")
    secs = float(length) if length not in (None, "") else r["insert"]["length"]
    prompt = insert_prompt(r["instrument"], who)
    made = customframe.insert(d, {"mode": "generate", "shot": shot, "where": "after", "length": secs, "prompt": prompt, "cast": [who] if who else "none",
                                  "instrument_insert": {"instrument": r["instrument"], "for_shot": shot}})
    with locked(d):
        x = _inserts(d)
        x["added"][f"{shot}|{r['instrument']}"] = made["shot"]
        x["rejected"] = [k for k in x["rejected"] if k != f"{shot}|{r['instrument']}"]
        _write_inserts(d, x)
    out = suggest(d)
    out["added_frame"] = made["shot"]
    return out


def insert_reject(d: str, shot: str, instrument: str, undo: bool = False) -> dict:
    """Refuse a cutaway (it is not suggested again), or take the refusal back."""
    from .projectlock import locked
    name = canonical(instrument)
    if not name:
        raise SystemExit("That is not an instrument PULSEFRAME knows.")
    key = f"{shot}|{name}"
    with locked(d):
        x = _inserts(d)
        x["rejected"] = [k for k in x["rejected"] if k != key] + ([] if undo else [key])
        _write_inserts(d, x)
    return suggest(d)


def insert_remove(d: str, shot: str, instrument: str) -> dict:
    """Take an accepted cutaway out again: the frame is removed and the suggestion comes back."""
    from . import customframe
    from .projectlock import locked
    name = canonical(instrument)
    key = f"{shot}|{name}"
    frame = _inserts(d)["added"].get(key)
    if not frame:
        raise SystemExit("That cutaway was not added.")
    try:
        customframe.remove(d, frame)
    except SystemExit:
        pass                                                      # the frame is already gone: just forget it
    with locked(d):
        x = _inserts(d)
        x["added"].pop(key, None)
        _write_inserts(d, x)
    return suggest(d)


def listen(d: str) -> dict:
    """Separate the song into its instruments (free, on this computer) so shots can be matched to what is playing."""
    from . import instrument_ear
    instrument_ear.separate(d)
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
    ap.add_argument("action", choices=["read", "set", "apply", "clear", "listen", "insert_add", "insert_reject", "insert_undo", "insert_remove"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        shots = x.get("shots")
        if shots is not None and not (isinstance(shots, list) and all(isinstance(s, str) for s in shots)):
            raise SystemExit("Bad request.")
        res = {"read": lambda: suggest(a.project), "set": lambda: set_declared(a.project, x.get("instruments") or []), "apply": lambda: apply(a.project, shots),
               "clear": lambda: clear(a.project, shots or []), "listen": lambda: listen(a.project),
               "insert_add": lambda: insert_add(a.project, str(x.get("shot") or ""), str(x.get("instrument") or ""), x.get("player") or None, x.get("length")),
               "insert_reject": lambda: insert_reject(a.project, str(x.get("shot") or ""), str(x.get("instrument") or "")),
               "insert_undo": lambda: insert_reject(a.project, str(x.get("shot") or ""), str(x.get("instrument") or ""), undo=True),
               "insert_remove": lambda: insert_remove(a.project, str(x.get("shot") or ""), str(x.get("instrument") or ""))}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
