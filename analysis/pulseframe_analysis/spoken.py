"""Spoken lines in a music video: characters who talk, not only sing, and a narrator.

A line is a speaker, the words, and the second it starts. Each speaker has a voice (a MiniMax preset on fal, or one of your ElevenLabs voices), chosen once for the whole video. A line can
also use your own recording. The lines are voiced once, kept (a line already voiced with the same voice and words is reused and costs nothing), and then:

  * laid on the film's soundtrack at their second, with the song turned down while they speak (ducking), when the film is exported;
  * shown on the timeline, one row per speaker, and written into the captions file;
  * given to the editor as their own audio track (stems);
  * for a line spoken on screen, used as the audio a shot's lip-sync follows: the speaker's mouth moves with the words (lip-sync works the same as for a sung line);
    for a voice-over (a narrator, a person off screen) nobody's mouth is synced.

    project/spoken.json   {voices: {name: voice}, muted: [name], lines: [{id, character, text, start, emotion, onscreen, duck, gain_db, recording?, recording_name?}],
                           generated: {id: {key, recording, duration}}}
    project/spoken/audio/<id>.wav        the line, ready to lay down (a recording is trimmed and brought to the loudness of the voiced lines)
    project/spoken/recordings/           copies of your own recordings (the originals are never touched)

Nothing is sent or paid for without `confirmed`: the screen shows the price first (`estimate`). Local First and the project's budget are respected.

  python -m pulseframe_analysis.spoken <read|set_lines|set_voice|set_recording|clear_recording|estimate|generate|preview|eleven_voices> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import time
import uuid

from . import voices as V
from .safe import file_part
from .projectlock import writes
from .projectlock import locked

FILE = "spoken.json"
MAX_LINES = 200
MAX_TEXT = V.MAX_LINE
DEFAULT_DUCK_DB = -9.0
DUCK_LEAD, DUCK_TAIL, DUCK_GLIDE = 0.15, 0.35, 0.18       # seconds: the song starts going down just before a line, comes back after it, and glides instead of jumping
NAME_MAX = 60


def emit(**kw) -> None:
    V.emit(**kw)


def _read(path, default=None):
    return V._read(path, default)


def _write(path, data) -> None:
    V._write(path, data)


def _project(d: str) -> dict:
    return _read(os.path.join(d, "project.json"), {}) or {}


def load(d: str) -> dict:
    x = _read(os.path.join(d, FILE), {}) or {}
    return {"voices": x.get("voices") if isinstance(x.get("voices"), dict) else {}, "muted": [str(n) for n in x.get("muted") or []],
            "lines": [ln for ln in x.get("lines") or [] if isinstance(ln, dict)], "generated": x.get("generated") if isinstance(x.get("generated"), dict) else {}}


def _save(d: str, x: dict) -> None:
    from .projectlock import locked
    with locked(d):
        _write(os.path.join(d, FILE), {k: x[k] for k in ("voices", "muted", "lines", "generated")})


def _cast(d: str) -> list[str]:
    from . import titlecard as T
    _, plan = T._plan(d)
    return [str(c["name"]) for c in plan.get("characters", []) if c.get("name")]


def _duration(d: str) -> float:
    try:
        return float((_read(os.path.join(d, "songmap.json"), {}) or {}).get("duration") or 0)
    except (TypeError, ValueError):
        return 0.0


def _audio_dir(d: str) -> str:
    return os.path.join(d, "spoken", "audio")


def _line_wav(d: str, line_id: str) -> str:
    return os.path.join(_audio_dir(d), f"{file_part(line_id)}.wav")


def _recording_ok(d: str, ln: dict) -> str | None:
    rel = ln.get("recording")
    if not rel:
        return None
    path = os.path.join(d, rel)
    return path if os.path.isfile(path) and V._within(os.path.join(d, "spoken", "recordings"), path) else None


def _voice_of(x: dict, character: str) -> dict | None:
    return x["voices"].get(character)


def _key_of(x: dict, ln: dict) -> str | None:
    """What a voiced line is made from: its words, voice and feeling (a recording is its own file). None when there is nothing to make it from yet."""
    v = _voice_of(x, ln["character"])
    return V._key(ln["text"], v, ln.get("emotion")) if v else None


def _state(d: str, x: dict, ln: dict) -> str:
    """'recorded' | 'voiced' | 'to voice' (billable) | 'no voice' (its speaker has none yet) | 'stale' (changed since it was made)."""
    g = x["generated"].get(ln["id"]) or {}
    wav = os.path.isfile(_line_wav(d, ln["id"]))
    rec = _recording_ok(d, ln)
    if rec:
        return "recorded" if wav and g.get("recording") == ln["recording"] else "to voice"       # a recording costs nothing: it only needs preparing
    key = _key_of(x, ln)
    if key is None:
        return "no voice"
    if wav and g.get("key") == key:
        return "voiced"
    return "stale" if wav else "to voice"


def read(d: str) -> dict:
    x = load(d)
    dur = _duration(d)
    lines = []
    for ln in sorted(x["lines"], key=lambda l: float(l.get("start") or 0)):
        g = x["generated"].get(ln["id"]) or {}
        st = _state(d, x, ln)
        length = float(g.get("duration") or 0) if st in ("voiced", "recorded", "stale") else None
        lines.append({**ln, "state": st, "duration": length, "end": round(float(ln.get("start") or 0) + length, 3) if length else None})
    names = sorted({*_cast(d), *(ln["character"] for ln in x["lines"])})
    return {"lines": lines, "voices": x["voices"], "muted": x["muted"], "speakers": names, "duration": dur, "presets": [{"id": i, "label": l} for i, l in V.VOICES],
            "emotions": list(V.EMOTIONS), "eleven_models": [{"id": i, "label": l} for i, l in V.eleven_models()], "eleven_key": bool(os.environ.get("ELEVENLABS_KEY")),
            "to_make": sum(1 for ln in lines if ln["state"] in ("to voice", "stale")), "missing_voice": sorted({ln["character"] for ln in lines if ln["state"] == "no voice"})}


def _clean_lines(d: str, x: dict, raw: list) -> list[dict]:
    dur = _duration(d)
    if len(raw) > MAX_LINES:
        raise SystemExit(f"A video can have at most {MAX_LINES} spoken lines.")
    old = {ln["id"]: ln for ln in x["lines"]}
    out, seen = [], set()
    for n, ln in enumerate(raw, 1):
        text = " ".join(str(ln.get("text") or "").split())[:MAX_TEXT]
        who = str(ln.get("character") or "").strip()[:NAME_MAX]
        if not text and not who:
            continue
        if not who:
            raise SystemExit(f"Line {n} needs a speaker.")
        if not text:
            raise SystemExit(f"Line {n} ({who}) has no words.")
        try:
            start = max(0.0, float(ln.get("start") or 0))
        except (TypeError, ValueError):
            raise SystemExit(f"Line {n} ({who}): give the second it starts.")
        if dur and start >= dur:
            raise SystemExit(f"Line {n} ({who}) starts at {start:g} s, after the song ends at {dur:g} s.")
        lid = str(ln.get("id") or "")
        if not lid or lid in seen or not all(c.isalnum() or c in "-_" for c in lid) or len(lid) > 40:
            lid = uuid.uuid4().hex[:8]
        seen.add(lid)
        line = {"id": lid, "character": who, "text": text, "start": round(start, 3), "emotion": ln.get("emotion") if ln.get("emotion") in V.EMOTIONS else None,
                "onscreen": bool(ln.get("onscreen")), "duck": ln.get("duck", True) is not False, "gain_db": V._num(ln.get("gain_db"), -24, 12, 0.0)}
        prev = old.get(lid) or {}
        rec = ln.get("recording") or prev.get("recording")
        if rec and _recording_ok(d, {"recording": rec}):
            line["recording"], line["recording_name"] = rec, str(ln.get("recording_name") or prev.get("recording_name") or "")[:80]
        out.append(line)
    return out


@writes
def set_lines(d: str, data: dict) -> dict:
    """Replace the video's spoken lines (the editor sends the whole list) and, when given, which speakers are muted."""
    x = load(d)
    x["lines"] = _clean_lines(d, x, data.get("lines") or [])
    if "muted" in data:
        x["muted"] = sorted({str(n)[:NAME_MAX] for n in data.get("muted") or []})
    _save(d, x)
    return read(d)


