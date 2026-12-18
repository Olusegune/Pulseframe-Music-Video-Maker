"""Visual DNA: what makes this film look like itself, in one place, and where a shot has wandered from it.

Nothing new is stored and no second consistency system is built. The profile is read from what the project already holds: the look and Style Bible (stylebible.py), the picture-model lock
(modellock.py), the people and their reference pictures (library.py), the look of those pictures (lookcheck.py), and the measured style scores and anchor frames (stylescore.py).

`findings` are the free, local drift checks the Production Supervisor lists next to its other findings. They only flag. They never replace a picture, switch a model or send anything, and every
one can be accepted or ignored; a fix is only a request that goes through the normal queue, where the price is shown and the picture-model lock applies.

  python -m pulseframe_analysis.stylebible dna <project>        (the profile)
"""
from __future__ import annotations

import os

DRIFT_SHOW = 12          # how many drifting shots the profile names (the Supervisor lists them all)


def _read(path: str, default=None):
    import json
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _plan(d: str) -> dict:
    name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    return _read(os.path.join(d, f"{name}.json"), {"scenes": []}) or {"scenes": []}


def _characters(d: str):
    """(library characters, people the plan puts in shots as {lowercase name: first shot id})."""
    from . import library
    _, lib = library.load(d)
    chars = [i for i in lib.get("items") or [] if i.get("kind") == "character" and not i.get("sheet")]
    seen: dict[str, str] = {}
    for sc in _plan(d).get("scenes", []):
        for sh in sorted(sc.get("shots", []), key=lambda x: x.get("start", 0)):
            for n in sh.get("performers") or []:
                seen.setdefault(str(n).strip().lower(), sh["id"])
    return chars, seen


def _pictures(item: dict) -> list[str]:
    from . import library
    return [f for f in item.get("files") or [] if library.media_kind(f) == "image"]


def profile(d: str) -> dict:
    from . import lookcheck, modellock, render, stylebible, stylescore
    project = _read(os.path.join(d, "project.json"), {}) or {}
    look = render.resolve_look(project)
    lk = project.get("look") if isinstance(project.get("look"), dict) else {}
    bible = {k: str((lk.get("bible") or {}).get(k) or "").strip() for k in stylebible.FIELDS}
    chars, in_shots = _characters(d)
    try:
        lc = {i["id"]: i["state"] for i in lookcheck.status(d)["items"]}
    except Exception:
        lc = {}
    people = []
    for c in chars:
        pics = _pictures(c)
        people.append({"id": c["id"], "name": c["name"], "pictures": len(pics), "in_shots": c["name"].lower() in in_shots, "look": lc.get(c["id"]),
                       "words": bool(str(c.get("description") or c.get("words") or "").strip())})
    names = {c["name"].lower() for c in chars}
    ss = stylescore.status(d)
    anchors = [a for a in ss["anchors"] if isinstance(a, str)]
    items = [i for i in (_read(os.path.join(d, "library.json"), {}) or {}).get("items", []) if isinstance(i, dict)]
    out = {
        "look": {"id": look["id"], "name": render.styles().get(look["id"], {}).get("name", look["id"]), "words": str(look.get("prompt") or "")[:300]},
        "bible": {"filled": [k for k, v in bible.items() if v], "empty": [k for k, v in bible.items() if not v], "text": {k: v for k, v in bible.items() if v}},
        "other_looks": {"scenes": len(lk.get("scenes") or {}), "shots": len(lk.get("shots") or {})},
        "model": {"policy": modellock.policy(project), "baseline": modellock.status(d, project)["baseline_label"]},
        "people": people,
        "unnamed_people": sorted(n for n in in_shots if n not in names),
        "things": {k: sum(1 for i in items if i.get("kind") == k) for k in ("wardrobe", "prop", "set")},
        "style": {"anchors": len(anchors), "scored": ss["scored"], "drifting": ss["drifting"][:DRIFT_SHOW], "drifting_count": len(ss["drifting"]), "threshold": ss["threshold"]},
    }
    out["checklist"] = checklist(out)
    return out


