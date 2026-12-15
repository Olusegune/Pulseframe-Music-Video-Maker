"""New, cheap and free video models: found automatically, ready to use.

The providers (Kie.ai, fal.ai) add video models all the time, and the best value is often a new open-weight family (the latest Wan, LTX, Hunyuan, CogVideo, Mochi, SkyReels...). PULSEFRAME
already reads each provider's own list once a day; this module looks through those lists for the families that are cheap to run, says which ones appeared since the last look, and puts a real
price next to each (what the model charged here, or the provider's price list). A model can then be used for a project in one click (it becomes the project's video model, the same as
picking it in Director Mode). The free route is looked for too: video models already installed in the person's own ComfyUI, and whether PULSEFRAME has a ready workflow for them.

Nothing is sent to be generated and nothing is charged by looking.

  python -m pulseframe_analysis.discover scan [--refresh]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

# families worth looking for: open-weight or budget video models (a name matches when the model id or title does)
INTEREST = [
    ("happywan", r"happy[-_ ]?wan", "Happy Wan"),      # before "wan", whose pattern would also match it
    ("wan", r"\bwan\b|wan[-_/ ]?\d", "Wan"),
    ("ltx", r"\bltx", "LTX"),
    ("hunyuan", r"hunyuan", "HunyuanVideo"),
    ("cogvideo", r"cogvideo", "CogVideoX"),
    ("mochi", r"mochi", "Mochi"),
    ("skyreels", r"skyreels", "SkyReels"),
    ("framepack", r"framepack", "FramePack"),
    ("vidu", r"\bvidu", "Vidu"),
    ("pixverse", r"pixverse", "PixVerse"),
    ("hailuo", r"hailuo|minimax", "Hailuo"),
    ("seedance-light", r"seedance.*(mini|fast|lite)", "Seedance (light)"),
    ("kling-turbo", r"kling.*turbo", "Kling Turbo"),
    ("kling", r"kling", "Kling"),                         # after the turbo line: the full models, which are not cheap but are where the newest versions appear (4.0, 4.5)
    ("magi", r"\bmagi", "Magi"),
    ("happyhorse", r"happyhorse", "HappyHorse"),
]
# the premium families: listed as "flagship", with a notice when one is a newer version than the one PULSEFRAME uses for that family
FLAGSHIP = {"kling": "kling", "magi": None}              # discover family -> router family whose model is the version to beat (None: no built-in one)
NOT_A_GENERATOR = re.compile(r"ai-avatar|lipsync|lip-sync|elements|motion-control|effects|video-to-video|/extend|upscale|remove", re.I)   # same brand, other jobs
CHEAP_USD = 0.40            # per 5-second shot: at or under this is called cheap
TEXT_ONLY = re.compile(r"text-to-video|/t2v|\bt2v\b", re.I)         # cannot start from a keyframe
LOCAL_FAMILIES = re.compile(r"wan|ltx|hunyuan|cogvideo|mochi|skyreels|framepack", re.I)


def family_of(model: str, title: str = "") -> tuple[str, str] | None:
    text = f"{model} {title}".lower()
    for key, rx, label in INTEREST:
        if re.search(rx, text):
            return key, label
    return None


def version_of(model: str) -> tuple[int, int] | None:
    """The version a model id carries, as (major, minor): kling/v4.5-preview -> (4, 5), v3 -> (3, 0), kling-2.6 -> (2, 6). None when it has none (o1, o3, names without a number). Pure."""
    m = re.search(r"(?:/v|-v|/|kling-|magi-)(\d+)(?:[.\-_](\d+))?(?=[/\-]|$)", model or "")
    return (int(m.group(1)), int(m.group(2) or 0)) if m else None


def newer_than_builtin(family: str, provider: str, model: str) -> bool:
    """Is this model a later version than the one PULSEFRAME uses for the same family on this provider? Only for the families in FLAGSHIP that have one. Pure apart from reading the router."""
    from .router import FAMILIES
    fam = FLAGSHIP.get(family)
    base = FAMILIES.get(fam, {}).get(provider) if fam else None
    a, b = version_of(model), version_of(base) if base else None
    return bool(a and b and a > b)


def _known() -> set[str]:
    from .router import FAMILIES
    return {m for f in FAMILIES.values() for p, m in f.items() if p in ("kie", "fal", "google") and isinstance(m, str)}


def cloud(refresh: bool = False, providers: tuple[str, ...] = ("kie", "fal")) -> tuple[list[dict], list[str]]:
    """Cheap-family video models in the providers' own lists: [{provider, model, title, family, label, new, known, price_usd, cheap}], and notes about anything that could not be read."""
    from . import render
    from .routing import shot_price
    known = _known()
    rows, notes = [], []
    for p in providers:
        try:
            items = render.catalog(p, "video", refresh)
        except (SystemExit, Exception) as e:                # noqa: BLE001  one provider being down must not hide the other
            notes.append(f"{p}: could not read its list ({str(e)[:80] or type(e).__name__}).")
            continue
        for it in items:
            fam = family_of(it["model"], it.get("title", ""))
            if not fam or TEXT_ONLY.search(it["model"]) or (fam[0] in FLAGSHIP and NOT_A_GENERATOR.search(it["model"])):
                continue
            try:
                price = shot_price(p, it["model"])
            except Exception:                               # noqa: BLE001
                price = None
            rows.append({"provider": p, "model": it["model"], "title": it.get("title") or it["model"], "family": fam[0], "label": fam[1], "new": bool(it.get("fresh")),
                         "known": it["model"] in known, "price_usd": price, "cheap": price is not None and price <= CHEAP_USD,
                         "flagship": fam[0] in FLAGSHIP, "newer": newer_than_builtin(fam[0], p, it["model"])})
    rows.sort(key=lambda r: (not (r["new"] or r["newer"]), r["price_usd"] is None, r["price_usd"] or 0, r["title"]))
    return rows, notes


