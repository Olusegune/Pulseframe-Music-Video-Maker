"""One answer to "what is this shot directed to do?", read from the records that already exist. It stores nothing and changes nothing.

Every value says where it came from:
  you       you wrote or chose it
  accepted  a proposal from the AI brain that was saved
  plan      the shot plan (the Director wrote it; you may have edited it)
  inferred  worked out by the app (a keyword read, an automatic blocking or mode)
A value nobody has given is left out and named in "missing": nothing is invented to fill a gap.
"""
from __future__ import annotations

import json
import os

SOURCE_LABEL = {"you": "your choice", "accepted": "accepted proposal", "plan": "shot plan", "inferred": "worked out"}
_FROM = {"you": "you", "ai": "accepted", "director": "accepted", "keywords": "inferred"}
NEEDED = (("inner", "what is felt"), ("outer", "what is shown"), ("response", "timed action"), ("camera", "camera"))


def _clean(v, n: int = 240) -> str:
    return " ".join(str(v).split())[:n] if isinstance(v, str) else ""


def resolve(d: str, shot: dict) -> dict:
    from . import acting, continuity, performance_craft as craft, performance_director as pd
    fields: list[dict] = []

    def put(key: str, label: str, value, source: str) -> None:
        text = _clean(value)
        if text and not any(f["key"] == key for f in fields):         # the first answer wins: callers ask in order of authority
            fields.append({"key": key, "label": label, "value": text, "source": source})

    people = [p for p in shot.get("performers") or [] if isinstance(p, str)]
    try:
        start, end = float(shot["start"]), float(shot["end"])
    except (KeyError, TypeError, ValueError):
        start, end = 0.0, 0.0
    s = pd.load(d)
    segment = next((r for r in s["emotion_map"] if r["start"] < end and r["end"] > start), None)

    mode = craft.mode_for_shot(d, shot)
    put("mode", "Kind of moment", mode["label"], "you" if mode["source"] == "you" else "inferred")
    put("purpose", "Purpose", shot.get("purpose"), "plan")
    if segment:
        put("purpose", "Purpose", segment["meaning"], _FROM[segment["source"]])

    for key, label in (("inner", "Felt"), ("outer", "Shown")):
        mine = [(n, s["profiles"][n]) for n in people if s["profiles"].get(n, {}).get(key)]
        if mine:
            sources = {_FROM[p["source"]] for _, p in mine}
            put(key, label, "; ".join(f"{n}: {p[key]}" for n, p in mine), sources.pop() if len(sources) == 1 else "accepted")
        elif segment:
            put(key, label, segment["felt" if key == "inner" else "shown"], _FROM[segment["source"]])
    put("inner", "Felt", shot.get("emotion"), "plan")

    stored = acting.load(d)["beats"].get(str(shot.get("id"))) or {}
    beats = [{"t0": b["t0"], "t1": b["t1"], "what": b["what"], "eyes": b.get("eyes", ""), "hold": False, "source": _FROM.get(stored.get("source"), "you")}
             for b in acting.clean_beats(stored.get("beats"), max(0.5, end - start))]
    if not beats:
        beats = [{"t0": b["rel_t0"], "t1": b["rel_t1"], "what": b["action"] or ("holds still" if b["hold"] else "a silent beat"), "eyes": b["eyes"], "hold": b["hold"],
                  "source": _FROM[b["source"]], "intention": b["intention"], "lyric": b["lyric"]} for b in pd.shot_beats(d, shot)]
    if beats:
        first, last = beats[0], beats[-1]
        line = next((l for l in pd._lines(d) if first.get("lyric") is not None and l["index"] == first["lyric"]), None)
        if line:
            put("trigger", "Set off by", f"the line \u201c{line.get('text', '')}\u201d", first["source"])
        put("trigger", "Set off by", first.get("intention"), first["source"])
        put("response", "Does", first["what"], first["source"])
        if len(beats) > 1:
            put("ending", "Ends", last["what"], last["source"])
        put("gaze", "Looks", "; ".join(b["eyes"] for b in beats if b["eyes"]), first["source"])
    put("response", "Does", shot.get("performance"), "plan")
    put("expression", "Face", shot.get("expression"), "plan")
    put("movement", "Body", shot.get("movement"), "plan")
    put("gaze", "Looks", shot.get("gaze"), "plan")

    scene = continuity._scene_of(d, shot)
    if scene:
        block = scene.get("blocking") or {}
        here = [f"{n} screen-{block[n]['side']}, facing {block[n]['facing']}" for n in people if n in block]
        put("staging", "Places", "; ".join(here), "inferred" if scene.get("auto") else "you")
    put("camera", "Camera", ", ".join(_clean(shot.get(k), 80) for k in ("framing", "camera_movement", "camera") if _clean(shot.get(k), 80)), "plan")
    put("focus", "Focus", shot.get("focus"), "plan")
    put("light", "Light", shot.get("lighting"), "plan")
    if scene:
        put("light", "Light", scene.get("light"), "inferred" if scene.get("auto") else "you")

    return {"shot": shot.get("id"), "start": round(start, 2), "end": round(end, 2), "people": people, "fields": [{**f, "from": SOURCE_LABEL[f["source"]]} for f in fields],
            "beats": [{k: b[k] for k in ("t0", "t1", "what", "hold", "source")} for b in beats], "references": _pictures(d, shot, people),
            "missing": [words for key, words in NEEDED if people and not any(f["key"] == key for f in fields)]}


def _pictures(d: str, shot: dict, people: list[str]) -> list[dict]:
    """The performers' pictures that were marked as an expression or a pose."""
    try:                                             # read the file itself: library.load upgrades old projects by writing them, and looking must write nothing
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            project = json.load(f)
        items = [i for i in project["library"]["items"] if isinstance(i, dict)]
    except (OSError, ValueError, KeyError, TypeError):
        return []
    names = {p.lower() for p in people}
    return [{"name": it.get("name", ""), "role": role, "file": f}
            for it in items if it.get("kind") == "character" and str(it.get("name", "")).lower() in names
            for f, role in (it.get("roles") or {}).items() if role in ("expression", "pose")][:8]


def settled(resolved: dict) -> dict:
    """The values someone actually decided, for the reviewer: a guess of the app's is not something to judge a take against."""
    return {f["key"]: f["value"] for f in resolved["fields"] if f["source"] != "inferred" and f["key"] in ("inner", "outer", "trigger", "ending", "gaze")}
