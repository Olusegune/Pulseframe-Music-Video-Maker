"""Timeline clips and one B-roll track: a source shot is directed and made like any shot, and a clip puts it over the main sequence for a while.

  SOURCE SHOT   a shot record (direction, references, camera, takes, approvals) kept in broll.json. It is NOT part of the main sequence, so every part of the app that expects the
                main shots to tile the song never sees it. Takes, approvals, spend and the render queue are the ordinary ones: they are keyed by the shot's id (B01-01).
  CLIP          a row in timeline.json: which source shot, where on the SONG (whole frames), which part of the source (in/out, whole frames of the take at the project's rate).
  TRACK         T1 is the main sequence (virtual: its clips are the shots as they are, nothing is copied); T2 is the B-roll track.

The song is the master clock. Without timeline.json a project is exactly what it was. Editing a clip changes only that clip; editing the source shot changes every clip that uses it.
Nothing here renders, charges or changes a take.

  python -m pulseframe_analysis.timeline <state|add_source|place|move|trim|split|remove|duplicate|copy|lock|undo> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import subprocess
import sys
import time

from .projectlock import locked, replace_keeping_damaged
from .safe import check_id

FPS = 24                        # the only project rate in this version (stored as a rational so another can be added; anything else is refused)
TIMEBASE = {"num": 24, "den": 1}
MAIN, BROLL = "T1", "T2"
MIN_FRAMES = 6                  # a clip is at least a quarter of a second
MAX_UNDO = 30
MAX_CLIPS = 2000
MAX_SOURCES = 500


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, data) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _p(d: str, name: str) -> str:
    return os.path.join(d, name)


def _frames(seconds) -> int:
    try:
        return int(round(float(seconds) * FPS))
    except (TypeError, ValueError):
        raise SystemExit("Give a time in seconds.") from None


def _duration_frames(d: str) -> int:
    sm = _read(_p(d, "songmap.json"), {}) or {}
    try:
        return int(round(float(sm["duration"]) * FPS))
    except (KeyError, TypeError, ValueError):
        raise SystemExit("This project needs a song map before B-roll can be placed on it.") from None


# ---------------------------------------------------------------- the files

def _fresh() -> dict:
    return {"schema": 1, "min_app": "1.112.0", "timebase": dict(TIMEBASE), "revision": 0, "next_clip": 1, "next_source": 1, "undo": [],
            "tracks": [{"id": MAIN, "name": "Main", "role": "main", "order": 0, "visible": True, "locked": False, "audio": {"mute": False}},
                       {"id": BROLL, "name": "B-roll", "role": "broll", "order": 1, "visible": True, "locked": False, "audio": {"mute": True}}],
            "clips": []}


def load(d: str) -> dict:
    """The timeline, or the fresh one a project without B-roll has (nothing is written by reading)."""
    if not os.path.exists(_p(d, "timeline.json")):
        return _fresh()
    t = _read(_p(d, "timeline.json"))
    if not isinstance(t, dict) or t.get("schema") != 1 or not isinstance(t.get("clips"), list) or not isinstance(t.get("tracks"), list):
        raise SystemExit("This project's timeline.json cannot be read by this version of PULSEFRAME, so nothing was changed.")
    if t.get("timebase") != TIMEBASE:
        raise SystemExit("This project's timeline uses a frame rate this version does not support, so nothing was changed.")
    return t


def sources(d: str) -> dict:
    b = _read(_p(d, "broll.json"), None)
    return b if isinstance(b, dict) and isinstance(b.get("scenes"), list) else {"scenes": [{"number": 0, "heading": "B-roll", "track": BROLL, "shots": []}]}


def source_shots(d: str) -> list[dict]:
    return [s for sc in sources(d)["scenes"] for s in sc.get("shots", []) if isinstance(s, dict) and s.get("id")]


def source(d: str, sid: str) -> dict | None:
    return next((s for s in source_shots(d) if s["id"] == sid), None)


def has_broll(d: str) -> bool:
    return os.path.exists(_p(d, "timeline.json")) and any(c.get("track") == BROLL for c in load(d)["clips"])


def _track(t: dict, tid: str) -> dict:
    tr = next((x for x in t["tracks"] if x["id"] == tid), None)
    if not tr:
        raise SystemExit("There is no such track.")
    return tr


def _clip(t: dict, cid: str) -> dict:
    c = next((x for x in t["clips"] if x["id"] == cid), None)
    if not c:
        raise SystemExit("There is no such clip.")
    return c


def _length(c: dict) -> int:
    return int(c["src_out"]) - int(c["src_in"])


def _end(c: dict) -> int:
    return int(c["at"]) + _length(c)


def _commit(d: str, t: dict, before: dict, what: str) -> None:
    t["undo"] = (before.get("undo", []) + [{"what": what, "state": {k: v for k, v in before.items() if k != "undo"}}])[-MAX_UNDO:]
    t["revision"] = int(before.get("revision", 0)) + 1
    _write(_p(d, "timeline.json"), t)


def _refuse_if_locked(t: dict, c: dict) -> None:
    if _track(t, c["track"]).get("locked"):
        raise SystemExit("That track is locked. Unlock it to change its clips.")
    if c.get("locked"):
        raise SystemExit("That clip is locked. Unlock it to change it.")


def _free(t: dict, track: str, a: int, b: int, ignore: str | None = None) -> None:
    for o in t["clips"]:
        if o["track"] == track and o["id"] != ignore and int(o["at"]) < b and _end(o) > a:
            raise SystemExit(f"Another clip ({o['id']}) is already there, from {int(o['at']) / FPS:.2f} s to {_end(o) / FPS:.2f} s. Clips on one track cannot overlap.")


def _check_span(d: str, a: int, b: int) -> None:
    if a < 0 or b > _duration_frames(d):
        raise SystemExit("A clip has to stay inside the song.")
    if b - a < MIN_FRAMES:
        raise SystemExit(f"A clip is at least {MIN_FRAMES / FPS:.2f} s long.")


# ---------------------------------------------------------------- source shots

def add_source(d: str, name: str, description: str, seconds: float = 4.0, performers: list | None = None) -> dict:
    """A new B-roll shot: its own direction and takes, in no clip yet. Its length is how long a take of it is asked to be."""
    secs = float(seconds)
    if not (0.5 <= secs <= 30):
        raise SystemExit("A B-roll shot is between half a second and 30 seconds long.")
    text = " ".join(str(description or "").split())[:1500]
    if not text:
        raise SystemExit("Describe what the B-roll shows.")
    with locked(d):
        b = sources(d)
        if len(source_shots(d)) >= MAX_SOURCES:
            raise SystemExit("That is as many B-roll shots as one project holds.")
        t = load(d)
        nn = int(t.get("next_source", 1))
        sid = f"B{nn:02d}-01"
        shot = {"id": sid, "scene": 0, "number": nn, "start": 0.0, "end": round(secs, 3), "duration_seconds": round(secs, 3), "source_shots": [], "beats": [text], "dropped_beats": [],
                "purpose": "B-roll", "performers": [str(p)[:60] for p in (performers or [])][:6], "emotion": "", "performance_intensity": 3, "performance": "", "expression": "",
                "movement": "", "framing": "", "lens": "", "camera_movement": "", "camera_energy": "gentle", "lighting": "", "environment": "", "wardrobe": "", "continuity": "",
                "sync_event": "", "visual_prompt": text + " No text, no letters, no logos.", "renderer": "auto", "state": "planned", "revised": int(time.time()),
                "track": BROLL, "broll": True, "name": " ".join(str(name or sid).split())[:60]}
        b["scenes"][0]["shots"].append(shot)
        _write(_p(d, "broll.json"), b)
        t2 = copy.deepcopy(t)
        t2["next_source"] = nn + 1
        t2["min_app"] = t.get("min_app", "1.112.0")
        _write(_p(d, "timeline.json"), t2) if os.path.exists(_p(d, "timeline.json")) else _write(_p(d, "timeline.json"), t2)
    return {"source": sid, "seconds": secs}


def set_source_direction(d: str, sid: str, **fields) -> dict:
    """Source-wide: every clip that uses this shot changes with it."""
    allowed = {"description", "framing", "camera_movement", "lighting", "environment", "wardrobe", "emotion", "performers", "name", "seconds"}
    bad = [k for k in fields if k not in allowed]
    if bad:
        raise SystemExit(f"These cannot be set here: {', '.join(bad)}.")
    check_id(sid)
    with locked(d):
        b = sources(d)
        sh = next((s for sc in b["scenes"] for s in sc["shots"] if s["id"] == sid), None)
        if not sh:
            raise SystemExit("There is no such B-roll shot.")
        from .library import shot_state
        if shot_state(d).get(sid, {}).get("locked"):
            raise SystemExit(f"{sid} is locked. Unlock it to change its direction.")
        for k, v in fields.items():
            if k == "description":
                sh["beats"] = [" ".join(str(v).split())[:1500]]
                sh["visual_prompt"] = sh["beats"][0] + " No text, no letters, no logos."
            elif k == "seconds":
                sh["end"], sh["duration_seconds"] = round(float(v), 3), round(float(v), 3)
            elif k == "performers":
                sh["performers"] = [str(p)[:60] for p in v][:6]
            else:
                sh[k] = " ".join(str(v).split())[:200]
        sh["revised"] = int(time.time())
        _write(_p(d, "broll.json"), b)
    users = [c["id"] for c in load(d)["clips"] if c["source"] == sid]
    return {"source": sid, "clips_changed": users, "scope": f"Source-wide: {len(users)} clip(s) use this shot and all of them change." if users else "No clip uses this shot yet."}


def remove_source(d: str, sid: str) -> dict:
    with locked(d):
        if any(c["source"] == sid for c in load(d)["clips"]):
            raise SystemExit("A clip still uses that shot. Remove its clips first.")
        b = sources(d)
        for sc in b["scenes"]:
            sc["shots"] = [s for s in sc["shots"] if s["id"] != sid]
        _write(_p(d, "broll.json"), b)
    return {"removed": sid}


# ---------------------------------------------------------------- clips

def place(d: str, sid: str, at_s: float, seconds: float | None = None, track: str = BROLL) -> dict:
    """Put a B-roll shot on the song from `at_s` for `seconds` (default: its own length), on a B-roll track."""
    check_id(sid)
    with locked(d):
        sh = source(d, sid)
        if not sh:
            raise SystemExit("There is no such B-roll shot.")
        t = load(d)
        before = copy.deepcopy(t)
        if len(t["clips"]) >= MAX_CLIPS:
            raise SystemExit("That is as many clips as one timeline holds.")
        if _track(t, track).get("role") != "broll":
            raise SystemExit("Clips go on a B-roll track: the main track is the film's own shots.")
        if _track(t, track).get("locked"):
            raise SystemExit("That track is locked. Unlock it to add clips.")
        a = _frames(at_s)
        n = _frames(seconds if seconds is not None else sh["duration_seconds"])
        _check_span(d, a, a + n)
        _free(t, track, a, a + n)
        cid = f"C{int(t.get('next_clip', 1)):04d}"
        t["next_clip"] = int(t.get("next_clip", 1)) + 1
        t["clips"].append({"id": cid, "track": track, "source": sid, "take": None, "at": a, "src_in": 0, "src_out": n, "rate": {"num": 1, "den": 1}, "opacity": 1.0, "scale": 1.0, "x": 0.0, "y": 0.0, "fade_in": 0, "fade_out": 0, "name": "", "locked": False})
        _commit(d, t, before, f"placed {sid}")
    return {"clip": cid, "at_s": a / FPS, "seconds": n / FPS}


def move(d: str, cid: str, at_s: float) -> dict:
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        c = _clip(t, cid)
        _refuse_if_locked(t, c)
        a = _frames(at_s)
        _check_span(d, a, a + _length(c))
        _free(t, c["track"], a, a + _length(c), ignore=cid)
        c["at"] = a
        _commit(d, t, before, f"moved {cid}")
    return {"clip": cid, "at_s": a / FPS}


def trim(d: str, cid: str, head_s: float = 0.0, tail_s: float = 0.0) -> dict:
    """Shorten (positive) or lengthen (negative) one end. The picture stays where it is on the song: trimming the start moves the clip's start and the source start together.
    The source's own length is the limit when lengthening, because a clip cannot show more of a take than the take holds."""
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        c = _clip(t, cid)
        _refuse_if_locked(t, c)
        h, tl = _frames(head_s), _frames(tail_s)
        new_in, new_out, new_at = int(c["src_in"]) + h, int(c["src_out"]) - tl, int(c["at"]) + h
        if new_in < 0:
            raise SystemExit("There is no more of the source before the start.")
        sh = source(d, c["source"])
        if sh and new_out > _frames(sh["duration_seconds"]):
            raise SystemExit(f"The source shot is only {float(sh['duration_seconds']):.2f} s long, so the clip cannot show more.")
        _check_span(d, new_at, new_at + (new_out - new_in))
        _free(t, c["track"], new_at, new_at + (new_out - new_in), ignore=cid)
        c["src_in"], c["src_out"], c["at"] = new_in, new_out, new_at
        _commit(d, t, before, f"trimmed {cid}")
    return {"clip": cid, "at_s": new_at / FPS, "seconds": (new_out - new_in) / FPS}


