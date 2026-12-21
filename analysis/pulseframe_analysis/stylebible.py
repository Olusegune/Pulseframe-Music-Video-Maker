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
import uuid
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


# ---------------------------------------------------------------- worlds: one look carried from video to video

MAX_WORLDS, MAX_WORLD_FILE = 50, 512 * 1024
MAX_WORLD_CHARACTERS, MAX_CHARACTER_PICTURES, MAX_PICTURE_BYTES = 12, 4, 8 * 1024 * 1024
PICTURE_EXT = (".png", ".jpg", ".jpeg", ".webp")


def _worlds_dir() -> str:
    """Where a world keeps its characters' pictures: one folder per world, beside worlds.json."""
    return os.path.join(os.path.dirname(_worlds_file()), "worlds")


def _world_folder(wid: str) -> str | None:
    """The folder of one world's pictures, only if the id is a plain one (never a path)."""
    from .safe import ID
    if not isinstance(wid, str) or not ID.match(wid) or ".." in wid:
        return None
    return os.path.join(_worlds_dir(), wid)


def _clean_character(c) -> dict | None:
    """A character kept in a world made safe to use: a name, short texts, and picture file names that are plain names inside the world's own folder."""
    from .safe import file_part
    if not isinstance(c, dict):
        return None
    name = " ".join(str(c.get("name") or "").split())[:80]
    if not name:
        return None
    text = lambda v, n: v.strip()[:n] if isinstance(v, str) else ""                # noqa: E731
    files = [f for f in (c.get("files") if isinstance(c.get("files"), list) else []) if isinstance(f, str) and f == file_part(f, 80) and f.lower().endswith(PICTURE_EXT)]
    out = {"name": name, "notes": text(c.get("notes"), 1500), "prompt": text(c.get("prompt"), 1300), "files": files[:MAX_CHARACTER_PICTURES]}
    shape = c.get("proportions")
    if isinstance(shape, dict) and isinstance(shape.get("profile"), dict) and isinstance(shape.get("words"), str) and len(json.dumps(shape["profile"])) <= 20000:
        out["proportions"] = {"profile": shape["profile"], "words": " ".join(shape["words"].split())[:400]}
    return out


def _worlds_file() -> str:
    """The person's own list of worlds, shared by all their videos (not part of any one project)."""
    own = os.environ.get("PULSEFRAME_WORLDS_FILE")
    if own:
        return own
    base = os.environ.get("APPDATA")
    return os.path.join(base, "PULSEFRAME", "worlds.json") if base else os.path.join(os.path.expanduser("~"), ".pulseframe", "worlds.json")


def _clean_world(w) -> dict | None:
    """A saved world made safe to use: a known style, short texts, a grade inside its limits. Anything else is dropped."""
    from . import grading, render
    if not isinstance(w, dict) or not isinstance(w.get("id"), str) or w.get("style") not in render.styles():
        return None
    text = lambda v, n=1500: v.strip()[:n] if isinstance(v, str) else ""          # noqa: E731
    bible = w.get("bible") if isinstance(w.get("bible"), dict) else {}
    grade = grading.clean_grade(w.get("grade"))
    grade.pop("lut", None)                                                        # a LUT file belongs to the project it was imported into
    people = [c for c in (_clean_character(x) for x in (w.get("characters") if isinstance(w.get("characters"), list) else [])) if c][:MAX_WORLD_CHARACTERS]
    return {"id": w["id"][:20], "name": text(w.get("name"), 60) or "World", "style": w["style"], "prompt": text(w.get("prompt")), "notes": text(w.get("notes")),
            "avoid": w["avoid"][:600] if isinstance(w.get("avoid"), str) else None, "bible": {k: text(bible.get(k), MAX_FIELD) for k in FIELDS if text(bible.get(k), MAX_FIELD)}, "grade": grade,
            "characters": people}


def _load_worlds() -> list[dict]:
    path = _worlds_file()
    try:
        if os.path.getsize(path) > MAX_WORLD_FILE:
            return []
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return []
    return [w for w in (_clean_world(x) for x in (data if isinstance(data, list) else [])) if w]


