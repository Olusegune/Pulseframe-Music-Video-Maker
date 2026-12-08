"""The golden path's helpers: what to do next, what finishing would cost, and one free button that gets a video ready.

  tip       the single next FREE thing worth doing for this project (name who sings, design the dance, run the check), or none
  finish    what it would cost to finish the video in each mode (Balanced, Premium, Cheapest...), from the real prices, before anything is rendered
  prepare   the free preparation in one go: listen to the voices (suggestions only), design the dance if none is, run every free check

Nothing here sends anything anywhere or charges anything, and nothing here overwrites a choice the person made.

  python -m pulseframe_analysis.guide <tip|finish|prepare> <project>
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _plan(d: str) -> tuple[str, dict] | None:
    for name in ("directed", "production"):
        p = _read(os.path.join(d, f"{name}.json"))
        if isinstance(p, dict) and p.get("scenes"):
            return name, p
    return None


def record_check(d: str, summary: dict) -> None:
    """Remember that Check my video was run (and what it found), so the next-step hint stops asking for it."""
    try:
        os.makedirs(os.path.join(d, "cache"), exist_ok=True)
        with open(os.path.join(d, "cache", "checkup.json"), "w", encoding="utf-8") as f:
            json.dump({"at": int(time.time()), "summary": summary}, f)
    except OSError:
        pass


def tip(d: str) -> dict | None:
    """The one next free step: {id, text, label, open}. None when there is nothing useful to suggest."""
    got = _plan(d)
    if not got:
        return None
    _, plan = got
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    cast = [c.get("name") for c in plan.get("characters", []) if isinstance(c, dict) and c.get("name")]
    lyrics = sm.get("lyrics") or []
    if lyrics and len(cast) >= 2 and not any(l.get("singers") or l.get("mode") for l in lyrics):
        return {"id": "voices", "open": "voices", "label": "Open Voices", "text": "Say who sings or speaks each line, so the right person sings on screen (free)."}
    from .choreo import numbered_sections
    from .onboarding import HOOK_SECTION, choreo_get
    hooks = [s for s in numbered_sections(sm) if HOOK_SECTION.search(s["base"])] if sm.get("sections") else []
    if hooks and cast and not (choreo_get(d).get("plan") or {}).get("made"):
        return {"id": "dance", "open": "dance", "label": "Open Dance Studio", "text": "Design the dance for your chorus: free, instant, and it goes into every dance shot's prompt."}
    if not os.path.exists(os.path.join(d, "cache", "checkup.json")):
        return {"id": "check", "open": "check", "label": "Run Check", "text": "Run Check my video (free) before you spend anything: it lists what would go wrong."}
    return None


# ---------------------------------------------------------------- what finishing would cost

def finish(d: str) -> dict:
    """The cost to finish the video in each mode: {shots, keyframes, modes: {mode: {usd, free, approx, label, reason}}}. `usd` is None when no price could be worked out."""
    from . import routing
    got = _plan(d)
    if not got:
        return {"shots": 0, "keyframes": 0, "modes": {}}
    name, plan = got
    shots = [s for sc in plan["scenes"] for s in sc.get("shots", [])]
    jobs = (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
    have_video = {j["shot_id"] for j in jobs if isinstance(j, dict) and j.get("state") == "ready" and j.get("kind", "video") != "image" and j.get("output")}
    own = {j["shot_id"] for j in jobs if isinstance(j, dict) and j.get("provider") == "own" and j.get("state") == "ready"}
    kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(name, {})
    need_video = [s for s in shots if s["id"] not in have_video and s["id"] not in own]
    need_kf = [s for s in need_video if not kfs.get(s["id"])]
    project = _read(os.path.join(d, "project.json"), {}) or {}
    out = {}
    for mode in routing.MODES:
        proj = {**project, "routing": {**(project.get("routing") or {}), "mode": mode, "pins": {}}}
        v, i = routing.pick(proj, "video"), routing.pick(proj, "image")
        if v.get("provider") is None:
            out[mode] = {"usd": None, "free": bool(v.get("free")), "approx": False, "label": "", "reason": v.get("reason") or "Not available."}
            continue
        if v.get("free") and (i.get("free") or not need_kf):
            out[mode] = {"usd": 0.0, "free": True, "approx": False, "label": v.get("label", ""), "reason": ""}
            continue
        vp, ip = v.get("price_usd"), (0.0 if i.get("free") else i.get("price_usd"))
        approx = (vp is None and not v.get("free") and bool(need_video)) or (ip is None and bool(need_kf))
        vp = 0.0 if v.get("free") else (vp if vp is not None else routing.FALLBACK_USD["video"])
        ip = ip if ip is not None else routing.FALLBACK_USD["image"]
        units = sum(max(1.0, math.ceil(round(s.get("end", 0) - s.get("start", 0), 2)) / routing.SHOT_SECONDS) for s in need_video)   # the video price is per 5 s
        out[mode] = {"usd": round(units * vp + len(need_kf) * ip, 2), "free": False, "approx": approx, "label": v.get("label", ""), "reason": ""}
    return {"shots": len(need_video), "keyframes": len(need_kf), "modes": out}


# ---------------------------------------------------------------- one button

def prepare(d: str) -> dict:
    """The free preparation, step by step. Each step says what it did or why it did not; one failing never stops the others. Never overwrites a choice: voices are only suggested, a dance is
    only designed when there is none, and the checks only read."""
    steps = []

    def run(name, fn):
        try:
            steps.append({"step": name, **fn()})
        except SystemExit as e:
            steps.append({"step": name, "ok": False, "note": str(e)})
        except Exception as e:                       # noqa: BLE001
            steps.append({"step": name, "ok": False, "note": f"{type(e).__name__}: {e}"})

    def voices():
        from . import singers
        if not (_read(os.path.join(d, "songmap.json"), {}) or {}).get("lyrics"):
            return {"ok": True, "skipped": True, "note": "There are no lyrics to listen for."}
        if not singers._vocals(d):
            return {"ok": True, "skipped": True, "note": "The singing voice has not been separated from the song yet, so there is nothing to listen to."}
        r = singers.guess(d)
        return {"ok": True, "note": f"Listened to {r['guessed']} lines. Suggestions are in Voices; nothing was changed."}

    def dance():
        from . import dance_plan
        from .onboarding import choreo_get
        if (choreo_get(d).get("plan") or {}).get("made"):
            return {"ok": True, "skipped": True, "note": "A dance plan already exists, so it was left as it is."}
        r = dance_plan.plan(d, [], 1, False)
        return {"ok": True, "note": f"The story calls for a dance in {r['shots']} shots (with {r['moves_used']} moves; {r['signature']['name']} is the chorus move) and not in {r['skipped']}."}

    def check():
        from . import checkup
        r = checkup.run(d)
        record_check(d, r["summary"])
        s = r["summary"]
        return {"ok": True, "note": "Nothing to fix." if r["clean"] else f"{s['fix']} to fix, {s['look']} worth a look, {s['note']} for your information.", "summary": s}

    run("Listen to the voices", voices)
    run("Design the dance", dance)
    run("Check the video", check)
    return {"steps": steps, "ok": all(s.get("ok") for s in steps)}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-guide")
    ap.add_argument("action", choices=["tip", "finish", "prepare"])
    ap.add_argument("project")
    a = ap.parse_args(argv)
    try:
        res = {"tip": lambda: {"tip": tip(a.project)}, "finish": lambda: finish(a.project), "prepare": lambda: prepare(a.project)}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
