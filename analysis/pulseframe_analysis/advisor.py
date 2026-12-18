"""Production Model Advisor: which model for which shot, and what each way of making the film costs.

One model for the whole project is the simple answer and often the wrong one: a wide establishing shot does not need what a sung close-up or a shot that lands on an end picture needs.
The advisor reads every shot of the plan, says what kind of shot it is, and recommends a model for it under three plans:

    Economy   the cheapest model that can do the shot at all
    Balanced  a standard-tier model where people are close, the cheapest where they are not
    Premium   the best tier available, one family wherever it can do the job

Hard needs are never traded for price. A shot that must land on an end picture only goes to a model that takes one; a sung shot goes to a model that follows the song's vocal, and when the
plan has none such, the shot is listed as UNMET with the cheapest compromise and what it would take to fix, not given a silently different model.

Prices: `charged` is what a model really cost on this computer before (Kie), `listed` is a provider's published price (fal), `seeded` is PULSEFRAME's own starting figure, and `assumed` is a
deliberately high guess used when nothing is known. Retries are an assumption by tier and are shown as one. Nothing here renders, spends or changes a plan until a plan is applied, and then
only the project's two model pins are written.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import time
from .projectlock import replace_keeping_damaged

TIER = {"economy": 0, "standard": 1, "premium": 2}
FAMILY_TIER = {"vidu-turbo": "economy", "wan-turbo": "economy", "hailuo-fast": "economy", "pixverse": "economy", "ltx": "economy", "flux-klein": "economy", "seedream-flash": "economy", "qwen-edit": "economy",
               "wan": "standard", "hailuo": "standard", "kling": "standard", "nano-banana": "standard", "seedream": "standard",
               "seedance": "premium", "veo": "premium", "gpt-image": "premium", "gpt-image-sunburst": "premium"}
FOLLOWS_SONG = {"seedance"}                                                   # takes the song's vocal as an input (render.py: ref_audio)
RETRY_RATE = {"economy": 0.40, "standard": 0.25, "premium": 0.15}           # an assumption, shown as one: the share of shots made a second time
PLANS = {"economy": "Economy", "balanced": "Balanced", "premium": "Premium"}
TRANSFORM = re.compile(r"\b(dissolv\w*|disappear\w*|vanish\w*|transform\w*|morph\w*|turns? into|becomes?|fades? into|ages?|aging|ageing|melts?)\b", re.I)
WIDE = re.compile(r"wide|establishing|long shot|master|aerial|drone", re.I)
CLOSE = re.compile(r"close|insert|detail|macro|\bcu\b|ecu", re.I)


def _read(p, default=None):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def takes_end(provider: str, model: str) -> bool:
    from .compose import KNOWN_END
    from .frames import PROVEN_END
    return (provider, model) in PROVEN_END or model in KNOWN_END


def price_info(provider: str, model: str) -> dict:
    """{usd, basis}: basis is charged, listed, seeded or assumed (see the module note)."""
    from . import render, routing
    usd = routing.shot_price(provider, model)
    if usd is None:
        return {"usd": None, "basis": "assumed"}
    if provider == "kie":
        real = (render._read(os.path.join(render.CACHE_DIR, "kie_costs.json"), {}) or {})
        return {"usd": usd, "basis": "charged" if model in real else "seeded"}
    return {"usd": usd, "basis": "listed"}


def registry(kind: str, providers: list[str] | None = None, include_preview: bool = False) -> list[dict]:
    """What each known model of this kind can do, with its price and where the price comes from."""
    from .router import FAMILIES, VERIFIED, available
    from .modelinfo import sees_pictures
    out = []
    for fam, f in FAMILIES.items():
        if f.get("kind") != kind or (f.get("preview") and not include_preview):          # a provider preview is never picked by a plan: the Video Director offers it, you choose it
            continue
        for p in ("kie", "fal", "google", "openai"):
            m = f.get(p)
            if not m or (providers is not None and p not in providers):
                continue
            pr = price_info(p, m)
            out.append({"kind": kind, "family": fam, "label": f["label"], "provider": p, "model": m, "tier": FAMILY_TIER.get(fam, "standard"), "price_usd": pr["usd"], "price_basis": pr["basis"],
                        "verified": bool(VERIFIED.get((p, m))), "key": available(p),
                        "end_frame": kind == "video" and takes_end(p, m), "follows_song": fam in FOLLOWS_SONG,
                        "sees_references": sees_pictures(m, "image") if kind == "image" else None})
    return out


def shot_kinds(d: str, shot: dict, plan: dict) -> dict:
    """{kinds[], needs[], seconds}: what kind of shot this is and what a model must be able to do. Pure of the network."""
    from .direction import quiet_story_scene
    from .render import singing
    text = " ".join(str(shot.get(k, "")) for k in ("visual_prompt", "description", "performance", "movement")) + " " + " ".join(str(b) for b in shot.get("beats") or [])
    framing = str(shot.get("framing") or "")
    kinds, needs = [], []
    try:
        if singing(d, shot, plan):
            kinds.append("sung")
            needs.append("follows_song")
    except Exception:                                   # noqa: BLE001
        pass
    if TRANSFORM.search(text):
        kinds.append("transformation")
        needs.append("end_frame")
    try:
        from .dance import is_dancing
        if is_dancing(d, shot):
            kinds.append("dance")
    except Exception:                                   # noqa: BLE001
        pass
    if WIDE.search(framing) and not shot.get("performers"):
        kinds.append("establishing")
    elif CLOSE.search(framing) and shot.get("performers"):
        kinds.append("close-up")
    if quiet_story_scene(d, shot.get("scene")):
        kinds.append("quiet")
    return {"kinds": kinds or ["standard"], "needs": needs, "seconds": round(float(shot["end"]) - float(shot["start"]), 2)}


def _floor(plan: str, kinds: list[str]) -> int:
    if plan == "economy":
        return 0
    if plan == "premium":
        return 2
    return 0 if kinds == ["establishing"] or "establishing" in kinds and len(kinds) == 1 else 1


def _price(m: dict) -> float:
    from .routing import FALLBACK_USD
    return m["price_usd"] if m["price_usd"] is not None else FALLBACK_USD[m["kind"]]


def choose(plan: str, cands: list[dict], needs: list[str], kinds: list[str]) -> tuple[dict | None, list[str]]:
    """The model for one shot under a plan, and the needs it could not meet. Pure."""
    ok = [m for m in cands if all(m.get(n) for n in needs)]
    unmet: list[str] = []
    if not ok:
        unmet = list(needs)
        ok = [m for m in cands if all(m.get(n) for n in needs if n != "follows_song")] or cands      # keep the hard end-frame need if only the song need cannot be met
        if not ok:
            return None, unmet
    floor = _floor(plan, kinds)
    tiered = [m for m in ok if TIER[m["tier"]] >= floor]
    if plan == "balanced" and floor:                       # the app's own Balanced order (Kling, Wan, Hailuo) wherever it can do the shot
        from .routing import PREFS
        for fam, _ in PREFS[("balanced", "video")]:
            hit = [m for m in ok if m["family"] == fam]
            if hit:
                return min(hit, key=lambda m: (m["price_usd"] is None, _price(m), not m["key"])), unmet
    if plan == "premium":
        top = max(TIER[m["tier"]] for m in ok)
        pool = [m for m in ok if TIER[m["tier"]] == top]
    else:
        pool = tiered or [m for m in ok if TIER[m["tier"]] == max(TIER[x["tier"]] for x in ok)]
    return min(pool, key=lambda m: (m["price_usd"] is None, _price(m), not m["verified"], not m["key"])), unmet


def image_model(plan: str, cands: list[dict]) -> dict | None:
    seen = [m for m in cands if m.get("sees_references")] or cands
    if not seen:
        return None
    if plan == "economy":
        pool = seen
    elif plan == "balanced":
        pool = [m for m in seen if m["tier"] == "standard"] or seen
    else:
        top = max(TIER[m["tier"]] for m in seen)
        pool = [m for m in seen if TIER[m["tier"]] == top]
    return min(pool, key=lambda m: (m["price_usd"] is None, _price(m), not m["verified"], not m["key"]))


def film_image_model(d: str, cands: list[dict]) -> dict | None:
    """The picture model this film's stills were mostly made with, if any. Switching part way draws people differently, so every plan keeps it."""
    from .routing import consistency
    used = consistency(d)["image_models"]
    if not used:
        return None
    u = used[0]
    known = next((m for m in cands if m["provider"] == u["provider"] and m["model"] == u["model"]), None)
    if not known:
        pr = price_info(u["provider"], u["model"])
        known = {"label": u["label"], "provider": u["provider"], "model": u["model"], "tier": "standard", "price_usd": pr["usd"], "price_basis": pr["basis"]}
    return {**known, "stills": u["count"]}


