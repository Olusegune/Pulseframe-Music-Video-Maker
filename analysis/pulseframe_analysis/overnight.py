"""Overnight on ComfyUI: the whole video rendered for free while you sleep.

start()    queues a keyframe (ComfyUI image workflow) for every described shot without one.
advance()  is called by the renderer whenever its queue empties: it approves the best new keyframes, queues a ComfyUI
           video for every shot that has a keyframe but no take, and when nothing is left, exports the video.
Everything runs on your own ComfyUI, so nothing here can cost money. Paid providers are never used.

  python -m pulseframe_analysis.overnight <start|stop|status> <project>
"""
from __future__ import annotations

import json
import os
import sys
import time


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _set(d: str, **kw) -> dict:
    path = os.path.join(d, "project.json")
    p = _read(path, {})
    o = dict(p.get("overnight") or {})
    o.update(kw)
    p["overnight"] = o
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(p, f, indent=2, ensure_ascii=False)
    os.replace(tmp, path)
    return o


def _flows() -> tuple[dict | None, dict | None]:
    from .routing import _comfy_flow
    return _comfy_flow("image"), _comfy_flow("video")


def status(d: str) -> dict:
    from .golden import status as gs
    img, vid = _flows()
    o = (_read(os.path.join(d, "project.json"), {}) or {}).get("overnight") or {}
    g = gs(d)
    return {**o, "comfy_image": (img or {}).get("title"), "comfy_video": (vid or {}).get("title"),
            "ready": bool(img and vid), "shots": g["total"], "with_video": len(g["video"])}


def start(d: str) -> dict:
    from .golden import status as gs
    from .render import enqueue
    img, vid = _flows()
    if not (img and vid):
        raise SystemExit("Overnight needs ComfyUI running with a keyframe and a video workflow. Settings → ComfyUI → Find ComfyUI.")
    g = gs(d)
    todo = [s["id"] for s in g["shots"] if s["described"] and not s["locked"] and not s["keyframe"] and s["take"] == "none"]
    made = enqueue(d, todo, "comfyui", img["model"], {}, [], kind="image") if todo else []
    _set(d, active=True, started=int(time.time()), finished=None, export=None, image=img["model"], video=vid["model"], log=[])
    advanced = advance(d) if not made else False
    return {"keyframes_queued": len(made), "advanced": advanced, **status(d)}


def stop(d: str) -> dict:
    _set(d, active=False)
    return status(d)


def advance(d: str) -> bool:
    """Next overnight step once the queue is empty. True when new (free) work was queued."""
    from .golden import status as gs
    from .library import approve_keyframes, pending_keyframes
    from .render import ACTIVE, Store, enqueue
    o = (_read(os.path.join(d, "project.json"), {}) or {}).get("overnight") or {}
    if not o.get("active"):
        return False
    if any(j["state"] in ACTIVE for j in Store(d).jobs):
        return False
    if pending_keyframes(d):   # the best still of each shot (ones that passed the keyframe check first)
        approve_keyframes(d)
    g = gs(d)
    todo = [s["id"] for s in g["shots"] if s["keyframe"] and s["take"] == "none" and not s["locked"]]
    tried = set(o.get("video_tried") or [])
    todo = [t for t in todo if t not in tried]   # one attempt per shot overnight: a failure waits for you
    if todo:
        enqueue(d, todo, "comfyui", o["video"], {}, [], kind="video")
        _set(d, video_tried=sorted(tried | set(todo)))
        return True
    from .export import build
    p = _read(os.path.join(d, "project.json"), {})
    preset = {"2.39:1": "cinema", "9:16": "vertical", "1:1": "square"}.get(p.get("aspect_ratio"), "youtube")
    try:
        out = build(d, preset)["path"]
    except Exception as e:   # the renders are safe; only the final cut failed
        out = None
        _set(d, error=f"The export failed: {e}")
    _set(d, active=False, finished=int(time.time()), export=out)
    return False


def main(argv: list[str]) -> int:
    try:
        res = {"start": start, "stop": stop, "status": status}[argv[0]](argv[1])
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