def split(d: str, cid: str, at_s: float) -> dict:
    """Cut one clip in two at a song time. Both halves keep the same source and, together, show exactly what the one clip showed."""
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        c = _clip(t, cid)
        _refuse_if_locked(t, c)
        f = _frames(at_s)
        if not (int(c["at"]) + MIN_FRAMES <= f <= _end(c) - MIN_FRAMES):
            raise SystemExit(f"Cut inside the clip, at least {MIN_FRAMES / FPS:.2f} s from either end.")
        k = f - int(c["at"])
        nid = f"C{int(t.get('next_clip', 1)):04d}"
        t["next_clip"] = int(t.get("next_clip", 1)) + 1
        right = {**copy.deepcopy(c), "id": nid, "at": f, "src_in": int(c["src_in"]) + k, "fade_in": 0}
        c["src_out"] = int(c["src_in"]) + k
        c["fade_out"] = 0
        t["clips"].append(right)
        _commit(d, t, before, f"split {cid}")
    return {"left": cid, "right": nid, "at_s": f / FPS}


def remove(d: str, cid: str) -> dict:
    """Take a clip off the timeline. The source shot, its takes and approvals stay."""
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        c = _clip(t, cid)
        _refuse_if_locked(t, c)
        t["clips"] = [x for x in t["clips"] if x["id"] != cid]
        _commit(d, t, before, f"removed {cid}")
    return {"removed": cid, "source_kept": c["source"]}


