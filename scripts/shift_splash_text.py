"""Move the wordmark and tagline of the splash picture down, leaving the girl and the film strip where they are.

  python scripts/shift_splash_text.py [pixels]        (default 90; reads and rewrites public/onboarding/splash_pulseframe.webp; run it once on the original picture)

The text block is lifted out with a soft-edged shape (it stops short of the hair and the film strip), the background it leaves behind is rebuilt by blending each column between the rows above and below
the block (the background there is a smooth dark gradient), and the block is put back lower. Nothing else in the picture changes.
"""
from __future__ import annotations

import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PATH = os.path.join(ROOT, "public", "onboarding", "splash_pulseframe.webp")
# the block in the picture's own pixels (1672 x 941): the wordmark rows reach further right than the tagline rows, which stay clear of the hair and the film strip
POLY = [(60, 180), (775, 180), (775, 240), (815, 240), (815, 336), (760, 336), (760, 482), (60, 482)]
TOP, BOTTOM = 168, 494          # rows above and below the block used to rebuild the background


def main(dy: int) -> None:
    img = Image.open(PATH).convert("RGB")
    a = np.asarray(img).astype(np.float32)
    H, W = a.shape[:2]
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).polygon(POLY, fill=255)
    soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(5))).astype(np.float32)[..., None] / 255.0
    # the background without the text: each column goes smoothly from the rows above the block to the rows below it
    top = a[TOP - 4:TOP + 1].mean(axis=0)
    bot = a[BOTTOM:BOTTOM + 5].mean(axis=0)
    t = ((np.arange(H, dtype=np.float32) - TOP) / (BOTTOM - TOP)).clip(0, 1)[:, None, None]
    clean = top[None] * (1 - t) + bot[None] * t
    base = a * (1 - soft) + clean * soft
    # the block, put back dy rows lower
    block = np.zeros_like(a)
    alpha = np.zeros_like(soft)
    block[dy:] = a[:H - dy]
    alpha[dy:] = soft[:H - dy]
    out = base * (1 - alpha) + block * alpha
    Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(PATH, "WEBP", quality=90, method=6)
    print(f"moved the text down {dy} px; {os.path.getsize(PATH) // 1024} KB")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 90)
