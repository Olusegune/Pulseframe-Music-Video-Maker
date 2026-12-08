"""Nano Banana 3's own picture tools, on a shot's approved keyframe, with your Google key.

  mask    change only what is inside a box. The rest of the picture is kept pixel for pixel, and the result waits until you use it.
  layers  split the picture into 3 to 6 full-size PNG layers (background first), saved in the project.
  svg     make a layered SVG (editable text, named layers) from your words, with a PNG preview. The SVG is only saved, never opened by the app.

Every run is a paid request. It is written to nb3.json before it is sent, so a run cut off half way is shown as possibly billed instead of being forgotten.
Request shapes: aistudio.google.com/docs/image-generation, read 2026-12-08.

  python -m pulseframe_analysis.nb3tools <status|run|use|undo> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
import time
import uuid

from . import render as R
from .handfix import _keyframe, norm_box
from .projectlock import locked, writes
from .safe import file_part

TOOLS = ("mask", "layers", "svg")
SIZE = "2K"
EACH_USD = R.NANO_BANANA_3_USD[SIZE]
MAX_LAYERS = 8
STUCK_S = 15 * 60
LAYERS_PROMPT = "Decompose this image into separate full-canvas registered layers: a clean filled-in background first, then each main subject and any lettering on its own transparent layer."


def _path(d: str) -> str:
    return os.path.join(d, "nb3.json")


def load(d: str) -> list[dict]:
    data = R._read(_path(d), []) or []
    return [x for x in data if isinstance(x, dict)] if isinstance(data, list) else []


@writes
def _put(d: str, run: dict) -> None:
    R._write(_path(d), [*[x for x in load(d) if x.get("id") != run["id"]], run])


def price(tool: str) -> str:
    return {"mask": f"about ${EACH_USD:.2f}", "layers": f"about ${EACH_USD * 3:.2f} to ${EACH_USD * 6:.2f} (3 to 6 pictures come back)",
            "svg": "Google does not publish a price for this; expect at least ${:.2f}".format(EACH_USD)}[tool]


def _png(im) -> bytes:
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def _image(data: bytes, **extra) -> dict:
    return {"type": "image", "mime_type": "image/png", "data": base64.b64encode(data).decode(), **extra}


def _sized(im):
    """Google takes a mask base between 512 px and 2K."""
    from PIL import Image
    scale = min(1.0, 2048 / max(im.size))
    scale = max(scale, 512 / min(im.size)) if min(im.size) * scale < 512 else scale
    return im if scale == 1.0 else im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)


def request(tool: str, picture, prompt: str, box=None) -> dict:
    """The body sent to Google. `picture` is a PIL image (not used for svg, which Google documents from words only)."""
    body: dict = {"model": R.NANO_BANANA_3, "response_format": {"type": "image", "image_size": SIZE}}
    if tool == "mask":
        from PIL import Image, ImageDraw
        base = _sized(picture.convert("RGB"))
        mask = Image.new("L", base.size, 0)
        x0, y0, x1, y1 = box
        ImageDraw.Draw(mask).rectangle([int(x0 * base.width), int(y0 * base.height), int(x1 * base.width) - 1, int(y1 * base.height) - 1], fill=255)
        body["input"] = [_image(_png(base), annotations=[{"type": "image_metadata", "reference_type": "base_image"}]),
                         _image(_png(mask), annotations=[{"type": "image_metadata", "reference_type": "mask"}]), {"type": "text", "text": prompt}]
        body["response_modalities"] = ["text", "image"]
        body["response_format"]["mime_type"] = "image/png"
    elif tool == "layers":
        body["input"] = [_image(_png(picture.convert("RGBA"))), {"type": "text", "text": LAYERS_PROMPT + (f" {prompt}" if prompt else "")}]
        body["generation_config"] = {"thinking_level": "high"}
        body["response_format"]["mime_type"] = "image/png"
    else:
        body["input"] = prompt
        body["response_modalities"] = ["text", "image"]
        body["generation_config"] = {"image_config": {"task": "svg_layering"}}
    return body


def paste_inside(original, edited, box):
    """The edit, only inside the box: whatever the model returned elsewhere is thrown away."""
    from PIL import Image
    out = original.convert("RGB").copy()
    px = (int(box[0] * out.width), int(box[1] * out.height), int(box[2] * out.width), int(box[3] * out.height))
    out.paste(edited.convert("RGB").resize(out.size, Image.LANCZOS).crop(px), px[:2])
    return out


def _picture(data: bytes):
    from PIL import Image
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
        return im
    except Exception:
        raise SystemExit("Google sent back something that isn't a picture. It may still have been billed: check your Google dashboard.")


def _keep(d: str, run: dict, original, blocks: list[tuple[str, bytes]], box) -> list[str]:
    folder = f"media/nb3/{file_part(run['shot'])}_{run['tool']}_{run['id']}"
    os.makedirs(os.path.join(d, *folder.split("/")), exist_ok=True)

    def save(name: str, data: bytes) -> str:
        with open(os.path.join(d, *folder.split("/"), name), "wb") as f:
            f.write(data)
        return f"{folder}/{name}"

    pictures = [b for mime, b in blocks if "svg" not in mime]
    if run["tool"] == "svg":
        svg = next((b for mime, b in blocks if "svg" in mime), None)
        if not svg or b"<script" in svg.lower():
            raise SystemExit("Google sent no usable SVG. It may still have been billed: check your Google dashboard.")
        files = [save("layered.svg", svg)]
        return files + ([save("preview.png", _png(_picture(pictures[0])))] if pictures else [])
    if not pictures:
        raise SystemExit("Google returned no picture (it may have been blocked by safety filters).")
    if run["tool"] == "mask":
        return [save("edited.png", _png(paste_inside(original, _picture(pictures[-1]), box)))]
    return [save(f"layer_{i}.png", _png(_picture(b))) for i, b in enumerate(pictures[:MAX_LAYERS])]


def run(d: str, shot: str, tool: str, prompt: str = "", box=None, provider=None) -> dict:
    from PIL import Image
    if tool not in TOOLS:
        raise SystemExit("Unknown tool.")
    prompt = " ".join(str(prompt or "").split())[:1000]
    if tool != "layers" and not prompt:
        raise SystemExit("Say what you want.")
    box = norm_box(box) if tool == "mask" else None
    now = int(time.time())
    if any(r.get("shot") == shot and r.get("tool") == tool and r.get("state") == "sending" and now - r.get("created", 0) < STUCK_S for r in load(d)):
        raise SystemExit("This is already being made. Wait for it to finish, so you are not charged twice.")
    original, source = None, None
    if tool != "svg":
        c = _keyframe(d, shot)
        source = c["rel"]
        with Image.open(os.path.join(d, source)) as im:
            original = im.copy()
    p = provider or R.Google()
    body = request(tool, original, prompt, box)
    from . import secretguard
    if secretguard.has_secret(prompt):
        raise SystemExit(secretguard.MESSAGE)
    rec = {"id": uuid.uuid4().hex[:10], "shot": shot, "tool": tool, "state": "sending", "created": now, "source": source, "files": [], "error": None}
    _put(d, rec)
    try:
        blocks = p.interact(body)
        rec["files"] = _keep(d, rec, original, blocks, box)
    except (Exception, SystemExit) as e:
        rec.update(state="failed", error=R.describe_error(e) if not isinstance(e, SystemExit) else str(e))
        _put(d, rec)
        raise SystemExit(rec["error"])
    rec["state"] = "ready"
    _put(d, rec)
    return rec


def _set_keyframe(d: str, shot: str, ref: str) -> None:
    path = os.path.join(d, "keyframes.json")
    plan = R._load_plan(d)[0]
    with locked(d):
        data = R._read(path, {}) or {}
        data.setdefault(plan, {})[shot] = ref
        R._write(path, data)


def use(d: str, run_id: str) -> dict:
    """The masked edit becomes the approved keyframe; the old one is kept."""
    r = next((x for x in load(d) if x.get("id") == run_id and x.get("tool") == "mask" and x.get("state") == "ready"), None)
    if not r:
        raise SystemExit("That edit isn't ready.")
    c = _keyframe(d, r["shot"])                          # refuses a locked shot
    r["previous"] = c["rel"]
    _set_keyframe(d, r["shot"], R.PROJECT_MEDIA + r["files"][0])
    r["used"] = True
    _put(d, r)
    return r


def undo(d: str, run_id: str) -> dict:
    r = next((x for x in load(d) if x.get("id") == run_id and x.get("used")), None)
    if not r:
        raise SystemExit("There is nothing to undo.")
    _keyframe(d, r["shot"])
    _set_keyframe(d, r["shot"], R.PROJECT_MEDIA + r["previous"])
    r["used"] = False
    _put(d, r)
    return r


def status(d: str, shot: str) -> dict:
    return {"runs": [r for r in load(d) if r.get("shot") == shot][-10:], "ready": bool(os.environ.get("GEMINI_API_KEY")), "prices": {t: price(t) for t in TOOLS}}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-nb3")
    ap.add_argument("action", choices=["status", "run", "use", "undo"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        if a.action == "status":
            res = status(a.project, str(x["shot"]))
        elif a.action == "run":
            res = run(a.project, str(x["shot"]), str(x["tool"]), x.get("prompt", ""), x.get("box"))
        else:
            res = {"use": use, "undo": undo}[a.action](a.project, str(x["id"]))
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
