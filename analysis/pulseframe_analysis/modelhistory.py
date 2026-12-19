"""The generation history: every picture and video the project asked for, in order, with the model that made it and who asked.

It is read from jobs.json, which already holds each job; nothing here changes it. Each row says which part of the app asked (the person at a screen, overnight, a cheaper retry, the Supervisor...),
whether the model differs from the one before for that shot, and what the picture-model lock decided. Two finished jobs with the same shot, model and kind within a few minutes are listed as
a possible double charge, so a repeated click or a restart that queued twice can be seen and refunded.
"""
from __future__ import annotations

import os

ORIGINS = {"render": "you, on a screen", "assets": "the Asset studio", "overnight": "an overnight run", "autonomy": "an unattended run", "retrycheap": "a cheaper retry",
           "budget": "a budget switch", "supervisor": "the Supervisor", "keyframeset": "a keyframe set", "handfix": "a hand fix", "stills": "a moving still", "compose": "a motion take",
           "agentapi": "an agent", "app": "the app"}
DUPLICATE_WINDOW_S = 300


def _read(path: str, default=None):
    import json
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def history(d: str, shot: str | None = None, kind: str | None = None, limit: int = 300) -> dict:
    from .modellock import _label
    jobs = [j for j in ((_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])) if isinstance(j, dict) and j.get("provider")]
    jobs.sort(key=lambda j: j.get("created") or 0)
    rows, prev = [], {}
    for j in jobs:
        k = j.get("kind", "video")
        key = (j.get("shot_id"), k, j.get("frame", "start"))
        model = j.get("model") or ""                                  # a job from an early version, or a damaged one, may not say which model made it
        changed = key in prev and prev[key] != (j["provider"], model)
        prev[key] = (j["provider"], model)
        mc = j.get("model_change")
        rows.append({"id": j["id"], "shot": j.get("shot_id"), "kind": k, "provider": j["provider"], "model": model, "label": _label(j["provider"], model),
                     "state": j.get("state"), "created": j.get("created"), "cost": j.get("cost"), "rejected": bool(j.get("rejected")), "retry_of": j.get("source_job"),
                     "origin": ORIGINS.get(j.get("origin") or "app", j.get("origin") or "the app") if j.get("origin") else "an earlier version (not recorded)",
                     "lock": (j.get("lock") or {}).get("why"), "changed_model": bool(mc) or changed,
                     "changed_from": _label(mc["from"]["provider"], mc["from"]["model"]) if mc else None, "error": (j.get("error") or "")[:200] or None})
    dupes, seen = [], {}
    for r in rows:
        if r["state"] not in ("ready", "submitted", "queued", "submitting"):
            continue
        key = (r["shot"], r["kind"], r["provider"], r["model"])
        last = seen.get(key)
        if last and (r["created"] or 0) - (last["created"] or 0) <= DUPLICATE_WINDOW_S:
            dupes.append({"shot": r["shot"], "kind": r["kind"], "label": r["label"], "jobs": [last["id"], r["id"]],
                          "cost": round(sum(float(x["cost"]) for x in (last, r) if x.get("cost")), 2) or None})
        seen[key] = r
    flagged = [r for r in rows if r["changed_model"]]
    out = [r for r in rows if (shot is None or r["shot"] == shot) and (kind is None or r["kind"] == kind)]
    return {"rows": list(reversed(out))[:limit], "total": len(out), "changes": len(flagged), "duplicates": dupes,
            "models": {k: sorted({r["label"] for r in rows if r["kind"] == k and r["state"] == "ready"}) for k in sorted({r["kind"] for r in rows})}}
