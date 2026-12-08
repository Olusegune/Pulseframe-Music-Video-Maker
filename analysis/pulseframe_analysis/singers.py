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

from .jsoncache import read_only
from .projectlock import replace_keeping_damaged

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
    replace_keeping_damaged(tmp, path)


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
    for base in (os.path.join(d, "stems", "htdemucs"), os.path.join(d, "cache", "stems", "htdemucs")):      # where the song analysis and the render engine each keep it
        try:
            for name in sorted(os.listdir(base)):
                p = os.path.join(base, name, "vocals.wav")
                if os.path.isfile(p):
                    return p
        except OSError:
            continue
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
    return {"steady": round(held, 2), "voiced": round(float(ok.mean()), 2), "hz": round(float(np.median(f0[ok])), 1)}


def classify(s: dict | None) -> dict | None:
    """sung / spoken from steadiness, with how sure: 'sure' only far from the line between them."""
    if not s:
        return None
    x = s["steady"]
    mode = "sung" if x >= 0.72 else "spoken"
    return {"mode": mode, "steady": x, "sure": abs(x - 0.72) >= 0.12}


SEPARABLE_SEMITONES = 3.0        # two voices whose usual pitch differs by less than this cannot be told apart from pitch alone


def cluster_voices(hz: list[float], k: int = 2) -> dict:
    """Group lines by the usual pitch of the voice: {separable, semitones, groups: [{id, hz, lines}], of: [group id per input]}. Pure. Group 0 is the lowest voice. Only pitch is used, so
    it tells a man from a woman, or a deep voice from a high one; two voices in the same range are not told apart (separable is False)."""
    import numpy as np
    if len(hz) < 2 or k < 2:
        return {"separable": False, "semitones": 0.0, "groups": [], "of": [0] * len(hz)}
    s = 12 * np.log2(np.asarray(hz, dtype=float) / 440.0)
    centres = np.linspace(s.min(), s.max(), k)
    for _ in range(25):
        lab = np.argmin(np.abs(s[:, None] - centres[None, :]), axis=1)
        new = np.array([s[lab == j].mean() if (lab == j).any() else centres[j] for j in range(k)])
        if np.allclose(new, centres):
            break
        centres = new
    order = np.argsort(centres)
    rank = {int(j): i for i, j in enumerate(order)}
    of = [rank[int(j)] for j in lab]
    groups = [{"id": i, "hz": round(float(440.0 * 2 ** (centres[j] / 12)), 1), "lines": int(sum(1 for x in of if x == i))} for i, j in enumerate(order)]
    gap = float(abs(centres[order[-1]] - centres[order[0]]))
    spread = max(float(s[lab == j].std()) if (lab == j).sum() > 1 else 0.0 for j in range(k))
    return {"separable": gap >= SEPARABLE_SEMITONES and gap > 1.5 * spread and all(g["lines"] >= 1 for g in groups), "semitones": round(gap, 1), "groups": groups, "of": of}


BARS = 40                      # how many bars draw one line
MAX_LINES = 2000


def bars_of(y, sr: int, start, end, top: float) -> list[int]:
    """One lyric line as BARS loudness values from 0 to 100 (the loudest part of each slice, against `top`, the loud end of the whole track). A line with no usable time is all quiet. Pure."""
    import numpy as np
    try:
        a, b = int(float(start) * sr), int(float(end) * sr)
    except (TypeError, ValueError):
        return [0] * BARS
    seg = np.abs(y[max(0, a):max(0, b)])
    if seg.size < BARS or top <= 0:
        return [0] * BARS
    cut = np.array_split(seg, BARS)
    return [int(max(0, min(100, round(float(c.max()) / top * 100)))) for c in cut]


def peaks(d: str) -> dict:
    """What each lyric line sounds like, to draw and to play: BARS loudness values per line from the isolated voice when there is one, else from the song. Reads audio, writes nothing.
    `audio` is the file to play (inside the project folder) and the lines' own start and end are where to play."""
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    lyrics = [l for l in (sm.get("lyrics") or [])][:MAX_LINES]
    if not lyrics:
        raise SystemExit("The song has no lyrics yet.")
    wav, source = _vocals(d), "voice"
    if not wav:
        from . import safe
        proj = _read(os.path.join(d, "project.json"), {}) or {}
        wav, source = safe.inside(d, proj.get("song") or "song.wav"), "song"
    if not wav or not os.path.isfile(wav):
        raise SystemExit("There is no song file to listen to yet.")
    import numpy as np
    import librosa
    sr = 8000
    y, _ = librosa.load(wav, sr=sr, mono=True)
    top = float(np.percentile(np.abs(y), 99.5)) if y.size else 0.0
    rel = os.path.relpath(wav, d).replace(os.sep, "/")
    return {"source": source, "audio": rel, "bars": {str(i): bars_of(y, sr, l.get("start"), l.get("end"), top) for i, l in enumerate(lyrics)}}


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
    hz_of: dict[int, float] = {}
    for i, l in enumerate(sm["lyrics"]):
        if l.get("start") is None or l.get("end") is None:
            continue
        seg = y[int(float(l["start"]) * sr):int(float(l["end"]) * sr)]
        st = steadiness(seg, sr)
        c = classify(st)
        if c:
            l["guess"] = c
            if st and st.get("hz") and c["mode"] == "sung":
                hz_of[i] = st["hz"]
            n += 1
        else:
            l.pop("guess", None)
    voices = cluster_voices(list(hz_of.values())) if len(hz_of) >= 4 else {"separable": False, "semitones": 0.0, "groups": [], "of": []}
    for i, g in zip(hz_of, voices["of"]):
        sm["lyrics"][i]["guess"]["voice"] = g
        sm["lyrics"][i]["guess"]["hz"] = hz_of[i]
    _write_map(d, sm)
    return {"guessed": n, "voices": {k: v for k, v in voices.items() if k != "of"}, **listing(d)}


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
    sm = read_only(os.path.join(d, "songmap.json"), {}) or {}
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
    ap.add_argument("action", choices=["list", "set", "guess", "review", "peaks"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = {"list": lambda: listing(a.project), "set": lambda: set_lines(a.project, x.get("edits") or []), "guess": lambda: guess(a.project),
               "review": lambda: {"items": review(a.project)}, "peaks": lambda: peaks(a.project)}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
