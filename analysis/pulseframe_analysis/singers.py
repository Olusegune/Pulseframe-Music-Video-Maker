"""Who sings (or speaks, or raps) each lyric line, and how.

A song with two singers, or a sung verse with a spoken bridge, used to look like one voice to the app: every line was treated as the lead's. Now each lyric line of the song map can carry
`singers` (cast names) and a `mode` (sung, spoken, rap, adlib, both). They come from the lyrics' own markup (see lyrics.parse_lyrics), from this module's editor, or from a SUGGESTION made
from the audio: a sung line holds steady notes, spoken words do not. The suggestion is free and local, is only ever a suggestion, and never changes a line by itself.

Everything downstream reads these: the Director (who is on camera for a line), lip-sync (whose mouth moves, and speaking versus singing), the dance planner (a spoken line is not danced) and Check my video.

  python -m pulseframe_analysis.singers <list|set|guess|review> <project> [--data '{...}']
"""
from __future__ import annotations

import argparse
import json
import os
import sys

MODES = ("sung", "spoken", "rap", "adlib", "both")
SPOKEN_SHARE = 0.6                       # a shot whose heard words are mostly spoken is not a dance shot


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def cast_names(d: str) -> list[str]:
    for n in ("directed", "production"):
        plan = _read(os.path.join(d, f"{n}.json"))
        if isinstance(plan, dict) and plan.get("characters"):
            return [str(c["name"]) for c in plan["characters"] if isinstance(c, dict) and c.get("name")]
    return []


def listing(d: str) -> dict:
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    lines = [{"index": i, "section": l.get("section", ""), "text": l.get("text", ""), "start": l.get("start"), "end": l.get("end"),
              "singers": list(l.get("singers") or []), "mode": l.get("mode") or "", "guess": l.get("guess")} for i, l in enumerate(sm.get("lyrics") or [])]
    return {"lines": lines, "cast": cast_names(d), "modes": list(MODES), "tagged": sum(1 for x in lines if x["singers"] or x["mode"]), "has_vocals": bool(_vocals(d))}


def _write_map(d: str, sm: dict) -> None:
    path = os.path.join(d, "songmap.json")
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(sm, f, indent=1)
    os.replace(tmp, path)


def set_lines(d: str, edits: list[dict]) -> dict:
    """[{index, singers, mode}] -> the song map. Singers must be cast names (or empty = unnamed); the words and the timing are never touched."""
    sm = _read(os.path.join(d, "songmap.json"))
    if not sm or not sm.get("lyrics"):
        raise SystemExit("The song has no lyrics yet. Add them and let PULSEFRAME listen to the song first.")
    cast = {n.lower(): n for n in cast_names(d)}
    lines = sm["lyrics"]
    n = 0
    for e in edits if isinstance(edits, list) else []:
        try:
            i = int(e.get("index"))
        except (TypeError, ValueError):
            continue
        if not 0 <= i < len(lines):
            continue
        who = [cast[str(x).lower()] for x in e.get("singers") or [] if str(x).lower() in cast]
        mode = e.get("mode") if e.get("mode") in MODES else ""
        for key, val in (("singers", who), ("mode", mode)):
            if val:
                lines[i][key] = val
            else:
                lines[i].pop(key, None)
        lines[i].pop("guess", None)
        n += 1
    _write_map(d, sm)
    return {"changed": n, **listing(d)}


# ---------------------------------------------------------------- a suggestion from the audio

def _vocals(d: str) -> str | None:
    base = os.path.join(d, "stems", "htdemucs")
    try:
        for name in sorted(os.listdir(base)):
            p = os.path.join(base, name, "vocals.wav")
            if os.path.isfile(p):
                return p
    except OSError:
        pass
    return None


def steadiness(y, sr: int) -> dict | None:
    """How note-like a stretch of voice is: the share of voiced moments whose pitch holds within half a semitone of the moment before (singing holds notes, speech glides and jumps), and how much of the stretch is voiced. None when too little is voiced to say."""
    import numpy as np
    import librosa
    if len(y) < sr * 0.4:
        return None
    f0, voiced, _ = librosa.pyin(y, fmin=librosa.note_to_hz("C2"), fmax=librosa.note_to_hz("C6"), sr=sr, frame_length=1024)
    ok = voiced & ~np.isnan(f0)
    if ok.sum() < 8:
        return None
    semis = 12 * np.log2(f0[ok] / 440.0)
    held = float((np.abs(np.diff(semis)) < 0.5).mean())
    return {"steady": round(held, 2), "voiced": round(float(ok.mean()), 2)}


def classify(s: dict | None) -> dict | None:
    """sung / spoken from steadiness, with how sure: 'sure' only far from the line between them."""
    if not s:
        return None
    x = s["steady"]
    mode = "sung" if x >= 0.72 else "spoken"
    return {"mode": mode, "steady": x, "sure": abs(x - 0.72) >= 0.12}


def guess(d: str) -> dict:
    """Suggest sung or spoken for every lyric line from the isolated vocal. Writes only a `guess` beside each line (never `mode`), so nothing changes until the person accepts it."""
    sm = _read(os.path.join(d, "songmap.json"))
    if not sm or not sm.get("lyrics"):
        raise SystemExit("The song has no lyrics yet.")
    wav = _vocals(d)
    if not wav:
        raise SystemExit("The singing voice has not been separated from the song yet. It is done when PULSEFRAME listens to the song with its lyrics.")
    import librosa
    sr = 16000
    y, _ = librosa.load(wav, sr=sr, mono=True)
    n = 0
    for l in sm["lyrics"]:
        if l.get("start") is None or l.get("end") is None:
            continue
        seg = y[int(float(l["start"]) * sr):int(float(l["end"]) * sr)]
        c = classify(steadiness(seg, sr))
        if c:
            l["guess"] = c
            n += 1
        else:
            l.pop("guess", None)
    _write_map(d, sm)
    return {"guessed": n, **listing(d)}


# ---------------------------------------------------------------- what is wrong

def review(d: str) -> list[dict]:
    """For Check my video: lyric lines that name someone who is not in the cast. Free."""
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    cast = {n.lower() for n in cast_names(d)}
    bad = sorted({s for l in sm.get("lyrics") or [] for s in l.get("singers") or [] if s.lower() not in cast})
    if not bad:
        return []
    return [{"id": "voices:unknown", "level": "look", "title": f"{len(bad)} {'name is' if len(bad) == 1 else 'names are'} sung in the lyrics but not in your cast",
             "detail": "Lines name " + ", ".join(bad) + ", who is not a character in the project, so no one on screen is matched to them. Fix the name in Voices, or add the character.", "shots": []}]


def spoken_share(d: str, shot: dict) -> float:
    """The share of the words heard under a shot that are spoken (or rapped is not counted: rap is danced). 0 when there are none."""
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    heard = spoken = 0.0
    for l in sm.get("lyrics") or []:
        if l.get("start") is None:
            continue
        over = max(0.0, min(float(l.get("end") or l["start"]), shot["end"]) - max(float(l["start"]), shot["start"]))
        heard += over
        if l.get("mode") == "spoken":
            spoken += over
    return spoken / heard if heard else 0.0


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-singers")
    ap.add_argument("action", choices=["list", "set", "guess", "review"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = {"list": lambda: listing(a.project), "set": lambda: set_lines(a.project, x.get("edits") or []), "guess": lambda: guess(a.project),
               "review": lambda: {"items": review(a.project)}}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
