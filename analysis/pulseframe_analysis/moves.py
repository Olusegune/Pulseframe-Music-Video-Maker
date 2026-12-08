"""The Move Library: look moves up, search them by tradition, tempo and energy, and keep the filmmaker's own additions and corrections.

The built-in moves live in `moves_data.py`. A project may add moves or correct built-in ones in `moves_custom.json` (same id = the project's version wins); nothing built in is ever changed.
Moves marked `restricted` (ceremonial or sacred) are listed for reference and are never chosen by the planner on its own.

  python -m pulseframe_analysis.moves traditions
  python -m pulseframe_analysis.moves search <project> [--query q] [--tradition id] [--bpm n] [--energy n] [--restricted]
  python -m pulseframe_analysis.moves add <project> --json '{...}'      python -m pulseframe_analysis.moves remove <project> <id>
  python -m pulseframe_analysis.moves plan <project> [--traditions a,b] [--seed n] [--signature id] [--pose-to-pose]     (the beat-aware planner, dance_plan.py)
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

from .moves_data import MOVES, TRADITIONS
from .projectlock import writes
from .projectlock import replace_keeping_damaged

CUSTOM = "moves_custom.json"
REFS = "moves_refs.json"
REF_DIR = "moves_refs"
REF_EXT = (".mp4", ".mov", ".m4v", ".webm", ".gif", ".png", ".jpg", ".jpeg")
MAX_REF_BYTES = 500_000_000
MAX_REFS_PER_MOVE = 8
MAX_CUSTOM = 400
TEXT = {"name": 80, "start_pose": 300, "motion": 600, "end_pose": 300, "note": 300, "counts": 8}


def traditions() -> list[dict]:
    count = {}
    for m in MOVES:
        count[m["tradition"]] = count.get(m["tradition"], 0) + 1
    return [{"id": i, "name": n, "region": r, "bpm": list(b), "feel": f, "note": note, "moves": count.get(i, 0)} for i, n, r, b, f, note in TRADITIONS]


def _custom(d: str | None) -> list[dict]:
    if not d:
        return []
    try:
        with open(os.path.join(d, CUSTOM), encoding="utf-8") as f:
            data = json.load(f)
        return [m for m in data if isinstance(m, dict) and m.get("id")] if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def all_moves(d: str | None = None) -> list[dict]:
    """The built-in moves with the project's additions and corrections applied."""
    mine = {m["id"]: {**m, "custom": True} for m in _custom(d)}
    out = [mine.pop(m["id"], m) if m["id"] in mine else m for m in MOVES]
    return out + list(mine.values())


def get(d: str | None, move_id: str) -> dict | None:
    return next((m for m in all_moves(d) if m["id"] == move_id), None)


def _fits_tempo(m: dict, bpm: float) -> bool:
    lo, hi = m["bpm"]
    return lo - 6 <= bpm <= hi + 6 or lo - 6 <= bpm * 2 <= hi + 6 or lo - 6 <= bpm / 2 <= hi + 6      # half and double time dance on the same beat


def search(d: str | None, query: str = "", tradition: str = "", bpm: float = 0, energy: float = 0, restricted: bool = False) -> list[dict]:
    q = query.lower().split()
    out = []
    for m in all_moves(d):
        if m.get("restricted") and not restricted:
            continue
        if tradition and m["tradition"] != tradition:
            continue
        if bpm and not _fits_tempo(m, bpm):
            continue
        if energy and abs(m["energy"] - energy) > 2:
            continue
        hay = " ".join([m["name"], m["tradition"], m.get("note", ""), m["motion"], " ".join(m.get("tags", []))]).lower()
        if all(w in hay for w in q):
            out.append(m)
    return out


def refs(d: str | None) -> dict[str, list[dict]]:
    """Reference clips the filmmaker attached to moves: {move id: [{file, note, added}]}. Files live in the project, so they travel with it."""
    if not d:
        return {}
    try:
        with open(os.path.join(d, REFS), encoding="utf-8") as f:
            data = json.load(f)
        return {k: [r for r in v if isinstance(r, dict) and r.get("file")] for k, v in data.items() if isinstance(v, list)} if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def add_ref(d: str, move_id: str, source: str, note: str = "") -> dict:
    """Copy a clip or picture of the move (a video of a teacher, a photo of the pose) into the project and attach it to the move. Never moves or changes the original."""
    import shutil
    if not get(d, move_id):
        raise SystemExit("That move is not in the library.")
    ext = os.path.splitext(source)[1].lower()
    if ext not in REF_EXT:
        raise SystemExit("Attach a video (mp4, mov, webm), a gif or a picture.")
    if not os.path.isfile(source):
        raise SystemExit("That file can't be found.")
    if os.path.getsize(source) > MAX_REF_BYTES:
        raise SystemExit("That file is larger than 500 MB. Trim it first.")
    cur = refs(d)
    mine = cur.get(move_id, [])
    if len(mine) >= MAX_REFS_PER_MOVE:
        raise SystemExit(f"A move can hold {MAX_REFS_PER_MOVE} reference files.")
    os.makedirs(os.path.join(d, REF_DIR), exist_ok=True)
    slug = re.sub(r"[^a-z0-9-]+", "-", move_id.lower()).strip("-")[:60] or "move"
    n = 1
    while os.path.exists(os.path.join(d, REF_DIR, f"{slug}-{n}{ext}")):
        n += 1
    rel = f"{REF_DIR}/{slug}-{n}{ext}"
    shutil.copyfile(source, os.path.join(d, rel))
    mine.append({"file": rel, "note": str(note or "").strip()[:200], "added": int(time.time())})
    cur[move_id] = mine
    _write_refs(d, cur)
    return {"move": move_id, "refs": mine}


