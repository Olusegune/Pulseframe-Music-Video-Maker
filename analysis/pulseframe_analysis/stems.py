"""The film's sound as separate tracks, for an editor.

A film's soundtrack is one mix: the song, the spoken lines laid over it, and the shots' own sound. An editor (Premiere Pro, DaVinci Resolve, After Effects) wants to balance those
itself, so each is written as its own WAV, all the length of the film and starting at its first second, so every file can be dropped at zero and lines up:

  music.wav                         the song, as it is (no ducking: the editor balances it)
  vocals.wav                        the singer alone, when the song has been separated (Listen to the song / lyrics analysis)
  dialogue.wav                      every spoken line, at its second
  dialogue - <speaker>.wav          one file per speaker, when more than one speaks
  film mix (as exported).wav        the sound of the exported film itself: the song ducked under the voices, plus the shots' own sound

The shots' own sound (what a video model made with its pictures) is part of the film mix only; it is not split out here. Muted speakers are left out. Nothing is rendered or paid for.

  python -m pulseframe_analysis.stems <project> --data '{"film": "<path>"}'
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0


def _safe(name: str) -> str:
    s = "".join(c for c in str(name) if c.isalnum() or c in " -_").strip()
    return s[:40] or "speaker"


def _write(path: str, track, rate: int) -> None:
    import numpy as np
    import soundfile as sf
    peak = float(np.max(np.abs(track))) if len(track) else 0.0
    if peak > 1.0:
        track = track / peak
    tmp = path + ".part.wav"
    sf.write(tmp, np.clip(track, -1.0, 1.0), rate, subtype="PCM_16")
    os.replace(tmp, path)


def _fit(x, total: int):
    import numpy as np
    out = np.zeros((total, 2), dtype=np.float32)
    n = min(total, len(x))
    out[:n] = x[:n]
    return out


def _film_sound(film: str, out: str) -> bool:
    from .export import ffmpeg
    r = subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", film, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", out], capture_output=True, creationflags=NO_WINDOW)
    return r.returncode == 0 and os.path.isfile(out) and os.path.getsize(out) > 1000


def make(d: str, out_dir: str, seconds: float, film: str | None = None) -> list[dict]:
    """Write the stems into `out_dir`, each `seconds` long. Returns [{name, path, kind, speaker?}] for the files written."""
    from . import spoken
    from .render import _vocal_stem
    from .shotsound import RATE, decode
    os.makedirs(out_dir, exist_ok=True)
    total = int(round(seconds * RATE))
    files: list[dict] = []

    def add(name: str, track, kind: str, **extra) -> None:
        path = os.path.join(out_dir, name)
        _write(path, track, RATE)
        files.append({"name": name, "path": path, "kind": kind, "seconds": round(len(track) / RATE, 3), **extra})

    try:
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            song = os.path.join(d, json.load(f).get("song") or "song.wav")
    except (OSError, ValueError):
        song = os.path.join(d, "song.wav")
    if os.path.isfile(song):
        add("music.wav", _fit(decode(song, 2), total), "music")
    vocal = _vocal_stem(d)
    if vocal and os.path.isfile(vocal):
        add("vocals.wav", _fit(decode(vocal, 2), total), "vocals")
    lines = spoken.placements(d)
    if lines:
        add("dialogue.wav", spoken.lay(lines, total, RATE), "dialogue")
        speakers = sorted({p["character"] for p in lines})
        if len(speakers) > 1:
            for who in speakers:
                add(f"dialogue - {_safe(who)}.wav", spoken.lay([p for p in lines if p["character"] == who], total, RATE), "dialogue", speaker=who)
    if film and os.path.isfile(film):
        mix = os.path.join(out_dir, "film mix (as exported).wav")
        if _film_sound(film, mix):
            files.append({"name": os.path.basename(mix), "path": mix, "kind": "mix", "seconds": round(seconds, 3)})
    return files


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-stems")
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        film = x.get("film")
        from .editor_export import probe
        secs = probe(film)["duration"] if film and os.path.isfile(film) else float(x.get("seconds") or 0)
        if secs <= 0:
            raise SystemExit("Say how long the stems are (export the film first).")
        out = os.path.join(a.project, "exports", "stems")
        print(json.dumps({"event": "result", "data": {"files": make(a.project, out, secs, film), "folder": out}}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