def image_limit(provider: str, model: str) -> int | None:
    """How many reference pictures a model takes, read from what is already saved on this computer. Nothing is fetched; None when unknown."""
    from . import render
    try:
        if provider in ("google", "openai"):
            man = render.manifest(provider, model)
        else:
            raw = _read(os.path.join(render.CACHE_DIR, f"{provider}__{re.sub(r'[^A-Za-z0-9._-]+', '_', model)}.json"))
            if not raw:
                return None
            man = render._finish(raw["provider"], raw["model"], raw["title"], raw.get("category", ""), raw["inputs"])
        return render.ref_limits(man, False)["image"] or None
    except (Exception, SystemExit):                     # noqa: BLE001  advice only: an unreadable description is "not known"
        return None


def over_limit(d: str, shots: list[tuple[dict, object]], limit: int) -> list[str]:
    """The shots that send more pictures than `limit`."""
    from .library import reference_files
    project = _read(os.path.join(d, "project.json"), {})
    out = []
    for sh, scene in shots:
        try:
            if sum(1 for r in reference_files(d, project, sh, scene) if r.get("media", "image") == "image") > limit:
                out.append(sh["id"])
        except (Exception, SystemExit):                 # noqa: BLE001
            pass
    return out


NEED_WORDS = {"follows_song": "it follows the song's vocal", "end_frame": "it can land on an end picture"}