def duplicate_placement(d: str, cid: str, at_s: float, track: str | None = None) -> dict:
    """Another clip of the SAME source shot: one generation serves both."""
    c0 = _clip(load(d), cid)
    return place(d, c0["source"], at_s, _length(c0) / FPS, track or c0["track"]) | {"same_source": c0["source"]}


def independent_copy(d: str, cid: str, at_s: float, track: str | None = None) -> dict:
    """A NEW source shot with this one's direction (not its takes or approvals) and a clip of it: editing either afterwards never changes the other."""
    c0 = _clip(load(d), cid)
    s0 = source(d, c0["source"])
    if not s0:
        raise SystemExit("That clip's source shot is missing.")
    made = add_source(d, (s0.get("name") or c0["source"]) + " copy", (s0.get("beats") or [""])[0], float(s0["duration_seconds"]), s0.get("performers"))
    with locked(d):
        b = sources(d)
        new = next(s for sc in b["scenes"] for s in sc["shots"] if s["id"] == made["source"])
        for k in ("framing", "camera_movement", "camera_energy", "lighting", "environment", "wardrobe", "emotion", "lens", "movement", "continuity"):
            new[k] = s0.get(k, new.get(k, ""))
        _write(_p(d, "broll.json"), b)
    return place(d, made["source"], at_s, _length(c0) / FPS, track or c0["track"]) | {"new_source": made["source"], "copied_from": c0["source"]}


def set_locked(d: str, what: str, ident: str, value: bool) -> dict:
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        (_track(t, ident) if what == "track" else _clip(t, ident))["locked"] = bool(value)
        _commit(d, t, before, f"{'locked' if value else 'unlocked'} {ident}")
    return {what: ident, "locked": bool(value)}


def undo(d: str) -> dict:
    with locked(d):
        t = load(d)
        if not t.get("undo"):
            raise SystemExit("There is nothing to undo.")
        last = t["undo"][-1]
        back = {**last["state"], "undo": t["undo"][:-1], "revision": int(t.get("revision", 0)) + 1}
        _write(_p(d, "timeline.json"), back)
    return {"undone": last["what"]}


