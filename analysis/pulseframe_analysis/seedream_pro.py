"""Seedream 5.0 Pro (ByteDance): one picture model, three possible routes, and an honest account of what is known about each.

Seedream makes and edits PICTURES. It is not a video model and is never offered where a video model is needed.

  fal.ai       bytedance/seedream/v5/pro/text-to-image    bytedance/seedream/v5/pro/edit            (queue API, the existing Fal class)
  Kie.ai       seedream/5-pro-text-to-image               seedream/5-pro-image-to-image             (createTask + recordInfo, the existing Kie class)
  ByteDance    NOT AVAILABLE here yet: see DIRECT for what was and was not found.

What is written here comes from the providers' own pages, read on CHECKED. It is documentation, not a real render: every route says `source: "docs"` until a real picture has been made and
`router.VERIFIED` records it. So far only Kie's picture-from-references route (the keyframe route) has been: a real keyframe charged exactly what the listed prices give. fal marks its Pro prices as not final, so they are shown as listed prices, never as promises. Mocked tests prove the code, not the provider.

  python -m pulseframe_analysis.seedream_pro <status|auto|build|estimate> --data '{...}'
"""
from __future__ import annotations

import json
import math
import sys

CHECKED = "2026-10-30"
FAL, KIE = "fal", "kie"
ROUTES = {
    FAL: {"text": "bytedance/seedream/v5/pro/text-to-image", "edit": "bytedance/seedream/v5/pro/edit"},
    KIE: {"text": "seedream/5-pro-text-to-image", "edit": "seedream/5-pro-image-to-image"},
}
ASPECTS = ("1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9")      # the shapes Kie accepts; fal takes any ratio from 1:16 to 16:1, so these work on both
RESOLUTIONS = ("1K", "2K")                                                   # Kie: basic = 1K, high = 2K. fal: sized in pixels (see _fal_size)
FORMATS = ("png", "jpeg")
MAX_REFS = 10                                                                # both providers: up to 10 reference pictures
PROMPT_MIN, PROMPT_MAX = 4, 5000                                             # Kie's stated prompt length; fal states none, so the same bounds are kept for both
FAL_MIN_PIXELS, FAL_MAX_PIXELS = 921_600, 4_624_220
FAL_TIER_PIXELS = {"low": 1536 * 1536, "high": 2048 * 2048}                  # fal prices by area: up to 1536x1536, then up to 2048x2048
FAL_USD = {"low": 0.0675, "high": 0.135}
FAL_EXTRA_REF_USD = 0.0045                                                   # every input picture after the first
KIE_CREDITS = {"1K": 7.0, "2K": 14.0}
KIE_EXTRA_REF_CREDITS = 0.5                                                  # every input picture after the first
KIE_USD_PER_CREDIT = 0.005                                                   # kept equal to budget.KIE_USD_PER_CREDIT (a test checks it)

CAPS = {
    "text": {"text_to_image": True, "edit": False, "max_refs": 0},
    "edit": {"text_to_image": False, "edit": True, "max_refs": MAX_REFS},
}
# What can and cannot be said about ByteDance's own API. Nothing here is used to send a request.
DIRECT = {
    "available": False,
    "state": "unverified",
    "reason": "ByteDance direct access could not be verified, so it is not offered. The BytePlus ModelArk (international) pages for Seedream 5.0 Pro could not be read, "
              "so its model id, endpoint, region, price and your account's access are unconfirmed.",
    "leads": ["Volcengine Ark (China) docs list model doubao-seedream-5-0-pro-260628 at ark.cn-beijing.volces.com/api/v3/images/generations, priced in yuan, "
              "read only from a summary of truncated pages.",
              "BytePlus ModelArk (international) has Seedream 5.0 pro pages, but their content was not readable when checked."],
    "needs": "A BytePlus ModelArk (or Volcengine Ark) API key, plus a read of the live API reference, before a route is built.",
    "checked": CHECKED,
}


def is_pro(model: str) -> bool:
    return any(model in r.values() for r in ROUTES.values())


def mode_of(model: str) -> str | None:
    for r in ROUTES.values():
        for m, name in r.items():
            if name == model:
                return m
    return None


def provider_of(model: str) -> str | None:
    return next((p for p, r in ROUTES.items() if model in r.values()), None)


def _need(ok: bool, message: str) -> None:
    if not ok:
        raise ValueError(message)


