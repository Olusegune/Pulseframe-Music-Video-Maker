"""Versions: named snapshots of the choices that make the film, so a cut can be tried, compared and put back.

A version holds the project's settings files (which take each shot uses, its take window and transition, prompts, keyframes, layers, colour and sound choices, and the shot plan). It
does not copy takes or pictures: those are never changed or removed by anything here, and a version only points at them. So a version is small, and restoring one can never lose media.

  save(d, name)            keep the current choices under a name
  list(d)                  the versions, newest first
  restore(d, id)           put a version's choices back (the choices as they were just before are kept first, as "Before restoring ...", so this is always undoable)
  diff(d, a, b)            what is different between two versions (or "current"), shot by shot
  compare_films(d, a, b, start, end)   a preview film of the same stretch of each version, side by side in the exports folder (the project is put back exactly as it was afterwards,
                                       even if the program is stopped halfway: the next look at the versions finishes the job)
  remove(d, id)            forget a version (only the snapshot; nothing else)

  python -m pulseframe_analysis.versions <list|save|restore|diff|compare|remove> <project> [--data JSON]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import uuid

from .projectlock import locked

FILES = ["shots.json", "keyframes.json", "endframes.json", "compose.json", "continuity.json", "overlays.json", "grade.json", "sound.json", "captions.json", "camera.json",
         "directed.json", "production.json"]
MAX_VERSIONS = 40
MAX_NAME = 80
ID = re.compile(r"[a-f0-9]{10}")
MARK = ".comparing.json"


class VersionError(SystemExit):
    pass


def _dir(d: str) -> str:
    return os.path.join(d, "versions")


def _path(d: str, vid: str) -> str:
    if not ID.fullmatch(str(vid)):
        raise VersionError("That is not a version.")
    return os.path.join(_dir(d), f"{vid}.json")


def _read_text(path: str) -> str | None:
    try:
        with open(path, encoding="utf-8", newline="") as f:
            return f.read()
    except OSError:
        return None


def _write_text(path: str, text: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    os.replace(tmp, path)


def _snapshot_files(d: str) -> dict[str, str]:
    out = {}
    for n in FILES:
        t = _read_text(os.path.join(d, n))
        if t is not None:
            out[n] = t
    return out


def _load(d: str, vid: str) -> dict:
    t = _read_text(_path(d, vid))
    try:
        v = json.loads(t) if t else None
    except ValueError:
        v = None
    if not isinstance(v, dict) or not isinstance(v.get("files"), dict) or v.get("id") != vid:
        raise VersionError("That version is missing or damaged.")
    return v


def _title(d: str) -> str:
    try:
        return str((json.loads(_read_text(os.path.join(d, "project.json")) or "{}")).get("title") or "")
    except ValueError:
        return ""


def _make(d: str, name: str, auto: bool) -> dict:
    vid = uuid.uuid4().hex[:10]
    # Windows' clock moves in steps of about 15 ms: two versions saved inside one step must still list newest first
    ns = max(time.time_ns(), max((x["ns"] for x in _entries(d)), default=0) + 1)
    v = {"id": vid, "name": (name or "Version").strip()[:MAX_NAME], "at": int(time.time()), "ns": ns, "auto": bool(auto), "files": _snapshot_files(d)}
    _write_text(_path(d, vid), json.dumps(v, ensure_ascii=False))
    _prune(d)
    return {k: v[k] for k in ("id", "name", "at", "auto")}


def _prune(d: str) -> None:
    items = _entries(d)
    extra = len(items) - MAX_VERSIONS
    for it in reversed(items):                      # oldest first; the ones the person named are kept as long as any automatic one remains
        if extra <= 0:
            break
        if it["auto"]:
            try:
                os.remove(_path(d, it["id"]))
                extra -= 1
            except OSError:
                pass


def _entries(d: str) -> list[dict]:
    out = []
    try:
        names = os.listdir(_dir(d))
    except OSError:
        return []
    for n in names:
        m = re.fullmatch(r"([a-f0-9]{10})\.json", n)
        if not m:
            continue
        try:
            v = json.loads(_read_text(os.path.join(_dir(d), n)) or "")
            out.append({"id": v["id"], "name": str(v.get("name", ""))[:MAX_NAME], "at": int(v.get("at", 0)), "ns": int(v.get("ns", 0)), "auto": bool(v.get("auto")), "files": len(v.get("files", {}))})
        except (ValueError, KeyError, TypeError):
            continue
    return sorted(out, key=lambda x: (x["at"], x["ns"]), reverse=True)


def _apply(d: str, files: dict[str, str]) -> None:
    """Make the settings files exactly these (a settings file that is not in the version is removed; it is in the version kept just before)."""
    for n in FILES:
        p = os.path.join(d, n)
        if n in files and isinstance(files[n], str):
            _write_text(p, files[n])
        elif os.path.exists(p):
            os.remove(p)


def recover(d: str) -> bool:
    """Finish a comparison that was stopped halfway: put the project back as it was. True if something had to be put back."""
    mark = os.path.join(_dir(d), MARK)
    with locked(d):
        t = _read_text(mark)
        if t is None:
            return False
        try:
            vid = json.loads(t)["restore"]
            _apply(d, _load(d, vid)["files"])
        finally:
            try:
                os.remove(mark)
            except OSError:
                pass
        return True


def list_versions(d: str) -> dict:
    recovered = recover(d)
    return {"versions": _entries(d), "recovered": recovered}


def save(d: str, name: str) -> dict:
    with locked(d):
        return _make(d, name or time.strftime("Cut %Y-%m-%d %H:%M"), auto=False)


def restore(d: str, vid: str) -> dict:
    with locked(d):
        recover(d)
        v = _load(d, vid)
        before = _make(d, f"Before restoring: {v['name']}", auto=True)
        _apply(d, v["files"])
        return {"restored": {k: v[k] for k in ("id", "name", "at")}, "kept_as": before}


def remove(d: str, vid: str) -> dict:
    with locked(d):
        _load(d, vid)
        os.remove(_path(d, vid))
    return {"removed": vid}


# ---------------------------------------------------------------- what is different

def _json(t: str | None):
    try:
        return json.loads(t) if t else None
    except ValueError:
        return None


def _state(d: str, ref: str) -> dict[str, str]:
    return _snapshot_files(d) if ref == "current" else _load(d, ref)["files"]


def _shots_of(plan) -> dict[str, tuple]:
    out = {}
    for sc in (plan or {}).get("scenes", []) if isinstance(plan, dict) else []:
        for sh in sc.get("shots", []):
            out[sh["id"]] = (round(float(sh["start"]), 2), round(float(sh["end"]), 2))
    return out


def diff(d: str, a: str, b: str) -> dict:
    A, B = _state(d, a), _state(d, b)
    rows: list[dict] = []
    add = lambda shot, what, x, y: rows.append({"shot": shot, "what": what, "a": x, "b": y}) if x != y else None
    st_a, st_b = _json(A.get("shots.json")) or {}, _json(B.get("shots.json")) or {}
    labels = {"approved": "Approved take", "fit": "Take window", "transition": "Transition", "transition_s": "Transition length", "locked": "Locked", "end_mode": "End frame"}
    for sid in sorted(set(st_a) | set(st_b)):
        x, y = st_a.get(sid) or {}, st_b.get(sid) or {}
        for k, label in labels.items():
            add(sid, label, json.dumps(x.get(k)) if x.get(k) is not None else "-", json.dumps(y.get(k)) if y.get(k) is not None else "-")
    cp_a, cp_b = _json(A.get("compose.json")) or {}, _json(B.get("compose.json")) or {}
    for sid in sorted(set(cp_a) | set(cp_b)):
        pa, pb = ((cp_a.get(sid) or {}).get("prompt") or {}), ((cp_b.get(sid) or {}).get("prompt") or {})
        add(sid, "Own prompt for the take", (pa.get("text") or "-")[:80] if pa.get("mode") == "mine" else "-", (pb.get("text") or "-")[:80] if pb.get("mode") == "mine" else "-")
    pa, pb = _shots_of(_json(A.get("directed.json") or A.get("production.json"))), _shots_of(_json(B.get("directed.json") or B.get("production.json")))
    for sid in sorted(set(pa) | set(pb)):
        add(sid, "Shot time", f"{pa[sid][0]}-{pa[sid][1]} s" if sid in pa else "-", f"{pb[sid][0]}-{pb[sid][1]} s" if sid in pb else "-")
    for n, label in (("overlays.json", "On-screen layers"), ("grade.json", "Colour choices"), ("sound.json", "Sound choices"), ("captions.json", "Captions"), ("keyframes.json", "Keyframes"), ("continuity.json", "Continuity")):
        if A.get(n) != B.get(n):
            rows.append({"shot": None, "what": label, "a": "changed" if n in A else "none", "b": "changed" if n in B else "none"})
    return {"a": a, "b": b, "changes": rows[:300], "count": len(rows), "same": not rows}


# ---------------------------------------------------------------- the same stretch of two cuts

def compare_films(d: str, a: str, b: str, start: float, end: float) -> dict:
    """Preview films of [start, end] seconds for version a and version b ("current" is allowed). The project's choices are put back exactly afterwards."""
    from . import export
    if not (isinstance(start, (int, float)) and isinstance(end, (int, float)) and 0 <= start < end <= 36000):
        raise VersionError("Give the stretch as a start and an end in seconds.")
    outs = {}
    with locked(d):
        recover(d)
        states = {"A": _state(d, a), "B": _state(d, b)}
        safety = _make(d, "Before comparing", auto=True)
        mark = os.path.join(_dir(d), MARK)
        _write_text(mark, json.dumps({"restore": safety["id"], "at": int(time.time())}))
        try:
            for label in ("A", "B"):
                _apply(d, states[label])
                r = export.build(d, "preview", (float(start), float(end)), None, True, f"compare {label}")
                outs[label] = r["path"]
        finally:
            _apply(d, _load(d, safety["id"])["files"])
            try:
                os.remove(mark)
            except OSError:
                pass
    try:
        os.remove(_path(d, safety["id"]))              # the safety copy was only for the stretch of time the choices were swapped
    except OSError:
        pass
    return {"a": outs.get("A"), "b": outs.get("B"), "start": start, "end": end}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-versions")
    ap.add_argument("action", choices=["list", "save", "restore", "diff", "compare", "remove"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        if not isinstance(x, dict):
            raise VersionError("Bad request.")
        s = lambda k: x.get(k) if isinstance(x.get(k), str) else ""
        if a.action == "list":
            res = list_versions(a.project)
        elif a.action == "save":
            res = save(a.project, s("name"))
        elif a.action == "restore":
            res = restore(a.project, s("id"))
        elif a.action == "remove":
            res = remove(a.project, s("id"))
        elif a.action == "diff":
            res = diff(a.project, s("a") or "current", s("b") or "current")
        else:
            res = compare_films(a.project, s("a") or "current", s("b") or "current", x.get("start", 0), x.get("end", 0))
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
