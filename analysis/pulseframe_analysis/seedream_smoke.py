"""A real, small, capped test of the Seedream 5.0 Pro routes: one picture from words, then one edit of that picture, on each provider you have a key for.

It spends real money, so it does nothing unless you pass --yes. Without it, it only prints what it would send and what that should cost. Keys are read from the environment (KIE_KEY, FAL_KEY),
never from arguments and never printed. A request whose listed price is above the cap is refused before it is sent, and a provider is stopped at its first failure.

  set the keys in your own terminal, then:
  python -m pulseframe_analysis.seedream_smoke                      (dry run: nothing is sent)
  python -m pulseframe_analysis.seedream_smoke --yes                (really send; both providers with a key)
  python -m pulseframe_analysis.seedream_smoke --yes --provider kie --cap 0.25

Pictures and a summary go to a new folder (seedream_smoke_<time>) in the current directory. What each provider reports it charged is printed next to the listed price: that comparison is the point.
Nothing here marks a route proven: print the summary, check the pictures with your own eyes, then record it in router.VERIFIED.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

import requests

from . import render, seedream_pro as S

TEXT_PROMPT = "A cozy modern apartment living room at night, warm lamp light, a city skyline through the window, cinematic wide shot"
EDIT_PROMPT = "The same room redrawn as a stylised low-poly 3D animation still: faceted geometric furniture, flat shading, same layout and lighting"
POLL_EVERY, TIMEOUT = 5.0, 300.0
ENV = {"kie": "KIE_KEY", "fal": "FAL_KEY"}
ADAPTER = {"kie": render.Kie, "fal": render.Fal}


def _download(url: str, path: str) -> int:
    r = requests.get(url, timeout=120)
    r.raise_for_status()
    with open(path, "wb") as f:
        f.write(r.content)
    return len(r.content)


def run_one(provider: str, step: str, prompt: str, refs: list[str], out_dir: str, cap: float, go: bool, adapter=None, sleep=time.sleep) -> dict:
    """One request on one provider. Returns {ok, ...}. Never raises for a provider problem: the caller stops the provider on ok=False."""
    b = S.build_payload(provider, prompt, resolution="1K", aspect="16:9", image_urls=refs)
    est = S.estimate(provider, b["model"], b["payload"])
    row = {"provider": provider, "step": step, "model": b["model"], "listed_usd": est["usd"], "basis": est["basis"], "ok": False}
    if est["usd"] is None or est["usd"] > cap:
        return {**row, "error": f"refused: the listed price {est['usd']} is above the cap ${cap:.2f}"}
    if not go:
        return {**row, "ok": True, "dry_run": True, "note": "not sent"}
    try:
        a = adapter or ADAPTER[provider]()
        t0 = time.time()
        sub = a.submit(b["model"], b["payload"])
        meta = {k: v for k, v in sub.items() if k in ("status_url", "response_url")}
        while True:
            r = a.poll(b["model"], sub["id"], meta)
            if r["state"] == "done":
                break
            if r["state"] == "failed":
                return {**row, "error": f"the provider reported a failure: {r.get('error')}"}
            if time.time() - t0 > TIMEOUT:
                return {**row, "error": f"no result after {TIMEOUT:.0f} s; the request may still be charged: check the provider's dashboard", "task": sub["id"]}
            sleep(POLL_EVERY)
        name = f"{provider}_{step}.{b['payload'].get('output_format', 'png')}"
        size = _download(r["url"], os.path.join(out_dir, name))
        return {**row, "ok": True, "seconds": round(time.time() - t0, 1), "file": name, "bytes": size, "result_url": r["url"], "task": sub["id"],
                "charged": r.get("cost"), "charged_unit": r.get("cost_unit"),
                **({"charged_usd": round(float(r["cost"]) * S.KIE_USD_PER_CREDIT, 4)} if r.get("cost") and r.get("cost_unit") == "credits" else {})}
    except SystemExit as e:                                  # a missing key and the like
        return {**row, "error": str(e)}
    except Exception as e:                                   # noqa: BLE001  a smoke test reports, it does not crash half way
        return {**row, "error": f"{type(e).__name__}: {e}"}


def run(providers: list[str], go: bool, cap: float, out_dir: str, make_adapter=None, sleep=time.sleep) -> list[dict]:
    os.makedirs(out_dir, exist_ok=True)
    rows: list[dict] = []
    for p in providers:
        if go and not os.environ.get(ENV[p]):
            rows.append({"provider": p, "step": "-", "ok": False, "error": f"no {ENV[p]} in the environment: skipped"})
            continue
        a = make_adapter(p) if (make_adapter and go) else None
        first = run_one(p, "text", TEXT_PROMPT, [], out_dir, cap, go, a, sleep)
        rows.append(first)
        if not first["ok"]:
            continue                                         # stop this provider at its first failure
        refs = [first["result_url"]] if go else ["https://example.invalid/reference.png"]
        rows.append(run_one(p, "edit", EDIT_PROMPT, refs, out_dir, cap, go, a, sleep))
    return rows


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="seedream_smoke")
    ap.add_argument("--yes", action="store_true", help="really send requests (spends money)")
    ap.add_argument("--provider", choices=["kie", "fal", "both"], default="both")
    ap.add_argument("--cap", type=float, default=0.50, help="refuse any single request whose listed price is above this many dollars (default 0.50)")
    a = ap.parse_args(argv)
    providers = ["kie", "fal"] if a.provider == "both" else [a.provider]
    out = os.path.join(os.getcwd(), time.strftime("seedream_smoke_%Y%m%d_%H%M%S"))
    rows = run(providers, a.yes, max(0.01, min(a.cap, 5.0)), out)
    for r in rows:
        print(json.dumps(r, ensure_ascii=False))
    listed = sum(r.get("listed_usd") or 0 for r in rows if r.get("ok") and not r.get("dry_run"))
    print(f"\n{'DRY RUN: nothing was sent.' if not a.yes else 'Sent.'} Listed price of what succeeded: about ${listed:.3f}. Files: {out}")
    return 0 if all(r["ok"] for r in rows) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
