"""Cutting on the beat inside one shot: close-ups that alternate with the full picture, and a take that switches between several takes of one performance.

Both are free and local. Close-ups are part of the shot's treatment (editing.py) and are drawn when the film is exported; no take is touched. Switching makes a new take out of
takes the shot already has: the sound and timing stay those of the first one, frame for frame, so a sung line stays in time when the takes show the same performance.
"""
from __future__ import annotations

import os
import subprocess
import uuid

FPS = 24
EVERY = ("beat", "bar", "2bars")
MIN_WINDOW = 6              # frames: a shorter piece between two cuts reads as a flash, so it joins the one before
MIN_ZOOM, MAX_ZOOM = 1.05, 1.6
FOCUS_Y = 0.25              # where a close-up sits from the top: faces are in the upper part of the picture
MAX_TAKES = 6


def marks(d: str, every: str) -> list[float]:
    """The times of the song a cut can land on, in seconds: each beat, each bar or every second bar."""
    from .editing import grid_points
    pts = grid_points(d)
    bars = [p["t"] for p in pts if p["kind"] == "downbeat"]
    if every == "beat":
        return [p["t"] for p in pts if p["kind"] in ("beat", "downbeat")]
    return bars if every == "bar" else bars[::2]


def pieces(times: list[float], frames: int) -> list[tuple[int, int]]:
    """[(first, after last)] in whole frames from 0 to `frames`, cut at `times` (seconds from the start of the piece). No piece is shorter than MIN_WINDOW."""
    edges = [0]
    for f in sorted(round(t * FPS) for t in times):
        if f - edges[-1] >= MIN_WINDOW and frames - f >= MIN_WINDOW:
            edges.append(f)
    edges.append(frames)
    return list(zip(edges, edges[1:]))


def punch_frames(d: str, start: float, frames: int, every: str) -> list[tuple[int, int]]:
    """The frames of a shot (counted from its first) that show the close-up: every second piece between the marks of the song."""
    return pieces([t - start for t in marks(d, every) if t > start], frames)[1::2]


def _when(windows: list[tuple[int, int]]) -> str:
    return "+".join(f"between(n,{a},{b - 1})" for a, b in windows)


def punch_filter(windows: list[tuple[int, int]], w: int, h: int, zoom: float) -> str:
    """One more step of a shot's filter chain: the picture cropped in and scaled back up during `windows`. Only numbers made here go into it."""
    if not windows:
        return ""
    z = min(MAX_ZOOM, max(MIN_ZOOM, float(zoom)))
    return (f"split[pa][pb];[pb]crop=trunc(iw/{z:.3f}/2)*2:trunc(ih/{z:.3f}/2)*2:(iw-ow)/2:(ih-oh)*{FOCUS_Y},scale={int(w)}:{int(h)}:flags=lanczos,setsar=1[pz];"
            f"[pa][pz]overlay=enable='{_when(windows)}',format=yuv420p")


def switchable(d: str, shot_id: str, plan_name: str, jobs: list[dict]) -> list[dict]:
    """The finished video takes of a shot that can be switched between, oldest first."""
    from .safe import inside
    out = []
    mine = [j for j in jobs if isinstance(j, dict) and isinstance(j.get("id"), str) and isinstance(j.get("output"), str)          # the record may have come from a shared project
            and j.get("shot_id") == shot_id and j.get("plan") == plan_name]
    for j in sorted(mine, key=lambda x: x["created"] if isinstance(x.get("created"), (int, float)) else 0):
        if j.get("state") != "ready" or j.get("kind", "video") == "image" or j.get("media_kind") == "image":
            continue
        path = inside(d, j["output"])
        if path and os.path.isfile(path):
            out.append({"id": j["id"], "path": path, "model": str(j.get("model") or "")[:80], "created": j.get("created") or 0, "job": j})
    return out