@writes
def set_voice(d: str, character: str, v: dict) -> dict:
    character = (character or "").strip()[:NAME_MAX]
    if not character:
        raise SystemExit("Choose a speaker.")
    x = load(d)
    x["voices"][character] = V.clean_voice(v)
    _save(d, x)
    return read(d)


@writes
def set_recording(d: str, line_id: str, src: str) -> dict:
    """Use your own recording for one line: copied into the project (the original is never touched), up to three minutes, not silent."""
    x = load(d)
    ln = next((l for l in x["lines"] if l["id"] == line_id), None)
    if not ln:
        raise SystemExit("Save the line first, then add its recording.")
    ext = os.path.splitext(src)[1].lower()
    if ext not in V.AUDIO_EXT or not os.path.isfile(src):
        raise SystemExit("Use an audio file (wav, mp3, m4a, flac, aac or ogg).")
    if os.path.getsize(src) > V.MAX_RECORDING_BYTES:
        raise SystemExit("That recording is too large (100 MB at most).")
    rel = f"spoken/recordings/{file_part(line_id)}-{uuid.uuid4().hex[:6]}{ext}"
    dest = os.path.join(d, rel)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    shutil.copy2(src, dest)
    try:
        a = V._decode(dest)
        if len(a) / V.RATE > V.MAX_RECORDING_SECONDS:
            raise SystemExit(f"That recording is longer than {V.MAX_RECORDING_SECONDS // 60} minutes; use one file per line.")
        if len(a) == 0 or float(abs(a).max()) < 1e-4:
            raise SystemExit("That recording is silent.")
    except BaseException:
        if os.path.exists(dest):
            os.remove(dest)
        raise
    ln["recording"], ln["recording_name"] = rel, os.path.basename(src)[:80]
    _save(d, x)
    return read(d)


