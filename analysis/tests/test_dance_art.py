"""The Dance Studio's pictures must match the Move Library: every picture belongs to a real move, and a move that has none is listed as having none.
A move added to or removed from the library without its picture (or the other way round) fails here, so the screen never shows a stale or missing one."""
import os
import re
from pathlib import Path

from pulseframe_analysis import moves

ROOT = Path(__file__).resolve().parents[2]
ART = (ROOT / "src" / "danceArt.ts").read_text(encoding="utf-8")


def listed(name: str) -> list[str]:
    body = re.search(rf"export const {name}[^=]*=\s*([\[{{].*?[\]}}]);", ART, re.S).group(1)
    return re.findall(r'"([a-z0-9-]+)"\s*:' if body.startswith("{") else r'"([a-z0-9-]+)"', body)


def files(folder: str, ext: str) -> set[str]:
    return {f[: -len(ext)] for f in os.listdir(ROOT / "public" / "dance-studio" / folder) if f.endswith(ext)}


def test_every_tradition_has_a_picture_and_none_is_left_over():
    ids = {t["id"] for t in moves.traditions()}
    assert set(listed("DANCE_ART")) == ids == files("traditions", ".webp")


def test_every_move_picture_belongs_to_a_real_selectable_move():
    selectable = {m["id"] for m in moves.MOVES if not m.get("restricted")}
    art = set(listed("MOVE_ART"))
    assert art == files("moves", ".webp")
    assert art <= selectable, f"pictures for moves the library does not have: {sorted(art - selectable)}"
    assert not (selectable - art), f"moves with no picture: {sorted(selectable - art)}"


def test_ceremonial_moves_have_no_picture_and_no_motion_study():
    restricted = {m["id"] for m in moves.MOVES if m.get("restricted")}
    assert restricted and not restricted & set(listed("MOVE_ART")) and not restricted & set(listed("PREVIEWS"))


def test_every_motion_study_belongs_to_a_move_with_a_picture():
    previews = set(listed("PREVIEWS"))
    assert previews == files("previews", ".gif")
    assert previews <= set(listed("MOVE_ART"))
