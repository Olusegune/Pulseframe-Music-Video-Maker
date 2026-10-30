"""Which video model can carry this shot's performance? Judged from what each model DECLARES it accepts, never from the fact that a prompt can describe an action.

A prompt can say "she holds eye contact and the shoulders drop" to any model; that does not mean the model can do it. So this separates three things:

  fits      what the shot needs and the model's own request schema provides: starting from your approved picture, the reference pictures for the people in it, an end picture, sound
            it can make itself, a lip-sync pass on its provider, and a clip long enough for the shot. These are facts from the schema.
  gaps      what the shot needs and the schema does not offer.
  unknown   what no schema states and nothing here measures: how well it controls the face, keeps a person looking like themselves, moves a body, handles two people interacting, or keeps a
            drawn look. Only a real take (or a rehearsal-priced draft) is evidence, so they are listed as unknown, and a model a real render has proved here is only marked "proven for some shots".

Nothing is sent and nothing is queued: it reads the schemas PULSEFRAME already caches (or fetches the first time, which costs nothing) and the prices it already knows.

  python -m pulseframe_analysis.performance_director video_fit <project> --data '{"shot": "S01-01"}'
"""
from __future__ import annotations

import os

from .acting import _num, _read

UNKNOWN = ("how well it controls the face and eyes", "how well it keeps each person looking like themselves", "how well it moves a body", "how well it handles two people interacting",
           "whether it keeps a drawn or clay look")
MAX_MODELS = 8


def _shot(d: str, shot_id: str) -> tuple[dict, dict]:
    for name in ("directed", "production"):
        p = _read(os.path.join(d, f"{name}.json"))
        if isinstance(p, dict):
            for sc in p.get("scenes", []):
                for sh in sc.get("shots", []):
                    if isinstance(sh, dict) and sh.get("id") == shot_id:
                        return {**sh, "scene": sc.get("number")}, p
    raise SystemExit("That shot is not in the plan.")


def needs(d: str, shot: dict, plan: dict) -> dict:
    """What this shot asks of a video model, from what the project already knows."""
    from . import performance_craft as craft, render
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    people = [x for x in shot.get("performers") or [] if isinstance(x, str)]
    mode = craft.mode_for_shot(d, shot)
    sings = bool(render.singing(d, shot, plan)) if "start" in shot and "end" in shot else False
    return {"mode": mode["label"], "people": len(people), "seconds": round(_num(shot.get("end"), 0.0, 0.0, 36000.0) - _num(shot.get("start"), 0.0, 0.0, 36000.0), 2),
            "start_picture": bool(render.approved_keyframe(d, plan_name, shot["id"])), "mouth": sings, "native_dialogue": bool(render.native_mode(d)) and sings}


def judge(n: dict, man: dict, provider: str) -> dict:
    """{fits, gaps} for one model's schema against what the shot needs. Pure."""
    from .render import AUTO_LIPSYNC
    caps = man.get("caps") or {}
    fits, gaps = [], []
    if n["start_picture"]:
        (fits if caps.get("first_frame") or caps.get("image_refs") else gaps).append("starts from your approved picture" if caps.get("first_frame") or caps.get("image_refs")
                                                                                       else "cannot start from your approved picture")
    if n["people"] >= 2:
        refs = caps.get("image_refs") or 0
        if refs >= n["people"]:
            fits.append(f"takes {refs} reference pictures for the {n['people']} people")
        elif caps.get("first_frame"):
            fits.append("starts from your picture, which already shows them together (it takes no separate reference pictures)")
        else:
            gaps.append(f"takes {refs} reference picture{'s' if refs != 1 else ''}; the shot has {n['people']} people")
    if n["native_dialogue"]:
        (fits if caps.get("native_audio") else gaps).append("speaks the lines itself" if caps.get("native_audio") else "cannot speak the lines itself")
    elif n["mouth"]:
        if caps.get("native_audio"):
            fits.append("can make sound itself (lip-sync is still better checked on a real take)")
        elif provider in AUTO_LIPSYNC:
            fits.append(f"a lip-sync pass is available on {provider}")
        else:
            gaps.append("no lip-sync pass on this provider")
    durs = [float(str(x).rstrip("s")) for x in (caps.get("durations") or []) if str(x).rstrip("s").replace(".", "", 1).isdigit()]
    rng = caps.get("duration_range")
    longest = max(durs) if durs else (rng[1] if rng and rng[1] is not None else None)
    if longest is not None and n["seconds"] > longest + 0.01:
        gaps.append(f"its longest clip is {longest:g} s; the shot is {n['seconds']:g} s")
    return {"fits": fits, "gaps": gaps}


def rank(d: str, shot_id: str, limit: int = 5) -> dict:
    from . import render, routing
    shot, plan = _shot(d, shot_id)
    n = needs(d, shot, plan)
    try:
        rows = routing.models("video")
    except Exception as e:
        raise SystemExit(f"The model list could not be read: {e}")
    out = []
    for r in [x for x in rows if x.get("price_usd") is not None][:MAX_MODELS]:
        try:
            man = render.manifest(r["provider"], r["model"])
        except (SystemExit, Exception):                                    # a schema that cannot be read now is unknown, not a verdict
            out.append({**_row(r), "fits": [], "gaps": [], "readable": False, "note": "Its request schema could not be read right now, so nothing is claimed about it."})
            continue
        out.append({**_row(r), **judge(n, man, r["provider"]), "readable": True, "note": "" if r.get("verified") else "Not yet proven with a real render here."})
    out.sort(key=lambda x: (not x["readable"], len(x["gaps"]), -len(x["fits"]), x["price_usd"], not x["proven"]))
    return {"shot": shot_id, "needs": n, "models": out[:max(1, min(int(limit), MAX_MODELS))], "unknown": list(UNKNOWN),
            "honest": "Fits and gaps come from each model's own request schema. How well a model acts (the face, the body, two people together, a drawn look) is not stated by any schema and is not "
                      "measured here: judge it from a rehearsal and a low-cost draft."}


def _row(r: dict) -> dict:
    return {"label": r["label"], "provider": r["provider"], "model": r["model"], "price_usd": r["price_usd"], "proven": bool(r.get("verified"))}
