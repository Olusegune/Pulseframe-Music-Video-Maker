"""Pose pictures: a picture of the body position one shot should show (a guard, a lunge, a landing, a dance pose).

It is checked by what is in it (PNG, JPEG or WebP, a real picture, not too large), saved again from its pixels alone so camera and place notes are left behind, kept in the project
under a name made from its content, and sent with that one shot only as a reference that says: use only the pose, not the face, clothes or drawing style.
Nothing is rendered or charged here; a render of that shot still shows its price first. Removing the picture takes the reference away again and leaves the shot as it was.

  python -m pulseframe_analysis.library pose_attach <project> --data '{"shot": "S01-02", "file": "C:/pose.png"}'
  python -m pulseframe_analysis.library pose_remove <project> --data '{"shot": "S01-02"}'
  python -m pulseframe_analysis.library pose_status <project> --data '{"shot": "S01-02"}'
"""
from __future__ import annotations

import hashlib
import os

ROLE = "pose"


def _item_id(shot: str) -> str:
    return f"pose-{shot}"


def _check_shot(d: str, shot) -> str:
    from . import library
    from .safe import ID
    if not isinstance(shot, str) or not ID.match(shot):
        raise SystemExit("Choose one of the shots.")
    try:
        found = any(s.get("id") == shot for sc in library._plan(d)[1]["scenes"] for s in sc["shots"])    # noqa: SLF001
    except (OSError, KeyError, ValueError, TypeError):
        found = False
    if not found:
        raise SystemExit("Choose one of the shots.")
    return shot


def _own(lib: dict, shot: str) -> dict | None:
    return next((i for i in lib.get("items", []) if i.get("id") == _item_id(shot)), None)


def status(d: str, shot) -> dict:
    from . import library
    shot = _check_shot(d, shot)
    item = _own(library.load(d)[1], shot)
    return {"shot": shot, "attached": bool(item and item.get("files")), "file": (item or {}).get("files", [None])[0] if item else None, "role": library.ROLES[ROLE].split(":")[0]}


def attach(d: str, shot, path) -> dict:
    """Keep a pose picture for one shot (replacing an earlier one for that shot)."""
    from . import agentpictures, library
    d = os.path.abspath(d)
    shot = _check_shot(d, shot)
    pic = agentpictures.read_picture(path)
    folder = os.path.join(d, "assets", "refs")
    os.makedirs(folder, exist_ok=True)
    buf = pic["image"].tobytes()
    rel = f"assets/refs/pose-{hashlib.sha256(buf + str(pic['image'].size).encode()).hexdigest()[:12]}.png"
    full = os.path.join(d, rel)
    if not os.path.exists(full):
        tmp = full + f".{os.getpid()}.tmp"
        pic["image"].save(tmp, format="PNG")
        os.replace(tmp, full)
    iid = _item_id(shot)
    library.upsert(d, {"id": iid, "kind": "style", "name": f"Pose for {shot}", "files": [rel]})
    library.assign(d, "project", None, iid, False)                  # only this shot
    library.assign(d, "shot", shot, iid, True)
    own = _own(library.load(d)[1], shot) or {}
    library.set_role(d, iid, (own.get("files") or [rel])[0], ROLE)
    return {"shot": shot, "attached": True, "file": rel, "name": pic["name"]}


def remove(d: str, shot) -> dict:
    from . import library
    d = os.path.abspath(d)
    shot = _check_shot(d, shot)
    if _own(library.load(d)[1], shot):
        library.delete(d, _item_id(shot))
    return {"shot": shot, "attached": False, "removed": True}
