"""Pictures the filmmaker gives the assistant.

A picture is checked by what is in it (not by its name), saved again from its pixels alone (so camera, place and other notes in the file are left behind), and kept under a new
random name in agent/pictures/ only while a suggestion that uses it is waiting. The AI model is shown a small copy and knows it by a number, never by a path.
"""
from __future__ import annotations

import base64
import io
import json
import os
import re
import time
import uuid
import warnings

EXT = (".png", ".jpg", ".jpeg", ".webp")
MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 60_000_000
MAX_SIDE = 4096                       # the longest side of the copy kept in the project
SEEN_SIDE = 1024                      # of the copy the model is shown
THUMB_SIDE = 96                       # of the little picture on the chip
FOLDER = "agent/pictures"
STAGED = re.compile(r"agent/pictures/[0-9a-f]{32}\.(png|jpg)")
OLD_S = 600


def is_picture(path) -> bool:
    return isinstance(path, str) and path.lower().endswith(EXT)


def _name(path: str) -> str:
    return re.sub(r"[\x00-\x1f\x7f]+", " ", re.split(r"[\\/]", path)[-1]).strip()[:80] or "picture"


def read_picture(path) -> dict:
    """One picture the filmmaker chose, as {name, image}: `image` is a fresh copy holding pixels and nothing else. Anything else is refused with a plain message."""
    from PIL import Image, ImageOps
    if not isinstance(path, str) or not path or "\x00" in path:
        raise SystemExit("That file could not be opened.")
    name = _name(path)
    real = os.path.realpath(path)
    if not (is_picture(path) and is_picture(real)):                      # a link must not stand in for another kind of file
        raise SystemExit(f"{name}: only PNG, JPG and WebP pictures can be added.")
    if not os.path.isfile(real):
        raise SystemExit(f"{name}: that file could not be found.")
    try:
        with open(real, "rb") as f:
            raw = f.read(MAX_BYTES + 1)
    except OSError:
        raise SystemExit(f"{name}: that file could not be opened.")
    if len(raw) > MAX_BYTES:
        raise SystemExit(f"{name} is too large: pictures can be up to {MAX_BYTES // (1024 * 1024)} MB.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as im:
                if im.width * im.height > MAX_PIXELS:
                    raise SystemExit(f"{name} has too many pixels (the limit is {MAX_PIXELS // 1_000_000} million).")
                im.load()
                seen = ImageOps.exif_transpose(im)                       # the way a screen shows it
                mode = "RGBA" if "A" in seen.getbands() or "transparency" in seen.info else "RGB"
                seen = seen.convert(mode)
        seen.thumbnail((MAX_SIDE, MAX_SIDE))
        clean = Image.new(mode, seen.size)
        clean.paste(seen)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise SystemExit(f"{name} does not open as a PNG, JPG or WebP picture.")
    return {"name": name, "image": clean}


def data_url(image, side: int) -> str:
    """A small JPEG of a picture, as text the model or the screen can take."""
    from PIL import Image
    small = image.copy()
    small.thumbnail((side, side))
    if small.mode == "RGBA":
        back = Image.new("RGB", small.size, (255, 255, 255))
        back.paste(small, mask=small.getchannel("A"))
        small = back
    out = io.BytesIO()
    small.save(out, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode("ascii")


def stage(d: str, image) -> str:
    """Keep a checked picture in the project until the filmmaker answers. Returns its name inside the project."""
    ext = "png" if image.mode == "RGBA" else "jpg"
    rel = f"{FOLDER}/{uuid.uuid4().hex}.{ext}"
    os.makedirs(os.path.join(d, FOLDER), exist_ok=True)
    image.save(os.path.join(d, rel), **({"quality": 95} if ext == "jpg" else {}))
    return rel


def staged(d: str, rel) -> str:
    """The full path of a waiting picture, only if the name is one `stage` makes and it is still there."""
    from .safe import inside
    full = inside(d, rel) if isinstance(rel, str) and STAGED.fullmatch(rel) else None
    if not full or not os.path.isfile(full):
        raise SystemExit("That picture is no longer here. Add it to the chat again.")
    return full


def _waiting(d: str) -> set[str]:
    """The pictures that a suggestion still waits on."""
    try:
        with open(os.path.join(d, "agent", "proposals.json"), encoding="utf-8") as f:
            rows = json.load(f)
    except (OSError, ValueError):
        return set()
    return {p["args"]["file"] for p in (rows if isinstance(rows, list) else [])
            if isinstance(p, dict) and p.get("status") == "pending" and isinstance(p.get("args"), dict) and isinstance(p["args"].get("file"), str)}


def sweep(d: str, only: list[str] | None = None) -> None:
    """Remove pictures nothing waits on: those named in `only` (the ones this message brought), or, without it, every one old enough not to belong to a message still being answered."""
    keep = _waiting(d)
    folder = os.path.join(d, FOLDER)
    names = only if only is not None else [f"{FOLDER}/{f}" for f in (os.listdir(folder) if os.path.isdir(folder) else [])]
    for rel in names:
        if rel in keep or not STAGED.fullmatch(rel):
            continue
        full = os.path.join(d, rel)
        try:
            if only is not None or time.time() - os.path.getmtime(full) > OLD_S:
                os.remove(full)
        except OSError:
            pass
