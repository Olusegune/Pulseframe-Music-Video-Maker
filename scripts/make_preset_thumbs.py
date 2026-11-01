"""Turn the preset pictures you made into the small files the app ships.

  python scripts/make_preset_thumbs.py "C:/Users/you/Desktop/Pulseframe-preset-images"          (reads <id>.png/.jpg/.webp, writes public/presets/<id>.webp)
  python scripts/make_preset_thumbs.py <folder> --out public/presets

Every picture is cropped to 16:9 from the centre, shrunk to 640 x 360 and saved as WebP under the size limit (80 KB by default), by lowering the quality until it fits.
`delivery_base.<ext>` (one picture) becomes the four delivery cards, each showing its own frame shape (16:9, 9:16, 1:1 and 2.39:1) on a dark 16:9 card.
A picture whose name is not a built-in preset id is skipped and said so, so a typo never silently ships nothing. Nothing is sent anywhere.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from PIL import Image

W, H = 640, 360
MAX_BYTES = 80 * 1024
EXTS = (".png", ".jpg", ".jpeg", ".webp")
DELIVERY = {"youtube_16_9": (16, 9), "vertical_9_16": (9, 16), "square_1_1": (1, 1), "cinema_widescreen": (239, 100)}
BG = (16, 19, 24)


def preset_ids(repo: str) -> set[str]:
    with open(os.path.join(repo, "analysis", "pulseframe_analysis", "presets_builtin.json"), encoding="utf-8") as f:
        return {p["id"] for p in json.load(f)["presets"]}


def crop_to(im: Image.Image, ratio: float) -> Image.Image:
    """Crop from the centre to a width/height ratio."""
    w, h = im.size
    if w / h > ratio:
        nw = round(h * ratio)
        return im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = round(w / ratio)
    return im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def save_small(im: Image.Image, path: str, max_bytes: int = MAX_BYTES) -> int:
    """Save as WebP, lowering the quality until the file fits. Returns the size in bytes."""
    im = im.convert("RGB")
    for q in (86, 80, 74, 68, 62, 56, 50, 44, 38, 32):
        im.save(path, "WEBP", quality=q, method=6)
        size = os.path.getsize(path)
        if size <= max_bytes:
            return size
    return os.path.getsize(path)


def card(im: Image.Image) -> Image.Image:
    return crop_to(im.convert("RGB"), W / H).resize((W, H), Image.LANCZOS)


def delivery_card(base: Image.Image, ratio: tuple[int, int]) -> Image.Image:
    """The base picture in one frame shape, centred on a dark 16:9 card with a thin light border, so each delivery card shows what its shape looks like."""
    r = ratio[0] / ratio[1]
    box_h = H - 40
    box_w = round(box_h * r)
    if box_w > W - 40:
        box_w, box_h = W - 40, round((W - 40) / r)
    framed = crop_to(base.convert("RGB"), r).resize((box_w, box_h), Image.LANCZOS)
    canvas = Image.new("RGB", (W, H), BG)
    x, y = (W - box_w) // 2, (H - box_h) // 2
    canvas.paste(Image.new("RGB", (box_w + 4, box_h + 4), (90, 98, 110)), (x - 2, y - 2))
    canvas.paste(framed, (x, y))
    return canvas


def run(src: str, out: str, repo: str) -> dict:
    ids = preset_ids(repo)
    os.makedirs(out, exist_ok=True)
    made, skipped, big = [], [], []
    for name in sorted(os.listdir(src)):
        stem, ext = os.path.splitext(name)
        if ext.lower() not in EXTS:
            continue
        try:
            im = Image.open(os.path.join(src, name))
            im.load()
        except Exception as e:                                        # noqa: BLE001
            skipped.append(f"{name}: not a readable picture ({type(e).__name__})")
            continue
        if stem == "delivery_base":
            for pid, ratio in DELIVERY.items():
                size = save_small(delivery_card(im, ratio), os.path.join(out, f"{pid}.webp"))
                made.append(pid)
                if size > MAX_BYTES:
                    big.append(pid)
            continue
        if stem not in ids:
            skipped.append(f"{name}: '{stem}' is not a preset id")
            continue
        size = save_small(card(im), os.path.join(out, f"{stem}.webp"))
        made.append(stem)
        if size > MAX_BYTES:
            big.append(stem)
    missing = sorted(ids - set(made))
    return {"made": made, "skipped": skipped, "too_big": big, "missing": missing}


def main(argv: list[str]) -> int:
    repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--out", default=os.path.join(repo, "public", "presets"))
    a = ap.parse_args(argv)
    if not os.path.isdir(a.folder):
        print("That folder does not exist.")
        return 2
    r = run(a.folder, a.out, repo)
    print(f"made {len(r['made'])} thumbnails in {a.out}")
    for s in r["skipped"]:
        print("skipped", s)
    for b in r["too_big"]:
        print("still over the size limit:", b)
    print(f"{len(r['missing'])} presets have no picture yet (they keep their colour tile)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
