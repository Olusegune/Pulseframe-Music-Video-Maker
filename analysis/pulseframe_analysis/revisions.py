"""What each library item looked like, kept for good (docs/ASSET_REVISIONS_PLAN.md).

An item's `files` stay as they are: they are what everything reads. Beside them, `revisions` records every set of pictures the item has had,
each picture copied once into assets/revisions under the SHA-256 of its content, and `current` names the one matching `files` now.
`record` works this out from the difference, so a change made anywhere (the library, Materials, an import, an older PULSEFRAME) is noticed.

  {"id": "r_02", "state": "approved", "at": 1796100000, "source": {"how": "imported"}, "depends_on": [],
   "files": [{"path": "assets/revisions/<sha256>.png", "sha256": "<sha256>", "from": "assets/refs/ada.png", "stat": [size, mtime_ns], "role": ""}]}

A project file can come from someone else: nothing in it becomes a path without safe.inside, and ids and hashes must match a fixed pattern.
"""
from __future__ import annotations

import hashlib
import os
import re
import shutil
import time

from .safe import inside

FOLDER = "assets/revisions"
REV_ID = re.compile(r"r_[0-9]{2,6}")
SHA = re.compile(r"[0-9a-f]{64}")


def _hash(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _stat(path: str) -> list[int]:
    st = os.stat(path)
    return [st.st_size, st.st_mtime_ns]


def _valid(rev) -> bool:
    return (isinstance(rev, dict) and isinstance(rev.get("id"), str) and bool(REV_ID.fullmatch(rev["id"])) and isinstance(rev.get("files"), list)
            and all(isinstance(f, dict) and isinstance(f.get("sha256"), str) and bool(SHA.fullmatch(f["sha256"])) for f in rev["files"]))


def current(item: dict) -> dict | None:
    return next((r for r in item.get("revisions") or [] if _valid(r) and r["id"] == item.get("current")), None)


def stored_path(sha: str, source: str) -> str:
    return f"{FOLDER}/{sha}{os.path.splitext(source)[1].lower()}"


def find(item: dict, rev_id) -> dict | None:
    return next((r for r in item.get("revisions") or [] if _valid(r) and r["id"] == rev_id), None)


class MissingPicture(SystemExit):
    """A pinned or recorded picture cannot be sent as it was. Never replaced by another one without being told."""


def files_of(d: str, item: dict, rev_id: str) -> list[str]:
    """Project-relative names holding exactly the pictures of one revision: the working file while it is untouched, else the stored copy."""
    from .library import media_kind
    gone = f"A picture {item.get('name')} was pinned to is missing or has been changed. Choose its picture again."
    rev = find(item, rev_id)
    if not rev:
        raise MissingPicture(gone)
    out = []
    for f in rev["files"]:
        source = f.get("from")
        if not isinstance(source, str) or media_kind(source) != "image":
            raise MissingPicture(gone)
        full = inside(d, source)
        if full and os.path.isfile(full) and _stat(full) == f.get("stat"):
            out.append(source)
            continue
        stored = stored_path(f["sha256"], source)
        full = inside(d, stored)
        if not (full and os.path.isfile(full) and _hash(full) == f["sha256"]):
            raise MissingPicture(gone)
        out.append(stored)
    return out


def _keep(d: str, full: str, sha: str, rel: str) -> str:
    """Copy the picture into the revisions folder unless an intact copy is there already."""
    path = stored_path(sha, rel)
    dest = inside(d, path)
    if not dest:
        raise OSError("the revisions folder leads outside the project")
    if not (os.path.isfile(dest) and _hash(dest) == sha):
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        tmp = f"{dest}.{os.getpid()}.tmp"
        shutil.copyfile(full, tmp)
        os.replace(tmp, dest)
    return path


def _pictures(d: str, item: dict) -> list[tuple[str, str]] | None:
    """[(project-relative name, full path)] of the item's pictures; None when one is missing or outside the project."""
    from .library import media_kind
    out = []
    for rel in item.get("files") or []:
        if not isinstance(rel, str) or media_kind(rel) != "image":
            continue
        full = inside(d, rel)
        if not full or not os.path.isfile(full):
            return None
        out.append((rel, full))
    return out


def _record_item(d: str, item: dict, source: dict | None) -> bool:
    revs = item.get("revisions")
    if revs is not None and not isinstance(revs, list):
        return False                                        # not something we wrote: leave it alone
    pictures = _pictures(d, item)
    if pictures is None:
        return False                                        # a missing file is a problem to report, not a new picture
    now = current(item)
    if not pictures:
        if not now:
            return False
        now["state"] = "archived"
        item.pop("current", None)
        return True
    if now and [(f.get("from"), f.get("stat")) for f in now["files"]] == [(rel, _stat(full)) for rel, full in pictures]:
        return False                                        # unchanged: no need to read the files again
    shas = [_hash(full) for _, full in pictures]
    match = now if now and [f["sha256"] for f in now["files"]] == shas else \
        next((r for r in reversed(revs or []) if _valid(r) and r.get("state") != "rejected" and [f["sha256"] for f in r["files"]] == shas), None)
    files = [{"path": _keep(d, full, sha, rel), "sha256": sha, "from": rel, "stat": _stat(full), "role": ""}
             for (rel, full), sha in zip(pictures, shas)]
    if match:                                               # the same pictures as before: that revision again, with today's names
        for old, new in zip(match["files"], files):
            old.update({**new, "role": old.get("role", "")})
    else:
        numbers = [int(r["id"][2:]) for r in revs or [] if _valid(r)]
        match = {"id": f"r_{max(numbers, default=0) + 1:02d}", "at": int(time.time()), "files": files,
                 "source": source or {"how": "found"}, "depends_on": []}
        item.setdefault("revisions", []).append(match)
    if now and now is not match:
        now["state"] = "archived"
    match["state"] = "approved"
    item["current"] = match["id"]
    return True


def record(d: str, lib: dict, sources: dict | None = None) -> bool:
    """Note any item whose pictures differ from its current revision. True when `lib` changed. A picture that cannot be read or copied
    is tried again next time; it never stops the project from opening."""
    changed = False
    for item in lib.get("items") or []:
        try:
            changed = _record_item(d, item, (sources or {}).get(item.get("id"))) or changed
        except OSError:
            continue
    return changed