def _save_worlds(items: list[dict]) -> None:
    path = _worlds_file()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def worlds(d: str) -> dict:
    from . import render
    lib = render.styles()
    return {"worlds": [{"id": w["id"], "name": w["name"], "style": lib[w["style"]].get("name", w["style"]), "characters": [c["name"] for c in w["characters"]]} for w in _load_worlds()]}


def project_characters(d: str) -> list[dict]:
    """The people this video could bring into a world: its own characters (not cast-sheet entries), with how many pictures each has."""
    from . import library
    _, lib = library.load(d)
    return [{"id": i["id"], "name": i["name"], "pictures": len(i.get("files") or [])} for i in lib.get("items") or [] if i.get("kind") == "character" and not i.get("sheet")]


def _keep_characters(d: str, folder: str, ids: list) -> list[dict]:
    """Copy the chosen characters (their words, proportions and up to four pictures each) into the world's own folder. Pictures that are missing, too big or not pictures are left out."""
    import shutil
    from . import library
    from .safe import file_part, inside
    _, lib = library.load(d)
    chosen = [i for i in lib.get("items") or [] if i.get("kind") == "character" and not i.get("sheet") and i.get("id") in ids][:MAX_WORLD_CHARACTERS]
    kept = []
    for n, it in enumerate(chosen, 1):
        names = []
        for k, rel in enumerate((it.get("files") or [])[:MAX_CHARACTER_PICTURES], 1):
            src = inside(d, rel)
            ext = os.path.splitext(str(rel))[1].lower()
            if not src or not os.path.isfile(src) or ext not in PICTURE_EXT or os.path.getsize(src) > MAX_PICTURE_BYTES:
                continue
            os.makedirs(folder, exist_ok=True)
            name = f"{n:02d}_{file_part(it['name'], 30)}_{k}{ext}"
            shutil.copyfile(src, os.path.join(folder, name))
            names.append(name)
        kept.append({"name": it["name"], "notes": it.get("notes"), "prompt": it.get("prompt"), "files": names, "proportions": it.get("proportions")})
    return kept


def save_world(d: str, name: str, character_ids=None) -> dict:
    """Keep this video's look, rules and film-wide colour grade under a name, and, if asked, the characters you pick (their words, proportions and pictures).
    Saving a name again replaces that world."""
    from . import grading
    name = " ".join(str(name or "").split())[:60]
    if not name:
        raise SystemExit("Give the world a name.")
    look = _project(d).get("look")
    look = look if isinstance(look, dict) else {"style": "auto"}
    items = [w for w in _load_worlds() if w["name"].lower() != name.lower()]
    replaced = [w for w in _load_worlds() if w["name"].lower() == name.lower()]
    if len(items) >= MAX_WORLDS:
        raise SystemExit("That is as many worlds as can be kept. Delete one first.")
    wid = uuid.uuid4().hex[:12]
    ids = [str(x) for x in character_ids] if isinstance(character_ids, list) else []
    folder = _world_folder(wid)
    try:
        people = _keep_characters(d, folder, ids) if ids and folder else []
        new = _clean_world({"id": wid, "name": name, "style": look.get("style", "auto"), "prompt": look.get("prompt"), "notes": look.get("notes"), "avoid": look.get("avoid"),
                            "bible": look.get("bible"), "grade": grading.load(d)["grades"]["film"], "characters": people})
        if not new:
            raise SystemExit("Choose an art style from the list first, then save it as a world.")
        _save_worlds([*items, new])
    except BaseException:
        _remove_folder(folder)                                     # nothing half-kept if saving stopped
        raise
    for w in replaced:
        _remove_folder(_world_folder(w["id"]))
    return worlds(d)


def _remove_folder(folder: str | None) -> None:
    import shutil
    base = os.path.realpath(_worlds_dir())
    if folder and os.path.isdir(folder) and os.path.realpath(folder).startswith(base + os.sep):
        shutil.rmtree(folder, ignore_errors=True)


def delete_world(d: str, wid: str) -> dict:
    _save_worlds([w for w in _load_worlds() if w["id"] != wid])
    _remove_folder(_world_folder(wid))
    return worlds(d)


