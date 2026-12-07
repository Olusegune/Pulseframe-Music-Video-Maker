"""A free, local look check over the keyframes, before any video is paid for.

Pictures are cheap and videos are not, so a bad look should show up while only the pictures exist. This reads the keyframe each shot will start from (the chosen one, else its
newest) and reports, in plain words:

  cast    the whole film leans one colour (AI models, GPT Image most of all, drift yellow); fixable at export with colormatch's "Neutralise colour cast"
  noise   heavy grain or speckle (Immerkaer's noise estimate); fixable at export with colormatch's light denoise, or by making those stills again
  smooth  skin and surfaces so smooth they look waxy, on looks that ask for realistic people (cleanimage's skin guard)
  drift   a shot whose brightness or colour sits far from the rest, which will jump in the cut; colour match evens it out, or make that still again

`check` does not compare faces: there is no cheap local signal that tells one face from another. That is a separate, opt-in step, because it needs a model that can see:

  faces_plan  free: which people appear in two or more keyframes, how many pictures would be sent, and whether the AI brain can look at pictures
  faces       sends each such person's keyframes (small copies, at most MAX_PICTURES per person, MAX_PEOPLE people) to the AI brain's vision model, a few cents, and asks which
              show someone who looks like a different person or is dressed differently from the rest. The screen shows this and asks first. Not a render: nothing is queued.

`check` and `fix` send nothing and buy nothing; `fix` only switches on colormatch's export options.

  python -m pulseframe_analysis.keyframecheck <check|fix|faces_plan|faces> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import sys

from . import cleanimage, colormatch as CM
from .projectlock import locked

NOISE_FLAG = 4.5          # Immerkaer sigma (0..255 scale) at or above which a still is noisy; clean AI pictures sit around 1 to 2
SMOOTH_FLAG = 0.6         # at or below which a still is smoother than a photograph can be
DRIFT_FLAG = 0.30         # colormatch._distance from the typical shot (fraction of the studio range) at or above which a shot stands out
MIN_FILM = 2              # a "film-wide" finding needs at least this many pictures
SIZE = (640, 360)
CACHE = os.path.join("cache", "keyframecheck.json")
MAX_PICTURES = 8          # pictures of one person sent in one question
MAX_PEOPLE = 4            # people compared in one go (the ones in most shots first)
FACE_SIZE = 512


def emit(**kw) -> None:
    try:
        print(json.dumps(kw), flush=True)
    except (OSError, ValueError):
        pass


def noise_sigma(gray) -> float:
    """Immerkaer's estimate of the noise level of a grey picture (2D array, 0..255): the response of a Laplacian-difference kernel that ignores edges."""
    import numpy as np
    g = gray.astype(float)
    h, w = g.shape
    if h < 3 or w < 3:
        return 0.0
    c = (g[:-2, :-2] - 2 * g[:-2, 1:-1] + g[:-2, 2:] - 2 * g[1:-1, :-2] + 4 * g[1:-1, 1:-1] - 2 * g[1:-1, 2:] + g[2:, :-2] - 2 * g[2:, 1:-1] + g[2:, 2:])
    return float(np.sqrt(np.pi / 2) / 6 * np.mean(np.abs(c)))


def metrics(path: str) -> dict | None:
    """Colour statistics (as colormatch's) and the noise level of one picture."""
    import numpy as np
    from PIL import Image
    try:
        with Image.open(path) as im:
            im = im.convert("RGB")
            im.thumbnail(SIZE)                         # never enlarged: stretching a small picture would smooth its noise away
            rgb = np.asarray(im)
    except (OSError, ValueError):
        return None
    st = CM._yuv(rgb.reshape(-1, 3))
    st = {k: [round(x, 2) for x in v] for k, v in st.items()}
    gray = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    return {**st, "noise": round(noise_sigma(gray), 2)}


