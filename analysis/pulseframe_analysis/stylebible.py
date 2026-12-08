"""Art direction: the Style Bible.

A project has one look (the style it is drawn, modelled or filmed in). The Style Bible adds what a look sentence cannot hold: proportions, lighting, materials and animation rules, and lets
one scene be played in another look (a realistic flashback inside a stylised film). Everything is kept in `project.json` under `look`:

    look.bible   {proportions, palette, lighting, materials, animation, notes}   written into every prompt as one "Style bible" line
    look.scenes  {"6": "live-action"}                                            a scene's own look; the project look everywhere else
    look.shots   {"S06-02": "claymation"}                                        one shot's own look; beats its scene's look

Order of precedence, strongest first (what a later prompt line may not override):
    1. an instruction the filmmaker locked or wrote into the shot itself ("Use only my words", a rewritten prompt)
    2. the shot's own look
    3. the scene's own look
    4. the project look and its Style Bible
    5. the reference pictures (for who the people are, never for how the picture is drawn when the look is stylised)
    6. the model's own defaults

Nothing here renders anything or changes a picture that was approved: `impact` only counts what was made under another look, so the filmmaker decides what to remake.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from .projectlock import writes
from .projectlock import replace_keeping_damaged

FIELDS = ("proportions", "palette", "lighting", "materials", "animation", "notes")
LABEL = {"proportions": "Proportions", "palette": "Palette", "lighting": "Lighting", "materials": "Materials", "animation": "Animation", "notes": "Also"}
PRECEDENCE = ["What you wrote or locked in the shot", "The shot's own look", "The scene's own look", "The project look and Style Bible", "Reference pictures (identity only in a stylised look)", "The model's defaults"]
MAX_FIELD = 400


def _project(d: str) -> dict:
    try:
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _write(d: str, project: dict) -> None:
    p = os.path.join(d, "project.json")
    tmp = p + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(project, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(tmp, p)


def bible_line(project: dict) -> str:
    """The one line written into every prompt from the Style Bible ('' when it is empty). Pure."""
    look = (project or {}).get("look")
    b = (look.get("bible") if isinstance(look, dict) else None) or {}
    parts = [f"{LABEL[k]}: {str(b[k]).strip().rstrip('.')}" for k in FIELDS if str(b.get(k) or "").strip()]
    return ("Style bible. " + ". ".join(parts) + ".") if parts else ""


def scene_style(project: dict, scene) -> str | None:
    look = (project or {}).get("look")
    s = (look.get("scenes") if isinstance(look, dict) else None) or {}
    v = s.get(str(scene))
    return v if isinstance(v, str) and v else None


def identity_only(look_id: str | None) -> str:
    """The sentence added to reference tags in a stylised look: take who the people are, not how the reference was drawn or photographed. Pure."""
    from .styleguard import family
    if family(look_id) != "stylised":
        return ""
    return " Take only the identity (face shape, hair, build, skin tone, clothes) from the reference pictures; do not copy their rendering style, lighting or photographic quality: draw the people in this project's look."


def read(d: str) -> dict:
    """{style, styles[], bible, scenes[{scene, heading, style}], precedence[], impact}"""
    from . import render
    project = _project(d)
    look = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    cur = render.resolve_look(project)
    lib = render.styles()
    scenes = []
    for name in ("directed.json", "production.json"):
        p = os.path.join(d, name)
        if os.path.exists(p):
            try:
                scenes = [{"scene": s.get("number"), "heading": s.get("heading"), "style": scene_style(project, s.get("number"))} for s in json.load(open(p, encoding="utf-8")).get("scenes", [])]
            except (OSError, ValueError):
                pass
            break
    return {"style": {"id": cur["id"], "name": lib.get(cur["id"], {}).get("name", cur["id"]), "prompt": cur["prompt"]},
            "styles": [{"id": s["id"], "name": s.get("name", s["id"]), "group": s.get("group", ""), "description": s.get("description", "")} for s in lib.values()],
            "bible": {k: str((look.get("bible") or {}).get(k) or "") for k in FIELDS}, "scenes": scenes, "shots": {k: v for k, v in (look.get("shots") or {}).items() if isinstance(v, str)}, "precedence": PRECEDENCE, "line": bible_line(project), "impact": impact(d, cur["id"])}


@writes
def set_bible(d: str, fields: dict) -> dict:
    project = _project(d)
    look = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    bible = dict(look.get("bible") or {})
    for k in FIELDS:
        if k in fields:
            v = str(fields[k] or "").strip()[:MAX_FIELD]
            if v:
                bible[k] = v
            else:
                bible.pop(k, None)
    if bible:
        look["bible"] = bible
    else:
        look.pop("bible", None)
    project["look"] = look
    _write(d, project)
    return read(d)


@writes
def set_scene(d: str, scene: int, style: str | None) -> dict:
    """Play one scene in another look (None goes back to the project look)."""
    from . import render
    if style is not None and style not in render.styles():
        raise SystemExit("That look is not in the library.")
    project = _project(d)
    look = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    scenes = dict(look.get("scenes") or {})
    if style and style != look.get("style"):
        scenes[str(scene)] = style
    else:
        scenes.pop(str(scene), None)
    if scenes:
        look["scenes"] = scenes
    else:
        look.pop("scenes", None)
    project["look"] = look
    _write(d, project)
    return read(d)


@writes
def set_shot(d: str, shot: str, style: str | None) -> dict:
    """Play one shot in another look than its scene's and the film's (None goes back). Older projects have no `shots` key and ignore it."""
    from . import render
    from .safe import check_id
    sid = check_id(shot)
    if style is not None and style not in render.styles():
        raise SystemExit("That look is not in the library.")
    project = _project(d)
    look = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    shots = dict(look.get("shots") or {})
    if style:
        shots[sid] = style
    else:
        shots.pop(sid, None)
    if shots:
        look["shots"] = shots
    else:
        look.pop("shots", None)
    project["look"] = look
    _write(d, project)
    return read(d)


def impact(d: str, style: str | None = None) -> dict:
    """What was already made under a different look from `style` (default: the current one): {keyframes, takes, shots[]}. Counts only; nothing is changed or overwritten."""
    from . import render
    project = _project(d)
    want = style or render.resolve_look(project)["id"]
    jobs = []
    try:
        jobs = json.load(open(os.path.join(d, "jobs.json"), encoding="utf-8")).get("jobs", [])
    except (OSError, ValueError):
        pass
    other: dict[str, set] = {"image": set(), "video": set()}
    for j in jobs:
        if j.get("state") == "ready" and j.get("look") and j["look"] != want and j.get("kind") in other:
            other[j["kind"]].add(j.get("shot_id"))
    shots = sorted(other["image"] | other["video"])
    return {"style": want, "keyframes": len(other["image"]), "takes": len(other["video"]), "shots": shots}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-stylebible")
    ap.add_argument("action", choices=["read", "set_bible", "set_scene", "set_shot", "impact"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = {"read": lambda: read(a.project), "set_bible": lambda: set_bible(a.project, x), "set_scene": lambda: set_scene(a.project, int(x["scene"]), x.get("style")),
               "set_shot": lambda: set_shot(a.project, x["shot"], x.get("style")), "impact": lambda: impact(a.project, x.get("style"))}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
