"""Restyle a finished take: send the footage you already have to a video-to-video model that redraws it in another look and keeps the motion.

This is a paid follow-up render, so it goes through the same spend gate as every other one (spendplan.py, a one-use token, a price sheet that asks first). Two Kie models are supported:

  kling-3.0-omni/transformation   3 to 15.5 s of source, 720p or 1080p, billed per second of output
  happywan/video (edit mode)      2 to 45 s of source, 480P, 720P or 1080P, billed per second of output AND of the video sent in

The new take is an ordinary job beside the original: the original take, the shot's approved take and your video are never changed. The prices are Kie's list prices; whether Kling also bills the
seconds sent is not stated on its page, so its quote shows `max_usd` (the most it could be). A failed task is not charged by Kie.

  python -m pulseframe_analysis.restyle <options|queue> <project> --data '{"job": "<take id>", "model": "...", "resolution": "720p", "prompt": "...", "seconds": 5}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import uuid

MODELS: dict[str, dict] = {
    "kling-3.0-omni/transformation": {"label": "Kling 3.0 Omni", "min_s": 3.0, "max_s": 15.5, "max_mb": 200, "rate": {"720p": 0.1135, "1080p": 0.151}, "bills_input": False,
                                      "strength": "Holds the original motion best in fal's own test of this model family; one clip of 3 to 15.5 s."},
    "happywan/video": {"label": "HappyWan (edit)", "min_s": 2.0, "max_s": 45.0, "max_mb": 100, "rate": {"480P": 0.05, "720P": 0.10, "1080P": 0.20}, "bills_input": True,
                       "strength": "Takes longer clips (2 to 45 s) and edits by words; the seconds you send are billed as well."},
}
MAX_PROMPT = 3000
DEFAULT_SECONDS = 5.0


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _take(d: str, job_id: str) -> dict:
    j = next((x for x in (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", []) if isinstance(x, dict) and x.get("id") == job_id), None)
    if not j:
        raise SystemExit("That take no longer exists.")
    if j.get("kind", "video") != "video" or j.get("state") != "ready" or not j.get("output"):
        raise SystemExit("Choose a finished video take to restyle.")
    src = os.path.join(d, j["output"])
    if not os.path.isfile(src):
        raise SystemExit("That take's video file is missing from the project.")
    return j


def _seconds(path: str) -> float:
    from .editor_export import probe
    p = probe(path)
    if not p["video"] or p["duration"] <= 0:
        raise SystemExit("That take can't be read as a video.")
    return round(p["duration"], 2)


def quote(model: str, resolution: str, seconds: float) -> dict:
    """What it costs, from Kie's list: {usd, max_usd, basis}. `usd` is what the page says; `max_usd` is the most it could be if the seconds sent are billed too."""
    m = MODELS[model]
    rate = m["rate"][resolution]
    out = round(rate * seconds, 3)
    both = round(rate * seconds * 2, 3)
    if m["bills_input"]:
        return {"usd": both, "max_usd": both, "basis": f"${rate:g}/s for {seconds:g} s made plus {seconds:g} s sent"}
    return {"usd": out, "max_usd": both, "basis": f"${rate:g}/s for {seconds:g} s made (up to double if Kie also bills the seconds sent, which its page does not say)"}


def _fits(model: str, seconds: float) -> str | None:
    m = MODELS[model]
    if seconds < m["min_s"] - 1e-6:
        return f"{m['label']} needs at least {m['min_s']:g} s of footage."
    if seconds > m["max_s"] + 1e-6:
        return f"{m['label']} takes at most {m['max_s']:g} s: choose a shorter part."
    return None


def suggest_prompt(d: str) -> str:
    """The words to start from: the project's own look, and the instruction to keep who is there and how they move."""
    from . import render
    project = _read(os.path.join(d, "project.json"), {}) or {}
    try:
        look = render.resolve_look(project).get("prompt") or ""
    except Exception:                                   # noqa: BLE001
        look = ""
    from .stylebible import bible_line
    line = bible_line(project)
    words = " ".join(x for x in (look.strip(), line) if x)
    return ("Redraw this footage in this look: " + words[:1400].rstrip() + " Keep the same people, their motion, the camera move and the timing.") if words else \
        "Redraw this footage as stylised animation. Keep the same people, their motion, the camera move and the timing."


def options(d: str, job_id: str, seconds=None) -> dict:
    """The models and their prices for a part of this take (the first 5 s unless `seconds` says otherwise). Free: nothing is sent."""
    j = _take(d, job_id)
    total = _seconds(os.path.join(d, j["output"]))
    try:
        seconds = round(min(total, float(seconds if seconds is not None else DEFAULT_SECONDS)), 2)
    except (TypeError, ValueError):
        raise SystemExit("The length is a number of seconds.") from None
    if seconds <= 0:
        raise SystemExit("Choose a length above zero.")
    rows = []
    for mid, m in MODELS.items():
        why = _fits(mid, seconds)
        rows.append({"model": mid, "label": m["label"], "strength": m["strength"], "min_s": m["min_s"], "max_s": m["max_s"], "why_not": why,
                     "resolutions": [{"resolution": r, **quote(mid, r, seconds)} for r in m["rate"]]})
    return {"job": job_id, "shot": j["shot_id"], "take_seconds": total, "seconds": seconds, "models": rows, "prompt": suggest_prompt(d), "provider": "kie"}


