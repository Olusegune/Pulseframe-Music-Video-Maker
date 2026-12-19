"""Re-render Image for a shot's keyframe: the same picture under another light-and-surface treatment.

The current keyframe is the only picture sent, with an instruction to keep its people, pose, costume, camera, framing and setting and to change only how light and surfaces are rendered. Preservation is attempted
by the model, not guaranteed. It reuses the hand-fix route: the new keyframes are made beside the old one and wait (the old keyframe is untouched); keyframeset.swap_apply uses them in one undoable step and
the old keyframe is still in the shot's history. A model that cannot see pictures is never used, and nothing falls back to a text-to-image request.

  python -m pulseframe_analysis.rerender <plan|queue> <project> --data '{"shot": "S01-01", "preset": "clay", "strength": 80, "overrides": {}, "variants": 1, "provider": null, "model": null}'

`plan` is free. `queue` is billable (it goes through the shell's spend gate like a hand fix). For asset pictures (characters, outfits, props, places) the same treatment is chosen in the assets sheet and goes
through refgen with a `rerender` request.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

from . import rendering
from .handfix import MAX_VARIANTS, _keyframe, _model

KIND = "rerender"


def _spec(d: str, shot_id: str, x: dict) -> dict:
    project = rendering._project(d)
    c = _keyframe(d, shot_id)
    from .render import _shot
    from .library import _plan
    plan_name, plan = _plan(d)
    shot, _scene = _shot(plan, shot_id)
    kind, text, people = rendering._shot_subject(shot)
    protected = [str(p) for p in (x.get("protected") or [])][:10]
    if x.get("colour_policy") == "drop":
        protected = []                                          # the person chose to let the colours go
    snap = rendering.for_treatment(project, str(x.get("preset") or ""), x.get("strength", 100), x.get("overrides"), kind, text, protected, people)
    if not snap:
        raise SystemExit("That treatment adds nothing for this picture. Nothing was sent.")
    clash = []
    res = rendering.resolve({"rendering": {"schema": 1, "mode": "on", "preset": str(x.get("preset")), "strength": rendering._pct(x.get("strength", 100), 100), "custom": rendering._state(project).get("custom") or []}})
    if res and res.get("drops_colour") and any(any(w in p.lower() for w in rendering.COLOUR_WORDS) for p in protected) and x.get("colour_policy") not in ("keep", "drop"):
        clash = [{"why": f"{res['name']} draws everything in one colour, but you asked to keep colours.", "options": ["keep", "drop", "cancel"]}]
    return {"snap": snap, "keyframe": c["rel"], "conflicts": clash, "colour_policy": x.get("colour_policy")}


def plan(d: str, shot_id: str, x: dict) -> dict:
    row = _model(d, shot_id, x.get("provider"), x.get("model"))
    sp = _spec(d, shot_id, x)
    n = max(1, min(MAX_VARIANTS, int(x.get("variants") or 1)))
    from .routing import batch_usd
    return {"model": row["label"], "provider": row["provider"], "variants": n, "usd_est": round(batch_usd(d, [shot_id], row["provider"], row["model"], "image") * n, 2), "words": sp["snap"]["text"],
            "avoid": sp["snap"]["avoid"], "skipped": sp["snap"]["skipped"], "conflicts": sp["conflicts"], "limits": rendering.LIMITS, "keyframe": sp["keyframe"]}


def queue(d: str, shot_id: str, x: dict) -> dict:
    from .keyframeset import _need_key
    from .render import enqueue
    row = _model(d, shot_id, x.get("provider"), x.get("model"))
    _need_key(row["provider"])
    sp = _spec(d, shot_id, x)
    if sp["conflicts"]:
        raise SystemExit("Choose whether to keep the colours first. Nothing was sent.")
    full = os.path.join(d, "media", f"{rendering.re.sub(r'[^A-Za-z0-9_-]', '_', shot_id)}_rerender_src_{int(time.time() * 1000)}.png")
    os.makedirs(os.path.dirname(full), exist_ok=True)
    from PIL import Image
    with Image.open(os.path.join(d, sp["keyframe"])) as im:
        im.convert("RGB").save(full)
        size = list(im.size)
    rel = os.path.relpath(full, d).replace("\\", "/")
    instruction = rendering.rerender_instruction(sp["snap"])
    spec = {"crop": rel, "box": [0, 0, size[0], size[1]], "source": sp["keyframe"], "size": size, "instruction": instruction, "marked": [0, 0, 1, 1], "rerender": {"preset": sp["snap"]["preset"], "strength": sp["snap"]["strength"], "parent": sp["keyframe"]}}
    n = max(1, min(MAX_VARIANTS, int(x.get("variants") or 1)))
    made = enqueue(d, [shot_id], row["provider"], row["model"], {"_variants": n, "_hand_fix": spec, "_swap_in": KIND}, [], kind="image")
    if not made:
        raise SystemExit("Nothing was queued: the shot is locked, or the same picture is already being made.")
    from .routing import batch_usd
    return {"queued": len(made), "jobs": made, "model": row["label"], "usd_est": round(batch_usd(d, [shot_id], row["provider"], row["model"], "image") * len(made), 2)}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-rerender")
    ap.add_argument("action", choices=["plan", "queue"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data or "{}")
        shot = str(x.get("shot") or "")
        out = (plan if a.action == "plan" else queue)(a.project, shot, x)
        print(json.dumps({"event": "result", "data": out}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