def _bring_characters(d: str, w: dict) -> dict:
    """Add a world's characters to this video. A character this video already has (same name) is left exactly as it is; nothing is replaced."""
    import shutil
    from . import library
    from .safe import inside
    folder = _world_folder(w["id"])
    added, skipped = [], []
    for c in w.get("characters") or []:
        _, lib = library.load(d)
        if any(i.get("kind") == "character" and not i.get("sheet") and str(i.get("name", "")).lower() == c["name"].lower() for i in lib.get("items") or []):
            skipped.append(c["name"])
            continue
        rels = []
        for f in c["files"]:
            src = os.path.join(folder, f) if folder else ""
            if not (src and os.path.isfile(src) and os.path.realpath(src).startswith(os.path.realpath(folder) + os.sep)):
                continue
            rel = f"assets/refs/world_{uuid.uuid4().hex[:8]}_{f}"
            dst = inside(d, rel)
            if dst:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copyfile(src, dst)
                rels.append(rel)
        item = {"kind": "character", "name": c["name"], "files": rels, "notes": c["notes"] or None, "prompt": c["prompt"] or None}
        lib = library.upsert(d, item)
        new = next((i for i in lib["items"] if i["kind"] == "character" and i["name"].lower() == c["name"].lower() and not i.get("sheet")), None)
        if new and c.get("proportions"):
            library.set_proportions(d, new["id"], c["proportions"]["profile"], c["proportions"]["words"])
        added.append(c["name"])
    return {"added": added, "skipped": skipped}


@writes
def use_world(d: str, wid: str) -> dict:
    """Give this video a saved world: its style, rules and film grade. Scenes and shots you gave their own look keep it; pictures already made stay as they are."""
    from . import grading
    w = next((x for x in _load_worlds() if x["id"] == wid), None)
    if not w:
        raise SystemExit("That world isn't there any more.")
    project = _project(d)
    old = project.get("look") if isinstance(project.get("look"), dict) else {}
    look = {k: old[k] for k in ("scenes", "shots") if k in old}
    look.update({k: w[k] for k in ("style", "prompt", "notes", "bible") if w[k]})
    if w["avoid"] is not None:
        look["avoid"] = w["avoid"]
    project["look"] = look
    _write(d, project)
    if w["grade"]:
        grading.set_grade(d, "film", None, w["grade"])
    got = _bring_characters(d, w) if w.get("characters") else {"added": [], "skipped": []}
    return {**read(d), "characters_added": got["added"], "characters_skipped": got["skipped"]}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-stylebible")
    ap.add_argument("action", choices=["read", "set_bible", "set_scene", "set_shot", "impact", "worlds", "save_world", "use_world", "delete_world", "project_characters", "dna", "art_options", "art_get", "art_set", "feel_options", "feel_get", "feel_set", "feel_cycle"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = {"read": lambda: read(a.project), "project_characters": lambda: {"characters": project_characters(a.project)}, "set_bible": lambda: set_bible(a.project, x), "set_scene": lambda: set_scene(a.project, int(x["scene"]), x.get("style")),
               "set_shot": lambda: set_shot(a.project, x["shot"], x.get("style")), "impact": lambda: impact(a.project, x.get("style")),
               "worlds": lambda: worlds(a.project), "save_world": lambda: save_world(a.project, x.get("name"), x.get("characters")), "use_world": lambda: use_world(a.project, str(x.get("id"))),
               "delete_world": lambda: delete_world(a.project, str(x.get("id"))), "dna": lambda: __import__("pulseframe_analysis.visualdna", fromlist=["x"]).profile(a.project),
               "art_options": lambda: __import__("pulseframe_analysis.artdirection", fromlist=["x"]).options(), "art_get": lambda: __import__("pulseframe_analysis.artdirection", fromlist=["x"]).get(a.project),
               "art_set": lambda: __import__("pulseframe_analysis.artdirection", fromlist=["x"]).set_art(a.project, str(x.get("mode") or ""), x.get("look")),
               "feel_options": lambda: __import__("pulseframe_analysis.animationfeel", fromlist=["x"]).options(), "feel_get": lambda: __import__("pulseframe_analysis.animationfeel", fromlist=["x"]).get(a.project),
               "feel_set": lambda: __import__("pulseframe_analysis.animationfeel", fromlist=["x"]).set_feel(a.project, x.get("feel", x) if x else None),
               "feel_cycle": lambda: __import__("pulseframe_analysis.animationfeel", fromlist=["x"]).set_cycle(a.project, x.get("shot"), x.get("cycle"))}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
