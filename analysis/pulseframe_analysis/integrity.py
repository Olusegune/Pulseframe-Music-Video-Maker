"""Render Integrity: does what a shot is meant to show survive into the take and into the film?

The Exit Plan's embrace shot listed about twelve actions (walks down the hallway, kneels, waits, the child moves closer, they embrace, the bag slips) for thirteen seconds. Its one keyframe and
its prompt described only the last moment, so the video model started there: every frame of the take was the embrace, and the export dutifully kept 13 of its 14 seconds. Nothing was
truncated at export. The shot was lost before a cent was spent, and nothing said so. This module says so, free, before rendering, and after:

  table      per shot: the seconds intended, in the take, used by the film, left out, held; and the actions it lists
  coverage   per shot: how many actions it lists for its time; whether its picture prompt describes only a LATER moment than the shot starts with
  start_end  repair: describe the shot's first moment as its start and its last as its end picture (the Start and End frames), keeping the original wording
  split      repair: cut the shot into shots of a few actions each, in order, keeping every word and the song's clock
  survival   optional, with a vision model (a local one is free; a cloud one is priced first): a few frames of a finished take read against the actions, in order

Pixel measurements cannot tell whether a story action happened (a camera push changes every pixel), so there is no free proxy for survival; the free part is the arithmetic and the prompt check.
Deliberate choices (a take window you chose, a held frame) are never changed.

  python -m pulseframe_analysis.integrity <table|coverage|start_end|split|survival> <project> [--data '{...}']
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys
import time

from . import fit as fitmod
from .shothistory import tracked
from .projectlock import writes

# sentences that tell the camera, the music or the editor what to do rather than what happens
INSTRUCTION = re.compile(r"^(?:the )?(?:camera|music|lens|cut\b|fade|dissolve|transition|sfx|audio|sound)|^(?:no|hold|do not|don'?t|keep|let the)\b|^location:|^\(", re.I)
STOP = set("this that with from they them then than into onto over under near very just also while when where which their there have been will would could should about after before again against through between during until does doing done each other some such only more most".split())
CROWDED_PER_ACTION_S = 1.8         # fewer seconds than this for each listed action: too many things for the time
MIN_ACTIONS = 4
MIN_PART_S = 2.5
TARGET_ACTIONS_PER_PART = 4


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _plan(d: str) -> tuple[str, dict]:
    name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    return name, _read(os.path.join(d, f"{name}.json"), {"scenes": []}) or {"scenes": []}


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'(])", re.sub(r"\s+", " ", text or "")) if s.strip()]


def is_action(s: str) -> bool:
    words = re.findall(r"[A-Za-z']+", s)
    heading = bool(re.search(r"\s[—–]\s", s)) and len(words) <= 6 or bool(re.match(r"(?i)(?:int|ext)", s.strip()))        # "Childhood Home — Memory Space." is a place, not an action
    return len(words) >= 3 and not INSTRUCTION.match(s.strip()) and not heading


def actions_of(text: str) -> list[str]:
    """The things that happen in a shot's text, one per sentence that says what someone or something does."""
    return [s for s in sentences(text) if is_action(s)]


def _words(text: str, drop: set[str]) -> set[str]:
    return {w for w in re.findall(r"[a-z]{4,}", (text or "").lower()) if w not in STOP and w not in drop}


def shot_text(shot: dict) -> str:
    return " ".join(str(b) for b in shot.get("beats") or []) or str(shot.get("description") or "")


