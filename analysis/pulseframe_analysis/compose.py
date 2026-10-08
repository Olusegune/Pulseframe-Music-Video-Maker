"""Compose a shot three ways, each one screen: start and end pictures, reference pictures, or a motion video that drives your character.

  start and end   a first picture and a last picture; the model animates between them (frames.py; the models that take both are listed in docs/END_FRAMES.md)
  references      pictures of the people, places and things as references, with no start frame (the model invents the opening)
  motion          a reference VIDEO says how the character moves (a dance, a walk, a performance); a picture says who the character is (Kling Motion Control, Wan Animate)

This module keeps what a shot's motion take is made of (the video, the character picture, how to face, how sharp, whose background), checks the video, and queues the take through
render.enqueue so that price, budget and the renderer work exactly as for any other take.

  python -m pulseframe_analysis.compose <state|set_motion|clear_motion|models|queue_motion> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import time

MOTION_EXT = (".mp4", ".mov")
IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp")
MIN_S, MAX_S = 3.0, 30.0           # the motion models take a reference video of this length
MAX_VIDEO_MB = 100
ORIENTATIONS = ("video", "image")
QUALITIES = ("std", "pro")
REFS_RX = re.compile(r"reference|r2v|seedance-2|omni", re.I)     # models whose picture input is references, not frames


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _path(d: str) -> str:
    return os.path.join(d, "compose.json")


def _save(d: str, data: dict) -> None:
    tmp = _path(d) + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    os.replace(tmp, _path(d))


def _shot(d: str, shot_id: str) -> tuple[str, dict, dict]:
    from .planio import find_shot, load_plan
    name, plan = load_plan(d)
    sh, sc = find_shot(plan, shot_id)
    return name, sh, sc


def _start_ref(d: str, shot_id: str) -> str | None:
    """The shot's start frame (its approved keyframe) as a project-relative file, if it has one."""
    from . import frames
    plan_name, _ = frames._plan(d)
    ref = frames.start_ref(d, plan_name, shot_id)
    return ref[len("project:"):] if ref else None


def _check_video(path: str) -> float:
    """The seconds of a motion video, or a plain-words refusal."""
    from .editor_export import probe
    if os.path.splitext(path)[1].lower() not in MOTION_EXT:
        raise SystemExit("Use an MP4 or MOV video.")
    if not os.path.isfile(path):
        raise SystemExit("That video can't be found.")
    if os.path.getsize(path) > MAX_VIDEO_MB * 1_000_000:
        raise SystemExit(f"That video is over {MAX_VIDEO_MB} MB. Shorten or compress it first.")
    pr = probe(path)
    if not pr["video"] or pr["duration"] <= 0:
        raise SystemExit("That file can't be read as a video.")
    if not MIN_S <= pr["duration"] <= MAX_S:
        raise SystemExit(f"The motion video is {pr['duration']:.1f} s. Motion control needs {MIN_S:g} to {MAX_S:g} seconds.")
    return round(pr["duration"], 2)


def state(d: str, shot_id: str) -> dict:
    """What this shot's motion take would be made of, and what to tell the user about it. Free."""
    name, sh, _sc = _shot(d, shot_id)
    cfg = ((_read(_path(d), {}) or {}).get(shot_id) or {}).get("motion") or {}
    shot_s = round(float(sh.get("end", 0)) - float(sh.get("start", 0)), 2)
    start = _start_ref(d, shot_id)
    image = cfg.get("image") if cfg.get("image") and os.path.isfile(os.path.join(d, cfg["image"])) else None
    video = cfg.get("video") if cfg.get("video") and os.path.isfile(os.path.join(d, cfg["video"])) else None
    out = {"shot": shot_id, "shot_seconds": shot_s, "video": video, "video_seconds": cfg.get("video_seconds") if video else None, "image": image or start,
           "image_is_start": not image and bool(start), "orientation": cfg.get("orientation", "video"), "quality": cfg.get("quality", "pro"),
           "background": cfg.get("background", "video"), "note": cfg.get("note", ""), "notes": []}
    if video and out["video_seconds"]:
        diff = out["video_seconds"] - shot_s
        if diff < -0.5:
            out["notes"].append(f"The motion video is {out['video_seconds']:g} s but the shot is {shot_s:g} s, so the last {-diff:.1f} s will hold the final frame. Extend the take, or choose a longer video.")
        elif diff > 0.5:
            out["notes"].append(f"The motion video is {out['video_seconds']:g} s but the shot is {shot_s:g} s: the take will be trimmed to the shot when the film is built.")
        if out["orientation"] == "image" and out["video_seconds"] > 10:
            out["notes"].append("Facing the picture limits the take to 10 seconds on some models; the video is longer.")
    out["prompt"] = prompt_get(d, shot_id)
    out["ready"] = bool(out["video"] and out["image"])
    out["missing"] = [x for x, ok in (("a motion video", bool(out["video"])), ("a character picture (make a keyframe or bring one)", bool(out["image"]))) if not ok]
    return out