def _size(path: str) -> tuple[int, int]:
    from PIL import Image
    from .export import NO_WINDOW, ffmpeg
    raw = subprocess.run([ffmpeg(), "-v", "error", "-i", path, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True, creationflags=NO_WINDOW).stdout
    if not raw:
        raise SystemExit("One of those takes can't be read.")
    import io
    with Image.open(io.BytesIO(raw)) as im:
        return im.width // 2 * 2, im.height // 2 * 2


def switch_takes(d: str, shot_id: str, job_ids: list, every: str = "bar") -> dict:
    """Make a new take that shows the chosen takes in turn, changing on the marks of the song, and use it. The first one named is the base: its size, length and sound."""
    from . import export, fit as fitmod
    from .library import approve, shot_state
    from .planio import load_plan
    from .render import Store, _shot
    from .safe import check_id, file_part
    check_id(shot_id)
    if every not in EVERY:
        raise SystemExit("Cut on each beat, each bar or every second bar.")
    ids = list(dict.fromkeys(str(x) for x in (job_ids if isinstance(job_ids, list) else [])))
    if not 2 <= len(ids) <= MAX_TAKES:
        raise SystemExit(f"Choose from two to {MAX_TAKES} takes to switch between.")
    plan_name, plan = load_plan(d)
    shot, _ = _shot(plan, shot_id)
    st = shot_state(d).get(shot_id, {})
    if st.get("locked"):
        raise SystemExit(f"{shot_id} is locked. Unlock it to change its take.")
    store = Store(d)
    have = {t["id"]: t for t in switchable(d, shot_id, plan_name, store.jobs)}
    if any(i not in have for i in ids):
        raise SystemExit("Choose finished video takes of this shot.")
    takes = [have[i] for i in ids]
    base = takes[0]["path"]
    w, h = _size(base)
    seconds = fitmod.media_seconds(base, d)
    frames = int(round(seconds * FPS))
    if frames < 2 * MIN_WINDOW:
        raise SystemExit("That take is too short to cut.")
    # where each mark of the song falls inside the take: the shot shows the take from the part chosen for it, at its speed
    slot = float(shot["end"]) - float(shot["start"])
    window = fitmod.plan(slot, seconds, fitmod.effective_fit(st.get("fit"), shot, {}, d)[0])
    at, speed = float(window.get("in_s") or 0.0), float(window.get("speed") or 1.0)
    cuts = pieces([at + (t - float(shot["start"])) * speed for t in marks(d, every) if float(shot["start"]) < t < float(shot["end"])], frames)
    if len(cuts) < 2:
        raise SystemExit("No mark of the song falls inside this shot. Cut on each beat instead.")
    fill = f"fps={FPS},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,format=yuv420p"
    chain = [f"[{i}:v]{fill}[s{i}]" for i in range(len(takes))]
    last = "s0"
    for i in range(1, len(takes)):
        chain.append(f"[{last}][s{i}]overlay=eof_action=pass:enable='{_when(cuts[i::len(takes)]) or 0}'[o{i}]")
        last = f"o{i}"
    os.makedirs(os.path.join(d, "media"), exist_ok=True)
    rel = f"media/{file_part(shot_id)}_switch_{uuid.uuid4().hex[:6]}.mp4"
    inputs = [x for t in takes for x in ("-i", t["path"])]
    export._run([*inputs, "-filter_complex", ";".join(chain), "-map", f"[{last}]", "-map", "0:a?", "-t", f"{frames / FPS:.4f}", "-c:v", "libx264", "-preset", "medium", "-crf", "17",
                 "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", os.path.join(d, rel)])
    import time
    now = int(time.time())
    old = takes[0]["job"]
    job = {**{k: old.get(k) for k in ("plan", "source_shots", "shot_start", "shot_end")}, "id": uuid.uuid4().hex[:12], "shot_id": shot_id, "provider": "switch",
           "model": f"Switching between {len(takes)} takes", "kind": "video", "media_kind": "video", "motion": None, "overrides": {}, "fix_notes": [], "state": "ready",
           "provider_job_id": None, "attempts": 0, "created": now, "updated": now, "output": rel, "error": None, "cost": 0, "cost_unit": "usd", "switched_from": ids}
    store = Store(d)
    store.jobs.append(job)
    store.save()
    approve(d, shot_id, job["id"])
    return {"job": job["id"], "shot": shot_id, "pieces": len(cuts)}