def coverage_of(shot: dict) -> dict:
    """{actions, seconds, per_action, crowded, later, issues[]} for one shot. Pure."""
    acts = actions_of(shot_text(shot))
    secs = max(0.0, float(shot["end"]) - float(shot["start"]))
    per = secs / len(acts) if acts else None
    crowded = len(acts) >= MIN_ACTIONS and per is not None and per < CROWDED_PER_ACTION_S
    later = False
    if len(acts) >= MIN_ACTIONS and shot.get("visual_prompt"):
        # which listed actions does the picture prompt actually describe? Words are compared by their first five letters (embrace, embraces), and only words that belong to ONE of the
        # actions count (a word in every sentence says nothing about which moment it is). A prompt that hits nothing before the half-way point describes a later moment than the shot starts with.
        names = {w for n in shot.get("performers") or [] for w in re.findall(r"[a-z]{3,}", str(n).lower())}
        stems = [{w[:5] for w in _words(x, names)} for x in acts]
        df: dict[str, int] = {}
        for st in stems:
            for w in st:
                df[w] = df.get(w, 0) + 1
        vp = {w[:5] for w in _words(shot["visual_prompt"], names)}
        hits = [i for i, st in enumerate(stems) if {w for w in st if df[w] <= 1} & vp]
        later = bool(hits) and min(hits) >= len(acts) * 0.5
    issues = []
    if crowded:
        issues.append({"kind": "crowded", "text": f"{len(acts)} actions in {secs:.1f} s is about {per:.1f} s for each: a generated clip cannot show them all."})
    if later:
        issues.append({"kind": "later", "text": "The picture prompt describes only the last moment, so the video starts from there and the first actions never happen."})
    return {"actions": len(acts), "seconds": round(secs, 2), "per_action": round(per, 2) if per else None, "crowded": crowded, "later": later, "issues": issues}


def coverage(d: str) -> dict:
    """Every shot with something to look at: {shots: [{shot, scene, actions, seconds, per_action, issues, repairs}], flagged}."""
    _, plan = _plan(d)
    out = []
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            c = coverage_of(sh)
            if c["issues"]:
                repairs = (["start_end"] if c["later"] else []) + (["split"] if c["crowded"] and c["seconds"] >= 2 * MIN_PART_S else [])
                out.append({"shot": sh["id"], "scene": sc.get("number"), **c, "repairs": repairs})
    return {"shots": out, "flagged": len(out)}


def table(d: str) -> dict:
    """The accounting for every shot: intended seconds, the take's seconds, the seconds the film uses, what is left out, what is held, the actions listed, and what is wrong."""
    rows = fitmod.analyze(d)["rows"]
    _, plan = _plan(d)
    by = {sh["id"]: sh for sc in plan.get("scenes", []) for sh in sc.get("shots", [])}
    flagged = {c["shot"]: c for c in coverage(d)["shots"]}
    out = []
    for r in rows:
        pl, tk = r.get("plan") or {}, r.get("take") or {}
        c = flagged.get(r["shot"]) or coverage_of(by[r["shot"]]) if r["shot"] in by else {}
        issues = list(c.get("issues") or [])
        if "no_take" in r["flags"]:
            issues.append({"kind": "no_take", "text": "No take yet: the film shows a storyboard card."})
        if pl and pl.get("frozen_s", 0) > fitmod.TOLERANCE_S:
            issues.append({"kind": "held", "text": f"The take is {pl['frozen_s']:.1f} s short of the shot, so its last picture is held."})
        if pl and pl.get("unused_s", 0) > 1.5:
            issues.append({"kind": "left_out", "text": f"{pl['unused_s']:.1f} s of the take is left out."})
        out.append({"shot": r["shot"], "scene": r.get("scene"), "intended_s": r["slot_s"], "take_s": tk.get("seconds"), "used_s": pl.get("used_s"), "left_out_s": pl.get("unused_s"), "held_s": pl.get("frozen_s"),
                    "model": tk.get("model"), "actions": c.get("actions"), "issues": issues})
    return {"shots": out, "with_issues": sum(1 for r in out if r["issues"]), "intended_s": round(sum(r["intended_s"] for r in out), 1)}


# ---------------------------------------------------------------- repairs

def _find(plan: dict, shot_id: str):
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            if sh["id"] == shot_id:
                return sc, sh
    raise SystemExit(f"There is no shot {shot_id}.")