def local() -> dict:
    """Video models already installed in this computer's ComfyUI, and whether a ready workflow exists for them: {reachable, installed: [{file, family, ready}], advice}."""
    from . import comfy, comfy_setup
    if not comfy.reachable():
        return {"reachable": False, "installed": [], "advice": "ComfyUI is not running. Start it (or install it in Settings) and look again to find free models on this computer."}
    base = comfy.config()["url"].rstrip("/")
    r = comfy_setup._get(base + "/object_info", 30)
    info = r.json() if r is not None else {}
    files = sorted({f for node, fld in (("UNETLoader", "unet_name"), ("CheckpointLoaderSimple", "ckpt_name"), ("DiffusionModelLoaderKJ", "model_name")) for f in comfy_setup._options(info, node, fld)
                    if LOCAL_FAMILIES.search(f)})
    ready = {it["id"]: it["ready"] for it in comfy_setup.plan(info)} if info else {}
    out = []
    for f in files:
        wan22 = bool(re.search(r"wan2\.?2.*ti2v", f, re.I))
        out.append({"file": f, "family": (family_of(f) or ("", "video"))[1], "ready": wan22 and bool(ready.get("pulseframe-video-wan22"))})
    advice = ("These are installed in your ComfyUI. The ones marked ready already work in PULSEFRAME: video renders free on this computer. For the others, add a workflow for them under Settings, ComfyUI."
              if out else "No Wan, LTX or similar video model was found in your ComfyUI. Press Set up ComfyUI in Settings to download Wan 2.2 5B, a free model that runs on a recent graphics card.")
    return {"reachable": True, "installed": out, "advice": advice}


def scan(refresh: bool = False) -> dict:
    rows, notes = cloud(refresh)
    return {"cloud": rows, "local": local(), "notes": notes, "new": sum(1 for r in rows if r["new"]), "newer": sum(1 for r in rows if r["newer"]), "cheap": sum(1 for r in rows if r["cheap"]), "checked": int(time.time()), "cheap_usd": CHEAP_USD}


def in_catalog(provider: str, model: str, kind: str = "video") -> bool:
    """Is this model in the provider's own list (what a person may pin for a project besides PULSEFRAME's built-in families)? Reads the saved list; never the network."""
    from . import render
    try:
        return any(it["model"] == model for it in render.catalog(provider, kind))
    except (SystemExit, Exception):                          # noqa: BLE001
        return False


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-discover")
    ap.add_argument("action", choices=["scan"])
    ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args(argv)
    try:
        print(json.dumps({"event": "result", "data": scan(a.refresh)}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