def set_motion(d: str, shot_id: str, data: dict) -> dict:
    from .library import shot_state
    from .safe import file_part
    _shot(d, shot_id)                                  # raises unless the plan has this shot: the id is then safe to use in file names
    if shot_state(d).get(shot_id, {}).get("locked"):
        raise SystemExit(f"{shot_id} is locked. Unlock it to change how it is made.")
    all_ = _read(_path(d), {}) or {}
    cfg = dict((all_.get(shot_id) or {}).get("motion") or {})
    os.makedirs(os.path.join(d, "media"), exist_ok=True)
    if data.get("video_path"):
        src = data["video_path"]
        secs = _check_video(src)
        rel = f"media/{file_part(shot_id)}_motion_{int(time.time())}{os.path.splitext(src)[1].lower()}"
        shutil.copy2(src, os.path.join(d, rel))
        cfg.update(video=rel, video_seconds=secs)
    if data.get("image_path"):
        src = data["image_path"]
        if not os.path.isfile(src):
            raise SystemExit("That picture can't be found.")
        if os.path.splitext(src)[1].lower() not in IMAGE_EXT:
            raise SystemExit("Use a PNG, JPG or WebP picture.")
        rel = f"media/{file_part(shot_id)}_character_{int(time.time())}{os.path.splitext(src)[1].lower()}"
        shutil.copy2(src, os.path.join(d, rel))
        cfg["image"] = rel
    if data.get("image_from_start"):
        cfg.pop("image", None)
    if "orientation" in data:
        if data["orientation"] not in ORIENTATIONS:
            raise SystemExit("Face the video or the picture.")
        cfg["orientation"] = data["orientation"]
    if "quality" in data:
        if data["quality"] not in QUALITIES:
            raise SystemExit("Quality is standard or high.")
        cfg["quality"] = data["quality"]
    if "background" in data:
        cfg["background"] = "image" if data["background"] == "image" else "video"
    if "note" in data:
        cfg["note"] = str(data["note"] or "")[:600]
    all_.setdefault(shot_id, {})["motion"] = cfg
    _save(d, all_)
    return state(d, shot_id)


def clear_motion(d: str, shot_id: str) -> dict:
    all_ = _read(_path(d), {}) or {}
    (all_.get(shot_id) or {}).pop("motion", None)
    _save(d, all_)
    return state(d, shot_id)


# ---------------------------------------------------------------- the prompt for a take

PROMPT_MAX = 4000


def prompt_get(d: str, shot_id: str) -> dict:
    """{mode: auto | mine, text, only}: PULSEFRAME writes the prompt from the shot (auto), or the filmmaker's own words say what happens (mine)."""
    p = ((_read(_path(d), {}) or {}).get(shot_id) or {}).get("prompt") or {}
    return {"mode": "mine" if p.get("mode") == "mine" and str(p.get("text") or "").strip() else "auto", "text": str(p.get("text") or ""), "only": bool(p.get("only"))}


def prompt_set(d: str, shot_id: str, data: dict) -> dict:
    _shot(d, shot_id)
    all_ = _read(_path(d), {}) or {}
    cur = dict((all_.get(shot_id) or {}).get("prompt") or {})
    if "mode" in data:
        if data["mode"] not in ("auto", "mine"):
            raise SystemExit("Choose PULSEFRAME's prompt or your own.")
        cur["mode"] = data["mode"]
    if "text" in data:
        cur["text"] = str(data["text"] or "")[:PROMPT_MAX]
    if "only" in data:
        cur["only"] = bool(data["only"])
    all_.setdefault(shot_id, {})["prompt"] = cur
    _save(d, all_)
    return prompt_get(d, shot_id)


def prompt_limit(d: str, provider: str, model: str) -> int:
    """The longest prompt this model takes (from its own description; 0 when it doesn't say). Reads the saved schema only."""
    from . import render
    path = os.path.join(render.CACHE_DIR, f"{provider}__{re.sub(r'[^A-Za-z0-9._-]+', '_', model)}.json")
    m = _read(path)
    if not m or "inputs" not in m:
        return render.known_prompt_limit(model)
    f = next((x for x in m["inputs"] if x["name"] == "prompt"), None)
    return int((f or {}).get("max_length") or render.known_prompt_limit(model) or 0)


def prompt_lint(d: str, shot_id: str, text: str, provider: str = "", model: str = "") -> dict:
    from . import promptwriter
    ctx = {**promptwriter.context(d, shot_id), "limit": prompt_limit(d, provider, model) if model else 0}
    return {"issues": promptwriter.lint(text, ctx), "limit": ctx["limit"], "seconds": ctx["seconds"]}