@writes
@tracked("Start and end frames from the actions", lambda d, shot, *a, **k: [shot])
def start_end(d: str, shot: str) -> dict:
    """Describe the shot's first moment as its start picture and its last as its end picture, so the video moves from one to the other. The original picture prompt is kept on the shot."""
    from . import frames
    from .titlecard import _write
    name, plan = _plan(d)
    _, sh = _find(plan, shot)
    acts = actions_of(shot_text(sh))
    if len(acts) < 2:
        raise SystemExit("This shot lists fewer than two actions: there is nothing to move between.")
    k = max(1, len(acts) // 3)
    first, last = " ".join(acts[:k]), " ".join(acts[-k:])
    sh.setdefault("visual_prompt_before", sh.get("visual_prompt") or "")
    sh["visual_prompt"] = f"The first moment of the shot: {first}"[:900]
    sh["revised"] = int(time.time())                      # a picture or take made before this is flagged as made for the old wording
    _write(os.path.join(d, f"{name}.json"), plan)
    frames.set_(d, shot, {"end_mode": "own", "end_state": f"The last moment of the shot: {last}"[:1900]})
    return {"shot": shot, "start": first, "end": last, "actions": len(acts)}


def _snap(t: float, beats: list[float]) -> float:
    near = min(beats, key=lambda b: abs(b - t)) if beats else t
    return near if abs(near - t) <= 0.4 else t


@writes
@tracked("Split a shot by its actions", lambda d, shot, *a, **k: [shot])
def split(d: str, shot: str, parts: int | None = None) -> dict:
    """Cut a crowded shot into shots of a few actions each, in order. Every sentence is kept (instructions stay with the action before them), the song's clock is kept (nothing after moves), and the
    first part keeps the original id; the others are `<id>s2`, `<id>s3`. The old take and keyframe stay with the first part and are flagged as made for the old length."""
    from .titlecard import _write
    name, plan = _plan(d)
    sc, sh = _find(plan, shot)
    sents = sentences(shot_text(sh))
    acts = [s for s in sents if is_action(s)]
    secs = float(sh["end"]) - float(sh["start"])
    n = parts or max(2, -(-len(acts) // TARGET_ACTIONS_PER_PART))
    n = max(2, min(n, int(secs // MIN_PART_S) or 2, len(acts)))
    if len(acts) < 2 or secs < 2 * MIN_PART_S:
        raise SystemExit("This shot is too short, or lists too few actions, to split into shots that can each be seen.")
    per = -(-len(acts) // n)
    groups: list[list[str]] = [[]]
    count = 0
    for s in sents:
        if is_action(s):
            if count and count % per == 0 and len(groups) < n:
                groups.append([])
            count += 1
        groups[-1].append(s)
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    beats = sorted(float(b) for b in sm.get("beats") or [])
    weights = [max(1, sum(1 for s in g if is_action(s))) for g in groups]
    cuts, acc = [float(sh["start"])], 0
    for w in weights[:-1]:
        acc += w
        t = _snap(float(sh["start"]) + secs * acc / sum(weights), beats)
        cuts.append(round(min(max(t, cuts[-1] + MIN_PART_S), float(sh["end"]) - MIN_PART_S * (len(groups) - len(cuts))), 3))
    cuts.append(float(sh["end"]))
    taken = {x["id"] for c in plan["scenes"] for x in c["shots"]}
    made = []
    for i, (g, a, b) in enumerate(zip(groups, cuts[:-1], cuts[1:])):
        text = " ".join(g)
        new = copy.deepcopy(sh) if i else sh
        if i:
            new["id"] = f"{shot}s{i + 1}"
            while new["id"] in taken:
                new["id"] += "x"
            taken.add(new["id"])
            new.pop("fit", None)
        new.update({"start": round(a, 3), "end": round(b, 3), "duration_seconds": round(b - a, 3), "beats": [text], "description": text, "visual_prompt": text[:900],
                    "split_of": shot, "revised": int(time.time()), "source_shots": sh.get("source_shots") or [shot]})
        new["sync_accents"] = [x for x in (sh.get("sync_accents") or []) if a <= x < b]
        if i:
            made.append(new)
    idx = sc["shots"].index(sh)
    sc["shots"][idx + 1:idx + 1] = made
    _write(os.path.join(d, f"{name}.json"), plan)
    return {"shot": shot, "into": [shot] + [m["id"] for m in made], "times": [[round(a, 2), round(b, 2)] for a, b in zip(cuts[:-1], cuts[1:])], "actions": [sum(1 for s in g if is_action(s)) for g in groups]}


# ---------------------------------------------------------------- optional: do the actions appear in the take (a vision model)

SCHEMA = {"type": "object", "additionalProperties": False, "required": ["seen", "verdict", "detail"],
          "properties": {"seen": {"type": "array", "items": {"type": "boolean"}, "description": "for each listed action, in order: is it visible in the frames, in the right order"},
                         "verdict": {"type": "string", "enum": ["all_present", "some_missing", "most_missing", "unclear"]}, "detail": {"type": "string"}}}
SYSTEM = ("You check whether the actions a shot was meant to show actually happen in a finished video clip. You are given the actions in order and frames from the clip in time order. "
          "For each action say whether it is visible in the frames (and in a believable order). Judge only what the frames show. If the frames are too similar to tell, say unclear.")


def survival(d: str, shot: str, client=None, model: str | None = None) -> dict:
    """Frames of the shot's take in use, read against the actions it lists. Costs a vision model call (free with a local model); the app shows that before it runs."""
    from .library import chosen_take, shot_state
    from .lipsync_check import _frame
    from .render import Store
    name, plan = _plan(d)
    _, sh = _find(plan, shot)
    t = chosen_take(d, shot, name, Store(d).jobs, shot_state(d))
    if not t or t.get("media_kind") == "image":
        raise SystemExit("This shot has no video take to look at yet.")
    acts = actions_of(shot_text(sh))
    if len(acts) < 2:
        raise SystemExit("This shot lists fewer than two actions to look for.")
    video = os.path.join(d, t["output"])
    secs = fitmod.media_seconds(video, d) or float(sh["end"]) - float(sh["start"])
    content = [{"type": "input_text", "text": "Actions the shot should show, in order:\n" + "\n".join(f"{i + 1}. {a}" for i, a in enumerate(acts)) + "\nFrames from the clip, in time order:"}]
    n = 0
    for f in (0.04, 0.18, 0.33, 0.48, 0.63, 0.78, 0.93):
        b = _frame(video, secs * f)
        if b:
            content += [{"type": "input_text", "text": f"At {secs * f:.1f} s:"}, {"type": "input_image", "image_url": f"data:image/jpeg;base64,{b}"}]
            n += 1
    if n < 4:
        raise SystemExit("The take could not be read as video.")
    if client is None:
        from .director import DEFAULT_MODEL, resolve_model
        from .llm import client as brain
        client = brain()
        model = resolve_model(client, DEFAULT_MODEL, vision=True)
    r = client.responses.create(model=model, input=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": content}],
                                text={"format": {"type": "json_schema", "name": "survival", "schema": SCHEMA, "strict": True}})
    out = json.loads(r.output_text)
    seen = (out.get("seen") or [])[:len(acts)]
    return {"shot": shot, "actions": acts, "seen": seen + [False] * (len(acts) - len(seen)), "verdict": out["verdict"], "detail": out["detail"], "frames": n, "model": model}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-integrity")
    ap.add_argument("action", choices=["table", "coverage", "start_end", "split", "survival"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        sid = str(x.get("shot") or "")
        res = {"table": lambda: table(a.project), "coverage": lambda: coverage(a.project), "start_end": lambda: start_end(a.project, sid), "split": lambda: split(a.project, sid, x.get("parts")),
               "survival": lambda: survival(a.project, sid)}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