# ---------------------------------------------------------------- tracks and how a clip looks

MAX_TRACKS = 8
LIMITS = {"opacity": (0.0, 1.0), "scale": (0.1, 2.0), "x": (-1.0, 1.0), "y": (-1.0, 1.0)}


def _tname(v) -> str:
    return " ".join(str(v or "").split())[:40]


def add_track(d: str, name: str = "") -> dict:
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        if len(t["tracks"]) >= MAX_TRACKS:
            raise SystemExit(f"That is as many tracks as one timeline holds ({MAX_TRACKS}).")
        n = max(int(x["id"][1:]) for x in t["tracks"]) + 1
        tid = f"T{n}"
        t["tracks"].append({"id": tid, "name": _tname(name) or f"B-roll {n - 1}", "role": "broll", "order": max(x["order"] for x in t["tracks"]) + 1, "visible": True, "locked": False, "solo": False,
                            "audio": {"mute": True, "gain_db": 0.0}})
        _commit(d, t, before, f"added track {tid}")
    return {"track": tid}


def set_track(d: str, tid: str, **kw) -> dict:
    """name, visible (the picture is shown), mute (its own sound is silent), gain_db, solo (only this B-roll track's picture is shown among B-roll tracks), locked."""
    bad = [k for k in kw if k not in ("name", "visible", "mute", "gain_db", "solo", "locked")]
    if bad:
        raise SystemExit(f"These cannot be set on a track: {', '.join(bad)}.")
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        tr = _track(t, tid)
        for k, v in kw.items():
            if k == "name":
                tr["name"] = _tname(v) or tr["name"]
            elif k in ("mute", "gain_db"):
                if tr["role"] == "main":
                    raise SystemExit("The main track's sound is the song and the shots' own sound, which have their own switches. It is not set here.")
                tr.setdefault("audio", {})["mute" if k == "mute" else "gain_db"] = bool(v) if k == "mute" else max(-30.0, min(12.0, float(v)))
            elif k in ("visible", "solo", "locked"):
                if tr["role"] == "main" and k != "locked":
                    raise SystemExit("The main track always shows: it is the film.")
                tr[k] = bool(v)
        _commit(d, t, before, f"changed track {tid}")
    return {"track": tid}


def reorder_tracks(d: str, ids: list) -> dict:
    """The B-roll tracks from bottom to top (the main track always stays at the bottom). Higher covers lower."""
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        broll = [x["id"] for x in sorted(t["tracks"], key=lambda x: x["order"]) if x["role"] == "broll"]
        if sorted(map(str, ids)) != sorted(broll):
            raise SystemExit("Give every B-roll track once, bottom to top.")
        for i, tid in enumerate(ids, 1):
            _track(t, str(tid))["order"] = i
        _commit(d, t, before, "reordered tracks")
    return {"order": list(ids)}


def remove_track(d: str, tid: str) -> dict:
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        tr = _track(t, tid)
        if tr["role"] == "main":
            raise SystemExit("The main track cannot be removed.")
        if any(c["track"] == tid for c in t["clips"]):
            raise SystemExit("That track still has clips. Move or remove them first.")
        t["tracks"] = [x for x in t["tracks"] if x["id"] != tid]
        _commit(d, t, before, f"removed track {tid}")
    return {"removed": tid}


def set_clip(d: str, cid: str, **kw) -> dict:
    """How one clip looks: opacity 0..1, scale 0.1..2 (1 = fills the frame), x and y (fraction of the frame, 0 = centred), fade_in / fade_out in seconds, track (move to another B-roll track).
    A fade needs room: the two fades together cannot be longer than the clip."""
    bad = [k for k in kw if k not in ("opacity", "scale", "x", "y", "fade_in", "fade_out", "track", "name", "graded")]
    if bad:
        raise SystemExit(f"These cannot be set on a clip: {', '.join(bad)}.")
    with locked(d):
        t = load(d)
        before = copy.deepcopy(t)
        c = _clip(t, cid)
        _refuse_if_locked(t, c)
        for k, v in kw.items():
            if k == "graded":                              # off: this clip keeps its own colours (a black title card, say)
                c[k] = bool(v)
            elif k in LIMITS:
                lo, hi = LIMITS[k]
                try:
                    v = float(v)
                except (TypeError, ValueError):
                    raise SystemExit(f"{k} needs a number.") from None
                if not lo <= v <= hi:
                    raise SystemExit(f"{k} is between {lo:g} and {hi:g}.")
                c[k] = v
            elif k in ("fade_in", "fade_out"):
                f = _frames(v)
                if f < 0:
                    raise SystemExit("A fade cannot be negative.")
                c[k] = f
            elif k == "name":
                c["name"] = " ".join(str(v).split())[:60]
            else:
                dest = _track(t, str(v))
                if dest["role"] != "broll" or dest.get("locked"):
                    raise SystemExit("Clips move only to an unlocked B-roll track.")
                _free(t, dest["id"], int(c["at"]), _end(c), ignore=cid)
                c["track"] = dest["id"]
        if int(c.get("fade_in", 0)) + int(c.get("fade_out", 0)) > _length(c):
            raise SystemExit("The fades together are longer than the clip. Shorten them or lengthen the clip.")
        _commit(d, t, before, f"changed {cid}")
    return {"clip": cid}


# ---------------------------------------------------------------- what is on the film

