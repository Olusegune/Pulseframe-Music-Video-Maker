"""Rehearsal: hear the performance before paying for video. Free, on this computer, nothing sent.

A rehearsal lays the song, the approved keyframes (or a note where there is none), the Performance Director's beats and the lyric lines on one clock, so the screen can play them as a
lightweight animatic: a still for each shot for as long as the shot lasts, the acting direction under it, the words as they are sung. It shows TIMING and ACTING INTENT. It cannot show motion,
lip-sync or how a video model will act; only a real take can, and the screen says so.

  plan     the cards, the lyric lines, the beat markers and what is missing, for the whole song or a part of it
  drafts   the cheapest ways to make a real acting draft of some shots, with what each would cost (nothing is queued: rendering goes through the normal price and budget confirmation)

  python -m pulseframe_analysis.performance_director rehearsal|drafts <project> --data '{...}'
"""
from __future__ import annotations

import math
import os

from .acting import _num, _read, _txt

MAX_CARDS, MAX_LINES = 2000, 2000

PROJECT_MEDIA = "project:"


def _plan(d: str) -> tuple[str, dict]:
    for name in ("directed", "production"):
        p = _read(os.path.join(d, f"{name}.json"))
        if isinstance(p, dict) and p.get("scenes"):
            return name, p
    raise SystemExit("This project has no shot plan yet.")


def _inside(d: str, rel: str) -> str | None:
    """A file of the project, only if it really is inside the project: a path from a file that came from elsewhere is never followed out of it."""
    root = os.path.realpath(d)
    path = os.path.realpath(os.path.join(d, rel))
    return path if path.startswith(root + os.sep) and os.path.isfile(path) else None


def _image(d: str, plan_name: str, shot_id: str) -> str | None:
    kf = _read(os.path.join(d, "keyframes.json"), {}) or {}
    ref = (kf.get(plan_name) or {}).get(shot_id)
    return _inside(d, ref[len(PROJECT_MEDIA):]) if isinstance(ref, str) and ref.startswith(PROJECT_MEDIA) else None


def _song(d: str) -> str | None:
    name = (_read(os.path.join(d, "project.json"), {}) or {}).get("song")
    return _inside(d, name) if isinstance(name, str) and name else None


def plan(d: str, start: float = 0.0, end: float | None = None) -> dict:
    from . import performance_craft as craft, performance_director as pd, shot_direction
    name, p = _plan(d)
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    total = _num(sm.get("duration"), 0.0, 0.0, 36000.0) or max((_num(sh.get("end"), 0.0, 0.0, 36000.0) for sc in p["scenes"] for sh in sc.get("shots", []) if isinstance(sh, dict)), default=0.0)
    a = _num(start, 0.0, 0.0, total)
    b = _num(end if end is not None else total, total, a, total)
    cards, missing = [], []
    for sc in p["scenes"]:
        for sh in sc.get("shots", []):
            if not isinstance(sh, dict) or "start" not in sh or "end" not in sh or not sh.get("id"):
                continue
            try:
                s0, s1 = float(sh["start"]), float(sh["end"])
            except (TypeError, ValueError):
                continue
            if not (math.isfinite(s0) and math.isfinite(s1)) or s1 <= a or s0 >= b or s1 <= s0 or len(cards) >= MAX_CARDS:
                continue
            sh = {**sh, "scene": sc.get("number")}
            img = _image(d, name, sh["id"])
            if not img:
                missing.append(sh["id"])
            mode = craft.mode_for_shot(d, sh)
            text = pd.shot_text(d, sh, "video")
            cards.append({"shot": sh["id"], "scene": sc.get("number"), "start": round(s0, 2), "end": round(s1, 2), "image": img,
                          "people": [x for x in sh.get("performers") or [] if isinstance(x, str)], "caption": text or _txt(sh.get("description"), 240), "directed": bool(text), "mode": mode["label"],
                          "direction": {k: v for k, v in shot_direction.resolve(d, sh).items() if k in ("fields", "missing", "references")},
                          "beats": [{"t": x["rel_t0"], "text": _txt(" ".join(filter(None, [x["character"], "holds still" if x["hold"] and not x["action"] else x["action"]])), 120)}
                                    for x in pd.shot_beats(d, sh)]})
    cards.sort(key=lambda c: c["start"])
    lines = []
    for l in sm.get("lyrics") or []:
        if not isinstance(l, dict) or l.get("start") is None or not str(l.get("text") or "").strip() or len(lines) >= MAX_LINES:
            continue
        ls = _num(l["start"], -1.0, 0.0, 36000.0)
        le = _num(l.get("end") or l["start"], ls, 0.0, 36000.0)
        if ls >= 0 and ls < b and le > a:
            lines.append({"start": round(ls, 2), "end": round(le, 2), "text": _txt(l.get("text"), 160)})
    markers = [{"t": x["t"], "duration": x["duration"], "character": x["character"], "action": _txt(x["action"], 120), "hold": x["hold"]}
               for x in pd.load(d)["beats"] if x["t"] < b and x["t"] + x["duration"] > a]
    return {"start": round(a, 2), "end": round(b, 2), "duration": round(total, 2), "song": _song(d), "cards": cards, "lyrics": lines, "markers": markers,
            "sections": [{"name": _txt(s.get("label") or s.get("name"), 40), "start": s.get("start"), "end": s.get("end")} for s in sm.get("sections") or [] if isinstance(s, dict)],
            "missing_pictures": missing, "cost_usd": 0.0,
            "honest": "A rehearsal shows timing and acting intent with stills and the song. It cannot show motion, lip-sync or how a video model will act: only a real take can."}


def drafts(d: str, shot_ids, limit: int = 3) -> dict:
    """The cheapest video models for an acting draft of these shots, each with the price for the whole batch. Nothing is queued. A model that has never made a real render here is marked so."""
    from . import routing
    ids = [str(x) for x in (shot_ids if isinstance(shot_ids, list) else [])][:200]
    if not ids:
        raise SystemExit("Choose at least one shot.")
    try:
        rows = routing.models("video")
    except Exception as e:                                       # a price lookup that fails is not a reason to hide the others
        raise SystemExit(f"The model list could not be read: {e}")
    out = [{"label": r["label"], "provider": r["provider"], "model": r["model"], "per_shot_usd": r["price_usd"], "total_usd": round(r["price_usd"] * len(ids), 2), "proven": bool(r.get("verified")),
            "note": "" if r.get("verified") else "Not yet proven with a real render here."} for r in rows if r.get("price_usd") is not None]
    return {"shots": ids, "options": out[:max(1, min(int(limit), 6))], "unpriced": [r["label"] for r in rows if r.get("price_usd") is None],
            "how": "Pick Cheapest in the cost setting, then render these shots from the Video step: the price and your budget are shown and confirmed there. Nothing is sent from here."}
