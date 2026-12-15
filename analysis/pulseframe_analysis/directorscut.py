"""Create Director's Cut: a reviewed edit of the film made from the footage it already has, kept as its own version beside the original.

It puts together what the app already does, so there is one safe way to do it:
  1. keeps the film as it is now, as the version "Before Director's Cut" (the way back);
  2. makes the edit pass in the chosen style (cuts on the beat, transitions from the song's energy, which part of each take shows, colour matching) and applies it as one undo step;
  3. keeps the result as the version "Director's Cut (style)";
  4. files what the Director's Review found, and has a fix for, as suggestions. Nothing from the review is applied.

What it never does: change the song or the length of the film, touch a take or a picture, touch a locked shot, generate or buy anything. A film brought in as one finished video keeps its cuts
(its picture and its sound are one recording); it gets transitions and colour, and the review's notes. After the edit the film is checked again; if the song or the length changed, the original is put back.

  plan <project> --data {style}          what the edit would do (nothing changes)
  make <project> --data {style, only}    make it
  put_back <project>                     the original back (the Director's Cut stays as a version to return to)
  status <project>

  python -m pulseframe_analysis.directorscut <plan|make|put_back|status> <project> [--data JSON]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

from .projectlock import locked

FILE = "directorscut.json"


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path, data):
    from .projectlock import replace_keeping_damaged
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _shape(d: str) -> dict:
    """What must not change: the song, the number of shots and the length of the film."""
    doc = _read(os.path.join(d, "directed.json")) or _read(os.path.join(d, "production.json")) or {}
    shots = [sh for sc in doc.get("scenes", []) for sh in sc.get("shots", [])]
    proj = _read(os.path.join(d, "project.json"), {}) or {}
    song = os.path.join(d, proj.get("song", "song.wav"))
    return {"shots": len(shots), "end": round(max((float(s["end"]) for s in shots), default=0.0), 3),
            "song": proj.get("song"), "song_bytes": os.path.getsize(song) if os.path.isfile(song) else 0}


def _review(d: str) -> list[dict]:
    from . import directors_review
    try:
        return [{k: f.get(k) for k in ("id", "kind", "level", "title", "detail", "shots")} | {"fix": bool(f.get("proposal"))} for f in directors_review.review(d)["findings"]]
    except SystemExit:
        return []


def plan(d: str, style: str = "sleek") -> dict:
    from . import editpass
    p = editpass.make(d, style)
    imported = os.path.isfile(os.path.join(d, "import.json"))
    notes = []
    if imported:
        notes.append("This film was brought in as one finished video. Its cuts stay where they are, because its picture and its sound are one recording. It gets transitions where the song changes and colour matching.")
    findings = _review(d)
    return {"style": style, "pass": p, "findings": findings, "imported": imported, "notes": notes, "before": _shape(d), "state": _read(os.path.join(d, FILE))}


def make(d: str, style: str = "sleek", only: list[str] | None = None) -> dict:
    from . import directors_review, editpass, versions
    shape = _shape(d)
    if not shape["shots"]:
        raise SystemExit("This project has no shots yet.")
    with locked(d):
        p = editpass.make(d, style)
        chosen = [i["id"] for i in p["items"] if only is None or i["id"] in only]
        before = versions.save(d, "Before Director's Cut")
        try:
            applied = editpass.apply(d, p["id"], chosen) if chosen else {"id": None, "applied": 0, "skipped": []}
            after_shape = _shape(d)
            if after_shape["song"] != shape["song"] or after_shape["song_bytes"] != shape["song_bytes"] or abs(after_shape["end"] - shape["end"]) > 0.02 or after_shape["shots"] != shape["shots"]:
                raise SystemExit("The edit would have changed the song or the length of the film, so it was not kept. Your film is as it was.")
        except BaseException:
            versions.restore(d, before["id"])
            raise
        after = versions.save(d, f"Director's Cut ({editpass.STYLES[style]['label']})")
        try:
            filed = directors_review.propose(d, None, "director's cut")
        except SystemExit:
            filed = {"proposed": [], "skipped": []}
        rec = {"schema": 1, "style": style, "before": before["id"], "after": after["id"], "pass": applied.get("id"), "applied": applied.get("applied", 0),
               "skipped": applied.get("skipped", []), "made": int(time.time()), "suggestions": len(filed.get("proposed", [])), "putback": None}
        _write(os.path.join(d, FILE), rec)
    return rec | {"numbers": p["numbers"]}


def put_back(d: str) -> dict:
    from . import versions
    rec = _read(os.path.join(d, FILE))
    if not rec:
        raise SystemExit("There is no Director's Cut to take back.")
    with locked(d):
        r = versions.restore(d, rec["before"])
        rec["putback"] = int(time.time())
        _write(os.path.join(d, FILE), rec)
    return {"restored": r["restored"], "director_cut_version": rec["after"]}


def status(d: str) -> dict:
    return {"state": _read(os.path.join(d, FILE))}


def run(d: str, action: str, x: dict) -> dict:
    style = str(x.get("style", "sleek"))
    only = x.get("only")
    only = [str(i) for i in only][:400] if isinstance(only, list) else None
    if action == "plan":
        return plan(d, style)
    if action == "make":
        return make(d, style, only)
    if action == "put_back":
        return put_back(d)
    if action == "status":
        return status(d)
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-directorscut")
    ap.add_argument("action", choices=["plan", "make", "put_back", "status"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        print(json.dumps({"event": "result", "data": run(a.project, a.action, x if isinstance(x, dict) else {})}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
