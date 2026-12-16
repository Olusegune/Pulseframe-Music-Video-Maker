"""The Direction Library's pictures must match the library: every picture belongs to a real built-in direction, and a direction without one is drawn from its palette."""
import os
import re
from pathlib import Path

from pulseframe_analysis import directions_library as L

ROOT = Path(__file__).resolve().parents[2]
ART = (ROOT / "src" / "directionArt.ts").read_text(encoding="utf-8")


def listed() -> list[str]:
    body = re.search(r"export const DIRECTION_ART[^=]*=\s*(\[.*?\]);", ART, re.S).group(1)
    return re.findall(r'"([a-z0-9-]+)"', body)


def test_every_direction_picture_belongs_to_a_real_built_in_direction_and_has_its_file():
    ids = {d["id"] for d in L.LIBRARY}
    files = {f[:-5] for f in os.listdir(ROOT / "public" / "direction-library" / "presets") if f.endswith(".webp")}
    assert set(listed()) <= ids
    assert set(listed()) == files


def test_every_built_in_direction_has_a_picture_except_the_one_held_back_for_review():
    ids = {d["id"] for d in L.LIBRARY}
    held = set(re.findall(r'"([a-z0-9-]+)"', re.search(r"export const HELD_BACK[^=]*=\s*(\[.*?\]);", ART, re.S).group(1)))
    assert held == {"aboriginal-country"} and held <= ids
    assert set(listed()) == ids - held                      # the pack covers all 31; a direction added later without art shows up here
    assert not (ROOT / "public" / "direction-library" / "presets" / "aboriginal-country.webp").exists()