def checklist(p: dict) -> list[dict]:
    """What is set and what is missing, each with the plain next step. Pure: takes the profile."""
    steps = []

    def add(id_, label, state, hint=""):
        steps.append({"id": id_, "label": label, "state": state, "hint": hint})
    filled = len(p["bible"]["filled"])
    add("look", f"Look: {p['look']['name']}", "set" if p["look"]["id"] not in ("auto", "") else "missing", "" if p["look"]["id"] != "auto" else "Choose an art style so every picture is made the same way.")
    add("bible", "Style rules (proportions, palette, lighting, materials, animation)", "set" if filled >= 3 else "partial" if filled else "missing",
        "" if filled >= 3 else "Fill in the Style Bible below: palette and lighting matter most.")
    lead = [x for x in p["people"] if x["in_shots"]]
    nopic = [x["name"] for x in lead if not x["pictures"]]
    add("identity", "A reference picture for every person who is in a shot", "set" if lead and not nopic and not p["unnamed_people"] else "missing" if (nopic or p["unnamed_people"]) else "partial",
        ("No reference picture yet for " + ", ".join(nopic + p["unnamed_people"])[:200] + ".") if (nopic or p["unnamed_people"]) else ("" if lead else "Add the people of the film in the Asset studio."))
    odd = [x["name"] for x in p["people"] if x.get("look") in ("other", "unrecorded", "yours")]
    add("people_look", "Reference pictures drawn in the film's look", "partial" if odd else "set", ("Not made in this look: " + ", ".join(odd)[:200] + ".") if odd else "")
    add("model", "One picture model", "set" if p["model"]["policy"] != "adaptive" and p["model"]["baseline"] else "partial" if p["model"]["policy"] == "adaptive" else "missing",
        "" if p["model"]["baseline"] and p["model"]["policy"] != "adaptive" else "Locked by Plan & budget once the first picture is made." if not p["model"]["baseline"] else "Adaptive allows any model.")
    add("anchors", "Anchor frames that show the look", "set" if p["style"]["anchors"] else "missing", "" if p["style"]["anchors"] else "Anchors are chosen when the style check first runs on approved keyframes.")
    add("drift", "Keyframes measured against the look", "partial" if p["style"]["drifting_count"] else "set" if p["style"]["scored"] else "missing",
        f"{p['style']['drifting_count']} keyframe(s) score under {p['style']['threshold']:g}." if p["style"]["drifting_count"] else "" if p["style"]["scored"] else "Run the style check on approved keyframes.")
    return steps


def findings(d: str) -> list[dict]:
    """Free drift findings for the Supervisor: [{shot, severity, title, detail, fix, kind, basis, actions}]. Each is something already on disk; nothing is generated or changed."""
    from . import modellock, stylescore
    project = _read(os.path.join(d, "project.json"), {}) or {}
    out = []
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(plan_name, {})
    jobs = [j for j in (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", []) if isinstance(j, dict)]
    scores = stylescore.load(d)["scores"]
    for sid in stylescore.drifting(scores):
        v = scores[sid]
        rel = str(kfs.get(sid) or "").removeprefix("project:")
        kj = next((j for j in jobs if j.get("shot_id") == sid and j.get("kind") == "image" and j.get("output") == rel), None)
        out.append({"shot": sid, "severity": "minor", "title": "Keyframe drifts from the film's look", "kind": "image", "basis": f"style|{v.get('image')}|{v['score']}",
                    "detail": f"Style score {v['score']:g} of 10 (below {stylescore.THRESHOLD:g}). {str(v.get('drift') or '').strip()}".strip(), "fix": str(v.get("fix") or ""),
                    "actions": ["accept", "ignore"] + (["fix"] if kj else [])})
        if kj:
            out[-1]["basis"] = kj["id"]
    pol = modellock.policy(project)
    base = modellock.baseline(d, project)
    if base:
        for sid, ref in kfs.items():
            rel = str(ref or "").removeprefix("project:")
            kj = next((j for j in jobs if j.get("shot_id") == sid and j.get("kind") == "image" and j.get("output") == rel), None)
            if kj and kj.get("provider") and not modellock._same(base, kj["provider"], kj.get("model", "")):          # noqa: SLF001
                ov = modellock.decide(d, project, kj["provider"], kj["model"], shot=sid)["why"].startswith("override")
                out.append({"shot": sid, "severity": "info" if ov or pol == "adaptive" else "minor", "title": "Keyframe made with another picture model", "kind": "image",
                            "basis": f"model|{kj['id']}", "fix": "",
                            "detail": f"This keyframe was made with {modellock._label(kj['provider'], kj['model'])} and the film's pictures are made with {modellock._label(base['provider'], base['model'])}" + ("; you allowed this for the shot." if ov else ". Models draw faces and materials differently."),
                            "actions": ["accept", "ignore"]})
    chars, in_shots = _characters(d)
    have = {c["name"].lower(): len(_pictures(c)) for c in chars}
    for name, first in sorted(in_shots.items(), key=lambda kv: kv[1]):
        if not have.get(name):
            out.append({"shot": first, "severity": "minor", "title": f"No reference picture for {name.title()}", "kind": "image", "basis": f"identity|{name}", "fix": "",
                        "detail": f"{name.title()} is in {first} (and maybe more shots) but has no reference picture, so each shot draws a different face.",
                        "actions": ["accept", "ignore"]})
    return out
