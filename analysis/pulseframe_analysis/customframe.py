"""Insert a custom frame into the timeline: a new, ordinary shot of a length you choose, placed before or after a shot you pick.

The new shot is a real shot, so it has everything the others have: its prompt, a keyframe, the model and quality choices, takes, review and the
Supervisor. What it shows is up to you: a generated shot (describe it; optionally start from your picture), a colour or gradient card, your own
picture (with a slow camera move) or your own clip. A picture, clip or colour is free; a generated shot is priced and confirmed like any other.

The song keeps its clock: the new shot uses time the song already has. It takes the empty stretch next to the shot first, and only what is
still missing is cut from the neighbouring shot (which keeps at least a second). Nothing is moved later, so the film stays in sync.

  python -m pulseframe_analysis.customframe <state|insert|remove> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

from . import titlecard as T
from .safe import check_id, file_part
from .projectlock import writes

MIN_LEN, MAX_LEN, KEEP = 0.5, 15.0, 1.0
MODES = ("generate", "colour", "text", "picture", "clip")


def emit(**kw) -> None:
    T.emit(**kw)


def _ordered(plan: dict) -> list[tuple[dict, dict]]:
    out = [(sc, s) for sc in plan.get("scenes", []) for s in sc.get("shots", [])]
    return sorted(out, key=lambda x: float(x[1]["start"]))


INHERIT = ("performers", "environment", "wardrobe", "lighting", "continuity")       # what a generated frame takes from its neighbour so the model draws the same people in the same place


def _cast(plan: dict) -> list[str]:
    return [str(c.get("name")) for c in plan.get("characters", []) if c.get("name")]


def state(d: str) -> dict:
    _, plan = T._plan(d)
    order = _ordered(plan)
    shots = []
    for i, (_, s) in enumerate(order):
        near = (s.get("gave") or {}).get("shot") or (order[i - 1][1]["id"] if i else (order[i + 1][1]["id"] if len(order) > 1 else ""))
        shots.append({"id": s["id"], "start": float(s["start"]), "end": float(s["end"]), "intro": bool(s.get("intro")), "custom": bool(s.get("custom")),
                      "performers": list(s.get("performers") or []), "neighbour": near, "generated": bool(s.get("custom") and s.get("visual_prompt"))})
    return {"shots": shots, "min": MIN_LEN, "max": MAX_LEN, "keep": KEEP, "cast": _cast(plan)}


def _copy_assignment(d: str, source: str, target: str) -> None:
    """The set, props and other references turned on for one shot are turned on for the other (the people come through `performers`)."""
    from . import library
    p, lib = library.load(d)
    mine = (lib.get("assign") or {}).get("shots", {}).get(source)
    if mine and (mine.get("add") or mine.get("remove")):
        lib["assign"].setdefault("shots", {})[target] = {"add": list(mine.get("add") or []), "remove": list(mine.get("remove") or [])}
        library.save_library(d, p, lib)


@writes
def give_cast(d: str, shot_id: str, from_shot: str | None = None) -> dict:
    """Give an added, generated frame the same people, place, wardrobe, light and references as a neighbouring shot, so a render shows YOUR cast and not people the model made up."""
    name, plan = T._plan(d)
    order = _ordered(plan)
    pos = next((i for i, (_, s) in enumerate(order) if s["id"] == shot_id), None)
    if pos is None or not order[pos][1].get("custom"):
        raise SystemExit("Only a frame you added can be given its neighbour's people.")
    shot = order[pos][1]
    near = from_shot or (shot.get("gave") or {}).get("shot") or (order[pos - 1][1]["id"] if pos else (order[pos + 1][1]["id"] if len(order) > 1 else ""))
    src = next((s for _, s in order if s["id"] == near), None)
    if not src or src is shot:
        raise SystemExit("There is no neighbouring shot to take the people from.")
    for k in INHERIT:
        if src.get(k):
            shot[k] = src[k]
    shot["revised"] = int(time.time())
    T._write(os.path.join(d, f"{name}.json"), plan)
    _copy_assignment(d, src["id"], shot_id)
    return {"shot": shot_id, "from": src["id"], "performers": list(shot.get("performers") or [])}


@writes
def remove(d: str, shot_id: str) -> dict:
    """Take away a frame added here (or an intro shot): the shot goes, the time it cut from a neighbour is given back, and its take and keyframe are
    let go (the files stay until you clean up). Only shots that were added by you can be removed."""
    name, plan = T._plan(d)
    hit = next(((sc, s) for sc in plan.get("scenes", []) for s in sc.get("shots", []) if s["id"] == shot_id), None)
    if not hit or not (hit[1].get("custom") or hit[1].get("intro")):
        raise SystemExit("Only a frame you added can be removed.")
    scene, shot = hit
    gave = shot.get("gave") or {}
    back = None
    nb = next((s for sc in plan["scenes"] for s in sc["shots"] if s["id"] == gave.get("shot")), None)
    if nb and gave.get("by"):
        by = float(gave["by"])
        if gave.get("side") == "start" and abs(float(nb["start"]) - float(shot["end"])) < 0.01:      # it still touches the shot it was cut from
            nb["start"] = round(float(nb["start"]) - by, 3)
            back = nb
        elif gave.get("side") == "end" and abs(float(nb["end"]) - float(shot["start"])) < 0.01:
            nb["end"] = round(float(nb["end"]) + by, 3)
            back = nb
        if back:
            back["duration_seconds"] = round(float(back["end"]) - float(back["start"]), 3)
            back["revised"] = int(time.time())
    merged = None
    sp = shot.get("split")
    if sp:
        a_shot = next((s for sc in plan["scenes"] for s in sc["shots"] if s["id"] == sp.get("from")), None)
        b_shot = next((s for sc in plan["scenes"] for s in sc["shots"] if s["id"] == sp.get("to")), None)
        jobs_now = (T._read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
        used = any(j.get("shot_id") == sp.get("to") and j.get("state") != "dismissed" for j in jobs_now if isinstance(j, dict))
        if a_shot and b_shot and not used and abs(float(a_shot["end"]) - float(shot["start"])) < 0.01 and abs(float(b_shot["start"]) - float(shot["end"])) < 0.01:
            a_shot["end"] = b_shot["end"]
            a_shot["duration_seconds"] = round(float(a_shot["end"]) - float(a_shot["start"]), 3)
            a_shot["revised"] = int(time.time())
            for sc in plan["scenes"]:
                sc["shots"] = [s for s in sc["shots"] if s["id"] != sp["to"]]
            merged = a_shot["id"]
    scene["shots"] = [s for s in scene["shots"] if s["id"] != shot_id]
    T._write(os.path.join(d, f"{name}.json"), plan)
    for fname, key in (("keyframes.json", name), ("shots.json", None)):
        p = os.path.join(d, fname)
        data = T._read(p, {}) or {}
        box = data.get(key) if key else data
        if isinstance(box, dict) and shot_id in box:
            del box[shot_id]
            T._write(p, data)
    jp = os.path.join(d, "jobs.json")
    from .render import read_jobs
    jobs = read_jobs(jp)
    changed = False
    for j in jobs.get("jobs", []):
        if isinstance(j, dict) and j.get("shot_id") == shot_id and j.get("state") != "dismissed":
            j["state"] = "dismissed"
            changed = True
    if changed:
        T._write(jp, jobs)
    return {"removed": shot_id, "gave_back": ({"shot": back["id"], "by": float(gave["by"])} if back else None), "rejoined": merged}


def _new_id(existing: set[str], neighbour: str) -> str:
    n = 1
    while f"{neighbour}c{n}" in existing:
        n += 1
    return f"{neighbour}c{n}"


def _colour_card(d: str, sid: str, c1: str, c2: str | None) -> str:
    """A 1920x1080 picture (one colour, or a top-to-bottom gradient) in the project; the path inside it."""
    from PIL import Image
    from . import overlays as O
    a = O._hex(str(c1 or "#101820"))
    b = O._hex(str(c2 or c1 or "#101820"))
    col = Image.new("RGB", (1, 2), a)
    col.putpixel((0, 1), b)
    os.makedirs(os.path.join(d, "assets", "refs"), exist_ok=True)
    rel = f"assets/refs/card-{file_part(sid)}.png"
    col.resize((1920, 1080), Image.BILINEAR).save(os.path.join(d, rel))
    return rel


def _place_next(d: str, order: list, pos: int, where: str, need: float):
    """Next to a shot: the empty stretch beside it first, then time cut from that shot (which keeps at least a second). (scene, anchor, start, end, gave)"""
    scene, anchor = order[pos]
    from .library import shot_state
    dur = float(anchor["end"]) - float(anchor["start"])
    if where == "before":
        free = max(0.0, float(anchor["start"]) - (float(order[pos - 1][1]["end"]) if pos > 0 else 0.0))
    else:
        song = T._song_duration(d)
        nxt = float(order[pos + 1][1]["start"]) if pos + 1 < len(order) else (song or float(anchor["end"]))
        free = max(0.0, nxt - float(anchor["end"]))
    take = min(free, need)
    trim = round(need - take, 3)
    if trim > 0:
        if dur - trim < KEEP:
            raise SystemExit(f"{anchor['id']} is only {dur:.1f} s long, so it cannot give up {trim:.1f} s. Choose a shorter frame or a longer shot.")
        if shot_state(d).get(anchor["id"], {}).get("locked"):
            raise SystemExit(f"{anchor['id']} is locked and would have to be shortened. Unlock it first.")
    if where == "before":
        start, end = float(anchor["start"]) - take, float(anchor["start"]) + trim
        if trim:
            anchor["start"] = round(float(anchor["start"]) + trim, 3)
    else:
        start, end = float(anchor["end"]) - trim, float(anchor["end"]) + take
        if trim:
            anchor["end"] = round(float(anchor["end"]) - trim, 3)
    start, end = round(start, 3), round(end, 3)
    gave = {"shot": anchor["id"], "side": "start" if where == "before" else "end", "by": trim} if trim else None
    if trim:
        anchor["duration_seconds"] = round(float(anchor["end"]) - float(anchor["start"]), 3)
        anchor["revised"] = int(time.time())          # its length changed: a take made for the old length is flagged
    return scene, anchor, start, end, gave


def _split_id(existing: set, shot_id: str) -> str:
    n = 1
    while f"{shot_id}b{n}" in existing:
        n += 1
    return f"{shot_id}b{n}"


def _place_at(d: str, plan: dict, order: list, t: float, need: float):
    """At a moment of the song. Between shots or close to a shot's edge it is the same as putting the frame next to that shot. Inside a shot the shot is split: it keeps the part before the
    moment, the frame takes the next stretch, and what is left of the shot (a second or more) becomes a second shot with the same words, to be rendered like any other.
    (scene, anchor, start, end, gave, split)"""
    from .library import shot_state
    if t < 0:
        raise SystemExit("Give a time of 0 seconds or more.")
    song = T._song_duration(d)
    if song and t > song + 0.01:
        raise SystemExit(f"The song ends at {song:.1f} s.")
    inside = next((i for i, (_, s) in enumerate(order) if float(s["start"]) <= t < float(s["end"])), None)
    if inside is None:                                                    # in a gap, or before the first shot, or after the last
        before = [i for i, (_, s) in enumerate(order) if float(s["end"]) <= t]
        after = [i for i, (_, s) in enumerate(order) if float(s["start"]) > t]
        if not before and after:
            return (*_place_next(d, order, after[0], "before", need), None)
        prev = before[-1]
        limit = float(order[after[0]][1]["start"]) if after else (song or t + need)
        room = limit - t
        if room < MIN_LEN:
            return (*_place_next(d, order, prev, "after", need), None)
        scene, anchor = order[prev]
        end = round(t + min(need, room), 3)
        return scene, anchor, round(t, 3), end, None, None
    scene, a = order[inside]
    a0, a1 = float(a["start"]), float(a["end"])
    if t - a0 < KEEP:
        return (*_place_next(d, order, inside, "before", need), None)
    if a1 - t < KEEP:
        return (*_place_next(d, order, inside, "after", need), None)
    if shot_state(d).get(a["id"], {}).get("locked"):
        raise SystemExit(f"{a['id']} is locked and would have to be split. Unlock it first.")
    left = a1 - t - need
    start = round(t, 3)
    split = None
    if left >= KEEP:
        end = round(t + need, 3)
        import copy
        existing = {s["id"] for sc in plan["scenes"] for s in sc["shots"]}
        b = copy.deepcopy(a)
        b.update({"id": _split_id(existing, a["id"]), "start": end, "end": round(a1, 3), "duration_seconds": round(a1 - end, 3), "state": "planned", "revised": int(time.time()), "split_of": a["id"]})
        for k in ("gave", "custom", "intro", "end_state"):
            b.pop(k, None)
        scene["shots"].append(b)
        split = {"from": a["id"], "to": b["id"]}
    else:                                                                  # what would be left is under a second: the frame runs to the end of the shot
        end = round(a1, 3)
        if end - start < MIN_LEN:
            return (*_place_next(d, order, inside, "after", need), None)
    a["end"] = start
    a["duration_seconds"] = round(start - a0, 3)
    a["revised"] = int(time.time())
    if split:
        _copy_assignment(d, a["id"], split["to"])
    return scene, a, start, end, None, split


def _text_card(d: str, sid: str, spec: dict, words: str) -> str:
    """A 1920x1080 card: the words, and an optional second line, over a colour or gradient (or a picture of yours); the path inside the project."""
    import shutil
    bg = {"type": "picture", "picture": str(spec.get("file"))} if (spec.get("background") == "picture" and spec.get("file")) else {"type": "colour", "color": spec.get("color") or "#101820", "color2": spec.get("color2") or spec.get("color") or "#101820"}
    card = {"title": words, "subtitle": T._text(spec.get("subtitle"), T.MAX_SUB), "color": spec.get("text_color") or "#ffffff", "size": spec.get("size") or 0.09,
            "background": bg, "start": 0, "end": 2}
    if spec.get("font"):
        card["font"] = spec["font"]
    made = T.preview(d, card, 1920, 1080)["path"]
    os.makedirs(os.path.join(d, "assets", "refs"), exist_ok=True)
    rel = f"assets/refs/card-{file_part(sid)}.png"
    shutil.copy2(os.path.join(d, made), os.path.join(d, rel))
    return rel


@writes
def insert(d: str, spec: dict) -> dict:
    mode = spec.get("mode", "generate")
    if mode not in MODES:
        raise SystemExit("Choose generated, colour, text, picture or clip.")
    where = spec.get("where", "after")
    if where not in ("before", "after"):
        raise SystemExit("Choose before or after the shot.")
    try:
        need = float(spec.get("length"))
    except (TypeError, ValueError):
        raise SystemExit("Give the frame a length in seconds.")
    if not (MIN_LEN <= need <= MAX_LEN):
        raise SystemExit(f"A frame lasts between {MIN_LEN:g} and {MAX_LEN:g} seconds.")
    prompt = T._text(spec.get("prompt"), T.MAX_PROMPT)
    tag = spec.get("instrument_insert") if isinstance(spec.get("instrument_insert"), dict) else None      # a cutaway the instrument check suggested (instruments.py)
    if mode == "generate" and not prompt:
        raise SystemExit("Describe what the frame should show.")
    words = T._text(spec.get("text"), T.MAX_TITLE)
    if mode == "text" and not words:
        raise SystemExit("Write the words for the card.")
    file = str(spec.get("file") or spec.get("picture") or "")
    if mode in ("picture", "clip") and not file:
        raise SystemExit("Choose the picture." if mode == "picture" else "Choose the clip.")
    if mode in ("picture", "clip"):                      # refuse a wrong kind of file before anything is changed
        from . import media
        if not os.path.isfile(file):
            raise SystemExit("That file can't be found.")
        if media.media_kind(file) != ("image" if mode == "picture" else "video"):
            raise SystemExit("Choose a picture (PNG, JPG or WebP)." if mode == "picture" else "Choose a video clip (MP4, MOV, WebM).")
    name, plan = T._plan(d)
    order = _ordered(plan)
    if spec.get("shot") is not None and any(s["id"] == spec.get("shot") for _, s in order):
        check_id(spec.get("shot"))                          # an id that could be a path is refused before anything is changed
    split = None
    at = spec.get("at")
    if at not in (None, ""):
        try:
            t_at = float(at)
        except (TypeError, ValueError):
            raise SystemExit("Give the time in seconds.")
        scene, anchor, start, end, gave, split = _place_at(d, plan, order, t_at, need)
    else:
        pos = next((i for i, (_, s) in enumerate(order) if s["id"] == spec.get("shot")), None)
        if pos is None:
            raise SystemExit("Choose the shot to put the frame next to.")
        scene, anchor, start, end, gave = _place_next(d, order, pos, where, need)
    trim = float((gave or {}).get("by") or 0)
    existing = {s["id"] for sc in plan["scenes"] for s in sc["shots"]}
    sid = _new_id(existing, anchor["id"])
    what = {"generate": prompt, "colour": "A plain colour card.", "text": f"A card that reads: {words}", "picture": "Your own picture.", "clip": "Your own clip."}[mode]
    shot = {"id": sid, "scene": scene.get("number", 1), "number": 0, "start": start, "end": end, "duration_seconds": round(end - start, 3),
            "source_shots": [], "beats": [what], "dropped_beats": [], "purpose": ("A cutaway to the instrument being played" if tag else "A frame added by you"), "performers": [], "emotion": "",
            "performance_intensity": 3, "performance": "", "expression": "", "movement": "", "framing": ("Extreme close-up" if tag else "Wide"), "lens": "", "camera_movement": "",
            "camera_energy": "gentle", "lighting": "", "environment": "", "wardrobe": "", "continuity": "", "sync_event": "",
            "visual_prompt": (prompt.rstrip(". ") + ". No text, no letters, no logos.") if mode == "generate" else "",
            "renderer": "auto", "state": "planned", "revised": int(time.time()), "custom": True}
    if tag:
        shot["instrument_insert"] = {"instrument": str(tag.get("instrument") or "")[:40], "for_shot": str(tag.get("for_shot") or "")[:60]}
    if gave:
        shot["gave"] = gave
    if split:
        shot["split"] = split
    cast = spec.get("cast", "same")
    if mode == "generate":                  # a generated frame is a picture of somebody somewhere: by default the people and place of the shot it sits next to
        if isinstance(cast, list):
            known = {n.lower(): n for n in _cast(plan)}
            shot["performers"] = [known[str(n).lower()] for n in cast if str(n).lower() in known]
            for k in INHERIT[1:]:
                if anchor.get(k):
                    shot[k] = anchor[k]
        elif cast != "none":
            for k in INHERIT:
                if anchor.get(k):
                    shot[k] = anchor[k]
    scene["shots"].append(shot)
    scene["shots"].sort(key=lambda s: float(s["start"]))
    scene["start"] = min(float(scene.get("start", start)), start)
    scene["end"] = max(float(scene.get("end", end)), end)
    # files first, so a refusal (a bad picture) leaves the plan untouched
    keyframe = rel = None
    if mode == "generate" and file:
        rel = T._picture(d, file)
        from PIL import Image
        png = f"assets/refs/frame-{file_part(sid)}.png"
        os.makedirs(os.path.join(d, "assets", "refs"), exist_ok=True)
        with Image.open(os.path.join(d, rel)) as im:
            im.convert("RGB").save(os.path.join(d, png))
        keyframe = "project:" + png
    if mode == "colour":
        rel = _colour_card(d, sid, spec.get("color"), spec.get("color2"))
    if mode == "text":
        rel = _text_card(d, sid, spec, words)
    T._write(os.path.join(d, f"{name}.json"), plan)
    if keyframe:
        kp = os.path.join(d, "keyframes.json")
        kf = T._read(kp, {}) or {}
        kf.setdefault(name, {})[sid] = keyframe
        T._write(kp, kf)
    if mode == "generate" and cast != "none":
        _copy_assignment(d, anchor["id"], sid)
    if mode in ("picture", "clip", "colour", "text"):
        from . import media
        src = os.path.join(d, rel) if rel else file
        motion = "none" if mode == "colour" else (spec.get("motion") or ("none" if mode == "text" else "zoom_in"))
        media.import_media(d, sid, src, motion)
    return {"shot": sid, "plan": name, "start": start, "end": end, "trimmed": ({"shot": anchor["id"], "by": trim} if trim else None), "split": split, "mode": mode,
            "keyframe": bool(keyframe), "performers": list(shot.get("performers") or [])}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-customframe")
    ap.add_argument("action", choices=["state", "insert", "remove", "cast"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        emit(event="result", data=state(a.project) if a.action == "state" else insert(a.project, x) if a.action == "insert"
             else give_cast(a.project, str(x.get("shot") or ""), x.get("from") or None) if a.action == "cast" else remove(a.project, str(x.get("shot") or "")))
        return 0
    except SystemExit as e:
        emit(event="error", message=str(e))
        return 1
    except Exception as e:
        emit(event="error", message=f"{type(e).__name__}: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
