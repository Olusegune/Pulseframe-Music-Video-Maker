"""The exact batch a billable engine command is about to queue (S-01).

The shell asks this before it runs a command that can queue a render (retry on a cheaper model, fix a hand, remake keyframes, the Supervisor's
Fix/Regenerate, a Compose motion take, Overnight's cloud keyframes, the budget guard's reroute). It changes nothing and sends nothing. The answer is
what the one-use spend token is bound to, so a screen cannot confirm one batch and run another.

  python -m pulseframe_analysis.spendplan <command> <action> <project> --data '{...}'

prints {"event": "result", "data": {"provider", "kind", "shots", "free"}}. `provider` is the paid provider(s) the batch goes to (joined with "+" when the
batch is spread over several) or "comfyui" when everything runs locally; `kind` likewise; `shots` has one entry per picture or clip to be made (a hand fix
of 3 versions lists its shot 3 times), so a token for a smaller batch cannot pay for a bigger one.
"""
from __future__ import annotations

import argparse
import json
import sys

FREE = "comfyui"


def _batch(entries: list[tuple[str, str, str]]) -> dict:
    """entries: (provider, kind, shot) for everything the command will queue."""
    paid = [e for e in entries if e[0] != FREE]
    if not paid:
        return {"provider": FREE, "kind": "video", "shots": [], "free": True}
    return {"provider": "+".join(sorted({e[0] for e in paid})), "kind": "+".join(sorted({e[1] for e in paid})),
            "shots": sorted(e[2] for e in paid), "free": False}


def _kind(k) -> str:
    return k if k in ("image", "video", "lipsync") else "video"


def plan(d: str, command: str, action: str, x: dict) -> dict:
    if command == "retry_cheaper":
        if action != "retry":
            return _batch([])
        from .retrycheap import _job
        j = _job(d, str(x.get("job", "")))
        return _batch([(str(x.get("provider", "")), _kind(j.get("kind", "video")), j["shot_id"])])
    if command == "restyle":
        if action != "queue":
            return _batch([])
        from .restyle import _take
        j = _take(d, str(x.get("job", "")))
        return _batch([("kie", "video", j["shot_id"])])
    if command == "nb3_tools":
        return _batch([("google", "image", str(x["shot"]))] if action == "run" else [])
    if command == "hand_fix":
        if action != "queue":
            return _batch([])
        from .handfix import MAX_VARIANTS, _model
        row = _model(d, x["shot"], x.get("provider"), x.get("model"))
        n = max(1, min(MAX_VARIANTS, int(x.get("variants") or 1)))
        return _batch([(row["provider"], "image", x["shot"])] * n)
    if command == "rerender":
        if action != "queue":
            return _batch([])
        from .handfix import MAX_VARIANTS, _model
        row = _model(d, x["shot"], x.get("provider"), x.get("model"))
        n = max(1, min(MAX_VARIANTS, int(x.get("variants") or 1)))
        return _batch([(row["provider"], "image", x["shot"])] * n)
    if command == "keyframe_set":
        if action == "remake_run":
            from .keyframeset import remake_items
            return _batch([(it["provider"], "image", it["shot"]) for it in remake_items(d, x.get("shots"))])
        if action == "style_remake_run":
            from .stylescore import remake_items
            return _batch([(it["provider"], "image", it["shot"]) for it in remake_items(d, x.get("shots"))])
        if action == "remodel_run":
            from .keyframeset import remodel_plan
            p = remodel_plan(d, x.get("provider"), x.get("model"))
            want = set(x.get("shots") or [])
            return _batch([(p["target"]["provider"], "image", s) for s in p["shots"] if not want or s in want])
        return _batch([])
    if command == "supervisor":
        if x.get("action") not in ("fix", "regenerate") or action not in ("decide", "decide_many"):
            return _batch([])
        from .supervisor import collect
        items = {i["id"]: i for i in collect(d)}
        ids = [x["item"]] if action == "decide" else list(x.get("items") or [])
        chosen = [items[i] for i in ids if i in items]
        provider = str(x.get("provider") or "")
        if not provider:
            raise SystemExit("Choose which provider renders it.")
        return _batch([(provider, _kind(it["kind"]), it["shot"]) for it in chosen])
    if command == "compose":
        if action != "queue_motion":
            return _batch([])
        return _batch([(str(x.get("provider", "")), "video", x["shot"])])
    if command == "overnight":
        if action != "start":
            return _batch([])
        if x.get("cloud"):          # Make my film: the keyframes are the batch confirmed up front; the videos follow under the cap the person set
            from .golden import status as gs
            from .overnight import cloud_routes
            img, _ = cloud_routes(d)
            return _batch([(img["provider"], "image", s["id"]) for s in gs(d)["shots"] if s["described"] and not s["locked"] and not s["keyframe"] and s["take"] == "none"])
        from .overnight import start_plan
        _, _, src, todo = start_plan(d)
        return _batch([(src["provider"], "image", s) for s in todo])
    if command == "budget":
        if action != "reroute":
            return _batch([])
        from .budget import reroute_plan
        return _batch([(alt["provider"], j.get("kind", "video"), j["shot_id"]) for j, alt in reroute_plan(d, str(x.get("provider", "")), x.get("to"))])
    raise SystemExit("Unknown command.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-spendplan")
    ap.add_argument("command")
    ap.add_argument("action")
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        print(json.dumps({"event": "result", "data": plan(a.project, a.command, a.action, json.loads(a.data))}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
