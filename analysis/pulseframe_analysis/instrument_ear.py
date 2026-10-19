"""Listening for instruments, shot by shot.

The song is separated into drums, bass, guitar, piano, vocals and "everything else" (Demucs `htdemucs_6s`, once, kept in the project's cache). How loud each of those
is, in each shot's own seconds and compared with how loud it is at its loudest in this song, says whether it is playing in that shot. Nothing here names a wind or a brass
instrument: those fall into "everything else" together with synth pads, strings and backing voices. What it can say is that *something besides the four* carries the shot,
and `instruments.py` then asks which instrument that is, using what the screenplay and the filmmaker have said.

  separate    run the separation (one to a few minutes, free, on this computer; the model, about 50 MB, is downloaded the first time)
  activity    {shot_id: {stem: 0..1}} for the given shots, from the cached stems; None when the song has not been listened to
  heard       the instruments a stem carries for a real part of the song

The levels are cached next to the stems; they are recomputed when a stem file changes.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

MODEL = "htdemucs_6s"
STEMS = ("drums", "bass", "guitar", "piano", "other")
STEM_INSTRUMENT = {"drums": "drums", "bass": "bass", "guitar": "guitar", "piano": "piano"}
PRESENT = 0.30                 # a stem is playing in a shot when it is at least this fraction of its own loud level there ...
FLOOR = 0.006                  # ... and not just noise (RMS of samples between -1 and 1)
HEARD_SHARE = 0.10             # an instrument is "heard" in the song when it is playing for at least this share of it
STEP = 0.1                     # seconds per level


def emit(**kw) -> None:
    print(json.dumps(kw, ensure_ascii=False), flush=True)


def _song(d: str) -> str:
    try:
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            name = json.load(f).get("song") or "song.wav"
    except (OSError, ValueError):
        name = "song.wav"
    return os.path.join(d, name)


def stems_root(d: str) -> str:
    return os.path.join(d, "cache", "stems", MODEL)


def stem_files(d: str) -> dict[str, str]:
    """{stem: path} when the song has been separated into all of them, else {}."""
    base = os.path.join(stems_root(d), os.path.splitext(os.path.basename(_song(d)))[0])
    out = {s: os.path.join(base, s + ".wav") for s in STEMS}
    return out if all(os.path.exists(p) for p in out.values()) else {}


def available(d: str) -> bool:
    return bool(stem_files(d))


def _run(song: str, out: str, device: str | None) -> None:
    cmd = [sys.executable, "-m", "demucs", "-n", MODEL, "-o", out, *(["-d", device] if device else []), song]
    p = subprocess.run(cmd, capture_output=True, text=True, creationflags=0x08000000 if sys.platform == "win32" else 0)
    if p.returncode:
        err = (p.stderr or "")
        if "No module named" in err:
            raise SystemExit("The sound separator (Demucs) is not installed in this copy of the engine.")
        tail = err.strip().splitlines()[-1:] or ["no message"]
        raise RuntimeError(tail[0][:240])


def separate(d: str) -> dict:
    """Separate the song into its instruments (cached). Free; the work is done on this computer."""
    if available(d):
        return {"stems": True, "cached": True}
    song = _song(d)
    if not os.path.exists(song):
        raise SystemExit("This project has no song to listen to.")
    out = os.path.join(d, "cache", "stems")
    os.makedirs(out, exist_ok=True)
    emit(event="progress", stage="listening to the instruments (this takes a minute or two)", progress=0.1)
    try:
        _run(song, out, None)
    except RuntimeError:
        emit(event="progress", stage="listening on the processor instead", progress=0.3)
        _run(song, out, "cpu")                     # the graphics card could not do it (memory): the processor can, more slowly
    if not available(d):
        raise SystemExit("The separator finished but did not produce its files.")
    try:
        os.remove(os.path.join(d, "cache", "stems", "activity.json"))
    except OSError:
        pass
    return {"stems": True, "cached": False}


def _samples(path: str):
    from .lipsync_check import _samples as s
    return s(path, 0.0, 36000.0)


def _levels(d: str, files: dict[str, str]) -> dict[str, list[float]]:
    """Per stem the RMS in every STEP seconds. Cached by the stem files' size and time."""
    import numpy as np
    from .lipsync_check import RATE
    stamp = {s: [os.path.getsize(p), int(os.path.getmtime(p))] for s, p in files.items()}
    cache = os.path.join(d, "cache", "stems", "activity.json")
    try:
        with open(cache, encoding="utf-8") as f:
            c = json.load(f)
        if c.get("stamp") == stamp:
            return c["rms"]
    except (OSError, ValueError, KeyError):
        pass
    n = int(RATE * STEP)
    out = {}
    for s, p in files.items():
        y = _samples(p)
        k = len(y) // n
        out[s] = [round(float(v), 5) for v in np.sqrt(np.mean(np.square(y[: k * n].reshape(k, n).astype(float)), axis=1))] if k else []
    try:
        with open(cache, "w", encoding="utf-8") as f:
            json.dump({"stamp": stamp, "rms": out}, f)
    except OSError:
        pass
    return out


def _loud(v: list[float]) -> float:
    """How loud a stem is at its loudest, ignoring a stray peak: its 95th percentile."""
    if not v:
        return 0.0
    s = sorted(v)
    return s[min(len(s) - 1, int(len(s) * 0.95))]


def window_level(v: list[float], loud: float, start: float, end: float) -> float:
    """0..1: how loud the stem is in [start, end] seconds against its own loud level; 0 when it is below the noise floor. Pure."""
    a, b = int(max(0.0, start) / STEP), max(int(max(0.0, start) / STEP) + 1, int(end / STEP))
    seg = v[a:b]
    if not seg or loud <= 0:
        return 0.0
    m = sum(seg) / len(seg)
    return 0.0 if m < FLOOR else round(min(1.0, m / loud), 3)


def playing(level: float) -> bool:
    return level >= PRESENT


def activity(d: str, windows: dict[str, tuple[float, float]]) -> dict[str, dict[str, float]] | None:
    """{shot_id: {stem: level}} for each (start, end), or None when the song has not been listened to."""
    files = stem_files(d)
    if not files:
        return None
    rms = _levels(d, files)
    loud = {s: _loud(v) for s, v in rms.items()}
    return {sid: {s: window_level(rms.get(s, []), loud[s], a, b) for s in STEMS} for sid, (a, b) in windows.items()}


def heard(d: str) -> list[str]:
    """The instruments a stem carries for a real part of the song ([] when the song has not been listened to)."""
    files = stem_files(d)
    if not files:
        return []
    rms = _levels(d, files)
    out = []
    for stem, name in STEM_INSTRUMENT.items():
        v = rms.get(stem) or []
        loud = _loud(v)
        if v and loud > 0 and sum(1 for x in v if x >= FLOOR and x / loud >= PRESENT) / len(v) >= HEARD_SHARE:
            out.append(name)
    return out