def _fal_size(aspect: str, resolution: str) -> dict:
    """Pixels for a shape and a size: about 1 MP for 1K and 4 MP for 2K, in steps of 16, rounded DOWN so a 2K picture never crosses fal's 2048 x 2048 price line."""
    a, b = (int(x) for x in aspect.split(":"))
    ratio = a / b
    area = 1024 * 1024 if resolution == "1K" else 2048 * 2048
    w = int(math.sqrt(area * ratio) // 16 * 16)
    h = int(math.sqrt(area / ratio) // 16 * 16)
    return {"width": w, "height": h}


def mode_for(image_urls) -> str:
    return "edit" if image_urls else "text"


def build_payload(provider: str, prompt: str, *, resolution: str = "1K", aspect: str = "16:9", image_urls=(), output_format: str = "png",
                  num_images: int = 1) -> dict:
    """{provider, mode, model, payload} for one request, checked against what the provider's page says it accepts. Raises ValueError with a plain sentence when a
    value is outside that, so nothing is sent (and nothing charged) for a request the provider would refuse. The safety checker is left at the provider's default."""
    _need(provider in ROUTES, f"{provider} does not carry Seedream 5.0 Pro here.")
    _need(image_urls is None or isinstance(image_urls, (list, tuple)), "The reference pictures must be a list of addresses.")
    urls = [u for u in (image_urls or []) if isinstance(u, str) and u]
    _need(all(u.startswith("https://") for u in urls), "Reference pictures must be https:// addresses. A file on this computer is uploaded first, so it is never sent by path.")
    _need(isinstance(num_images, int) and not isinstance(num_images, bool), "The number of pictures must be a whole number.")
    _need(isinstance(prompt, str) and PROMPT_MIN <= len(prompt.strip()) <= PROMPT_MAX, f"The prompt must be {PROMPT_MIN} to {PROMPT_MAX} characters.")
    _need(aspect in ASPECTS, f"Shape {aspect!r} is not one Seedream 5.0 Pro offers here. Choose from {', '.join(ASPECTS)}.")
    _need(resolution in RESOLUTIONS, f"Size {resolution!r} is not offered. Choose 1K or 2K.")
    _need(output_format in FORMATS, "The picture format must be png or jpeg.")
    _need(len(urls) <= MAX_REFS, f"Seedream 5.0 Pro takes at most {MAX_REFS} reference pictures; {len(urls)} were given, so nothing was sent.")
    mode = mode_for(urls)
    if provider == KIE:
        _need(num_images == 1, "Kie.ai makes one picture per request.")
        body = {"prompt": prompt.strip(), "aspect_ratio": aspect, "quality": "basic" if resolution == "1K" else "high", "output_format": output_format}
        if urls:
            body["image_urls"] = urls
    else:
        _need(1 <= num_images <= 6, "fal.ai makes 1 to 6 pictures per request.")
        size = _fal_size(aspect, resolution)
        _need(FAL_MIN_PIXELS <= size["width"] * size["height"] <= FAL_MAX_PIXELS, "That shape and size are outside what fal.ai accepts.")
        body = {"prompt": prompt.strip(), "image_size": size, "num_images": num_images, "output_format": output_format}
        if urls:
            body["image_urls"] = urls
    return {"provider": provider, "mode": mode, "model": ROUTES[provider][mode], "payload": body}


def _fal_tier(payload: dict) -> tuple[str, bool]:
    """The price tier a fal request falls in, and whether that was worked out (False: a preset whose size fal does not state, priced at the higher tier so the estimate is never low)."""
    size = payload.get("image_size", "auto_2K")
    if isinstance(size, dict):
        try:
            area = int(size["width"]) * int(size["height"])
        except (KeyError, TypeError, ValueError):
            return "high", False
        if area <= FAL_TIER_PIXELS["low"]:
            return "low", True
        return "high", area <= FAL_TIER_PIXELS["high"]
    if size in ("auto_1K", "auto_1.5K"):
        return "low", True
    if size == "auto_2K":
        return "high", True
    return "high", False


def estimate(provider: str, model: str, payload: dict) -> dict:
    """{usd, basis, credits?} for one request, from the listed prices. `usd` is None only for a model that is not a Seedream 5.0 Pro route."""
    mode = mode_of(model)
    if mode is None:
        return {"usd": None, "basis": "Not a Seedream 5.0 Pro model."}
    refs = len(payload.get("image_urls") or [])
    extra = max(0, refs - 1)
    if provider == KIE:
        credits = KIE_CREDITS["2K" if payload.get("quality") == "high" else "1K"] + KIE_EXTRA_REF_CREDITS * extra
        return {"usd": round(credits * KIE_USD_PER_CREDIT, 4), "credits": credits,
                "basis": f"{credits:g} credits (Kie's listed price: 7 for 1K, 14 for 2K, 0.5 for each reference after the first)"}
    tier, known = _fal_tier(payload)
    n = int(payload.get("num_images") or 1)
    usd = n * (FAL_USD[tier] + FAL_EXTRA_REF_USD * extra)
    note = "" if known else ", the higher size tier assumed because this size is not stated"
    return {"usd": round(usd, 4), "basis": f"fal.ai's listed price ${FAL_USD[tier]} per picture{' x ' + str(n) if n > 1 else ''}"
                                           f"{' + $' + str(FAL_EXTRA_REF_USD) + ' per reference after the first' if extra else ''} (fal marks it not final{note})"}


def _configured() -> list[str]:
    from . import router
    return [p for p in (FAL, KIE) if router.available(p)]


def auto(prompt: str = "Seedream", *, resolution: str = "1K", aspect: str = "16:9", image_urls=(), output_format: str = "png", configured=None, exclude=()) -> dict:
    """The cheapest configured route for this request, with the reason and what the others would cost. Only providers with a key and a priced, supported route are considered;
    ByteDance direct is never chosen. Ties keep fal before Kie (the router's order). Raises SystemExit with what to add when nothing is configured."""
    have = [p for p in (configured if configured is not None else _configured()) if p in ROUTES and p not in exclude]
    if not have:
        raise SystemExit("Add a fal.ai or Kie.ai key in Settings to use Seedream 5.0 Pro.")
    rows = []
    for p in have:
        b = build_payload(p, prompt, resolution=resolution, aspect=aspect, image_urls=image_urls, output_format=output_format)
        e = estimate(p, b["model"], b["payload"])
        rows.append({**b, "usd": e["usd"], "basis": e["basis"]})
    rows.sort(key=lambda r: (r["usd"], (FAL, KIE).index(r["provider"])))
    best, others = rows[0], rows[1:]
    why = (f"{_name(best['provider'])} is the cheapest of your connected routes (about ${best['usd']:.3f})." if others
           else f"{_name(best['provider'])} is the only connected route (about ${best['usd']:.3f}).")
    return {**best, "reason": why, "alternatives": [{"provider": r["provider"], "usd": r["usd"]} for r in others], "needs_confirmation": False}


def auto_for_app(data) -> dict:
    """`auto` for the app: only providers whose key is really stored can be chosen, whatever the caller lists (a list may narrow the choice, never widen it)."""
    _need(isinstance(data, dict), "Expected a JSON object.")
    have = _configured()
    asked = data.get("configured")
    if asked is not None:
        _need(isinstance(asked, (list, tuple)), "`configured` must be a list.")
        have = [p for p in have if p in asked]
    return auto(**{k: v for k, v in data.items() if k not in ("configured", "exclude")}, configured=have)


def fallback(failed: str, **kw) -> dict:
    """The route to offer when `failed` cannot be used. Never a silent switch to a dearer one: `needs_confirmation` is True when the new route costs more than the one it replaces."""
    was = None
    if failed in ROUTES:
        b = build_payload(failed, kw.get("prompt", "Seedream"), resolution=kw.get("resolution", "1K"), aspect=kw.get("aspect", "16:9"),
                          image_urls=kw.get("image_urls", ()), output_format=kw.get("output_format", "png"))
        was = estimate(failed, b["model"], b["payload"])["usd"]
    pick = auto(**{k: v for k, v in kw.items() if k != "exclude"}, exclude=(failed,))
    dearer = was is not None and pick["usd"] is not None and pick["usd"] > was + 1e-9
    return {**pick, "needs_confirmation": dearer, "was_usd": was,
            "reason": pick["reason"] + (f" It costs more than {_name(failed)} (about ${was:.3f}), so it needs your OK." if dearer else "")}


def _name(provider: str) -> str:
    return {"fal": "fal.ai", "kie": "Kie.ai"}.get(provider, provider)


def status(configured=None) -> dict:
    """What the model picker shows for Seedream 5.0 Pro: Auto, Kie.ai, fal.ai and ByteDance Direct, each with whether it can be used and why."""
    have = configured if configured is not None else _configured()
    from . import router
    routes = []
    for p in (KIE, FAL):
        sample = build_payload(p, "a picture", image_urls=["https://example.invalid/ref.png"])       # a 1K picture from one reference picture, the usual keyframe
        routes.append({"provider": p, "name": _name(p), "available": p in have, "models": ROUTES[p], "capabilities": CAPS, "max_refs": MAX_REFS,
                       "listed_usd": estimate(p, sample["model"], sample["payload"])["usd"],
                       "source": "docs", "verified": bool(router.VERIFIED.get((p, ROUTES[p]["edit"]))), "proven": {m: bool(router.VERIFIED.get((p, name))) for m, name in ROUTES[p].items()}, "checked": CHECKED,
                       "why_not": None if p in have else f"Add your {_name(p)} key in Settings."})
    return {"model": "Seedream 5.0 Pro", "kind": "image", "video": False, "auto": {"available": bool(have), "recommended": True},
            "routes": routes, "direct": {**DIRECT, "name": "ByteDance Direct"}}


def main(argv: list[str]) -> int:
    try:
        action = argv[0] if argv else "status"
        data = json.loads(argv[1]) if len(argv) > 1 else {}
        if action == "status":
            res = status()
        elif action == "auto":
            res = auto_for_app(data)
        elif action == "build":
            res = build_payload(**data)
        elif action == "estimate":
            res = estimate(data["provider"], data["model"], data["payload"])
        else:
            raise SystemExit("Unknown action.")
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except (SystemExit, ValueError) as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
