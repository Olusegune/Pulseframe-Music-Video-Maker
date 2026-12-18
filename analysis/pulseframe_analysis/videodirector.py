"""Video Model Director: for each shot, which video models can really do it, and what each would leave out.

The Production Model Advisor (advisor.py) picks a model per shot under Economy, Balanced and Premium and treats a few needs as hard (an end picture, the song's vocal). The Director adds
what a provider documents about each model (video_capabilities.json: duration, resolution, aspect, first and last picture, how many reference pictures, video and audio it takes, a
continuation, its sound, its price) and judges a shot against it. It reads, it never renders, spends or changes anything.

Rules it keeps:
  * It never swaps a model for you. It says "this fits better" and why; the model you chose stays until you change it.
  * It never hides what a model drops. If a shot sends six reference pictures and a model takes none, the answer says so, by name.
  * A provider preview is shown and clearly marked, but is never ranked first on its own.
  * A model the app cannot call yet (Muse Video 2, RunningHub) is listed apart as "not connected", with what it would do better. Nothing here claims it can render.
  * Prices are labelled by where they come from: charged, listed (the provider's published price), documented (this file) or assumed.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys

CAPS_FILE = os.path.join(os.path.dirname(__file__), "video_capabilities.json")
SHOT_SECONDS = 5            # the advisor's shot unit when a model's own price is per shot


def _read(p, default=None):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def load() -> dict:
    """{models: {(provider, model): entry}, platforms: [entry]} from video_capabilities.json."""
    doc = _read(CAPS_FILE, {}) or {}
    return {"models": {(m["provider"], m["model"]): m for m in doc.get("models", [])}, "platforms": doc.get("platforms", [])}


def caps_for(provider: str, model: str) -> dict | None:
    return load()["models"].get((provider, model))


def _aspect(project: dict) -> str:
    return str(project.get("aspect_ratio") or "16:9")


def _plan_doc(d: str) -> dict:
    for n in ("directed.json", "production.json"):
        doc = _read(os.path.join(d, n))
        if doc:
            return doc
    return {"scenes": []}


def _find_shot(plan: dict, shot_id: str) -> tuple[dict | None, object]:
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            if sh.get("id") == shot_id:
                return sh, sc.get("number")
    return None, None


def _reference_names(d: str, project: dict, shot: dict, scene_number) -> list[str] | None:
    """The reference pictures this shot would send, by name (None when they cannot be listed). Read-only."""
    try:
        from . import library
        refs = library.reference_files(d, project, {**shot, "scene": scene_number}, scene_number)
        return [str(r.get("label", "")).split(" — ")[0] for r in refs if r.get("media", "image") == "image"]
    except Exception:                                       # noqa: BLE001
        return None


def needs_of(d: str, shot: dict, scene_number, plan: dict, project: dict) -> dict:
    """What this shot asks of a model. {kinds, hard[], seconds, refs[]|None, aspect}"""
    from . import advisor
    k = advisor.shot_kinds(d, {**shot, "scene": scene_number}, plan)
    return {"kinds": k["kinds"], "hard": list(k["needs"]), "seconds": k["seconds"], "refs": _reference_names(d, project, shot, scene_number), "aspect": _aspect(project)}


def judge(model: dict, cap: dict | None, needs: dict) -> dict:
    """{hard[], soft[], unknown[]}: what this model cannot do for the shot (hard: the shot would not be what you asked), what it would change or leave out (soft), and what is not stated.
    `model` is an advisor registry entry (what the app knows); `cap` is the provider's documented capabilities, or None."""
    hard, soft, unknown = [], [], []
    if "end_frame" in needs["hard"] and not (cap["last_frame"] if cap else model.get("end_frame")):
        hard.append("takes no end picture")
    if "follows_song" in needs["hard"] and not model.get("follows_song"):
        hard.append("does not follow the song's vocal")
    if cap is None:
        unknown += ["longest take", "reference pictures", "aspect ratio"]
        return {"hard": hard, "soft": soft, "unknown": unknown}
    lo, hi = (cap.get("duration") or [None, None])
    if hi and needs["seconds"] > hi:
        soft.append(f"the shot is {needs['seconds']:g} s and the longest take is {hi} s: it would be made in {math.ceil(needs['seconds'] / hi)} takes and joined")
    elif lo and needs["seconds"] < lo:
        soft.append(f"the shortest take is {lo} s and the shot is {needs['seconds']:g} s: the extra is cut off")
    refs = needs.get("refs")
    if refs:
        room = cap.get("reference_images")
        if room is None:
            unknown.append("reference pictures")
        elif room == 0:
            soft.append(f"takes no reference pictures: {len(refs)} would be left out ({', '.join(refs[:4])}{'…' if len(refs) > 4 else ''}); the start picture has to carry the look")
        elif len(refs) > room:
            soft.append(f"takes {room} reference pictures and the shot has {len(refs)}: {', '.join(refs[room:room + 4])}{'…' if len(refs) - room > 4 else ''} would be left out")
    ratios = cap.get("aspect_ratios")
    if ratios and needs["aspect"] not in ratios:
        soft.append(f"makes {', '.join(ratios[:3])}… but not {needs['aspect']}: the picture would be cropped or padded")
    return {"hard": hard, "soft": soft, "unknown": unknown}


