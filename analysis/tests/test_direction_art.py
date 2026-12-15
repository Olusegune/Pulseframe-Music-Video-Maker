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
    files = {f[:-5] for f in os.listdir(ROOT / "public" / "directions") if f.endswith(".webp")}
    assert set(listed()) <= ids
    assert set(listed()) == files