def _read(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def pictures(d: str, shots: list[str] | None = None) -> dict[str, str]:
    """{shot: absolute path} of the keyframe each shot will start from: the chosen one, else the newest that was not rejected."""
    from .library import _plan_shot_ids, keyframe_options
    ids = shots or _plan_shot_ids(d)
    out = {}
    for sid, o in keyframe_options(d, ids).items():
        rel = o["chosen"] or next((p["image"] for p in o["options"] if not p["rejected"]), None)
        if rel and os.path.isfile(os.path.join(d, rel)):
            out[sid] = os.path.join(d, rel)
    return out


def measure(d: str, shots: list[str] | None = None) -> dict[str, dict]:
    cache = _read(os.path.join(d, CACHE), {}) or {}
    out = {}
    for sid, path in pictures(d, shots).items():
        key = f"{path}|{os.path.getmtime(path)}|{os.path.getsize(path)}"
        hit = cache.get(sid)
        if hit and hit.get("key") == key:
            out[sid] = hit["m"]
            continue
        m = metrics(path)
        if m:
            out[sid] = m
            cache[sid] = {"key": key, "m": m}
    try:
        os.makedirs(os.path.join(d, "cache"), exist_ok=True)
        CM._write(os.path.join(d, CACHE), cache)
    except OSError:
        pass
    return out


def _ids(ms: list[str]) -> str:
    return ", ".join(ms[:4]) + (f" and {len(ms) - 4} more" if len(ms) > 4 else "")


def findings(m: dict[str, dict], guard: dict, applied: dict | None = None) -> list[dict]:
    """The problems in these measurements (pure). `guard` is cleanimage.parts(); `applied` says which export fixes are already on."""
    applied = applied or {}
    out = []
    n = len(m)
    if not n:
        return out
    cast = CM.film_cast(m) if n >= MIN_FILM else None
    if cast and cast["amount"] >= CM.CAST_FLAG and guard.get("warm", True):
        name = cast["name"]
        out.append({"id": "cast", "level": "fix", "title": f"The whole film leans {name}", "shots": sorted(m), "fix": "neutralise", "applied": bool(applied.get("neutralise")),
                    "advice": f"Nearly every picture has the same {name} tint, so the video will too. Neutralise it when you export (free; your pictures are not changed), "
                              "or make the stills again with the clean-image wording, which asks the model for true whites.",
                    "reroll": sorted(m), "reroll_note": "neutral white balance with true whites, no yellow, golden or orange colour cast"})
    limit = NOISE_FLAG * 1.5 if guard.get("grain") == "soft" else NOISE_FLAG            # looks with texture of their own (painted, clay, hand-drawn) are allowed more
    noisy = sorted(s for s, x in m.items() if x["noise"] >= limit)
    if noisy and guard.get("grain") != False:                                           # noqa: E712  (False: grain is part of the look)
        wide = len(noisy) >= max(MIN_FILM, (n + 1) // 2)
        out.append({"id": "noise", "level": "warn", "title": "Heavy grain or noise" + (" across the film" if wide else ""), "shots": noisy, "fix": "denoise" if wide else None,
                    "applied": bool(applied.get("denoise")),
                    "advice": f"{_ids(noisy)} look speckled, and video models tend to make noise worse. " + ("Smooth it a little when you export (free), or " if wide else "") +
                              "make these stills again asking for a clean, sharp picture.",
                    "reroll": noisy, "reroll_note": "clean and sharp, no grain, no noise, no speckle"})
    smooth = sorted(s for s, x in m.items() if x["noise"] <= SMOOTH_FLAG)
    if guard.get("skin") and len(smooth) >= max(MIN_FILM, (n + 1) // 2):
        out.append({"id": "smooth", "level": "warn", "title": "Skin may look waxy", "shots": smooth, "fix": None, "applied": False,
                    "advice": f"{_ids(smooth)} are extremely smooth, which on people usually reads as plastic skin. Make them again asking for natural skin texture, "
                              "or ignore this if your look is deliberately smooth.",
                    "reroll": smooth, "reroll_note": "natural skin texture with visible pores and fine detail, no beauty-filter smoothing, no waxy plastic look"})
    if n >= 4:
        ref = CM.reference_of(m, None)
        dist = {s: CM._distance(x, ref) for s, x in m.items()}
        mid = statistics.median(dist.values())
        off = sorted(s for s, v in dist.items() if v >= DRIFT_FLAG and v >= mid + 0.15)
        if off:
            out.append({"id": "drift", "level": "warn", "title": "Some shots look different from the rest", "shots": off, "fix": "colour_match", "applied": False,
                        "advice": f"{_ids(off)} sit far from the typical brightness or colour of this film and will jump in the cut. Colour match evens them out at export, "
                                  "or make them again so they match the rest. Faces are not compared here: look at the contact sheet.",
                        "reroll": off, "reroll_note": "match the lighting, colour and exposure of the other shots"})
    return out


def check(d: str, shots: list[str] | None = None) -> dict:
    from .library import _plan_shot_ids
    total = len(shots) if shots else len(_plan_shot_ids(d))
    m = measure(d, shots)
    project = _read(os.path.join(d, "project.json"), {}) or {}
    g = CM.load(d)
    guard = cleanimage.parts(project, project.get("look") if isinstance(project.get("look"), dict) else None)
    applied = {"neutralise": CM._neutralise_on(g) and bool(g["stats"]), "denoise": g["denoise"] != "off"}
    found = findings(m, guard, applied)
    return {"checked": len(m), "total": total, "findings": found, "ok": bool(m) and not [f for f in found if not f["applied"]],
            "cast": CM.film_cast(m) if len(m) >= MIN_FILM else None, "faces_compared": False}


def fix(d: str, what: str) -> dict:
    """Switch on one of colormatch's export options. Seeds the colour statistics from the keyframes when no take has been analysed yet."""
    if what not in ("neutralise", "denoise"):
        raise SystemExit("Nothing to fix that way.")
    path = os.path.join(d, CM.GRADE)
    if what == "neutralise" and not (_read(path, {}) or {}).get("stats"):
        measure(d)                                        # the slow reading happens first; the lock below finds it in the cache
    with locked(d):
        g = _read(path, {}) or {}
        if what == "neutralise":
            g["neutralise"] = True
            if not g.get("stats"):
                m = measure(d)
                if len(m) < MIN_FILM:
                    raise SystemExit("Make at least two keyframes first.")
                g["stats"] = {s: {c: x[c] for c in ("y", "u", "v")} for s, x in m.items()}
        else:
            g["denoise"] = "light"
        CM._write(path, g)
    return check(d)


def _spread(ids: list[str], n: int) -> list[str]:
    """At most n of these, spread across the whole list (a person across the song, not their first n shots)."""
    if len(ids) <= n:
        return list(ids)
    return [ids[round(i * (len(ids) - 1) / (n - 1))] for i in range(n)]


def _who(d: str, shots: list[str] | None = None) -> dict[str, list[str]]:
    """{person: [shots they are in that have a keyframe]}, people in two or more only, the ones in the most shots first (capped)."""
    from .library import _plan
    have = pictures(d, shots)
    _, plan = _plan(d)
    by: dict[str, list[str]] = {}
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            if sh["id"] in have:
                for p in sh.get("performers") or []:
                    by.setdefault(str(p), []).append(sh["id"])
    many = sorted(((p, ids) for p, ids in by.items() if len(ids) >= 2), key=lambda t: -len(t[1]))[:MAX_PEOPLE]
    return {p: _spread(ids, MAX_PICTURES) for p, ids in many}


def faces_plan(d: str, shots: list[str] | None = None) -> dict:
    """Free: who would be compared and what would be sent."""
    from .stills import can_check
    who = _who(d, shots)
    ok = can_check()
    return {"people": {p: len(ids) for p, ids in who.items()}, "pictures": sum(len(i) for i in who.values()), "can": ok,
            "reason": "" if ok or not who else "Comparing faces needs an AI brain that can look at pictures: add an OpenAI key in Settings, or set up a local model that can see.",
            "empty": "" if who else "Nobody appears in two or more keyframes yet, so there is nothing to compare."}


FACES_SCHEMA = {"type": "object", "additionalProperties": False, "required": ["odd"], "properties": {"odd": {"type": "array", "items": {
    "type": "object", "additionalProperties": False, "required": ["picture", "why"], "properties": {"picture": {"type": "integer"}, "why": {"type": "string"}}}}}}
FACES_SYSTEM = ("You compare pictures from one animated or filmed music video that are all meant to show the SAME person. The pictures are numbered from 1. Say which pictures show someone who "
                "clearly looks like a different person (face shape, age, hair, skin tone, build) or who is dressed clearly differently from the others, as a continuity mistake. "
                "Different camera angle, expression, lighting or distance are NOT mistakes. If every picture is consistent, give an empty list. Do not invent problems. "
                "Give 'why' in a few plain words.")


def clean_faces(out, order: list[str]) -> list[dict]:
    """The model's answer as [{shot, why}], keeping only pictures that exist; if it calls half or more of the pictures odd, there is no norm to compare with, so none are kept."""
    odd, seen = [], set()
    for o in (out or {}).get("odd") or []:
        try:
            i = int(o["picture"]) - 1
        except (KeyError, TypeError, ValueError):
            continue
        if 0 <= i < len(order) and order[i] not in seen:
            seen.add(order[i])
            odd.append({"shot": order[i], "why": " ".join(str(o.get("why", "")).split())[:160]})
    return odd if len(odd) * 2 < len(order) else []


def faces(d: str, shots: list[str] | None = None) -> dict:
    """Ask the AI brain's vision model about each person's pictures. A few cents; the screen shows that first. Returns findings in the shape `check` does."""
    from .director import DEFAULT_MODEL, resolve_model
    from .llm import client as brain
    from .review import _image
    from .stills import can_check
    if not can_check():
        raise SystemExit(faces_plan(d, shots)["reason"] or "Comparing faces needs an AI brain that can look at pictures.")
    who = _who(d, shots)
    if not who:
        raise SystemExit("Nobody appears in two or more keyframes yet, so there is nothing to compare.")
    paths = pictures(d, shots)
    cl = brain()
    mdl = resolve_model(cl, DEFAULT_MODEL, vision=True)
    found = []
    for person, ids in who.items():
        content = [{"type": "input_text", "text": f"All of these are meant to show {person}."}]
        for n, sid in enumerate(ids, 1):
            content += [{"type": "input_text", "text": f"Picture {n}:"}, {"type": "input_image", "image_url": f"data:image/jpeg;base64,{_image(paths[sid], FACE_SIZE)}"}]
        r = cl.responses.create(model=mdl, input=[{"role": "system", "content": FACES_SYSTEM}, {"role": "user", "content": content}],
                                text={"format": {"type": "json_schema", "name": "faces", "schema": FACES_SCHEMA, "strict": True}})
        odd = clean_faces(json.loads(r.output_text), ids)
        if odd:
            found.append((person, odd))
    out = []
    for person, odd in found:
        sh = [o["shot"] for o in odd]
        why = "; ".join(f"{o['shot']}: {o['why']}" for o in odd if o["why"])
        out.append({"id": f"faces:{person}", "level": "warn", "title": f"{person} may look different in {len(sh)} shot{'s' if len(sh) != 1 else ''}", "shots": sh, "fix": None, "applied": False,
                    "advice": (why + ". " if why else "") + "Make these stills again with the person's reference picture, or choose another take of them. This is a model's opinion, so look at them first.",
                    "reroll": sh, "reroll_note": f"keep {person}'s face, hair and outfit exactly as in the reference picture"})
    return {"people": {p: len(i) for p, i in who.items()}, "pictures": sum(len(i) for i in who.values()), "findings": out, "model": mdl}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-keyframecheck")
    ap.add_argument("action", choices=["check", "fix", "faces_plan", "faces"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        res = (check(a.project, x.get("shots") or None) if a.action == "check" else fix(a.project, str(x.get("fix", ""))) if a.action == "fix"
               else faces_plan(a.project, x.get("shots") or None) if a.action == "faces_plan" else faces(a.project, x.get("shots") or None))
        emit(event="result", data=res)
        return 0
    except SystemExit as e:
        emit(event="error", message=str(e))
        return 1
    except Exception as e:
        emit(event="error", message=f"{type(e).__name__}: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
