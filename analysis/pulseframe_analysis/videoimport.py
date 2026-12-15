"""Import a finished video: read it, find its shots, and rebuild it as an editable PULSEFRAME project.

A finished video is one flat picture. Titles, effects, transitions and the colour grade are already in it, and PULSEFRAME cannot take them out again. What it can do is find
where one shot ends and the next begins, keep the whole video in the project untouched, and make each shot a take that reads exactly its own frames of that one file. Nothing is
cut or re-encoded (unless the video is not 24 frames a second, which the app counts in; then it is converted once, and the original stays where it was).

  inspect <video>                  what the file is: size, frame rate, frames, sound, and what would need care
  scan <video>                     where the shots change (hard cuts, dissolves, dips to black), each with a confidence
  audio <video> <wav>              the soundtrack as 48 kHz stereo wav, untouched in content
  build <project> <video> --data   make the shot plan and takes from the cuts you accepted
  verify <project>                 prove the rebuilt timeline covers the video exactly: no gap, no repeated frame, sound the same length

  python -m pulseframe_analysis.videoimport <inspect|scan|audio|build|verify> ...
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import uuid

import numpy as np

from .projectlock import writes
from .safe import file_part

FPS = 24
VIDEO_EXT = (".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi")
THUMB = (96, 54)                 # what the cut finder looks at: small and quick, and enough to tell one picture from another
K = 10                           # frames apart for the dissolve test (a dissolve of up to this many frames)
MIN_SHOT = 8                     # no shot is shorter than this many frames (a flash or a stutter is not a shot)
HARD_FLOOR = 16.0                # a hard cut moves the picture at least this much on a 0-255 scale
DISSOLVE_FLOOR = 38.0
NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0


def emit(**kw) -> None:
    print(json.dumps(kw), flush=True)


def ffmpeg() -> str:
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path, data):
    from .projectlock import replace_keeping_damaged
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _check_video(path: str) -> str:
    if not os.path.isfile(path):
        raise SystemExit("That video can't be found.")
    if not path.lower().endswith(VIDEO_EXT):
        raise SystemExit("Use a video file: MP4, MOV, M4V, MKV, WebM or AVI.")
    return path


# ------------------------------------------------------------------ what the file is

def inspect(path: str) -> dict:
    import av
    _check_video(path)
    try:
        c = av.open(path)
    except Exception as e:                       # av raises its own error types for a damaged or unknown file
        raise SystemExit(f"That file could not be read as a video ({type(e).__name__}).")
    with c:
        if not c.streams.video:
            raise SystemExit("That file has no picture in it.")
        v = c.streams.video[0]
        ctx = v.codec_context
        rate = v.average_rate or v.guessed_rate
        num, den = (rate.numerator, rate.denominator) if rate else (0, 1)
        fps = num / den if den else 0.0
        duration = float(c.duration) / 1_000_000 if c.duration else (float(v.duration * v.time_base) if v.duration else 0.0)
        frames = int(v.frames) or round(duration * fps)
        stamps = []                              # are the frames evenly spaced? (a phone video often is not) Judged on shown frames, in the order they are shown
        for fr in c.decode(v):
            if fr.pts is not None:
                stamps.append(fr.pts)
            if len(stamps) >= 240:
                break
        c.seek(0)
        stamps.sort()
        deltas = [b - a for a, b in zip(stamps, stamps[1:]) if b != a]
        irregular = bool(deltas) and (max(deltas) - min(deltas)) > 0.02 * max(deltas) + 1
        audio = None
        if c.streams.audio:
            a = c.streams.audio[0]
            audio = {"rate": a.rate, "channels": a.channels, "codec": a.codec_context.name,
                     "seconds": round(float(a.duration * a.time_base), 3) if a.duration else round(duration, 3)}
        out = {"path": path, "name": os.path.basename(path), "bytes": os.path.getsize(path), "container": c.format.name,
               "codec": ctx.name, "width": ctx.width, "height": ctx.height, "pix_fmt": ctx.pix_fmt,
               "fps": round(fps, 4), "fps_num": num, "fps_den": den, "frames": frames, "seconds": round(duration, 3),
               "irregular_frames": irregular, "audio": audio,
               "color": {"range": str(getattr(ctx, "color_range", "") or ""), "space": str(getattr(ctx, "colorspace", "") or "")}}
    warnings = []
    out["needs_conversion"] = abs(fps - FPS) > 0.01 or irregular
    if out["needs_conversion"]:
        warnings.append(f"This video is {fps:.3f} frames a second{' with uneven frames' if irregular else ''}. PULSEFRAME works at {FPS}, so it is converted once to {FPS}; the original file is not touched.")
    if not audio:
        warnings.append("This video has no sound. PULSEFRAME builds a project around the song, so a video needs its soundtrack to be imported.")
    warnings.append("A finished video holds its titles, effects, transitions and colour grade in the picture. They can be hidden or covered, not removed.")
    out["warnings"] = warnings
    return out


# ------------------------------------------------------------------ finding the shots

def _detect(d1: np.ndarray, dk: np.ndarray, luma: np.ndarray, bl: np.ndarray | None = None, fps: float = FPS) -> list[dict]:
    """The shot changes in a video, from numbers per frame: how far the picture moved since the last frame (`d1`) and since `K` frames ago (`dk`), how bright it is (`luma`),
    and how far the frame half way back is from the average of the frame now and the frame `K` back (`bl`: small in a dissolve, which is a blend, large in a camera move)."""
    n = len(d1)
    bl = np.zeros(n) if bl is None else bl
    found: dict[int, dict] = {}
    dark, start = luma < 12.0, None              # dips to black first: the middle of the dark stretch is where one shot hands over to the next
    for i in range(n + 1):
        on = i < n and dark[i]
        if on and start is None:
            start = i
        elif not on and start is not None:
            if i - start >= 2 and start > 2 and i < n - 2:
                mid = (start + i) // 2
                found[mid] = {"frame": mid, "kind": "dip", "score": 100.0, "confidence": 0.8}
            start = None
    near_dip = lambda f: any(abs(f - j) <= K + 2 for j, c in found.items() if c["kind"] == "dip")
    for i in range(1, n):                        # hard cuts: a jump far above what this stretch of the video normally does
        if near_dip(i):
            continue
        lo, hi = max(1, i - 12), min(n, i + 13)
        around = np.concatenate([d1[lo:i], d1[i + 1:hi]])
        base = float(np.median(around)) if around.size else 0.0
        if d1[i] > HARD_FLOOR and d1[i] > 3.5 * base + 8.0:
            found[i] = {"frame": i, "kind": "cut", "score": float(d1[i]), "confidence": round(float(min(1.0, d1[i] / (base + 2.0) / 9.0 + 0.2)), 2)}
    i = K                                         # dissolves: no single jump, the picture ends far from where it was K frames ago, and the frames between are a blend of the two
    while i < n - 1:
        if dk[i] >= DISSOLVE_FLOOR and dk[i - 1] < DISSOLVE_FLOOR:
            top = i + int(np.argmax(dk[i:i + K + 1]))
            peak = float(dk[top])
            edge = next(j for j in range(max(K, i - K), top + 1) if dk[j] >= 0.5 * peak)
            jumpy = d1[max(0, edge - K):top + 1].max() > 0.5 * peak
            blended = bl[top] < 0.35 * peak
            if not jumpy and blended and not near_dip(edge) and not any(abs(edge - j) < K for j, c in found.items() if c["kind"] == "cut"):
                found[edge] = {"frame": edge, "kind": "dissolve", "score": peak, "confidence": round(float(min(0.9, 0.35 + (peak - DISSOLVE_FLOOR) / 80.0)), 2)}
            i = top + K
        i += 1
    out = []
    for c in sorted(found.values(), key=lambda c: c["frame"]):
        if out and c["frame"] - out[-1]["frame"] < MIN_SHOT:      # two changes this close are one: keep the surer
            if c["confidence"] > out[-1]["confidence"]:
                out[-1] = c
            continue
        if c["frame"] < MIN_SHOT or n - c["frame"] < MIN_SHOT:
            continue
        out.append(c)
    return out


def scan(path: str, progress: bool = True) -> dict:
    """Decode the picture once at a small size and find where the shots change."""
    import av
    info = inspect(path)
    total = max(1, info["frames"])
    d1, dk, luma, bl = [], [], [], []
    ring: list[np.ndarray] = []
    last_report = 0.0
    with av.open(path) as c:
        v = c.streams.video[0]
        v.thread_type = "AUTO"
        prev = None
        for i, fr in enumerate(c.decode(v)):
            a = fr.reformat(width=THUMB[0], height=THUMB[1], format="rgb24").to_ndarray().astype(np.float32)
            luma.append(float((a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722).mean()))
            d1.append(float(np.abs(a - prev).mean()) if prev is not None else 0.0)
            ring.append(a)
            dk.append(float(np.abs(a - ring[-1 - K]).mean()) if len(ring) > K else 0.0)
            bl.append(float(np.abs(ring[-1 - K // 2] - (a + ring[-1 - K]) / 2).mean()) if len(ring) > K else 0.0)
            if len(ring) > K + 1:
                ring.pop(0)
            prev = a
            now = time.time()
            if progress and now - last_report > 1.0:
                last_report = now
                emit(event="progress", stage="scan", done=i + 1, total=total, message=f"Looking for the shots: {i + 1} of {total} frames")
        decoded = len(d1)
    cuts = _detect(np.array(d1), np.array(dk), np.array(luma), np.array(bl))
    if progress:
        emit(event="progress", stage="scan", done=decoded, total=decoded, message=f"Found {len(cuts) + 1} shots")
    return {"frames": decoded, "fps": FPS if not info["needs_conversion"] else info["fps"], "info": info, "cuts": cuts,
            "decoded_matches_header": abs(decoded - info["frames"]) <= 1}


# ------------------------------------------------------------------ sound and conversion

def extract_audio(video: str, out_wav: str) -> dict:
    """The soundtrack as 48 kHz stereo 16-bit wav. Same sound, a plainer container, so every part of the app can read it."""
    _check_video(video)
    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    r = subprocess.run([ffmpeg(), "-v", "error", "-y", "-i", video, "-vn", "-map", "0:a:0", "-acodec", "pcm_s16le", "-ar", "48000", "-ac", "2", out_wav],
                       capture_output=True, text=True, creationflags=NO_WINDOW)
    if r.returncode or not os.path.isfile(out_wav):
        raise SystemExit("This video has no sound the app can read.")
    return {"wav": out_wav, "bytes": os.path.getsize(out_wav)}


def conform(video: str, out: str) -> str:
    """Convert once to 24 evenly spaced frames a second, keeping the picture size and the sound."""
    r = subprocess.run([ffmpeg(), "-v", "error", "-y", "-i", video, "-vf", f"fps={FPS}", "-c:v", "libx264", "-crf", "14", "-preset", "medium",
                        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", out], capture_output=True, text=True, creationflags=NO_WINDOW)
    if r.returncode or not os.path.isfile(out):
        raise SystemExit("The video could not be converted to 24 frames a second.")
    return out


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


# ------------------------------------------------------------------ the project

def _sections(d: str, seconds: float) -> list[dict]:
    sm = _read(os.path.join(d, "songmap.json")) or {}
    secs = [s for s in (sm.get("sections") or []) if "start" in s and "end" in s]
    return secs or [{"start": 0.0, "end": seconds, "label": "IMPORTED", "group": None}]


@writes
def build(d: str, video: str, cuts: list[int], conform_video: bool | None = None, name: str | None = None) -> dict:
    """The shot plan and takes of an imported video. `cuts`: the first frame of every shot after the first (frame 0 always starts one)."""
    from .library import approve, set_shot
    from .render import Store
    info = inspect(video)
    if os.path.exists(os.path.join(d, "production.json")) or os.path.exists(os.path.join(d, "directed.json")):
        raise SystemExit("This project already has a shot plan.")
    need = info["needs_conversion"] if conform_video is None else conform_video
    folder = os.path.join(d, "media", "imported")
    os.makedirs(folder, exist_ok=True)
    stem = file_part(os.path.splitext(name or os.path.basename(video))[0]) or "video"
    ext = os.path.splitext(video)[1].lower()
    emit(event="progress", stage="copy", message="Copying the video into the project")
    original = os.path.join(folder, stem + ext)
    shutil.copy2(video, original)
    source = original
    if need:
        emit(event="progress", stage="convert", message=f"Converting to {FPS} frames a second (once)")
        source = conform(original, os.path.join(folder, f"{stem}__{FPS}fps.mp4"))
    after = inspect(source)
    frames = after["frames"]
    edges = sorted({int(c) for c in cuts if 0 < int(c) < frames})
    starts = [0] + edges
    ends = edges + [frames]
    secs = _sections(d, frames / FPS)
    scenes: dict[int, dict] = {}
    for (f0, f1) in zip(starts, ends):
        t0 = f0 / FPS
        idx = next((n for n, s in enumerate(secs) if float(s["start"]) <= t0 + 1e-6 < float(s["end"])), len(secs) - 1)
        scenes.setdefault(idx, {"sec": secs[idx], "shots": []})["shots"].append((f0, f1))
    plan_scenes, jobs, shot_ids = [], [], []
    now = int(time.time())
    rel = os.path.relpath(source, d).replace("\\", "/")
    for number, idx in enumerate(sorted(scenes), 1):
        sec, items = scenes[idx]["sec"], scenes[idx]["shots"]
        shots = []
        for k, (f0, f1) in enumerate(items, 1):
            sid = f"S{number:02d}-{k:02d}"
            shots.append({"id": sid, "scene": number, "number": k, "description": f"Imported shot ({f0 / FPS:.2f}-{f1 / FPS:.2f} s of the original video)",
                          "framing": "", "camera_moves": [], "performers": [], "start": round(f0 / FPS, 6), "end": round(f1 / FPS, 6),
                          "section": sec.get("group"), "lyrics": [], "source_shots": [sid], "beats": [], "renderer": "auto",
                          "state": "planned", "flags": [], "imported_frames": [f0, f1]})
            jobs.append({"id": uuid.uuid4().hex[:12], "shot_id": sid, "plan": "production", "source_shots": [sid], "shot_start": round(f0 / FPS, 6),
                         "shot_end": round(f1 / FPS, 6), "provider": "imported", "model": os.path.basename(video), "kind": "video", "media_kind": "video",
                         "overrides": {}, "fix_notes": [], "state": "ready", "provider_job_id": None, "attempts": 0, "created": now, "updated": now,
                         "output": rel, "error": None, "cost": 0, "cost_unit": "usd"})
            shot_ids.append(sid)
        label = (sec.get("label") or "PART").title()
        plan_scenes.append({"number": number, "heading": f"{label} {number}", "fields": {}, "notes": {}, "characters": [], "sung_lines": [],
                            "start": shots[0]["start"], "end": shots[-1]["end"], "shots": shots})
    _write(os.path.join(d, "production.json"), {"schema_version": 1, "meta": {"source": "imported video", "TITLE": os.path.splitext(os.path.basename(video))[0]},
                                                "characters": [], "scenes": plan_scenes})
    store = Store(d)
    store.jobs.extend(jobs)
    store.save()
    for j in jobs:                                # each shot uses its own frames of the one file: nothing cut, nothing re-encoded
        approve(d, j["shot_id"], j["id"])
        f0 = round(j["shot_start"] * FPS)
        set_shot(d, j["shot_id"], fit={"mode": "window", "in_s": round(f0 / FPS, 6)})
    stills = _stills(d, source, plan_scenes)
    record = {"schema": 1, "original": video, "original_sha256": _sha256(original), "name": os.path.basename(video), "kept_as": rel,
              "converted": need, "frames": frames, "fps": FPS, "source_fps": info["fps"], "width": after["width"], "height": after["height"],
              "cuts": [{"frame": c["frame"], "kind": c.get("kind", "cut")} if isinstance(c, dict) else {"frame": int(c)} for c in cuts],
              "imported": now, "notes": info["warnings"]}
    _write(os.path.join(d, "import.json"), record)
    proj = _read(os.path.join(d, "project.json"), {}) or {}
    proj["imported_video"] = {"name": record["name"], "frames": frames, "converted": need, "imported": now}
    _write(os.path.join(d, "project.json"), proj)
    return {"shots": len(shot_ids), "scenes": len(plan_scenes), "frames": frames, "converted": need, "pictures": stills, "take": rel}


def _stills(d: str, video: str, scenes: list[dict]) -> int:
    """A picture for every shot (from its middle), so the shot cards show what each shot is. Not generated: taken from the video."""
    kf = _read(os.path.join(d, "keyframes.json"), {}) or {}
    made = 0
    plan = kf.setdefault("production", {})
    shots = [sh for sc in scenes for sh in sc["shots"]]
    for n, sh in enumerate(shots, 1):
        f0, f1 = sh["imported_frames"]
        t = (f0 + (f1 - f0) // 2) / FPS
        rel = f"generations/{sh['id']}__imported.jpg"
        out = os.path.join(d, rel)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        r = subprocess.run([ffmpeg(), "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", video, "-frames:v", "1", "-vf", "scale=960:-2", "-q:v", "3", out],
                           capture_output=True, text=True, creationflags=NO_WINDOW)
        if r.returncode == 0 and os.path.isfile(out):
            plan[sh["id"]] = "project:" + rel
            made += 1
        emit(event="progress", stage="pictures", done=n, total=len(shots), message=f"Taking a picture of each shot: {n} of {len(shots)}")
    _write(os.path.join(d, "keyframes.json"), kf)
    return made


# ------------------------------------------------------------------ proof

def verify(d: str) -> dict:
    """Does the rebuilt timeline show the video exactly? Checked from the files, with no guessing: every frame covered once, in order, from the video's own file."""
    rec = _read(os.path.join(d, "import.json"))
    if not rec:
        raise SystemExit("This project was not made from an imported video.")
    plan = _read(os.path.join(d, "production.json"), {}) or {}
    shots = sorted((sh for sc in plan.get("scenes", []) for sh in sc.get("shots", [])), key=lambda s: s["start"])
    problems: list[str] = []
    frames = rec["frames"]
    cursor, repeated = 0, 0
    for sh in shots:
        f0, f1 = round(sh["start"] * FPS), round(sh["end"] * FPS)
        if f0 < cursor:
            repeated += cursor - f0
            problems.append(f"{sh['id']} starts at frame {f0}, before the previous shot ended ({cursor}).")
        elif f0 > cursor:
            problems.append(f"There is a gap of {f0 - cursor} frames before {sh['id']}.")
        if f1 <= f0:
            problems.append(f"{sh['id']} has no frames.")
        cursor = max(cursor, f1)
    if shots and round(shots[0]["start"] * FPS) != 0:
        problems.append("The first shot does not start at the first frame.")
    if cursor != frames:
        problems.append(f"The shots end at frame {cursor}, but the video has {frames} frames.")
    path = os.path.join(d, rec["kept_as"])
    if not os.path.isfile(path):
        problems.append("The video file is missing from the project.")
    state = _read(os.path.join(d, "shots.json"), {}) or {}
    jobs = {j["id"]: j for j in (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {"jobs": []})["jobs"]}
    for sh in shots:
        st = state.get(sh["id"], {})
        job = jobs.get(st.get("approved"))
        fit = st.get("fit") or {}
        if not job or job.get("output") != rec["kept_as"]:
            problems.append(f"{sh['id']} does not use the imported video.")
        elif abs(float(fit.get("in_s", -1)) * FPS - round(sh["start"] * FPS)) > 1e-3 or fit.get("mode") != "window":
            problems.append(f"{sh['id']} does not read its own frames of the video.")
    sound = None
    if os.path.isfile(path):
        info = inspect(path)
        if info["audio"]:
            song = _read(os.path.join(d, "songmap.json")) or {}
            if song.get("duration") and abs(float(song["duration"]) - frames / FPS) > 1.0 / FPS + 0.02:
                problems.append(f"The song is {song['duration']:.3f} s but the picture is {frames / FPS:.3f} s.")
            sound = {"seconds": info["audio"]["seconds"]}
    return {"ok": not problems, "shots": len(shots), "frames": frames, "covered_frames": cursor, "repeated_frames": repeated, "problems": problems, "sound": sound}


# ------------------------------------------------------------------ command line

def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-videoimport")
    ap.add_argument("action", choices=["inspect", "scan", "audio", "build", "verify"])
    ap.add_argument("target")
    ap.add_argument("extra", nargs="?")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        if a.action == "inspect":
            res = inspect(a.target)
        elif a.action == "scan":
            res = scan(a.target)
        elif a.action == "audio":
            res = extract_audio(a.target, a.extra or "")
        elif a.action == "build":
            res = build(a.target, a.extra or "", [int(c) for c in x.get("cuts", [])], x.get("convert"), x.get("name"))
        else:
            res = verify(a.target)
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