def _usd(model: dict, cap: dict | None, seconds: float) -> tuple[float | None, str]:
    """Cost of this shot, and where the figure comes from. A real or listed price wins; this file's documented per-second price is used only when there is none."""
    if model.get("price_usd") is not None and model.get("price_basis") in ("charged", "listed"):
        return round(model["price_usd"] * max(1, math.ceil(seconds / SHOT_SECONDS)), 2), model["price_basis"]
    per = (cap or {}).get("price_per_second_usd") or {}
    if per:
        return round(max(per.values()) * seconds, 2), "documented"        # the dearest resolution: a price is never understated
    if model.get("price_usd") is not None:
        return round(model["price_usd"] * max(1, math.ceil(seconds / SHOT_SECONDS)), 2), model.get("price_basis", "assumed")
    return None, "assumed"


def candidates(providers: list[str] | None = None) -> list[dict]:
    """The models of the providers the caller has a key for. The engine is given no keys, so `providers` (from the app's own key status) is what says a key exists."""
    from . import advisor
    rows = advisor.registry("video", providers, include_preview=True)
    if providers is not None:
        for r in rows:
            r["key"] = r["provider"] in providers
    return rows


def _current(project: dict) -> dict:
    """The video model this project is set to render with (its pin), or {} when it follows Auto. Read from the project: no key lookup."""
    from .router import FAMILIES
    pin = ((project.get("routing") or {}).get("pins") or {}).get("video") or {}
    if not pin.get("provider") or not pin.get("model"):
        return {}
    fam = next((f for f in FAMILIES.values() if f.get(pin["provider"]) == pin["model"]), {})
    return {"provider": pin["provider"], "model": pin["model"], "label": fam.get("label") or str(pin["model"]).split("/")[-1]}


