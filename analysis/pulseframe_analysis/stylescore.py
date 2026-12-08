"""Does every shot wear the film's look? A measured check, run on keyframes before any video is paid for.

A look is words, and an image or video model drifts back to realism on close-ups and on shots whose references are photographic. This reads each approved keyframe with a vision
model against the look's description and against "anchor" frames (the keyframes that show the look best), gives it a 0-10 style score, and names the ones that drift.

  status   the stored scores and anchors (free)
  count    how many keyframes would be scored (free, for the price line)
  run      score the approved keyframes (a few cents of vision calls); picks anchors when none are set
  anchors  set the anchor frames by hand: {"anchors": ["keyframes/..png", ...]} (or {"auto": true})
  (remake is keyframeset.style_remake_run: new keyframes for the drifting shots, each shown the anchors, priced and asked first by the shell)

Scores live in `stylescore.json` in the project. Nothing here changes an approved keyframe: a remade picture only replaces the old one once it scores better and you approve it
(`apply`), and the old one stays among the options.

  python -m pulseframe_analysis.stylescore <status|count|run|anchors> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
from .projectlock import writes
from .projectlock import locked
from .projectlock import replace_keeping_damaged

THRESHOLD = 7.0          # below this a keyframe is said to drift
MAX_ANCHORS = 3
MAX_REMAKE = 12

SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["score", "drift", "fix"],
    "properties": {"score": {"type": "number"}, "drift": {"type": "string"}, "fix": {"type": "string"}},
}
SYSTEM = """You judge whether one frame of an animated music video wears the film's art style.
You are told the style in words, and shown the frame (and, when given, reference frames that show the style correctly).
Score the frame 0 to 10 for how fully it is IN that style: 10 = indistinguishable from the reference frames' rendering (same materials, painterly or stylised finish, light and colour language);
7 = clearly in the style with small slips; 4 = drifting toward a photograph or a generic render; 0 = not in the style at all.
Judge rendering only (surface, material, lighting, finish), never the story, faces or composition.
`drift` is one sentence on what departs from the style (empty if nothing). `fix` is one instruction for a redraw that brings it back (empty if the score is 8 or more)."""


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, data) -> None:
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _path(d: str) -> str:
    return os.path.join(d, "stylescore.json")


def load(d: str) -> dict:
    s = _read(_path(d), {})
    s = s if isinstance(s, dict) else {}
    s.setdefault("scores", {})
    s.setdefault("anchors", [])
    return s


def _num(x, default=None):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return default
    return default if v != v else max(0.0, min(10.0, v))        # NaN is "unknown"; the range is 0..10


def _safe_rel(d: str, rel) -> str | None:
    """A project-relative image path that stays inside the project and exists; anything else is None."""
    if not isinstance(rel, str) or not rel or os.path.isabs(rel):
        return None
    full = os.path.normpath(os.path.join(d, rel))
    root = os.path.normpath(d)
    if os.path.commonpath([root, full]) != root or not os.path.isfile(full):
        return None
    return rel.replace("\\", "/")


def approved(d: str) -> dict[str, str]:
    """{shot: project-relative keyframe} for every shot with an approved keyframe that is on disk."""
    from . import library
    plan_name, plan = library._plan(d)           # noqa: SLF001
    kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(plan_name, {})
    out = {}
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            rel = _safe_rel(d, str(kfs.get(sh["id"]) or "").removeprefix("project:"))
            if rel:
                out[sh["id"]] = rel
    return out


def pick_anchors(scores: dict, n: int = MAX_ANCHORS) -> list[str]:
    """The n best-scoring keyframes' pictures, best first. Pure."""
    ranked = sorted(((v["score"], v["image"]) for v in scores.values() if _num(v.get("score")) is not None and v.get("image")), key=lambda t: (-t[0], t[1]))
    return [img for _, img in ranked[:n]]


def drifting(scores: dict, threshold: float = THRESHOLD) -> list[str]:
    """Shot ids scoring below the threshold, worst first. Unscored shots are not listed. Pure."""
    bad = [(v["score"], sid) for sid, v in scores.items() if _num(v.get("score")) is not None and v["score"] < threshold]
    return [sid for _, sid in sorted(bad)]


def _b64(path: str, width: int = 768) -> str | None:
    try:
        from PIL import Image
        import io
        im = Image.open(path).convert("RGB")
        if im.width > width:
            im = im.resize((width, round(im.height * width / im.width)))
        b = io.BytesIO()
        im.save(b, "JPEG", quality=80)
        return base64.b64encode(b.getvalue()).decode()
    except Exception:                                           # noqa: BLE001
        return None


def look_words(d: str) -> str:
    from . import render
    project = _read(os.path.join(d, "project.json"), {}) or {}
    look = render.resolve_look(project)
    return f"{look.get('prompt', '')} Never: {look.get('avoid', '')}".strip()


def _plain(x) -> str:
    """The vision model's words become a prompt note later, so they are kept short and plain: no links, markup or control characters."""
    s = re.sub(r"[\x00-\x1f\x7f]+", " ", str(x or ""))
    s = re.sub(r"(?i)\b(?:https?|ftp|file|javascript)\s*:\S*|www\.\S+", " ", s)
    return re.sub(r"\s+", " ", re.sub(r"[<>`{}\[\]]", " ", s)).strip()[:300]