def prompt_write(d: str, shot_id: str, intent: str, provider: str = "", model: str = "") -> dict:
    from . import promptwriter
    return promptwriter.write(d, shot_id, intent, prompt_limit(d, provider, model) if model else 0)


def prompt_recipes(d: str, shot_id: str) -> list[dict]:
    from . import promptwriter
    from .planio import find_shot, load_plan
    return promptwriter.recipes(find_shot(load_plan(d)[1], shot_id)[0])


def prompt_preview(d: str, shot_id: str, provider: str, model: str, data: dict) -> dict:
    """The words that would really be sent for this take (nothing is sent; free): the prompt, how long it is, and anything that was left out to fit."""
    from . import render
    ov = {}
    if data.get("text") and data.get("mode") == "mine":
        ov["_prompt"], ov["_prompt_only"] = str(data["text"])[:PROMPT_MAX], bool(data.get("only"))
    if data.get("note"):
        ov["_note"] = str(data["note"])[:600]
    if data.get("refs_only"):
        ov["_refs_only"] = True
    r = render.preview(d, shot_id, provider, model, ov, "video")
    man = r["manifest"]
    text = str((r["payload"] or {}).get((man.get("roles") or {}).get("prompt", "prompt")) or "")
    blocks = r.get("prompt_blocks") or []
    return {"prompt": text, "chars": len(text.encode("utf-8")), "limit": prompt_limit(d, provider, model), "left_out": [b["text"][:90] for b in blocks if not b.get("kept")]}


def models(d: str, provider: str, refresh: bool = False) -> dict:
    """The models for each way of composing, for the pickers: end-frame models, reference models, motion models. Kie.ai's lists; cached."""
    from . import render
    video = render.catalog(provider, "video", refresh)
    return {"start_end": [m for m in video if _takes_end(provider, m["model"])], "references": [m for m in video if REFS_RX.search(m["model"])],
            "motion": render.catalog(provider, "motion", refresh)}


def _takes_end(provider: str, model: str) -> bool:
    """Whether a model takes a first AND a last frame, from its own cached schema only (never fetched here, so listing is quick; an unread model is simply not listed)."""
    from . import frames, render
    path = os.path.join(render.CACHE_DIR, f"{provider}__{re.sub(r'[^A-Za-z0-9._-]+', '_', model)}.json")
    m = _read(path)
    if not m or "inputs" not in m:
        return (provider, model) in frames.PROVEN_END or model in KNOWN_END
    try:
        return bool(render._finish(m["provider"], m["model"], m["title"], m.get("category", ""), m["inputs"])["caps"].get("last_frame"))
    except Exception:
        return False


# Kie models documented to take a first and a last frame (docs/END_FRAMES.md), for models whose schema is not saved on this computer yet.
KNOWN_END = {"bytedance/seedance-2", "bytedance/seedance-2-fast", "bytedance/seedance-2-mini", "bytedance/seedance-2-5", "kling-3.0/video", "kling/kling-3-0", "hailuo/02-image-to-video-standard",
             "hailuo/02-image-to-video-pro", "kling/v2-1-pro", "kling/v2-5-turbo-image-to-video-pro", "wan/3-0-video", "minimax-h3/image-to-video"}


def queue_motion(d: str, shot_id: str, provider: str, model: str) -> list[dict]:
    from . import render
    st = state(d, shot_id)
    if not st["ready"]:
        raise SystemExit("Still needed: " + " and ".join(st["missing"]) + ".")
    motion = {"video": st["video"], "image": st["image"], "orientation": st["orientation"], "quality": st["quality"], "background": st["background"], "note": st["note"]}
    return render.enqueue(d, [shot_id], provider, model, {"_motion": motion}, [], "video")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-compose")
    ap.add_argument("action", choices=["state", "set_motion", "clear_motion", "models", "queue_motion", "prompt_set", "prompt_write", "prompt_lint", "prompt_recipes", "prompt_preview"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        res = state(a.project, x["shot"]) if a.action == "state" else set_motion(a.project, x["shot"], x) if a.action == "set_motion" else \
            clear_motion(a.project, x["shot"]) if a.action == "clear_motion" else models(a.project, x.get("provider", "kie"), bool(x.get("refresh"))) if a.action == "models" else \
            prompt_set(a.project, x["shot"], x) if a.action == "prompt_set" else prompt_write(a.project, x["shot"], x.get("intent", ""), x.get("provider", ""), x.get("model", "")) if a.action == "prompt_write" else \
            prompt_lint(a.project, x["shot"], x.get("text", ""), x.get("provider", ""), x.get("model", "")) if a.action == "prompt_lint" else prompt_recipes(a.project, x["shot"]) if a.action == "prompt_recipes" else \
            prompt_preview(a.project, x["shot"], x["provider"], x["model"], x) if a.action == "prompt_preview" else queue_motion(a.project, x["shot"], x["provider"], x["model"])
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