@writes
def clear_recording(d: str, line_id: str) -> dict:
    x = load(d)
    ln = next((l for l in x["lines"] if l["id"] == line_id), None)
    if not ln:
        raise SystemExit("That line isn't in the video.")
    ln.pop("recording", None)
    ln.pop("recording_name", None)
    _save(d, x)
    return read(d)


# ---------------------------------------------------------------- what is to be paid for

def _todo(d: str, x: dict) -> tuple[list[dict], list[dict]]:
    """(every line with what it is made from, those that must be voiced now). A line whose speaker has no voice is an error."""
    if not x["lines"]:
        raise SystemExit("Write at least one spoken line first.")
    plan, todo = [], []
    for ln in x["lines"]:
        if _recording_ok(d, ln):
            plan.append({**ln, "recorded_file": _recording_ok(d, ln)})
            continue
        v = _voice_of(x, ln["character"])
        if not v:
            raise SystemExit(f"{ln['character']} has no voice yet. Choose one under Voices.")
        k = V._key(ln["text"], v, ln.get("emotion"))
        item = {**ln, "voice": v, "key": k}
        plan.append(item)
        if not os.path.exists(V._cache(d, k)):
            todo.append(item)
    return plan, todo


def estimate(d: str) -> dict:
    """What voicing the lines costs. Lines already voiced with the same voice and words, and your own recordings, cost nothing."""
    _, todo = _todo(d, load(d))
    if not todo:
        return {"lines": 0, "characters": 0, "usd": 0.0, "basis": "Every line uses a recording or is already voiced: nothing to pay.", "model": V.MODEL}
    return V.price_lines(todo)


def _guard(d: str, usd: float | None) -> None:
    from .routing import settings
    s = settings(_project(d))
    if s["mode"] == "local":
        raise SystemExit("Local First is on, so nothing is sent to paid cloud services. Switch this project to Balanced or Premium (Plan & budget) to voice lines, "
                         "or use your own recordings.")
    if s["budget_usd"] is not None and usd is not None:
        from .budget import spent
        used = spent(d)["total_usd"]
        if used + usd > s["budget_usd"] + 1e-6:
            raise SystemExit(f"Over budget: this project has spent ${used:.2f} of its ${s['budget_usd']:.2f} budget, and this would add about ${usd:.2f}. Nothing was sent.")