def recommend(d: str, shot_id: str, providers: list[str] | None = None) -> dict:
    """Every connected model, judged for this one shot, best fit first; plus the models the app cannot call yet that would fit better. Free; changes nothing."""
    project = _read(os.path.join(d, "project.json"), {}) or {}
    plan = _plan_doc(d)
    shot, scene = _find_shot(plan, shot_id)
    if not shot:
        return {"shot": shot_id, "models": [], "not_connected": [], "note": "That shot is not in the plan."}
    needs = needs_of(d, shot, scene, plan, project)
    cur = _current(project)
    rows = []
    for m in candidates(providers):
        cap = caps_for(m["provider"], m["model"])
        j = judge(m, cap, needs)
        usd, basis = _usd(m, cap, needs["seconds"])
        preview = bool(cap and cap.get("status") == "preview")
        rows.append({"label": m["label"], "provider": m["provider"], "model": m["model"], "tier": m["tier"], "verified": m["verified"], "preview": preview, "key": m["key"],
                     "documented": bool(cap), "checked": cap and cap.get("checked"), "usd": usd, "price_basis": basis, **j,
                     "current": bool(cur.get("model") == m["model"] and cur.get("provider") == m["provider"]), "fits": not j["hard"]})
    rows.sort(key=lambda r: (len(r["hard"]), len(r["soft"]), r["preview"], r["usd"] is None, r["usd"] or 0, not r["key"]))
    best = next((r for r in rows if r["fits"] and r["key"] and not r["preview"]), None)
    nc = []
    for (prov, model), cap in load()["models"].items():
        if cap.get("connected"):
            continue
        j = judge({"end_frame": cap.get("last_frame"), "follows_song": False}, cap, needs)
        usd, basis = _usd({}, cap, needs["seconds"])
        cur_row = next((r for r in rows if r["current"]), None)
        short = bool(cur_row and any("reference" in x or "left out" in x for x in cur_row["soft"]))
        better = []
        if needs["refs"] and short and (cap.get("reference_images") or 0) >= len(needs["refs"]):
            better.append(f"takes all {len(needs['refs'])} of this shot's reference pictures")
        if needs["aspect"] != "16:9" and needs["aspect"] in (cap.get("aspect_ratios") or []):
            better.append(f"makes {needs['aspect']} natively")
        if cap.get("continuation") and needs["seconds"] > (cur_row and (caps_for(cur_row["provider"], cur_row["model"]) or {}).get("duration", [0, 8])[1] or 8):
            better.append("can continue a clip for a longer shot")
        nc.append({"label": cap["label"], "provider": prov, "model": model, "usd": usd, "price_basis": basis, "hard": j["hard"], "soft": j["soft"], "would_help": better,
                   "why_not": next(iter(cap.get("notes") or []), "Not connected in this app."), "source": cap.get("source")})
    return {"shot": shot_id, "kinds": needs["kinds"], "seconds": needs["seconds"], "references": needs["refs"], "aspect": needs["aspect"],
            "current": cur.get("model") and {"label": cur.get("label"), "provider": cur.get("provider"), "model": cur.get("model")},
            "best": best and {"label": best["label"], "provider": best["provider"], "model": best["model"]},
            "changes_model": bool(best and cur.get("model") and (best["model"], best["provider"]) != (cur.get("model"), cur.get("provider"))),
            "models": rows, "not_connected": nc, "platforms": load()["platforms"],
            "note": "This only advises. The model you chose stays until you change it, and nothing is rendered or charged."}


def direct(d: str, providers: list[str] | None = None) -> dict:
    """The whole film: for each shot the best-fitting connected model, and the shots where the model in use leaves something out or cannot do what the shot asks."""
    project = _read(os.path.join(d, "project.json"), {}) or {}
    plan = _plan_doc(d)
    rows = []
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            r = recommend(d, sh["id"], providers)
            cur = next((m for m in r["models"] if m["current"]), None)
            rows.append({"shot": sh["id"], "scene": sc.get("number"), "kinds": r.get("kinds", []), "seconds": r.get("seconds"), "best": r.get("best"), "current": r.get("current"),
                         "changes_model": r.get("changes_model", False), "current_hard": cur["hard"] if cur else [], "current_soft": cur["soft"] if cur else [],
                         "options": sum(1 for m in r["models"] if m["fits"])})
    flagged = [r for r in rows if r["current_hard"] or r["current_soft"]]
    return {"aspect": _aspect(project), "shots": rows, "flagged": len(flagged),
            "caps_checked": sorted({c.get("checked") for c in load()["models"].values() if c.get("checked")}, reverse=True)[:1],
            "not_connected": [{"label": c["label"], "provider": c["provider"], "note": next(iter(c.get("notes") or []), "")} for c in load()["models"].values() if not c.get("connected")]
            + [{"label": p["label"], "provider": p["provider"], "note": next(iter(p.get("notes") or []), "")} for p in load()["platforms"]]}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-videodirector")
    ap.add_argument("action", choices=["direct", "shot"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        providers = [str(p) for p in x.get("providers") or []] or None
        res = direct(a.project, providers) if a.action == "direct" else recommend(a.project, str(x.get("shot") or ""), providers)
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