def queue(d: str, job_id: str, model: str, resolution: str, prompt: str, seconds=None) -> dict:
    """Queue the restyle as a new take. The budget guard and the mode apply as for any render; the shell has already shown the price and issued the spend token."""
    from .render import Store, emit
    from .routing import guard
    if model not in MODELS:
        raise SystemExit("Choose one of the restyle models offered.")
    m = MODELS[model]
    if resolution not in m["rate"]:
        raise SystemExit("Choose one of the sizes offered for that model.")
    prompt = str(prompt or "").strip()
    if not prompt:
        raise SystemExit("Say how it should look.")
    if len(prompt) > MAX_PROMPT:
        raise SystemExit(f"Keep the words under {MAX_PROMPT} characters.")
    j = _take(d, job_id)
    total = _seconds(os.path.join(d, j["output"]))
    try:
        secs = round(float(seconds if seconds is not None else min(total, DEFAULT_SECONDS)), 2)
    except (TypeError, ValueError):
        raise SystemExit("The length is a number of seconds.") from None
    if not 0 < secs <= total + 0.05:
        raise SystemExit(f"This take is {total:g} s long: choose up to that.")
    secs = min(secs, total)
    why = _fits(model, secs)
    if why:
        raise SystemExit(why)
    store = Store(d)
    if any(x.get("restyle", {}).get("source") == job_id and x["state"] in ("queued", "submitting", "submitted") for x in store.jobs):
        raise SystemExit("A restyle of this take is already being made.")
    guard(d, [j["shot_id"]], "kie", model, "video")
    q = quote(model, resolution, secs)
    job = {"id": uuid.uuid4().hex[:12], "shot_id": j["shot_id"], "plan": j.get("plan") or "production", "source_shots": j.get("source_shots", []),
           "shot_start": j.get("shot_start", 0), "shot_end": j.get("shot_end", 0), "provider": "kie", "model": model, "kind": "video", "source_job": job_id,
           "overrides": {}, "fix_notes": [], "look": j.get("look"), "state": "queued", "provider_job_id": None, "attempts": 0, "created": int(time.time()), "updated": int(time.time()),
           "output": None, "error": None, "cost": None, "estimate_usd": q["usd"],
           "restyle": {"source": job_id, "resolution": resolution, "prompt": prompt, "seconds": secs, "max_usd": q["max_usd"]}}
    store.jobs.append(job)
    store.save()
    emit(event="job", job=job)
    return {"queued": [job["id"]], "jobs": [job], "model": model, "provider": "kie", "price_usd": q["usd"], "max_usd": q["max_usd"], "label": m["label"]}


def payload(d: str, p, j: dict) -> dict:
    """The request for a queued restyle: the part of the take is cut (sound removed: it is not sent and the song goes back on at export), uploaded, and put in this model's fields."""
    import subprocess

    from .export import ffmpeg
    from .editor_export import NO_WINDOW
    from .render import _upload_cached
    r = j["restyle"]
    src = _take(d, r["source"])
    os.makedirs(os.path.join(d, "cache", "restyle"), exist_ok=True)
    cut = os.path.join(d, "cache", "restyle", f"{j['id']}.mp4")
    run = subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", os.path.join(d, src["output"]), "-t", f"{float(r['seconds']):.2f}", "-an",
                          "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", cut],
                         capture_output=True, text=True, creationflags=NO_WINDOW)
    if run.returncode or not os.path.isfile(cut):
        raise SystemExit("Couldn't cut the part of the take to send (nothing was charged). " + (run.stderr or "").strip()[-200:])
    if os.path.getsize(cut) > MODELS[j["model"]]["max_mb"] * 1_000_000:
        raise SystemExit(f"The cut is over {MODELS[j['model']]['max_mb']} MB, more than {MODELS[j['model']]['label']} takes. Choose a shorter part (nothing was charged).")
    url = _upload_cached(d, p, cut)
    if j["model"] == "happywan/video":
        words = r["prompt"] if "Video1" in r["prompt"] else f"Restyle Video1: {r['prompt']}"
        return {"prompt": words[:MAX_PROMPT], "reference_task_type": "edit", "reference_video_urls": [url], "aspect_ratio": "adaptive", "duration": -1,
                "resolution": r["resolution"], "audio": False, "output_format": "mp4"}
    return {"prompt": r["prompt"], "video_urls": [url], "resolution": r["resolution"], "aspect_ratio": "auto", "audio": False}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-restyle")
    ap.add_argument("action", choices=["options", "queue"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        x = x if isinstance(x, dict) else {}
        if a.action == "options":
            res = options(a.project, str(x.get("job") or ""), x.get("seconds"))
        else:
            res = queue(a.project, str(x.get("job") or ""), str(x.get("model") or ""), str(x.get("resolution") or ""), x.get("prompt"), x.get("seconds"))
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