def _take_for(d: str, sid: str):
    from .library import chosen_take, shot_state
    from .render import _load_plan
    name, _ = _load_plan(d)
    jobs = (_read(_p(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
    return chosen_take(d, sid, name, jobs, shot_state(d))


def _picture_for(d: str, sid: str) -> str | None:
    """The picture made for a cutaway that has no video yet: the one chosen for it, else the newest that passed (or was never) checked."""
    from .render import _load_plan
    from .safe import inside
    name, _ = _load_plan(d)

    def there(rel: str) -> str | None:
        path = inside(d, rel) if rel else None
        return path if path and os.path.isfile(path) else None

    chosen = ((_read(_p(d, "keyframes.json"), {}) or {}).get(name) or {}).get(sid) or ""
    if chosen.startswith("project:") and there(chosen[len("project:"):]):
        return there(chosen[len("project:"):])
    jobs = (_read(_p(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
    made = [j for j in jobs if j.get("shot_id") == sid and j.get("plan") == name and j.get("kind") == "image" and j.get("state") == "ready"
            and not j.get("rejected") and j.get("frame", "start") != "end" and there(j.get("output"))]
    if not made:
        return None
    best = max(made, key=lambda j: ({True: 2, None: 1, False: 0}[(j.get("still_check") or {}).get("ok")], j.get("created") or 0))
    return there(best["output"])


def state(d: str) -> dict:
    """Everything the screen and the agent need: tracks, clips with their source and take status, and the sources no clip uses."""
    from .safe import inside
    t = load(d)
    srcs = {s["id"]: s for s in source_shots(d)}
    clips = []
    for c in sorted(t["clips"], key=lambda x: (x["track"], x["at"])):
        take = _take_for(d, c["source"]) if c["source"] in srcs else None
        path = inside(d, take["output"]) if take and take.get("output") else None
        clips.append({**c, "at_s": c["at"] / FPS, "seconds": _length(c) / FPS, "name_of_source": srcs.get(c["source"], {}).get("name", ""),
                      "take": ("ready" if path and os.path.exists(path) else "missing") if take else "none", "source_missing": c["source"] not in srcs})
    used = {c["source"] for c in t["clips"]}

    def file_of(sid: str) -> str | None:                        # the take this shot would play (video or still), so the screen can show it even before it is placed
        take = _take_for(d, sid)
        rel = take.get("output") if take else None
        path = inside(d, rel) if rel else None
        return rel if path and os.path.exists(path) else None
    return {"tracks": t["tracks"], "clips": clips, "sources": [{"id": s["id"], "name": s.get("name", ""), "seconds": s["duration_seconds"], "used": s["id"] in used, "file": file_of(s["id"])} for s in srcs.values()],
            "revision": t.get("revision", 0), "can_undo": bool(t.get("undo")), "timebase": t.get("timebase", TIMEBASE)}


def _opaque_full(c: dict) -> bool:
    return float(c.get("opacity", 1)) >= 0.999 and float(c.get("scale", 1)) >= 0.999 and not float(c.get("x", 0)) and not float(c.get("y", 0)) and not c.get("fade_in") and not c.get("fade_out")


def resolve(d: str) -> list[dict]:
    """The B-roll layers as the film shows them, bottom to top, in song frames: [{clip, track, order, at, len, file, kind, src_in, opacity, scale, x, y, fade_in, fade_out, covered}].
    `kind` is video, image or slate (no take that can be read: a slate is shown and the clip stays). `covered`: a clip a higher, fully opaque, full-frame clip hides for all its time is not
    decoded. Hidden tracks are left out, and when any B-roll track is solo only the solo ones show. Export reads this and nothing else, so the film and its preview agree."""
    from .safe import inside
    t = load(d)
    broll = sorted((x for x in t["tracks"] if x["role"] == "broll" and x.get("visible", True)), key=lambda x: x["order"])
    if any(x.get("solo") for x in broll):
        broll = [x for x in broll if x.get("solo")]
    order = {x["id"]: x["order"] for x in broll}
    out = []
    for c in sorted((c for c in t["clips"] if c["track"] in order), key=lambda x: (order[x["track"]], x["at"])):
        take = _take_for(d, c["source"])
        path = inside(d, take["output"]) if take and take.get("output") else None
        ok = bool(path and os.path.exists(path))
        kind = ("image" if take.get("media_kind") == "image" else "video") if ok else "slate"
        motion = take.get("motion") if ok and kind == "image" else None
        if not ok and not take:                        # no video yet, but it has a picture: show the picture, gently moving, instead of a card of words
            path = _picture_for(d, c["source"])
            if path:
                ok, kind, motion = True, "image", "zoom_in"
        out.append({"clip": c["id"], "track": c["track"], "order": order[c["track"]], "source": c["source"], "at": int(c["at"]), "len": _length(c), "file": path if ok else None, "kind": kind,
                    "src_in": int(c["src_in"]), "opacity": float(c.get("opacity", 1.0)), "scale": float(c.get("scale", 1.0)), "x": float(c.get("x", 0.0)), "y": float(c.get("y", 0.0)),
                    "fade_in": int(c.get("fade_in", 0)), "fade_out": int(c.get("fade_out", 0)), "motion": motion, "covered": False, "graded": c.get("graded", True) is not False,
                    "_opaque": _opaque_full(c)})
    for lo in out:                                     # covered: one higher opaque full-frame clip spans the whole of it
        lo["covered"] = any(hi["order"] > lo["order"] and hi["_opaque"] and hi["at"] <= lo["at"] and hi["at"] + hi["len"] >= lo["at"] + lo["len"] for hi in out)
    for r in out:
        r.pop("_opaque")
    return out


HIDDEN_MIN_S = 2.0              # a shot is "mostly hidden" when cutaways or titles cover at least this much of it, and more than half of it


def shot_view(d: str, shots: list[dict]) -> dict:
    """For main shots ({id, start, end} in seconds): how much of each the film really shows. Cutaways and title cards that fill the frame hide what is under them;
    their fades do not count as hiding. {id: {shot_s, seen_s, first_s, mostly_hidden}}. Partly covered is normal; this is for noticing a shot that nobody can see."""
    layers = []
    if os.path.exists(_p(d, "timeline.json")):
        layers = [(c["at"] + c["fade_in"], c["at"] + c["len"] - c["fade_out"]) for c in resolve(d)
                  if c["opacity"] >= 0.999 and c["scale"] >= 0.999 and not c["x"] and not c["y"]]
    out = {}
    for sh in shots:
        a, b = _frames(sh["start"]), _frames(sh["end"])
        seen = [True] * max(0, b - a)
        for x, y in layers:
            for f in range(max(a, x), min(b, y)):
                seen[f - a] = False
        n, total = sum(seen), len(seen)
        out[sh["id"]] = {"shot_s": total / FPS, "seen_s": n / FPS, "first_s": (a + seen.index(True)) / FPS if n else None,
                         "mostly_hidden": bool(n) and (total - n) >= HIDDEN_MIN_S * FPS and n * 2 < total}
    return out


def _main_shot(d: str, shot: str) -> dict:
    from .render import _load_plan, _shot
    sh = _shot(_load_plan(d)[1], check_id(shot))[0]
    if sh.get("broll"):
        raise SystemExit("That is a cutaway already.")
    return sh


def seen(d: str, shot: str) -> dict:
    """What the film shows of one main shot, and whether its whole take can be shown (see show_whole)."""
    from .fit import lip_synced, media_seconds
    from .safe import inside
    sh = _main_shot(d, shot)
    view = shot_view(d, [sh])[sh["id"]]
    take = _take_for(d, sh["id"])
    path = inside(d, take["output"]) if take and take.get("output") else None
    video = bool(path and os.path.isfile(path) and take.get("media_kind") != "image")
    return {**view, "take_s": round(media_seconds(path, d), 3) if video else 0.0, "lip_synced": lip_synced(d, sh)}


def show_whole(d: str, shot: str) -> dict:
    """Play a shot's whole take, at normal speed, from the first moment the shot can be seen: a cutaway of the same file laid there, running on into what follows.
    The shot, its take and the timing of everything else are untouched; removing the clip (or Undo) puts the film back."""
    if any(c.get("shows") == shot for c in load(d)["clips"]):
        raise SystemExit("The whole take of this shot is already on the timeline as a cutaway.")
    info = seen(d, shot)
    if info["lip_synced"]:
        raise SystemExit("Someone sings on screen in this shot, so starting its take later would put the mouth out of time.")
    if info["take_s"] <= 0:
        raise SystemExit("This shot has no video take to show.")
    if info["first_s"] is None:
        raise SystemExit("A cutaway covers this whole shot. Move or remove that cutaway first.")
    from .library import approve
    from .media import import_media
    from .safe import inside
    at = _frames(info["first_s"])
    n = min(int(info["take_s"] * FPS), _duration_frames(d) - at, 30 * FPS)
    _check_span(d, at, at + n)
    source = inside(d, _take_for(d, shot)["output"])
    sid = add_source(d, f"{shot} in full", f"The whole take of {shot}", round(min(30.0, max(0.5, n / FPS)), 3))["source"]
    approve(d, sid, import_media(d, sid, source)["id"])
    free = None
    for tr in sorted((t for t in load(d)["tracks"] if t["role"] == "broll" and t.get("visible", True) and not t.get("locked")), key=lambda t: t["order"]):
        if not any(c["track"] == tr["id"] and int(c["at"]) < at + n and _end(c) > at for c in load(d)["clips"]):
            free = tr["id"]
            break
    free = free or add_track(d, "Whole takes")["track"]
    clip = place(d, sid, at / FPS, n / FPS, free)["clip"]
    with locked(d):
        t = load(d)
        _clip(t, clip)["shows"] = shot
        _write(_p(d, "timeline.json"), t)
    return {"clip": clip, "at_s": at / FPS, "seconds": n / FPS}


def sounding(d: str) -> list[dict]:
    """B-roll clips whose own sound is on (their track is not muted), whether or not the picture is shown: hiding a picture never silences it."""
    t = load(d)
    on = {x["id"]: float(x.get("audio", {}).get("gain_db", 0.0)) for x in t["tracks"] if x["role"] == "broll" and not x.get("audio", {}).get("mute", True)}
    from .safe import inside
    out = []
    for c in sorted((c for c in t["clips"] if c["track"] in on), key=lambda x: x["at"]):
        take = _take_for(d, c["source"])
        path = inside(d, take["output"]) if take and take.get("output") and take.get("media_kind") != "image" else None
        if path and os.path.exists(path):
            out.append({"clip": c["id"], "at": int(c["at"]), "len": _length(c), "file": path, "src_in": int(c["src_in"]), "gain_db": on[c["track"]]})
    return out


def composition(d: str) -> dict:
    """The whole description of the B-roll in the film (what the screen reads too): timebase, the picture layers and the sounds."""
    return {"timebase": TIMEBASE, "layers": [{k: v for k, v in r.items() if k != "file"} | {"has_file": r["file"] is not None} for r in resolve(d)], "sounds": [{k: v for k, v in x.items() if k != "file"} for x in sounding(d)]}


# ---------------------------------------------------------------- export: the B-roll layers over the finished main picture

SLIVER_FRAMES = 2       # a gap this short between a cutaway and a cut is not meant: it flashes the picture underneath for a frame or two


def close_slivers(segs: list[dict], cuts: set[int]) -> list[dict]:
    """Stretch a full-frame cutaway over a gap of SLIVER_FRAMES or less to the next cut of the film or the next cutaway, and back over one before it.
    Only the drawn film changes: the timeline keeps what the person placed. An edge that fades, and a clip that is small, moved or see-through, is left alone."""
    full = [i for i, s in enumerate(segs) if s["scale"] >= 0.999 and s["opacity"] >= 0.999 and not s["x"] and not s["y"]]
    out = list(segs)
    starts = cuts | {segs[i]["at"] for i in full}
    for i in full:                                   # first each end forwards
        s, end = out[i], out[i]["at"] + out[i]["len"]
        after = 0 if s["fade_out"] else min((t - end for t in starts if 0 < t - end <= SLIVER_FRAMES), default=0)
        if after:
            out[i] = {**s, "len": s["len"] + after}
    ends = cuts | {out[i]["at"] + out[i]["len"] for i in full}
    for i in full:                                   # then each start back, where no clip already runs up to it
        s, at = out[i], out[i]["at"]
        if s["fade_in"] or any(out[j]["at"] + out[j]["len"] == at for j in full):
            continue
        before = min((at - t for t in ends if 0 < at - t <= SLIVER_FRAMES), default=0)
        if before:                                   # where the clip can be read earlier it is, so what is on screen keeps its time
            out[i] = {**s, "at": at - before, "len": s["len"] + before, "src_in": s["src_in"] - before if s["src_in"] >= before else s["src_in"]}
    return out


ONE_PASS = 24           # clips composited in one pass over the film; more than that are laid in further passes, in the same bottom-to-top order


def _colours(d: str, seg: dict) -> str:
    """The film's colours for one cutaway, the same text the main shots get: its colour match, then the film's grade and its own. "" when nothing is graded or the clip keeps its own colours."""
    from . import colormatch, grading
    if seg["kind"] == "slate" or not seg.get("graded", True):
        return ""
    return ",".join(x for x in (colormatch.filter_for(d, seg["source"]), grading.filter_for(d, seg["source"])) if x)


def _piece(d: str, seg: dict, w: int, h: int, out: str) -> None:
    from . import export
    fill = f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,fps={FPS},format=yuv420p"
    enc = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-an"]
    n = seg["len"]
    look = _colours(d, seg)
    look = f",{look}" if look else ""
    if seg["kind"] == "video":
        export._run(["-ss", f"{seg['src_in'] / FPS:.4f}", "-i", seg["file"], "-vf", fill + look + ",tpad=stop_mode=clone:stop=-1", "-frames:v", str(n), *enc, out])
    elif seg["kind"] == "image":
        export._run(["-loop", "1", "-framerate", str(FPS), "-i", seg["file"], "-vf", export.ken_burns(seg.get("motion"), n, w, h, None) + look, "-frames:v", str(n), *enc, out])
    else:
        img = out + ".png"
        shot = source(d, seg["source"]) or {"id": seg["source"], "beats": []}
        export.slate(img, w, h, shot, None)
        export._run(["-loop", "1", "-framerate", str(FPS), "-i", img, "-vf", "setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-frames:v", str(n), *enc, out])
        os.remove(img)
    export._check_frames(out, n)


def _look(seg: dict, j: int, w: int, h: int, origin: int) -> list[str]:
    """The filter chain that gives one piece its fades, size, opacity and place, and shifts it to its time on the film."""
    a, z = (seg["at"] - origin) / FPS, (seg["at"] - origin + seg["len"]) / FPS
    steps, alpha = [], False
    if seg["scale"] < 0.999:
        steps.append(f"scale=trunc({w}*{seg['scale']:.5f}/2)*2:trunc({h}*{seg['scale']:.5f}/2)*2")
    if seg["fade_in"] or seg["fade_out"] or seg["opacity"] < 0.999:
        steps.append("format=yuva420p")
        alpha = True
    if seg["fade_in"]:
        steps.append(f"fade=t=in:st=0:d={seg['fade_in'] / FPS:.4f}:alpha=1")
    if seg["fade_out"]:
        steps.append(f"fade=t=out:st={(seg['len'] - seg['fade_out']) / FPS:.4f}:d={seg['fade_out'] / FPS:.4f}:alpha=1")
    if seg["opacity"] < 0.999:
        steps.append(f"colorchannelmixer=aa={seg['opacity']:.3f}")
    # in whole ticks of the piece's own clock: a time written in seconds was cut down to the tick below, which lost the clip's last frame and showed the shot under it
    steps.append(f"setpts=PTS-STARTPTS+round({seg['at'] - origin}/({FPS}*TB))")
    ox, oy = f"(W-w)/2+{seg['x']:.5f}*W", f"(H-h)/2+{seg['y']:.5f}*H"
    return [f"[{j}:v]{','.join(steps)}[b{j}]",
            f"[{{last}}][b{j}]overlay=x={ox}:y={oy}:format=auto:eof_action=pass:enable='gte(t,{a - 0.0001:.6f})*lt(t,{z - 0.0001:.6f})'[o{j}]"], alpha


def composite(d: str, video: str, w: int, h: int, origin_frame: int = 0, length_frames: int | None = None, cuts: set[int] | None = None) -> int:
    """Lay the B-roll layers over `video` (the finished main picture, whose first frame is song frame `origin_frame`), then mix in any B-roll sound that is switched on.
    Returns how many clips were laid. A project without B-roll is not touched. `cuts`: the song frames where the main picture changes (see close_slivers)."""
    from . import export
    hi = origin_frame + length_frames if length_frames is not None else None

    def window(s: dict) -> dict | None:
        a, b = s["at"], s["at"] + s["len"]
        if b <= origin_frame or (hi is not None and a >= hi):
            return None
        cut = max(0, origin_frame - a)                 # a preview that starts inside a clip shows the rest of it
        s = {**s, "at": max(a, origin_frame), "len": s["len"] - cut, "src_in": s["src_in"] + cut, "fade_in": max(0, s.get("fade_in", 0) - cut)}
        if hi is not None and s["at"] + s["len"] > hi:
            s["len"] = hi - s["at"]
            s["fade_out"] = min(s.get("fade_out", 0), s["len"])
        return s if s["len"] > 0 else None

    segs = close_slivers([x for x in (window(s) for s in resolve(d) if not s["covered"]) if x], cuts or set())
    snds = [x for x in (window({**s, "kind": "video"}) for s in sounding(d)) if x]
    if not segs and not snds:
        return 0
    work = os.path.join(d, "cache", "broll")
    os.makedirs(work, exist_ok=True)
    cur = video
    for i in range(0, len(segs), ONE_PASS):
        batch, inputs, chain, last = segs[i:i + ONE_PASS], [], [], "0:v"
        for j, sg in enumerate(batch, 1):
            piece = os.path.join(work, f"piece_{os.getpid()}_{i + j}.mp4")
            _piece(d, sg, w, h, piece)
            sg["_piece"] = piece
            inputs += ["-i", piece]
            parts, _ = _look(sg, j, w, h, origin_frame)
            chain += [parts[0], parts[1].replace("{last}", last)]
            last = f"o{j}"
        nxt = os.path.join(work, f"layer_{os.getpid()}_{i}.mp4")
        export._run(["-i", cur, *inputs, "-filter_complex", ";".join(chain), "-map", f"[{last}]", "-map", "0:a?", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
                     "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:a", "copy", "-movflags", "+faststart", nxt])
        for sg in batch:
            os.remove(sg["_piece"])
        if cur != video:
            os.remove(cur)
        cur = nxt
    snds = [x for x in snds if export._has_audio(x["file"])]
    if snds:                                            # their own sound, laid at their place on the song's soundtrack; the picture is copied, not encoded again
        inputs, chain, names = [], [], ["[0:a]"]
        for j, x in enumerate(snds, 1):
            inputs += ["-ss", f"{x['src_in'] / FPS:.4f}", "-t", f"{x['len'] / FPS:.4f}", "-i", x["file"]]
            ms = int(round((x["at"] - origin_frame) / FPS * 1000))
            chain.append(f"[{j}:a]aresample=48000,volume={x['gain_db']:.1f}dB,adelay={ms}|{ms}[a{j}]")
            names.append(f"[a{j}]")
        mixed = os.path.join(work, f"sound_{os.getpid()}.mp4")
        export._run(["-i", cur, *inputs, "-filter_complex", ";".join(chain) + f";{''.join(names)}amix=inputs={len(names)}:normalize=0:duration=first[m]", "-map", "0:v", "-map", "[m]", "-c:v", "copy",
                     "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", mixed])
        if cur != video:
            os.remove(cur)
        cur = mixed
    if cur != video:
        replace_keeping_damaged(cur, video)
    return len(segs)


# ---------------------------------------------------------------- command line

def run(d: str, action: str, x: dict) -> dict:
    n = lambda k: float(x[k]) if k in x else None          # noqa: E731
    if action == "state":
        return state(d)
    if action == "add_source":
        return add_source(d, x.get("name", ""), x.get("description", ""), x.get("seconds", 4.0), x.get("performers"))
    if action == "place":
        return place(d, str(x.get("source")), float(x.get("at")), n("seconds"), str(x.get("track") or BROLL))
    if action == "move":
        return move(d, str(x.get("clip")), float(x.get("at")))
    if action == "trim":
        return trim(d, str(x.get("clip")), float(x.get("head", 0)), float(x.get("tail", 0)))
    if action == "split":
        return split(d, str(x.get("clip")), float(x.get("at")))
    if action == "remove":
        return remove(d, str(x.get("clip")))
    if action == "duplicate":
        return duplicate_placement(d, str(x.get("clip")), float(x.get("at")))
    if action == "copy":
        return independent_copy(d, str(x.get("clip")), float(x.get("at")))
    if action == "lock":
        return set_locked(d, "track" if x.get("track") else "clip", str(x.get("track") or x.get("clip")), bool(x.get("value", True)))
    if action == "undo":
        return undo(d)
    if action == "add_track":
        return add_track(d, x.get("name", ""))
    if action == "set_track":
        return set_track(d, str(x.get("track")), **{k: v for k, v in x.items() if k != "track"})
    if action == "reorder":
        return reorder_tracks(d, x.get("ids") if isinstance(x.get("ids"), list) else [])
    if action == "remove_track":
        return remove_track(d, str(x.get("track")))
    if action == "set_clip":
        return set_clip(d, str(x.get("clip")), **{k: v for k, v in x.items() if k != "clip"})
    if action == "composition":
        return composition(d)
    if action == "seen":
        return seen(d, str(x.get("shot")))
    if action == "show_whole":
        return show_whole(d, str(x.get("shot")))
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-timeline")
    ap.add_argument("action", choices=["state", "add_source", "place", "move", "trim", "split", "remove", "duplicate", "copy", "lock", "undo", "add_track", "set_track", "reorder", "remove_track", "set_clip", "composition", "seen", "show_whole"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        if not isinstance(x, dict):
            raise SystemExit("Bad request.")
        print(json.dumps({"event": "result", "data": run(a.project, a.action, x)}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except (ValueError, TypeError, OverflowError):
        print(json.dumps({"event": "error", "message": "Bad request."}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