def score_one(d: str, rel: str, anchors: list[str], words: str, client, model: str) -> dict:
    content = [{"type": "input_text", "text": f"The style: {words}"}]
    for a in anchors:
        b = _b64(os.path.join(d, a))
        if b:
            content += [{"type": "input_text", "text": "A reference frame that shows the style correctly:"}, {"type": "input_image", "image_url": f"data:image/jpeg;base64,{b}"}]
    b = _b64(os.path.join(d, rel))
    if not b:
        return {"score": None, "drift": "The picture could not be read.", "fix": ""}
    content += [{"type": "input_text", "text": "The frame to judge:"}, {"type": "input_image", "image_url": f"data:image/jpeg;base64,{b}"}]
    r = client.responses.create(model=model, input=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": content}],
                                text={"format": {"type": "json_schema", "name": "stylescore", "schema": SCHEMA, "strict": True}})
    out = json.loads(r.output_text)
    return {"score": _num(out.get("score")), "drift": _plain(out.get("drift")), "fix": _plain(out.get("fix"))}


def status(d: str) -> dict:
    s = load(d)
    return {"scores": s["scores"], "anchors": s["anchors"], "drifting": drifting(s["scores"]), "threshold": THRESHOLD,
            "scored": sum(1 for v in s["scores"].values() if _num(v.get("score")) is not None)}


def count(d: str) -> dict:
    return {"keyframes": len(approved(d))}


def run(d: str, shots: list[str] | None = None) -> dict:
    from .director import DEFAULT_MODEL, openai_error, resolve_model
    from .llm import client as brain
    kf = approved(d)
    ids = [s for s in kf if not shots or s in shots]
    if not ids:
        return {"scored": 0, "note": "No approved keyframes to score yet."}
    c = brain()
    model = resolve_model(c, DEFAULT_MODEL, vision=True)
    s = load(d)
    words = look_words(d)
    anchors = [a for a in (_safe_rel(d, x) for x in s["anchors"]) if a]
    errors, done, scored = [], 0, {}
    for i, sid in enumerate(ids):
        print(json.dumps({"event": "progress", "stage": f"checking the look of {sid}", "progress": round(i / len(ids), 3)}), flush=True)
        try:
            res = score_one(d, kf[sid], [a for a in anchors if a != kf[sid]], words, c, model)
        except Exception as e:                                  # noqa: BLE001
            errors.append(f"{sid}: {openai_error(e)}")
            if len(errors) >= 2 and not done:
                break
            continue
        done += 1
        s["scores"][sid] = scored[sid] = {**res, "image": kf[sid], "model": model}
    with locked(d):
        s = load(d)                                           # as it is now: reference pictures may have been chosen meanwhile
        s["scores"].update(scored)
        if not s["anchors"] or (not anchors and s["scores"]):
            s["anchors"] = pick_anchors(s["scores"])
        _write(_path(d), s)
    return {**status(d), "checked": done, "of": len(ids), "errors": errors, "model": model}


@writes
def set_anchors(d: str, x: dict) -> dict:
    s = load(d)
    if x.get("auto"):
        s["anchors"] = pick_anchors(s["scores"])
    else:
        picked = [a for a in (_safe_rel(d, r) for r in (x.get("anchors") or [])) if a][:MAX_ANCHORS]
        if not picked:
            raise SystemExit("Choose one to three pictures that are inside this project.")
        s["anchors"] = picked
    _write(_path(d), s)
    return status(d)


def anchor_refs(d: str) -> list[dict]:
    """Reference-picture entries for the anchors, for a keyframe being remade in the look. Empty when none are set."""
    out = []
    for a in load(d)["anchors"][:MAX_ANCHORS]:
        rel = _safe_rel(d, a)
        if rel:
            out.append({"label": "a frame that shows the film's art style correctly: match its rendering, material and light, not its people or place",
                        "path": os.path.join(d, rel), "media": "image", "sheet": False, "style_anchor": True})
    return out


def fix_notes_for(d: str, sid: str) -> list[str]:
    v = load(d)["scores"].get(sid) or {}
    notes = ["Redraw this frame fully in the film's art style, matching the style reference frame's rendering: painted, stylised surfaces and light, not a photograph."]
    if v.get("fix"):
        notes.append(str(v["fix"])[:300])
    return notes


def remake_items(d: str, shots: list[str] | None = None) -> list[dict]:
    """The keyframes to draw again for the look (the shots given, else the drifting ones; at most MAX_REMAKE), each on the model that made it, with the style correction. Free.
    keyframeset.style_remake_run queues them through the same spend-approved path as every other remake."""
    from . import keyframeset
    s = load(d)
    want = [x for x in (shots or drifting(s["scores"])) if x in s["scores"]][:MAX_REMAKE]
    have = {c["shot"]: c for c in keyframeset.current(d)}
    return [{"shot": sid, "provider": have[sid]["provider"], "model": have[sid]["model"], "notes": fix_notes_for(d, sid)}
            for sid in want if sid in have and have[sid].get("job") and not have[sid].get("locked")]


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-stylescore")
    ap.add_argument("action", choices=["status", "count", "run", "anchors"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        if a.action == "status":
            res = status(a.project)
        elif a.action == "count":
            res = count(a.project)
        elif a.action == "run":
            res = run(a.project, x.get("shots"))
        else:
            res = set_anchors(a.project, x)
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:                                      # noqa: BLE001
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