def recommend(d: str, shot_id: str, providers: list[str]) -> dict:
    """The video model for one shot, among the providers there is a key for, and why in plain words. Free; changes nothing."""
    plan = _plan_doc(d)
    found = next(((s, c.get("number")) for c in plan.get("scenes", []) for s in c.get("shots", []) if s["id"] == shot_id), None)
    providers = [p for p in providers if p in ("kie", "fal", "google")]
    if not found or not providers:
        return {"model": None}
    saved = (_read(os.path.join(d, "advisor.json"), {}) or {}).get("plan")
    level = saved if saved in PLANS else "balanced"
    k = shot_kinds(d, {**found[0], "scene": found[1]}, plan)
    m, unmet = choose(level, registry("video", providers), k["needs"], k["kinds"])
    if not m:
        return {"model": None}
    shot_words = ", ".join(x for x in k["kinds"] if x != "standard") or "an ordinary"
    because = [f"this is {'an' if shot_words[0] in 'aeiou' else 'a'} {shot_words} shot" if shot_words != "an ordinary" else "this is an ordinary shot"]
    because += [NEED_WORDS[n] for n in k["needs"] if n not in unmet]
    return {"model": {"label": m["label"], "provider": m["provider"], "model": m["model"]}, "plan": PLANS[level], "why": "; ".join(because),
            "warning": ("None of your providers has a model that follows the song's vocal; this one will not lip-sync." if "follows_song" in unmet else
                        "None of your providers has a model that takes an end picture." if "end_frame" in unmet else "")}


def _plan_doc(d: str) -> dict:
    for n in ("directed.json", "production.json"):
        doc = _read(os.path.join(d, n))
        if doc:
            return doc
    return {"scenes": []}