def _prepared(d: str, plan: list[dict]) -> dict[str, float]:
    """Write every line as a ready-to-lay wav (recordings trimmed and brought to the loudness of the voiced lines). Returns {id: seconds}."""
    import numpy as np
    import soundfile as sf
    os.makedirs(_audio_dir(d), exist_ok=True)
    clips = [V._decode(ln["recorded_file"]) if ln.get("recorded_file") else V._decode(V._cache(d, ln["key"])) for ln in plan]
    voiced = sorted(V._rms(c) for c, ln in zip(clips, plan) if not ln.get("recorded_file") and V._rms(c) > 0)
    target = voiced[len(voiced) // 2] if voiced else V.DEFAULT_RMS
    out = {}
    for ln, a in zip(plan, clips):
        if ln.get("recorded_file"):
            a = V._trim_edges(a)
            r = V._rms(a)
            if r > 0:
                a = np.clip(a * min(4.0, max(0.25, target / r)), -1.0, 1.0).astype(np.float32)
        peak = float(np.max(np.abs(a))) if len(a) else 0.0
        if peak > 0.97:
            a = (a * (0.97 / peak)).astype(np.float32)
        tmp = _line_wav(d, ln["id"]) + ".part.wav"
        sf.write(tmp, a, V.RATE, subtype="PCM_16")
        os.replace(tmp, _line_wav(d, ln["id"]))
        out[ln["id"]] = round(len(a) / V.RATE, 3)
    return out


def generate(d: str, confirmed: bool = False) -> dict:
    """Voice every line that needs it (the price shown and confirmed first), then make each line's audio ready. Lines already made are reused."""
    x = load(d)
    plan, todo = _todo(d, x)
    if todo:
        if not confirmed:
            raise SystemExit("Confirm the price first: nothing was sent.")
        _guard(d, V.price_lines(todo).get("usd"))
    for n, ln in enumerate(todo, 1):
        emit(event="progress", stage=f"voicing {ln['character']}: line {n} of {len(todo)}", progress=round(0.9 * n / max(1, len(todo)), 3))
        V._speak(ln["text"], ln["voice"], ln.get("emotion"), V._cache(d, ln["key"]))
    emit(event="progress", stage="getting the lines ready", progress=0.95)
    lengths = _prepared(d, plan)
    with locked(d):
        x = load(d)                                           # as it is now: lines may have been edited while they were voiced
        x["generated"] = {ln["id"]: {"key": ln.get("key"), "recording": ln.get("recording") if ln.get("recorded_file") else None, "duration": lengths[ln["id"]]} for ln in plan}
        _save(d, x)
    recorded = sum(1 for ln in plan if ln.get("recorded_file"))
    return {**read(d), "voiced": len(todo), "recorded": recorded, "reused": len(plan) - len(todo) - recorded}


def preview(d: str, character: str, text: str | None, confirmed: bool = False) -> dict:
    """Hear a speaker's voice on one short line (a few characters billed). The sample is kept in the project's cache."""
    x = load(d)
    v = _voice_of(x, character)
    if not v:
        raise SystemExit(f"{character} has no voice yet. Choose one first.")
    text = (text or f"Hello, I'm {character}.").strip()[:200]
    out = V._cache(d, V._key(text, v, None))
    if not os.path.exists(out):
        if not confirmed:
            raise SystemExit("Confirm first: a sample is billed (a few characters).")
        _guard(d, None)
        V._speak(text, v, None, out)
    return {"path": out}


# ---------------------------------------------------------------- laying the lines on the film

def placements(d: str) -> list[dict]:
    """The lines to lay on the soundtrack: [{id, character, start, end, path, duck_db (None for no ducking), gain_db}], those voiced and not muted. Pure reading; free."""
    x = load(d)
    out = []
    for ln in x["lines"]:
        g = x["generated"].get(ln["id"]) or {}
        path = _line_wav(d, ln["id"])
        if ln["character"] in x["muted"] or not os.path.isfile(path) or not g.get("duration"):
            continue
        if _state(d, x, ln) not in ("voiced", "recorded"):
            continue                                          # not made yet, or changed since: its old audio would say the old words
        s = float(ln.get("start") or 0)
        out.append({"id": ln["id"], "character": ln["character"], "text": ln["text"], "start": s, "end": round(s + float(g["duration"]), 3), "path": path,
                    "duck_db": float(DEFAULT_DUCK_DB) if ln.get("duck", True) else None, "gain_db": float(ln.get("gain_db") or 0.0), "onscreen": bool(ln.get("onscreen"))})
    return sorted(out, key=lambda p: p["start"])


def duck_envelope(total: int, rate: int, items: list[dict]):
    """The song's level over the film (1.0 = untouched): turned down under each line that asks for it, easing in and out. Pure (numpy)."""
    import numpy as np
    env = np.ones(total, dtype=np.float32)
    for p in items:
        if p.get("duck_db") is None:
            continue
        a, b = max(0, int((p["start"] - DUCK_LEAD) * rate)), min(total, int((p["end"] + DUCK_TAIL) * rate))
        if b > a:
            env[a:b] = np.minimum(env[a:b], 10 ** (p["duck_db"] / 20))
    w = int(DUCK_GLIDE * rate)
    if w > 1 and np.any(env != 1.0):
        pad = np.pad(env, (w // 2, w - w // 2 - 1), mode="edge")
        env = np.convolve(pad, np.ones(w, dtype=np.float32) / w, mode="valid")[:total].astype(np.float32)
    return env


def lay(items: list[dict], total: int, rate: int):
    """The lines placed on a silent stereo track of `total` samples, each at its second and at its own level."""
    import numpy as np
    from .shotsound import decode
    track = np.zeros((total, 2), dtype=np.float32)
    for p in items:
        a = decode(p["path"], 2)
        i0 = int(round(p["start"] * rate))
        if i0 >= total or len(a) == 0:
            continue
        a = a[: total - i0] * (10 ** (p.get("gain_db", 0.0) / 20))
        track[i0:i0 + len(a)] += a
    return track


def lyric_lines(d: str) -> list[dict]:
    """The lines spoken by someone who is on screen, in the shape the lip-sync uses for sung lyrics (a speaker named, spoken not sung). Voice-overs are left out:
    nobody's mouth moves with them."""
    return [{"text": p["text"], "start": p["start"], "end": p["end"], "performer": p["character"], "singers": [p["character"]], "mode": "spoken", "source": "spoken"}
            for p in placements(d) if p["onscreen"]]


def slice_for_shot(d: str, shot: dict, seconds: float) -> str | None:
    """The spoken lines under this shot as one small mp3 (what a lip-sync follows), or None when there are none. Cached by the lines it holds."""
    import subprocess
    import numpy as np
    import soundfile as sf
    from .export import NO_WINDOW, ffmpeg
    from .shotsound import RATE
    items = [p for p in placements(d) if p["end"] > shot["start"] and p["start"] < shot["start"] + seconds]
    if not items:
        return None
    tag = file_part("-".join(f"{p['id']}{int(p['start'] * 1000)}" for p in items))[:60]
    out_dir = os.path.join(d, "cache", "lipsync")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{file_part(shot['id'])}_{shot['start']:.3f}_{seconds:.2f}_spoken_{tag}.mp3")
    if not os.path.exists(out):
        track = lay([{**p, "start": p["start"] - shot["start"]} for p in items], int(round(seconds * RATE)), RATE)
        wav = out + ".wav"
        sf.write(wav, np.clip(track, -1, 1), RATE, subtype="PCM_16")
        subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-ac", "2", "-b:a", "192k", out], check=True, creationflags=NO_WINDOW)
        os.remove(wav)
    return out


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-spoken")
    ap.add_argument("action", choices=["read", "set_lines", "set_voice", "set_recording", "clear_recording", "estimate", "generate", "preview", "eleven_voices"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        res = {"read": lambda: read(a.project), "set_lines": lambda: set_lines(a.project, x), "set_voice": lambda: set_voice(a.project, x.get("character", ""), x),
               "set_recording": lambda: set_recording(a.project, str(x["line"]), str(x["file"])), "clear_recording": lambda: clear_recording(a.project, str(x["line"])),
               "estimate": lambda: estimate(a.project), "generate": lambda: generate(a.project, bool(x.get("confirmed"))),
               "preview": lambda: preview(a.project, str(x.get("character", "")), x.get("text"), bool(x.get("confirmed"))),
               "eleven_voices": lambda: V.eleven_voices(x.get("query", ""), x.get("page"))}[a.action]()
        emit(event="result", data=res)
        return 0
    except SystemExit as e:
        emit(event="error", message=str(e))
        return 1
    except Exception as e:                       # noqa: BLE001
        emit(event="error", message=f"{type(e).__name__}: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
