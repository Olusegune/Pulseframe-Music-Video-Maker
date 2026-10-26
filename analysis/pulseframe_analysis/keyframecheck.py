"""A free, local look check over the keyframes, before any video is paid for.

Pictures are cheap and videos are not, so a bad look should show up while only the pictures exist. This reads the keyframe each shot will start from (the chosen one, else its
newest) and reports, in plain words:

  cast    the whole film leans one colour (AI models, GPT Image most of all, drift yellow); fixable at export with colormatch's "Neutralise colour cast"
  noise   heavy grain or speckle (Immerkaer's noise estimate); fixable at export with colormatch's light denoise, or by making those stills again
  smooth  skin and surfaces so smooth they look waxy, on looks that ask for realistic people (cleanimage's skin guard)
  drift   a shot whose brightness or colour sits far from the rest, which will jump in the cut; colour match evens it out, or make that still again

It does not compare faces: there is no cheap local signal that tells one face from another, so likeness across shots is left to your eyes (the contact sheet) and the
Supervisor's review of finished takes. Nothing is sent anywhere, no picture is changed and nothing is bought; `fix` only switches on colormatch's export options.

  python -m pulseframe_analysis.keyframecheck <check|fix> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import sys

from . import cleanimage, colormatch as CM

NOISE_FLAG = 4.5          # Immerkaer sigma (0..255 scale) at or above which a still is noisy; clean AI pictures sit around 1 to 2
SMOOTH_FLAG = 0.6         # at or below which a still is smoother than a photograph can be
DRIFT_FLAG = 0.30         # colormatch._distance from the typical shot (fraction of the studio range) at or above which a shot stands out
MIN_FILM = 2              # a "film-wide" finding needs at least this many pictures
SIZE = (640, 360)
CACHE = os.path.join("cache", "keyframecheck.json")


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
    noisy = sorted(s for s, x in m.items() if x["noise"] >= NOISE_FLAG)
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


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-keyframecheck")
    ap.add_argument("action", choices=["check", "fix"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        res = check(a.project, x.get("shots") or None) if a.action == "check" else fix(a.project, str(x.get("fix", "")))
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