def advise(d: str, providers: list[str] | None = None) -> dict:
    """Three plans for the whole project. {generated_at, budget_usd, shots[], plans{economy,balanced,premium}, keys_missing[]}"""
    from .library import chosen_take, shot_state
    plan = _plan_doc(d)
    name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    jobs = (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
    state = shot_state(d)
    project = _read(os.path.join(d, "project.json"), {})
    connected = [p for p in ("kie", "fal", "google", "openai") if os.environ.get({"kie": "KIE_API_KEY", "fal": "FAL_KEY", "google": "GEMINI_API_KEY", "openai": "OPENAI_API_KEY"}[p])]
    use = providers if providers is not None else (connected or None)
    videos, images = registry("video", use), registry("image", use)
    shots = []
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            k = shot_kinds(d, {**sh, "scene": sc.get("number")}, plan)
            take = chosen_take(d, sh["id"], name, jobs, state)
            shots.append({"shot": sh["id"], "scene": sc.get("number"), **k, "has_take": bool(take and take.get("media_kind") != "image"),
                          "has_keyframe": bool((_read(os.path.join(d, "keyframes.json"), {}) or {}).get(name, {}).get(sh["id"]))})
    plans = {}
    film = film_image_model(d, images)
    listed = [({**sh, "scene": sc.get("number")}, sc.get("number")) for sc in plan.get("scenes", []) for sh in sc.get("shots", [])]
    crowded: dict[tuple, list[str]] = {}
    for pid, label in PLANS.items():
        own = image_model(pid, images)
        img = film or own
        extra = []
        if film and own and (own["provider"], own["model"]) != (film["provider"], film["model"]):
            extra.append(f"Pictures stay on {film['label']}, which made {film['stills']} of this film's stills, so people keep the same look. "
                         f"On its own this plan would pick {own['label']}; switching means making the stills again to match.")
        if img:
            key = (img["provider"], img["model"])
            if key not in crowded:
                limit = image_limit(*key)
                crowded[key] = [limit, over_limit(d, listed, limit)] if limit else [None, []]
            limit, over = crowded[key]
            if over:
                extra.append(f"{len(over)} shot{'s send' if len(over) > 1 else ' sends'} more than the {limit} pictures {img['label']} takes, so the last ones are left out: "
                             f"{', '.join(over[:8])}{'…' if len(over) > 8 else ''}. Take unneeded sets or props off those shots.")
        rows, per_scene, models_used, unmet = [], {}, {}, []
        kf_usd = vid_usd = retries = 0.0
        for s in shots:
            m, miss = choose(pid, videos, s["needs"], s["kinds"])
            clip = max(1, math.ceil(s["seconds"] / 5))
            v = 0.0 if s["has_take"] or not m else _price(m) * clip
            kf = 0.0 if s["has_keyframe"] or not img else _price(img)
            retry = (RETRY_RATE[m["tier"]] * v if m else 0) + (RETRY_RATE[img["tier"]] * kf if img else 0)
            vid_usd, kf_usd, retries = vid_usd + v, kf_usd + kf, retries + retry
            per_scene[s["scene"]] = round(per_scene.get(s["scene"], 0) + v + kf + retry, 2)
            if m:
                models_used[m["label"]] = models_used.get(m["label"], 0) + 1
            if miss:
                unmet.append({"shot": s["shot"], "needs": miss, "why": "No model in this plan " + ("follows the song's vocal" if "follows_song" in miss else "takes an end picture") + (f"; {m['label']} is the cheapest compromise." if m else ".")})
            rows.append({"shot": s["shot"], "scene": s["scene"], "kinds": s["kinds"], "model": m and {"label": m["label"], "provider": m["provider"], "model": m["model"], "tier": m["tier"], "verified": m["verified"], "key": m["key"],
                                                                                                      "price_usd": m["price_usd"], "price_basis": m["price_basis"]},
                         "usd": round(v + kf, 2), "reused": s["has_take"], "unmet": miss,
                         "why": (", ".join(s["kinds"]) + (f"; needs {', '.join(n.replace('_', ' ') for n in s['needs'])}" if s["needs"] else "")) if m else "No model is available."})
        total = vid_usd + kf_usd
        plans[pid] = {"label": label, "video_usd": round(vid_usd, 2), "keyframe_usd": round(kf_usd, 2), "retries_usd": round(retries, 2), "total_usd": round(total + retries, 2),
                      "per_scene": {str(k): v for k, v in sorted(per_scene.items(), key=lambda kv: str(kv[0]))}, "image_model": img and {"label": img["label"], "provider": img["provider"], "model": img["model"], "price_usd": img["price_usd"], "price_basis": img["price_basis"]},
                      "models_used": models_used, "unmet": unmet, "shots": rows, "reused": sum(1 for s in shots if s["has_take"]),
                      "keys_missing": sorted({r["model"]["provider"] for r in rows if r["model"] and not r["model"]["key"]}),
                      "notes": extra + ([f"{len(models_used)} different video models are used; a film made from many models can look uneven."] if len(models_used) > 3 else []) +
                               ([f"{sum(1 for r in rows if r['model'] and r['model']['price_basis'] in ('assumed', 'seeded'))} shots use a price that is a starting figure or an assumption, not a charge or a published price."] if any(r["model"] and r["model"]["price_basis"] in ("assumed", "seeded") for r in rows) else [])}
    budget = float(((project.get("routing") or {}).get("budget_usd")) or 0) or None
    for p in plans.values():
        p["over_budget"] = bool(budget and p["total_usd"] > budget)
    return {"generated_at": time.strftime("%Y-%m-%d %H:%M"), "budget_usd": budget, "retry_rate": RETRY_RATE, "plans": plans, "shots": shots,
            "basis": {"charged": "what this model really cost here before", "listed": "the provider's published price", "seeded": "PULSEFRAME's starting figure", "assumed": "a deliberately high guess: no price is known"}}


def apply(d: str, plan_id: str, providers: list[str] | None = None) -> dict:
    """Make this plan's picture model and its most used video model the project's two pins (Settings → Routing). Per-shot advice is kept in advisor.json for the render panel."""
    from . import routing
    if plan_id not in PLANS:
        raise SystemExit("Choose Economy, Balanced or Premium.")
    a = advise(d, providers)
    p = a["plans"][plan_id]
    counts: dict[str, dict] = {}
    for r in p["shots"]:
        if r["model"]:
            c = counts.setdefault(r["model"]["model"], {"n": 0, **r["model"]})
            c["n"] += 1
    if p["image_model"]:
        routing.set_(d, {"pin": {"kind": "image", "provider": p["image_model"]["provider"], "model": p["image_model"]["model"]}})
    if counts:
        top = max(counts.values(), key=lambda x: x["n"])
        routing.set_(d, {"pin": {"kind": "video", "provider": top["provider"], "model": top["model"]}})
    tmp = os.path.join(d, f"advisor.json.{os.getpid()}.tmp")
    json.dump({"plan": plan_id, "at": a["generated_at"], "shots": {r["shot"]: {"model": r["model"], "why": r["why"], "unmet": r["unmet"]} for r in p["shots"]}}, open(tmp, "w", encoding="utf-8"), indent=1)
    replace_keeping_damaged(tmp, os.path.join(d, "advisor.json"))
    return {"applied": plan_id, "image": p["image_model"], "video": max(counts.values(), key=lambda x: x["n"]) if counts else None}


def for_shot(d: str, shot_id: str) -> dict | None:
    """The saved recommendation for one shot (None until a plan was applied)."""
    doc = _read(os.path.join(d, "advisor.json"))
    return doc and {"plan": doc["plan"], **(doc["shots"].get(shot_id) or {})} if doc and shot_id in doc.get("shots", {}) else None


def main(argv: list[str]) -> int:
    from . import videodirector
    ap = argparse.ArgumentParser(prog="pulseframe-advisor")
    ap.add_argument("action", choices=["advise", "apply", "shot", "recommend", "direct", "director_shot"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = {"advise": lambda: advise(a.project), "apply": lambda: apply(a.project, str(x.get("plan") or "")), "shot": lambda: for_shot(a.project, str(x.get("shot") or "")),
               "recommend": lambda: recommend(a.project, str(x.get("shot") or ""), [str(p) for p in x.get("providers") or []]),
               "direct": lambda: videodirector.direct(a.project, [str(p) for p in x.get("providers") or []] or None),
               "director_shot": lambda: videodirector.recommend(a.project, str(x.get("shot") or ""), [str(p) for p in x.get("providers") or []] or None)}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