def remove_ref(d: str, move_id: str, file: str) -> dict:
    cur = refs(d)
    mine = cur.get(move_id, [])
    keep = [r for r in mine if r["file"] != file]
    if len(keep) != len(mine):
        target = os.path.normpath(os.path.join(d, file))
        if os.path.dirname(target) == os.path.normpath(os.path.join(d, REF_DIR)) and os.path.isfile(target):      # only ever a file this feature put there
            os.remove(target)
    cur[move_id] = keep
    _write_refs(d, cur)
    return {"move": move_id, "refs": keep}


def _write_refs(d: str, data: dict) -> None:
    tmp = os.path.join(d, f"{REFS}.{os.getpid()}.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    replace_keeping_damaged(tmp, os.path.join(d, REFS))


def validate(data: dict) -> dict:
    """A move the filmmaker typed, checked and cut to size. Raises SystemExit with a plain sentence when something essential is missing."""
    name = str(data.get("name") or "").strip()
    motion = str(data.get("motion") or "").strip()
    if not name or not motion:
        raise SystemExit("A move needs a name and a description of what the body does.")
    slug = re.sub(r"[^a-z0-9]+", "-", str(data.get("id") or name).lower()).strip("-")[:60] or "move"
    trad = str(data.get("tradition") or "custom").strip()[:40] or "custom"
    try:
        lo, hi = (float(x) for x in (data.get("bpm") or [60, 160])[:2])
    except (TypeError, ValueError):
        lo, hi = 60.0, 160.0
    try:
        energy = max(1, min(10, int(data.get("energy") or 5)))
    except (TypeError, ValueError):
        energy = 5
    mode = data.get("mode") if data.get("mode") in ("solo", "group", "both") else "both"
    return {"id": slug, "name": name[:TEXT["name"]], "tradition": trad, "bpm": [min(lo, hi), max(lo, hi)], "energy": energy,
            "counts": str(data.get("counts") or "8")[:TEXT["counts"]], "start_pose": str(data.get("start_pose") or "")[:TEXT["start_pose"]],
            "motion": motion[:TEXT["motion"]], "end_pose": str(data.get("end_pose") or "")[:TEXT["end_pose"]], "note": str(data.get("note") or "")[:TEXT["note"]],
            "tags": [t for t in str(" ".join(data.get("tags") or []) if isinstance(data.get("tags"), list) else data.get("tags") or "").lower().split()][:8],
            "confidence": "yours", "restricted": bool(data.get("restricted")), "mode": mode, "added": int(time.time())}


def _write(d: str, moves: list[dict]) -> None:
    tmp = os.path.join(d, f"{CUSTOM}.{os.getpid()}.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(moves, f, ensure_ascii=False, indent=1)
    replace_keeping_damaged(tmp, os.path.join(d, CUSTOM))


@writes
def add(d: str, data: dict) -> dict:
    m = validate(data)
    mine = [x for x in _custom(d) if x["id"] != m["id"]]
    if len(mine) >= MAX_CUSTOM:
        raise SystemExit(f"A project can hold {MAX_CUSTOM} of its own moves.")
    _write(d, mine + [m])
    return m


@writes
def remove(d: str, move_id: str) -> dict:
    mine = _custom(d)
    _write(d, [m for m in mine if m["id"] != move_id])
    return {"removed": any(m["id"] == move_id for m in mine)}


def _unfit(d: str) -> dict:
    """Shots whose designed dance the story does not call for, for the banner in Dance Studio: {shot: why}. Never raises."""
    try:
        from . import dance_plan
        return dance_plan.unfit(d)
    except Exception:                                  # noqa: BLE001
        return {}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-moves")
    ap.add_argument("action", choices=["traditions", "search", "add", "remove", "plan", "sheet", "add_ref", "remove_ref", "clear_unfit"])
    ap.add_argument("project", nargs="?")
    ap.add_argument("arg", nargs="?")
    ap.add_argument("--query", default="")
    ap.add_argument("--tradition", default="")
    ap.add_argument("--bpm", type=float, default=0)
    ap.add_argument("--energy", type=float, default=0)
    ap.add_argument("--restricted", action="store_true")
    ap.add_argument("--json", default="")
    ap.add_argument("--file", default="")
    ap.add_argument("--scope", default="story")
    ap.add_argument("--note", default="")
    ap.add_argument("--traditions", default="")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--signature", default="")
    ap.add_argument("--pose-to-pose", action="store_true")
    a = ap.parse_args(argv)
    try:
        if a.action == "traditions":
            res = {"traditions": traditions(), "total": len(MOVES)}
        elif a.action == "search":
            res = {"moves": search(a.project, a.query, a.tradition, a.bpm, a.energy, a.restricted), "traditions": traditions(), "refs": refs(a.project), "unfit": _unfit(a.project)}
        elif a.action == "plan":
            from . import dance_plan
            res = dance_plan.plan(a.project, [t for t in a.traditions.split(",") if t], a.seed, a.pose_to_pose, a.signature or None, a.scope if a.scope in ("story", "all") else "story")
        elif a.action == "clear_unfit":
            from . import dance_plan
            res = dance_plan.clear_unfit(a.project)
        elif a.action == "sheet":
            from . import dance_sheet
            res = dance_sheet.write(a.project)
        elif a.action == "add_ref":
            res = add_ref(a.project, a.arg or "", a.file, a.note)
        elif a.action == "remove_ref":
            res = remove_ref(a.project, a.arg or "", a.file)
        elif a.action == "add":
            res = add(a.project, json.loads(a.json or "{}"))
        else:
            res = remove(a.project, a.arg or "")
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
