"""A short "clean image" guard for every picture and video prompt. AI image models (OpenAI's GPT Image most of all) drift towards a yellow/golden/sepia cast, waxy
beauty-filter skin and heavy grain or noise. The guard asks for the opposite, as a negative prompt where the model has one and as plain wording where it does not.

It is overridable: `project["clean_image"] = {"enabled": false}` turns it off; `{"warm": true}` / `{"grain": true}` / `{"skin": false}` let a project keep a deliberate warm
grade, film grain or stylised skin. A look that wants those (film, nostalgia, sepia, vintage, grain in the look's own words) relaxes the matching part by itself.
"""
from __future__ import annotations

import re

SKIN_LOOKS = {"auto", "custom", "", "photoreal-cgi", "live-action", "rotoscope", "feature-3d"}     # looks with realistic-looking people
GRAIN_LOOKS = {"live-action", "painterly", "paint-on-glass", "sand", "stop-motion", "hand-drawn-2d", "claymation", "puppet"}   # grain or texture is part of the look
WARM_WORDS = re.compile(r"\b(sepia|vintage|warm[- ]toned|amber|golden[- ]hour|nostalgi\w*|retro|faded|polaroid|kodachrome|technicolou?r)\b", re.I)
GRAIN_WORDS = re.compile(r"\b(grain\w*|film stock|16 ?mm|35 ?mm|super ?8|vhs|lo-?fi|gritty|noisy|noise)\b", re.I)

WARM_NEG = "yellow cast, golden tint, sepia tone, orange cast, warm colour cast, yellowed whites"
SKIN_NEG = "waxy skin, plastic skin, over-smoothed skin, airbrushed skin, beauty filter"
GRAIN_NEG = "heavy grain, image noise, grainy, speckled noise"
GRAIN_NEG_SOFT = "excessive noise, heavy digital noise"


def _opts(project: dict) -> dict:
    o = (project or {}).get("clean_image")
    return o if isinstance(o, dict) else {}


def parts(project: dict, look: dict | None = None) -> dict:
    """Which parts of the guard apply: {'warm', 'skin', 'grain'} are 'on', 'off' (or 'soft' for grain: film grain allowed, heavy noise not)."""
    project = project or {}
    o = _opts(project)
    if o.get("enabled") is False:
        return {"warm": False, "skin": False, "grain": False}
    lid = (look or {}).get("id") or ""
    text = " ".join(str(x) for x in ((look or {}).get("prompt"), project["look"].get("notes") if isinstance(project.get("look"), dict) else ""))
    warm = not (o.get("warm") is True or WARM_WORDS.search(text))
    skin = bool(o["skin"]) if "skin" in o else lid in SKIN_LOOKS
    grain = "on"
    if o.get("grain") is True or GRAIN_WORDS.search(text):
        grain = False
    elif lid in GRAIN_LOOKS:
        grain = "soft"
    return {"warm": warm, "skin": skin, "grain": grain}


def negative_terms(project: dict, look: dict | None = None) -> str:
    p = parts(project, look)
    out = []
    if p["warm"]:
        out.append(WARM_NEG)
    if p["skin"]:
        out.append(SKIN_NEG)
    if p["grain"] == "on":
        out.append(GRAIN_NEG)
    elif p["grain"] == "soft":
        out.append(GRAIN_NEG_SOFT)
    return ", ".join(out)


def positive(project: dict, look: dict | None = None) -> str:
    """The same wish in plain words, for models that have no negative prompt (and as a short reinforcement for the rest)."""
    p = parts(project, look)
    bits = []
    if p["warm"]:
        bits.append("neutral white balance with true whites and natural colours, and no yellow, golden, sepia or orange cast over the picture "
                    f"(warm light stays in the light itself, while {'skin tones' if p['skin'] else 'colours'} stay natural)")
    if p["skin"]:
        bits.append("natural skin texture with visible pores and fine detail, with no beauty-filter smoothing or waxy plastic look")
    if p["grain"] == "on":
        bits.append("clean and sharp, with no heavy grain or noise")
    elif p["grain"] == "soft":
        bits.append("no heavy digital noise")
    return ("Image quality: " + "; ".join(bits) + ".") if bits else ""


def merge_negative(base: str, project: dict, look: dict | None = None) -> str:
    """`base` negative prompt plus the guard's terms (each only once)."""
    have = {t.strip().lower() for t in (base or "").split(",")}
    extra = [t.strip() for t in negative_terms(project, look).split(",") if t.strip().lower() not in have]
    return ", ".join(x for x in ([base] if base else []) + extra)
