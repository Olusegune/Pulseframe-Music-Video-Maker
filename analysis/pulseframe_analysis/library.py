"""Reference library, shot versions and storyboard thumbnails.

Library (project.json "library", schema_version 2):
  items:   [{id, kind, name, files: [relpath], notes}]   kind: character | set | prop | wardrobe | lighting | style | video | audio
  assign:  {"project": [ids], "scenes": {"3": {"add": [ids], "remove": [ids]}}, "shots": {"S03-02": {"add": [], "remove": []}}}
A shot's references = project items, plus/minus its scene's changes, plus/minus its own. Characters are also
included automatically when they perform in the shot. The legacy "references" block is migrated once and kept.

Versions (shots.json): {shot_id: {"approved": job_id | None, "locked": bool}}. Regenerating never replaces
the approved take; a new take is only used after it is approved.
"""
from __future__ import annotations

import argparse
import hashlib
from .mentions import places_named
from . import revisions
from .projectlock import locked, writes
from .safe import sha1 as _sha1
import json
import os
import subprocess
import sys
import time
import uuid

from .shothistory import tracked
from .projectlock import replace_keeping_damaged

KINDS = ["character", "set", "prop", "wardrobe", "lighting", "style", "video", "audio"]
# order references are sent in when a model takes fewer than we have
PRIORITY = {"character": 0, "wardrobe": 1, "set": 2, "prop": 3, "lighting": 4, "style": 5, "video": 6, "audio": 7}
IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".avif", ".jfif", ".ico", ".svg")
VIDEO_EXT = (".mp4", ".mov", ".webm", ".mkv", ".m4v")
AUDIO_EXT = (".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg")
ACTIVE = ("queued", "submitting", "submitted")


def emit(**kw) -> None:
    try:
        print(json.dumps(kw), flush=True)
    except (OSError, ValueError):   # the app went away: nobody to tell
        pass


def _read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, data) -> None:
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    for i in range(40):  # Windows: the target may be open in another process for a moment
        try:
            replace_keeping_damaged(tmp, path)
            return
        except PermissionError:
            time.sleep(0.05 * (i + 1) if i < 10 else 0.5)
    replace_keeping_damaged(tmp, path)


def media_kind(path: str) -> str:
    """image, video or audio; anything else (a written spec, a PDF, a JSON file) is a "document" and is never sent as a reference."""
    e = os.path.splitext(path)[1].lower()
    return "video" if e in VIDEO_EXT else "audio" if e in AUDIO_EXT else "image" if e in IMAGE_EXT else "document"


# ---------------------------------------------------------------- library

def migrate(project: dict) -> dict:
    """Build the library from the older single-slot references. Idempotent; never deletes old data."""
    if isinstance(project.get("library"), dict):
        return project["library"]
    refs = project.get("references") or {}
    items = []
    for name, path in (refs.get("cast") or {}).items():
        items.append({"id": "c_" + _sha1(name.encode()).hexdigest()[:8], "kind": "character", "name": name,
                      "files": [path], "notes": ""})
    if refs.get("characters"):
        items.append({"id": "sheet_characters", "kind": "character", "name": "Character sheet", "files": [refs["characters"]],
                      "notes": "Combined sheet: used only when a performer has no image of their own.", "sheet": True})
    if refs.get("sets"):
        items.append({"id": "sheet_sets", "kind": "set", "name": "Sets and props sheet", "files": [refs["sets"]], "notes": "",
                      "sheet": True})
    lib = {"items": items, "assign": {"project": [i["id"] for i in items if i["kind"] != "character"], "scenes": {}, "shots": {}}}
    project["library"] = lib
    project["schema_version"] = max(2, project.get("schema_version") or 1)
    return lib


def _swap_picture(files: list[str] | None, path: str) -> list[str]:
    """`path` takes the place of the item's main picture; its other pictures and written specs stay."""
    old = list(files or [])
    main = next((f for f in old if media_kind(f) == "image"), None)
    return [path] + [f for f in old if f not in (main, path)]


def sync_legacy(project: dict, lib: dict) -> bool:
    """Materials (the simple checklist) still writes the older slots; bring new ones into the library."""
    refs = project.get("references") or {}
    changed = False
    known = {f for i in lib["items"] for f in i.get("files") or []}
    for name, path in (refs.get("cast") or {}).items():
        if path in known:
            continue
        hit = next((i for i in lib["items"] if i["kind"] == "character" and i["name"].lower() == name.lower()), None)
        if hit:
            hit["files"] = _swap_picture(hit.get("files"), path)
        else:
            lib["items"].append({"id": "c_" + _sha1(name.encode()).hexdigest()[:8], "kind": "character",
                                 "name": name, "files": [path], "notes": ""})
        changed = True
    for slot, iid, kind, name in (("characters", "sheet_characters", "character", "Character sheet"),
                                  ("sets", "sheet_sets", "set", "Sets and props sheet")):
        path = refs.get(slot)
        if not path or path in known:
            continue
        hit = next((i for i in lib["items"] if i["id"] == iid), None)
        if hit:
            hit["files"] = _swap_picture(hit.get("files"), path)
        else:
            lib["items"].append({"id": iid, "kind": kind, "name": name, "files": [path], "notes": "", "sheet": True})
            if kind != "character":
                lib["assign"].setdefault("project", []).append(iid)
        changed = True
    return changed


def _mark_sheets(lib: dict) -> bool:
    """Combined sheets are collages: models copy their panels into single frames, so keyframes never get them."""
    changed = False
    for i in lib["items"]:
        if i["id"] in ("sheet_characters", "sheet_sets") and not i.get("sheet"):
            i["sheet"] = True
            changed = True
    return changed


def _refuse_damaged(d: str) -> None:
    path = os.path.join(d, "project.json")
    if os.path.isfile(path) and os.path.getsize(path) and not isinstance(_read(path, None), dict):
        raise SystemExit("This project's settings file (project.json) is damaged, so nothing was changed. Restore it from a backup or a copy of the project.")


def load(d: str) -> tuple[dict, dict]:
    _refuse_damaged(d)
    with locked(d):
        p = _read(os.path.join(d, "project.json"), {})
        had = isinstance(p.get("library"), dict)
        lib = migrate(p)
        fixed = _mark_sheets(lib)
        synced = sync_legacy(p, lib)
        noted = revisions.record(d, lib)
        started = _pin_approved(d, lib)
        if not had or synced or fixed or noted or started:
            _write(os.path.join(d, "project.json"), p)
    return p, lib


def _pins(state: dict) -> dict:
    pins = state.get("pins") if isinstance(state, dict) else None
    return {k: v for k, v in pins.items() if isinstance(v, str) and revisions.REV_ID.fullmatch(v)} if isinstance(pins, dict) else {}


def _shot_and_scene(d: str, shot_id: str) -> tuple[dict, object]:
    try:
        for sc in _plan(d)[1]["scenes"]:
            for s in sc["shots"]:
                if s["id"] == shot_id:
                    return s, sc.get("number")
    except (OSError, KeyError, ValueError, TypeError, SystemExit):
        pass
    return {"id": shot_id, "performers": []}, None


def _scene_text(scene: dict) -> str:
    return " ".join(s.get("description") or "" for s in scene.get("shots") or [])


def scene_text(d: str, shot_id) -> str:
    """Every description in the scene this shot belongs to ("" without a readable shot list)."""
    try:
        for sc in _plan(d)[1]["scenes"]:
            if any(s["id"] == shot_id for s in sc["shots"]):
                return _scene_text(sc)
    except (OSError, KeyError, ValueError, TypeError, SystemExit):
        pass
    return ""


def refs_used(lib: dict, shot: dict, scene_number, pins: dict, around: str = "") -> list[dict]:
    """Which revision of each of a shot's references is the one to send now: its pin, else the current one."""
    items = shot_items(lib, shot, scene_number, around)
    here = {i["id"] for i in items}
    items += [i for i in lib.get("items", []) if i["id"] in pins and i["id"] not in here and i["id"] not in {x["id"] for x in lib.get("items", [])}]
    out = []
    for it in items:
        rev = revisions.find(it, pins.get(it["id"])) or revisions.current(it)
        if rev:
            out += _given(it, rev)
    return out


def _given(item: dict, rev: dict) -> list[dict]:
    return [{"item": item["id"], "rev": rev["id"], "role": _role_of(item, f.get("from")), "sha256": f["sha256"]} for f in rev["files"]]


def _pack_contexts(project: dict, lib: dict) -> dict[str, str]:
    from .charpack import design_context
    return {it["id"]: design_context(project, it, it["pack"]["master"]) for it in lib.get("items", [])
            if isinstance(it.get("pack"), dict) and isinstance(it["pack"].get("master"), dict)}


def record_refs(d: str, lib: dict, shot: dict, scene_number) -> list[dict]:
    """What a job queued now is given. Pinned references that were since removed from the library are still included."""
    pins = _pins(shot_state(d).get(shot["id"], {}))
    removed = [t["item"] for t in _read(os.path.join(d, "project.json"), {}).get("library_trash") or [] if t["item"]["id"] in pins]
    out = refs_used(lib, shot, scene_number, pins, scene_text(d, shot["id"]))
    for it in removed:
        rev = revisions.find(it, pins[it["id"]])
        if rev and not any(r["item"] == it["id"] for r in out):
            out += _given(it, rev)
    contexts = _pack_contexts(_read(os.path.join(d, "project.json"), {}), lib)
    for ref in out:
        if ref["item"] in contexts:
            ref["design_context"] = contexts[ref["item"]]
    return out


def pin_from_job(d: str, shot_id: str, job: dict | None) -> None:
    """Approving a keyframe or take pins the shot to what that job was given. A job from before this was recorded pins today's
    pictures, marked as assumed."""
    _, lib = load(d)
    st = shot_state(d).get(shot_id, {})
    pins, assumed = _pins(st), set(st.get("pins_assumed") or [])
    used = (job or {}).get("refs_used")
    if isinstance(used, list):
        for r in used:
            if isinstance(r, dict) and r.get("item") and r.get("rev"):
                pins[r["item"]] = r["rev"]
                assumed.discard(r["item"])
    else:
        shot, scene = _shot_and_scene(d, shot_id)
        for r in refs_used(lib, shot, scene, pins, scene_text(d, shot_id)):
            if r["item"] not in pins:
                pins[r["item"]] = r["rev"]
                assumed.add(r["item"])
    if pins:
        set_shot(d, shot_id, pins=pins, pins_assumed=sorted(assumed))


def _pin_approved(d: str, lib: dict) -> bool:
    """Once per project: shots approved before pictures were recorded are pinned to today's, marked as assumed."""
    if lib.get("pins_started"):
        return False
    try:
        name, plan = _plan(d)
        kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(name, {})
        state = shot_state(d)
        for sc in plan["scenes"]:
            for s in sc["shots"]:
                st = state.get(s["id"], {})
                if (st.get("approved") or kfs.get(s["id"])) and not st.get("pins"):
                    pins = {r["item"]: r["rev"] for r in refs_used(lib, s, sc.get("number"), {}, _scene_text(sc))}
                    if pins:
                        set_shot(d, s["id"], pins=pins, pins_assumed=sorted(pins))
    except (OSError, KeyError, ValueError, TypeError, SystemExit):
        return False                                    # no readable shot list yet: try again later
    lib["pins_started"] = True
    return True


def pin_report(d: str, lib: dict) -> dict:
    """{"pinned": {item: shots pinned to it}, "behind": {item: shots pinned to an earlier picture than the current one}}."""
    now = {i["id"]: i.get("current") for i in lib.get("items", [])}
    pinned, behind = {}, {}
    for sid, st in sorted(shot_state(d).items()):
        for iid, rev in _pins(st).items():
            pinned.setdefault(iid, []).append(sid)
            if now.get(iid) and now[iid] != rev:
                behind.setdefault(iid, []).append(sid)
    return {"pinned": pinned, "behind": behind}


def _picture_of(d: str, item: dict, rev_id: str | None) -> str | None:
    try:
        return revisions.files_of(d, item, rev_id)[0] if rev_id else None
    except (revisions.MissingPicture, IndexError, OSError):
        return None


def affected(d: str, item_id: str) -> dict:
    """The shots still pinned to an earlier picture of one item, with the pictures to compare."""
    _, lib = load(d)
    it = next((i for i in lib["items"] if i["id"] == item_id), None)
    if not it:
        raise SystemExit("That reference is no longer in the library.")
    state = shot_state(d)
    shots = []
    for sid in pin_report(d, lib)["behind"].get(item_id, []):
        st = state[sid]
        rev = _pins(st)[item_id]
        shots.append({"id": sid, "picture": _picture_of(d, it, rev), "locked": bool(st.get("locked")), "approved": bool(st.get("approved")),
                      "assumed": item_id in (st.get("pins_assumed") or [])})
    return {"id": item_id, "name": it["name"], "current": _picture_of(d, it, it.get("current")), "shots": shots}


@writes
@tracked("Use the new picture", lambda d, item_id, shots, **k: list(shots))
def adopt(d: str, item_id: str, shots: list[str]) -> dict:
    """Move these shots' pin to the item's current picture. Keyframes, takes and approvals stay. Locked shots are left alone."""
    _, lib = load(d)
    it = next((i for i in lib["items"] if i["id"] == item_id), None)
    if not it or not it.get("current"):
        raise SystemExit("That reference has no current picture.")
    state, done = shot_state(d), []
    for sid in shots:
        st = state.get(sid, {})
        pins = _pins(st)
        if item_id in pins and not st.get("locked"):
            pins[item_id] = it["current"]
            set_shot(d, sid, pins=pins, pins_assumed=sorted(set(st.get("pins_assumed") or []) - {item_id}))
            done.append(sid)
    return {"changed": done}


@writes
@tracked("Follow the latest pictures", lambda d, shots, **k: list(shots))
def follow_latest(d: str, shots: list[str]) -> dict:
    """Remove these shots' pins, so they use whatever is current. Locked shots are left alone."""
    state, done = shot_state(d), []
    for sid in shots:
        st = state.get(sid, {})
        if _pins(st) and not st.get("locked"):
            set_shot(d, sid, pins={}, pins_assumed=[])
            done.append(sid)
    return {"changed": done}


def _earlier(lib: dict, st: dict, job: dict | None, contexts: dict | None = None) -> list[str]:
    """Names whose picture, in this shot's pins or in the footage in use, is not the current one."""
    now = {i["id"]: (i.get("current"), i.get("name")) for i in lib.get("items", [])}
    used = {r.get("item"): r.get("rev") for r in (job or {}).get("refs_used") or [] if isinstance(r, dict)}
    pins = _pins(st)
    changed = {now[i][1] for i, rev in [*pins.items(), *used.items()] if i in now and now[i][0] and rev != now[i][0]}
    for ref in (job or {}).get("refs_used") or []:
        if isinstance(ref, dict) and ref.get("design_context") and ref.get("item") in now and contexts is not None:
            if ref["design_context"] != contexts.get(ref["item"]):
                changed.add(now[ref["item"]][1])
    return sorted(changed)


def _apply(ids: list[str], change: dict | None) -> list[str]:
    change = change or {}
    out = [i for i in ids if i not in (change.get("remove") or [])]
    return out + [i for i in (change.get("add") or []) if i not in out]


def shot_items(lib: dict, shot: dict, scene_number, around: str = "") -> list[dict]:
    """Effective reference items for a shot, in send-priority order, each tagged with where it came from."""
    by_id = {i["id"]: i for i in lib.get("items", [])}
    a = lib.get("assign") or {}
    ids = list(a.get("project") or [])
    source = {i: "project" for i in ids}
    sc = (a.get("scenes") or {}).get(str(scene_number))
    ids = _apply(ids, sc)
    for i in (sc or {}).get("add") or []:
        source[i] = "scene"
    sh = (a.get("shots") or {}).get(shot["id"])
    ids = _apply(ids, sh)
    for i in (sh or {}).get("add") or []:
        source[i] = "shot"
    removed = set((sh or {}).get("remove") or []) | set((sc or {}).get("remove") or [])
    # performers bring their own character reference
    performers = [n.lower() for n in shot.get("performers") or []]
    for it in lib.get("items", []):
        if it["kind"] == "character" and not it.get("sheet") and it["name"].lower() in performers \
                and it["id"] not in ids and it["id"] not in removed:
            ids.append(it["id"])
            source[it["id"]] = "performer"
    chosen = [by_id[i] for i in ids if i in by_id]
    # Sets and props given to the whole film: a shot that names some of them is sent those, not every sheet there is.
    # A shot that names none (a close-up) goes by what the rest of its scene names. When neither names one and someone is in the shot, none of several is
    # sent: a pile of places leaves the character as one picture in ten, and the face drifts. One set or prop for the whole film still goes.
    text = shot.get("description") or ""
    for kind in ("set", "prop"):
        pool = [c for c in chosen if c["kind"] == kind and source.get(c["id"], "project") == "project" and not c.get("sheet")]
        names = [c["name"] for c in pool]
        hit = places_named(names, text) or places_named(names, around)
        if hit or (performers and len(pool) > 1):
            drop = {c["id"] for c in pool if c["name"] not in hit}
            chosen = [c for c in chosen if c["id"] not in drop]
    has_own = any(c["kind"] == "character" and not c.get("sheet") for c in chosen)
    if not has_own and performers and "sheet_characters" in by_id and "sheet_characters" not in removed \
            and "sheet_characters" not in ids:
        chosen.append(by_id["sheet_characters"])
        source["sheet_characters"] = "performer"
    if has_own:
        chosen = [c for c in chosen if not c.get("sheet") or c["kind"] != "character"]
    chosen.sort(key=lambda c: PRIORITY.get(c["kind"], 9))
    return [{**c, "from": source.get(c["id"], "project")} for c in chosen]


LABELS = {"character": "reference for {name} (face, expressions, full-body turnaround)",
          "set": "set / location reference: {name}", "prop": "prop reference: {name}",
          "wardrobe": "wardrobe reference: {name}", "lighting": "lighting reference: {name}",
          "style": "style reference: {name}", "video": "motion reference: {name}", "audio": "audio reference: {name}"}


# What a picture is for: the wording it is sent with. Most models read a reference through wording alone, so this asks; it cannot force.
ROLES = {"identity": "identity reference for {name}: the same person or thing, with the same face and features",
         "face": "face reference for {name}: use the face only, not the clothes, pose or background",
         "figure": "full-length reference for {name}: use the build, proportions and clothes, not the pose, background or camera angle",
         "body": "body reference for {name}: use the build and proportions only, not the face, clothes or background",
         "wardrobe": "clothing reference for {name}: use the clothes only, not the face, body or background",
         "location": "set / location reference: {name}",
         "master": "the place itself, {name}, as it looks in every shot: keep the same walls, floor, windows, doors, furniture, colours and materials; "
                   "the camera angle, the light and the people follow this shot",
         "expression": "expression reference: use only the expression, not the face, clothes or drawing style",
         "pose": "pose reference: use only the pose, not the face, clothes or drawing style",
         "composition": "composition reference: use only the framing and layout, not the people, clothes or drawing style",
         "board": "reference board for {name}, several views on one sheet: take the design from it, draw one of each, and do not copy its panels, text or layout"}
ROLE_ORDER = {**{role: n for n, role in enumerate(ROLES)}, "master": 0}        # who is sent first when a model takes fewer; no role counts as identity


def reference_files(d: str, project: dict, shot: dict | None, scene_number=None, job_refs: list | None = None) -> list[dict]:
    """Files to send for a shot: [{label, path, kind, media}] — the render engine's single source of references.
    A pinned reference sends its pinned revision. `job_refs` (a job's refs_used) sends exactly what was recorded when it was queued."""
    if job_refs is not None:                    # recorded at queue time: read the library as it is now, not as the caller last saw it
        project = _read(os.path.join(d, "project.json"), {}) or project
    project = json.loads(json.dumps(project))
    lib = migrate(project)
    sync_legacy(project, lib)
    _mark_sheets(lib)
    shot = shot or {"id": "", "performers": []}
    out, seen = [], {}
    items = shot_items(lib, shot, scene_number if scene_number is not None else shot.get("scene"), scene_text(d, shot.get("id")))
    if job_refs is None:
        wanted = _pins(shot_state(d).get(shot.get("id"), {}))
    else:
        wanted = {r["item"]: r.get("rev") for r in job_refs if isinstance(r, dict) and r.get("item")}
    here = {i["id"] for i in items}
    in_library = {i["id"]: i for i in lib.get("items", [])}
    removed = {t["item"]["id"]: t["item"] for t in project.get("library_trash") or []}
    for iid in wanted:                          # a pinned reference removed since, or one taken off the shot after the job was queued
        if iid not in here:
            extra = removed.get(iid) if iid not in in_library else in_library[iid] if job_refs is not None else None
            if extra:
                items.append({**extra, "from": "pinned"})
            elif job_refs is not None:
                raise revisions.MissingPicture("A reference this job was queued with is no longer in the project. Queue the shot again.")
    for it in items:
        files = it.get("files") or []
        roles = {f: _role_of(it, f) for f in files if isinstance(f, str)}
        if it["id"] in wanted:
            pictures = revisions.files_of(d, it, wanted[it["id"]])
            sources = [f.get("from") for f in revisions.find(it, wanted[it["id"]])["files"]]
            queued = [r.get("role") for r in job_refs or [] if isinstance(r, dict) and r.get("item") == it["id"]]
            for n, (name, source) in enumerate(zip(pictures, sources)):
                roles[name] = queued[n] if n < len(queued) and queued[n] in ROLES else "" if job_refs is not None else _role_of(it, source)
            files = pictures + [f for f in files if media_kind(f) != "image"]
        elif job_refs is not None and revisions.current(it):
            continue                            # added after the job was queued
        if "master" in roles.values():          # one picture decides how the place looks; its other pictures could disagree, so they stay home
            files = [f for f in files if roles.get(f) == "master" or media_kind(f) != "image"]
        label = LABELS.get(it["kind"], "{name}").format(name=it["name"])
        if it.get("sheet"):
            label = "character sheet (faces, turnarounds, outfits)" if it["kind"] == "character" else \
                "set and props sheet (locations, props, colour palette)"
        if it.get("notes"):
            label += f" — {it['notes'][:120]}"
        for f in files:
            path = os.path.join(d, f)
            if not (os.path.exists(path) and media_kind(f) != "document"):
                continue
            at = seen.get(os.path.normcase(path))
            if at is not None:      # one picture shared by several people (a cast lineup): send it once, naming everyone it is for
                first = out[at]
                if first["kind"] == "character" and it["kind"] == "character" and not first.get("sheet") and not first["role"] and it["name"] not in first["names"]:
                    first["names"].append(it["name"])
                    first["label"] = LABELS["character"].format(name=", ".join(first["names"])) + first["label"][len(LABELS["character"].format(name=", ".join(first["names"][:-1]))):]
                continue
            seen[os.path.normcase(path)] = len(out)
            role = roles.get(f, "")
            said = ROLES[role].format(name=it["name"]) + (f" — {it['notes'][:120]}" if it.get("notes") else "") if role else label
            out.append({"label": said, "path": path, "kind": it["kind"], "media": media_kind(f), "sheet": bool(it.get("sheet")) or role == "board", "names": [it["name"]], "role": role})
    return sorted(out, key=lambda r: ROLE_ORDER.get(r["role"], 0))


@writes
def set_role(d: str, item_id: str, file: str, role: str) -> dict:
    """Say what one picture of a reference is for ("" for nothing in particular)."""
    p, lib = load(d)
    it = next((i for i in lib["items"] if i["id"] == item_id), None)
    if not it or file not in (it.get("files") or []) or media_kind(file) != "image":
        raise SystemExit("That picture is no longer part of the reference.")
    if role and role not in ROLES:
        raise SystemExit("Choose what the picture is for from the list.")
    if role == "master" and (it["kind"] != "set" or it.get("sheet")):
        raise SystemExit("Only a picture of a place can be its master picture.")
    roles = it.get("roles") if isinstance(it.get("roles"), dict) else {}
    roles.pop(file, None)
    if role == "master":                        # a place has one
        roles = {f: r for f, r in roles.items() if r != "master"}
    if role:
        roles[file] = role
    it["roles"] = roles
    return save_library(d, p, lib)


def _role_of(item: dict, source: str) -> str:
    roles = item.get("roles")
    role = roles.get(source) if isinstance(roles, dict) else None
    return role if role in ROLES else ""


def fit_to_model(refs: list[dict], limits: dict) -> tuple[list[dict], list[str]]:
    """Keep what the model can take (limits: {"image": n, "video": n, "audio": n}); report what was dropped. First come, first kept,
    except that a place's master picture goes before everything but each person's first picture."""
    order = list(range(len(refs)))
    if any(r.get("role") == "master" for r in refs):
        people, rank = set(), {}
        for n, r in enumerate(refs):
            who = tuple(r.get("names") or [r["label"]])
            first = r.get("kind") == "character" and who not in people
            if first:
                people.add(who)
            rank[n] = 0 if first else 1 if r.get("role") == "master" else 2
        order.sort(key=lambda n: rank[n])
    keep, used = set(), {}
    for n in order:
        m = refs[n].get("media", "image")
        if used.get(m, 0) < limits.get(m, 0):
            keep.add(n)
            used[m] = used.get(m, 0) + 1
    return [r for n, r in enumerate(refs) if n in keep], [r["label"].split(" — ")[0] for n, r in enumerate(refs) if n not in keep]


def save_library(d: str, p: dict, lib: dict, sources: dict | None = None) -> dict:
    revisions.record(d, lib, sources)
    p["library"] = lib
    _write(os.path.join(d, "project.json"), p)
    return lib


def _legacy_slot(p: dict, item: dict) -> tuple[str, str | None] | None:
    """Where the older single-slot references (Materials) still point at this item, so editing it there too keeps them from coming back as a copy."""
    refs = p.get("references") or {}
    if item.get("id") == "sheet_characters":
        return ("characters", None) if refs.get("characters") else None
    if item.get("id") == "sheet_sets":
        return ("sets", None) if refs.get("sets") else None
    name = next((n for n in (refs.get("cast") or {}) if n.lower() == (item.get("name") or "").lower()), None)
    return ("cast", name) if name else None


def _legacy_set(p: dict, slot: tuple[str, str | None] | None, item: dict) -> None:
    """Make the older slot say what the item now says (or nothing, when it has no file)."""
    if not slot:
        return
    refs = p.setdefault("references", {})
    path = (item.get("files") or [None])[0]
    if slot[0] == "cast":
        cast = refs.setdefault("cast", {})
        cast.pop(slot[1], None)
        if path:
            cast[item["name"]] = path
    elif path:
        refs[slot[0]] = path
    else:
        refs.pop(slot[0], None)


def _project_files(d: str, files) -> list[str]:
    from .safe import inside
    out = []
    for f in files or []:
        full = inside(d, f) if isinstance(f, str) else None
        if full and os.path.exists(full):
            out.append(f)
    return out


@writes
def upsert(d: str, item: dict) -> dict:
    """Add a reference, or change one (same id): its name, kind, notes and files. Its id, and so where it is assigned, never changes."""
    p, lib = load(d)
    if item.get("kind") not in KINDS:
        raise SystemExit("Choose what kind of reference this is.")
    if not (item.get("name") or "").strip():
        raise SystemExit("Give the reference a name.")
    item = {k: item.get(k) for k in ("id", "kind", "name", "files", "notes", "prompt") if item.get(k) is not None}
    item["name"] = " ".join(item["name"].split())[:80]
    if "prompt" in item:
        item["prompt"] = str(item["prompt"]).strip()[:1300]
    if "files" in item:
        kept = _project_files(d, item["files"])
        if item["files"] and not kept:
            raise SystemExit("That file is not in the project folder any more. Choose the picture again.")
        item["files"] = kept
    existing = next((i for i in lib["items"] if i["id"] == item.get("id")), None)
    if item["kind"] == "character" and not (existing or {}).get("sheet"):
        clash = next((i for i in lib["items"] if i["kind"] == "character" and not i.get("sheet") and i["id"] != item.get("id")
                      and i["name"].lower() == item["name"].lower()), None)
        if clash and (not existing or existing["name"].lower() != item["name"].lower() or existing["kind"] != "character"):
            raise SystemExit(f"There is already a character called {clash['name']}. Edit that one, or choose another name.")
    if existing:
        slot = _legacy_slot(p, existing)
        existing.update(item)
        _legacy_set(p, slot, existing)
    else:
        item["id"] = item.get("id") or uuid.uuid4().hex[:10]
        item.setdefault("files", [])
        lib["items"].append(item)
        if item["kind"] != "character":  # characters join shots they perform in; everything else starts project-wide
            lib["assign"].setdefault("project", []).append(item["id"])
    return save_library(d, p, lib)


@writes
def replace(d: str, item_id: str, file: str, index: int | None = 0) -> dict:
    """Swap one picture of a reference for another (default: the first), or add one (index None). The id and every place it is assigned stay as they were.
    The old file stays in the project folder."""
    p, lib = load(d)
    it = next((i for i in lib["items"] if i["id"] == item_id), None)
    if not it:
        raise SystemExit("That reference is no longer in the library.")
    if not _project_files(d, [file]):
        raise SystemExit("Choose a picture that is in the project folder.")
    files = list(it.get("files") or [])
    if index is None:
        files.append(file)
    elif isinstance(index, int) and 0 <= index < len(files):
        files[index] = file
    else:
        files.append(file)
    slot = _legacy_slot(p, it)
    roles, gone = it.get("roles"), [f for f in it.get("files") or [] if f not in files]
    if isinstance(roles, dict) and any(roles.get(f) == "master" for f in gone):     # the place keeps a master: the picture that took its seat
        it["roles"] = {**{f: r for f, r in roles.items() if f not in gone}, file: "master"}
    it["files"] = list(dict.fromkeys(files))
    _legacy_set(p, slot, it)
    return save_library(d, p, lib)


@writes
def crop(d: str, item_id: str, file: str, box, kind: str, name: str, to: str = "new") -> dict:
    """Cut part of one of a reference's pictures out into a new reference of its own. `box` is [left, top, width, height] as shares (0 to 1)
    of the picture as it is shown. The original file is not changed. `to`: "new" makes the new reference; "main" puts the cut first among this
    reference's own pictures (and marks what it was cut from as a reference board, if it had no purpose yet); "add" puts it last. Free, on this computer."""
    import warnings

    from PIL import Image, ImageOps

    from . import safe
    it = next((i for i in load(d)[1]["items"] if i["id"] == item_id), None)
    full = safe.inside(d, file) if it and file in (it.get("files") or []) and media_kind(file) == "image" else None
    if not full or not os.path.isfile(full):
        raise SystemExit("That picture is no longer part of the reference.")
    if to not in ("new", "main", "add") or (to != "new" and it.get("sheet")):
        raise SystemExit("A part of a combined sheet can only become a new asset.")
    try:
        left, top, wide, high = (float(v) for v in box)
    except (TypeError, ValueError):
        raise SystemExit("Mark the part to cut out first.")
    if not (0 <= left < 1 and 0 <= top < 1 and 0 < wide <= 1 - left + 1e-6 and 0 < high <= 1 - top + 1e-6):
        raise SystemExit("Mark the part to cut out inside the picture.")
    rel = f"assets/refs/crop_{uuid.uuid4().hex[:12]}.png"
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(full) as im:
                im = ImageOps.exif_transpose(im)                 # the way the screen showed it
                w, h = im.size
                part = im.crop((round(left * w), round(top * h), min(w, round((left + wide) * w)), min(h, round((top + high) * h))))
                if min(part.size) < 64:
                    raise SystemExit("That part is too small to be a useful reference (under 64 pixels). Mark a larger one.")
                os.makedirs(os.path.join(d, "assets", "refs"), exist_ok=True)
                part.convert("RGBA" if "A" in part.getbands() or "transparency" in im.info else "RGB").save(os.path.join(d, rel))
    except (OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise SystemExit("That picture could not be opened to cut from.")
    if to != "new":
        p, lib = load(d)
        it = next(i for i in lib["items"] if i["id"] == item_id)
        slot = _legacy_slot(p, it)
        files = list(it.get("files") or [])
        it["files"] = [rel] + files if to == "main" else files + [rel]
        if to == "main":
            roles = it["roles"] if isinstance(it.get("roles"), dict) else {}
            roles.setdefault(file, "board")
            it["roles"] = roles
        _legacy_set(p, slot, it)
        return save_library(d, p, lib)
    try:
        return upsert(d, {"kind": kind, "name": name, "files": [rel]})
    except SystemExit:
        os.remove(os.path.join(d, rel))                          # refused (a name already taken): leave nothing behind
        raise


MAX_SHAPE_WORDS, MAX_SHAPE_PROFILE = 1500, 20_000


@writes
def set_proportions(d: str, item_id: str, profile, words) -> dict:
    """Keep (or, with no profile, remove) a character's body and face proportions: the screen's saved profile, and the words that go into prompts."""
    p, lib = load(d)
    it = next((i for i in lib["items"] if i["id"] == item_id), None)
    if not it or it["kind"] != "character" or it.get("sheet"):
        raise SystemExit("Proportions belong to one character.")
    if profile is None:
        it.pop("proportions", None)
        return save_library(d, p, lib)
    if not isinstance(profile, dict) or not isinstance(words, str) or len(json.dumps(profile)) > MAX_SHAPE_PROFILE:
        raise SystemExit("Those proportions could not be read.")
    it["proportions"] = {"profile": profile, "words": " ".join(words.split())[:MAX_SHAPE_WORDS]}
    return save_library(d, p, lib)


def shape_words(project: dict, name: str) -> str:
    """The saved proportion words for the character of this name, or nothing."""
    for i in ((project or {}).get("library") or {}).get("items") or []:
        if i.get("kind") == "character" and not i.get("sheet") and str(i.get("name", "")).lower() == str(name).lower():
            shape = i.get("proportions")
            words = shape.get("words") if isinstance(shape, dict) else ""
            return " ".join(words.split())[:MAX_SHAPE_WORDS] if isinstance(words, str) else ""
    return ""


TRASH_MAX = 30


@writes
def delete(d: str, item_id: str) -> dict:
    """Take a reference out of the library. What it was (and where it was assigned) is kept so `restore` can put it back; its files stay in the project folder."""
    p, lib = load(d)
    gone = next((i for i in lib["items"] if i["id"] == item_id), None)
    a = lib["assign"]
    if gone:
        where = {"index": lib["items"].index(gone), "project": item_id in a.get("project", []), "scenes": {}, "shots": {}}
        for scope in ("scenes", "shots"):
            for k, ch in (a.get(scope) or {}).items():
                hit = {m: item_id in (ch.get(m) or []) for m in ("add", "remove")}
                if any(hit.values()):
                    where[scope][k] = hit
        slot = _legacy_slot(p, gone)
        legacy = {"slot": slot[0], "name": slot[1], "path": (gone.get("files") or [None])[0]} if slot else None
        trash = [t for t in p.get("library_trash") or [] if t["item"]["id"] != item_id]
        trash.append({"item": gone, "where": where, "legacy": legacy, "at": int(time.time())})
        pinned = {i for st in shot_state(d).values() for i in _pins(st)}        # a pinned shot still needs these: never trimmed away
        loose = [t for t in trash if t["item"]["id"] not in pinned][-TRASH_MAX:]
        p["library_trash"] = [t for t in trash if t["item"]["id"] in pinned or t in loose]
        if slot:                           # the older slot would otherwise bring it straight back as a new copy
            refs = p.get("references") or {}
            if slot[0] == "cast":
                refs.get("cast", {}).pop(slot[1], None)
            else:
                refs.pop(slot[0], None)
    lib["items"] = [i for i in lib["items"] if i["id"] != item_id]
    a["project"] = [i for i in a.get("project", []) if i != item_id]
    for scope in ("scenes", "shots"):
        for ch in (a.get(scope) or {}).values():
            for k in ("add", "remove"):
                ch[k] = [i for i in ch.get(k, []) if i != item_id]
    return save_library(d, p, lib)


@writes
def merge(d: str, keep_id: str, gone_id: str) -> dict:
    """Two entries for one thing: the kept one takes the other's pictures and scene and shot assignments, then the other is removed the usual way (so `restore` brings it back).
    Refused where it could change what an approved shot is made from, or leave a shot plan naming someone who is no longer there."""
    p, lib = load(d)
    keep = next((i for i in lib["items"] if i["id"] == keep_id), None)
    gone = next((i for i in lib["items"] if i["id"] == gone_id), None)
    if not keep or not gone or keep is gone:
        raise SystemExit("Choose two different references that are both in the library.")
    if keep["kind"] != gone["kind"] or keep.get("sheet") or gone.get("sheet"):
        raise SystemExit("Only two references of the same kind can be merged, and not a combined sheet.")
    held = sorted(sid for sid, st in shot_state(d).items() if gone_id in _pins(st))
    if held:
        raise SystemExit(f"Approved shots are held to {gone['name']}'s pictures ({', '.join(held[:5])}). Keep that one and merge the other into it instead.")
    if gone["kind"] == "character":
        try:
            _, plan = _plan(d)
        except (SystemExit, OSError, ValueError):
            plan = {"scenes": []}
        named = gone["name"].strip().lower()
        if any(named == str(n).strip().lower() for sc in plan.get("scenes", []) for sh in sc.get("shots", []) for n in sh.get("performers") or []):
            raise SystemExit(f"The shot plan names {gone['name']}. Keep that one and merge the other into it, or change the performers first.")
    slot = _legacy_slot(p, keep)
    keep["files"] = list(dict.fromkeys((keep.get("files") or []) + _project_files(d, gone.get("files"))))
    for f, role in (gone.get("roles") or {}).items():
        keep.setdefault("roles", {}).setdefault(f, role)
    _legacy_set(p, slot, keep)
    a = lib["assign"]
    if gone_id in a.get("project", []) and keep_id not in a["project"]:
        a["project"].append(keep_id)
    for scope in ("scenes", "shots"):
        for ch in (a.get(scope) or {}).values():
            # only where the other was added: "taken out of this shot" said about the duplicate must not take the kept one out of it
            if gone_id in ch.get("add", []) and keep_id not in ch["add"] + ch.get("remove", []):
                ch["add"].append(keep_id)
    save_library(d, p, lib)
    return delete(d, gone_id)


@writes
def restore(d: str, item_id: str) -> dict:
    """Undo a `delete`: the reference comes back where it was in the list, with the same id and the same assignments."""
    p, lib = load(d)
    trash = p.get("library_trash") or []
    t = next((x for x in trash if x["item"]["id"] == item_id), None)
    if not t:
        raise SystemExit("There is nothing to bring back: it was removed too long ago.")
    if any(i["id"] == item_id for i in lib["items"]):
        raise SystemExit("It is already in the library.")
    it = {**t["item"], "files": _project_files(d, t["item"].get("files"))}
    lib["items"].insert(min(t["where"].get("index", len(lib["items"])), len(lib["items"])), it)
    a = lib["assign"]
    if t["where"].get("project"):
        a.setdefault("project", []).append(item_id)
    for scope in ("scenes", "shots"):
        for k, hit in (t["where"].get(scope) or {}).items():
            ch = a.setdefault(scope, {}).setdefault(k, {"add": [], "remove": []})
            for m in ("add", "remove"):
                if hit.get(m) and item_id not in ch.setdefault(m, []):
                    ch[m].append(item_id)
    lg = t.get("legacy")
    if lg and lg.get("path"):
        refs = p.setdefault("references", {})
        if lg["slot"] == "cast":
            refs.setdefault("cast", {})[it["name"]] = lg["path"]
        else:
            refs[lg["slot"]] = lg["path"]
    p["library_trash"] = [x for x in trash if x is not t]
    return save_library(d, p, lib)


@writes
def assign(d: str, scope: str, key: str | None, item_id: str, on: bool) -> dict:
    """Turn a reference on or off at project, scene or shot level (scene/shot record overrides)."""
    p, lib = load(d)
    a = lib["assign"]
    if scope == "project":
        ids = a.setdefault("project", [])
        if on and item_id not in ids:
            ids.append(item_id)
        if not on and item_id in ids:
            ids.remove(item_id)
    else:
        ch = a.setdefault(scope + "s", {}).setdefault(str(key), {"add": [], "remove": []})
        add, rem = ch.setdefault("add", []), ch.setdefault("remove", [])
        for lst in (add, rem):
            if item_id in lst:
                lst.remove(item_id)
        (add if on else rem).append(item_id)
    return save_library(d, p, lib)


@writes
def reset(d: str, scope: str, key: str, item_id: str) -> dict:
    """Drop a scene/shot override so the item inherits again."""
    p, lib = load(d)
    ch = (lib["assign"].get(scope + "s") or {}).get(str(key))
    if ch:
        for k in ("add", "remove"):
            ch[k] = [i for i in ch.get(k, []) if i != item_id]
    return save_library(d, p, lib)


# ---------------------------------------------------------------- versions and status

def _plan(d: str) -> tuple[str, dict]:
    name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    return name, _read(os.path.join(d, f"{name}.json"), {"scenes": []})


def _take_seconds(d: str, take: dict | None):
    """How long the chosen take runs (for the timeline's used/left-over bar); None for a still, your own repeating clip, or no take."""
    if not take or take.get("media_kind") == "image" or take.get("provider") == "own" or not take.get("output"):
        return None
    from .fit import media_seconds
    from .safe import inside
    p = inside(d, take["output"])
    s = media_seconds(p, d) if p else 0.0
    return round(s, 3) or None


def _clean_fit(fit):
    from .fit import clean       # the take window the film uses for this shot (None: from the start of the take)
    return clean(fit)


def _auto_fit(shot: dict, project: dict | None, d: str | None = None):
    from .fit import auto_fit    # what the film does when nobody chose: the end of the take for a shot whose action resolves there (the player shows the same part), never for a synced mouth
    return auto_fit(shot, project, d)


def _proxy_of(d: str, take: dict | None) -> str | None:
    """The small preview copy of this take, when one has been made (proxies.py). The export never uses it."""
    from . import proxies
    return proxies.existing(d, take["output"]) if take and take.get("output") and os.path.isdir(proxies.folder(d)) else None


def shot_state(d: str) -> dict:
    return _read(os.path.join(d, "shots.json"), {})


def set_shot(d: str, shot_id: str, **kw) -> dict:
    from .projectlock import locked
    with locked(d):                                  # read, change, write as one step: another process changing a different shot at the same moment is not undone
        s = shot_state(d)
        s.setdefault(shot_id, {}).update(kw)
        _write(os.path.join(d, "shots.json"), s)
        return s[shot_id]


def describe_shot(d: str, shot_id: str, text: str = "", restore: bool = False) -> dict:
    """"What we see" in a shot, in the filmmaker's own words (Simple Mode's shot cards). Free: nothing is rendered. The planned words are kept the first time, so `restore` puts them back."""
    from .projectlock import locked
    words = " ".join(str(text or "").split())[:1500]
    if not restore and not words:
        raise SystemExit("Say what we see in this shot.")
    with locked(d):
        if shot_state(d).get(shot_id, {}).get("locked"):
            raise SystemExit(f"{shot_id} is locked. Unlock it to change what we see.")
        name, plan = _plan(d)
        shot = next((s for sc in plan["scenes"] for s in sc["shots"] if s["id"] == shot_id), None)
        if not shot:
            raise SystemExit("That shot isn't in the film any more.")
        if restore:
            before = shot.pop("before_edit", None)
            if before:
                for k in ("beats", "visual_prompt", "description"):
                    if k in before:
                        shot[k] = before[k]
                    else:
                        shot.pop(k, None)
        else:
            shot.setdefault("before_edit", {k: shot[k] for k in ("beats", "visual_prompt", "description") if k in shot})
            shot["beats"], shot["visual_prompt"], shot["description"] = [words], words, words
        shot["revised"] = int(time.time())
        _write(os.path.join(d, f"{name}.json"), plan)
    return {"shot": shot_id, "words": shot.get("visual_prompt") or " ".join(shot.get("beats") or []), "edited": "before_edit" in shot}


def _plan_shot_ids(d: str) -> list[str]:
    try:
        return [s["id"] for sc in _plan(d)[1]["scenes"] for s in sc["shots"]]
    except (OSError, KeyError, ValueError, TypeError):
        return []


@writes
@tracked("Approve take", lambda d, shot_id, *a, **k: [shot_id])
def approve(d: str, shot_id: str, job_id: str | None) -> dict:
    if shot_state(d).get(shot_id, {}).get("locked"):
        raise SystemExit(f"{shot_id} is locked. Unlock it to change the approved take.")
    if job_id:
        jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
        j = next((x for x in jobs if x["id"] == job_id), None)
        if not j or j["state"] != "ready" or j["shot_id"] != shot_id or j.get("kind", "video") == "image":
            raise SystemExit("Only a finished video take of this shot can be approved.")
        pin_from_job(d, shot_id, j)
        new_footage = j.get("kind") == "lipsync" or j.get("provider") == "own"
        if new_footage and shot_state(d).get(shot_id, {}).get("approved") != job_id:
            set_shot(d, shot_id, fit=None)      # the window was cut from the old take; a lip-synced or brought-in take starts at the shot's start
    return set_shot(d, shot_id, approved=job_id, approved_at=int(time.time()))


@tracked("Lock or unlock shot", lambda d, shot_id, *a, **k: [shot_id])
def lock(d: str, shot_id: str, on: bool = True) -> dict:
    return set_shot(d, shot_id, locked=bool(on))


def chosen_take(d: str, shot_id: str, plan_name: str, jobs: list[dict], state: dict | None = None) -> dict | None:
    """The take the video uses: the approved one; if none approved yet, the latest finished take."""
    from .safe import inside
    st = (state if state is not None else shot_state(d)).get(shot_id, {})
    takes = [j for j in jobs if j["shot_id"] == shot_id and j["plan"] == plan_name and j["state"] == "ready"
             and j.get("output") and j.get("kind", "video") != "image" and os.path.exists(inside(d, j["output"]) or "")]
    if st.get("approved"):
        hit = next((j for j in takes if j["id"] == st["approved"]), None)
        if hit:
            return hit
    return max(takes, key=lambda j: j["created"], default=None)


def pending_keyframes(d: str, shots: list[str] | None = None) -> dict:
    """Newest finished keyframe for each shot that has none approved yet: {shot_id: project-relative image}."""
    plan_name, plan = _plan(d)
    ids = shots or [s["id"] for sc in plan["scenes"] for s in sc["shots"]]
    kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(plan_name, {})
    jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
    out = {}
    for sid in ids:
        if kfs.get(sid) or shot_state(d).get(sid, {}).get("locked"):
            continue
        imgs = [j for j in jobs if j["shot_id"] == sid and j["plan"] == plan_name and j.get("kind") == "image" and not j.get("rejected")
                and j.get("frame", "start") != "end"
                and j["state"] == "ready" and j.get("output") and os.path.exists(os.path.join(d, j["output"]))]
        if imgs:   # a still that passed the keyframe check beats a newer one that failed it
            rank = lambda j: ({True: 2, None: 1, False: 0}[(j.get("still_check") or {}).get("ok")], j["created"])
            out[sid] = max(imgs, key=rank)["output"]
    return out


@writes
@tracked("Approve keyframes", lambda d, shots=None, **k: list(shots) if shots else _plan_shot_ids(d))
def approve_keyframes(d: str, shots: list[str] | None = None) -> dict:
    """Approve the newest keyframe for every shot that has none yet. Never replaces an approved keyframe."""
    plan_name, _ = _plan(d)
    todo = pending_keyframes(d, shots)
    path = os.path.join(d, "keyframes.json")
    kf = _read(path, {}) or {}
    jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
    for sid, rel in todo.items():
        pin_from_job(d, sid, next((j for j in jobs if j.get("output") == rel and j.get("shot_id") == sid), None))
    kf.setdefault(plan_name, {}).update({sid: "project:" + rel for sid, rel in todo.items()})
    _write(path, kf)
    return {"approved": sorted(todo)}


def keyframe_options(d: str, shots: list[str]) -> dict:
    """Every keyframe made for these shots, to choose from: {shot: {chosen, options: [...], active}}. Newest first."""
    plan_name, _ = _plan(d)
    kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(plan_name, {})
    jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
    out = {}
    for sid in shots:
        mine = [j for j in jobs if j["shot_id"] == sid and j["plan"] == plan_name and j.get("kind") == "image"
                and j.get("frame", "start") != "end"]
        opts = [{"job": j["id"], "image": j["output"], "model": j["model"], "provider": j["provider"], "created": j["created"],
                 "rejected": bool(j.get("rejected")), "check": (j.get("still_check") or {}).get("ok")}
                for j in mine if j["state"] == "ready" and j.get("output") and os.path.exists(os.path.join(d, j["output"]))]
        chosen = (kfs.get(sid) or "").removeprefix("project:") or None
        out[sid] = {"chosen": chosen, "options": sorted(opts, key=lambda o: -o["created"]),
                    "active": sum(1 for j in mine if j["state"] in ("queued", "submitting", "submitted")),
                    "failed": sum(1 for j in mine if j["state"] in ("failed", "uncertain"))}
    return out


@writes
@tracked("Choose keyframe", lambda d, shot_id, *a, **k: [shot_id])
def choose_keyframe(d: str, shot_id: str, job_id: str) -> dict:
    """Make this still the shot's keyframe (where its video starts). The earlier choice stays among the options."""
    if shot_state(d).get(shot_id, {}).get("locked"):
        raise SystemExit(f"{shot_id} is locked. Unlock it to change its keyframe.")
    plan_name, _ = _plan(d)
    jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
    j = next((x for x in jobs if x["id"] == job_id and x["shot_id"] == shot_id and x.get("kind") == "image" and x["state"] == "ready"), None)
    if not j or not j.get("output"):
        raise SystemExit("Choose a finished keyframe of this shot.")
    pin_from_job(d, shot_id, j)
    path = os.path.join(d, "keyframes.json")
    kf = _read(path, {}) or {}
    kf.setdefault(plan_name, {})[shot_id] = "project:" + j["output"]
    _write(path, kf)
    set_keyframe_flag(d, job_id, rejected=False)
    return {"shot": shot_id, "keyframe": j["output"]}


@writes
def set_keyframe_flag(d: str, job_id: str, rejected: bool) -> dict:
    """Reject (or restore) one keyframe option. Nothing is deleted; a rejected still is only hidden from automatic picks."""
    path = os.path.join(d, "jobs.json")
    data = _read(path, {"jobs": []})
    j = next((x for x in data["jobs"] if x["id"] == job_id), None)
    if not j:
        raise SystemExit("That keyframe no longer exists.")
    j["rejected"] = rejected
    _write(path, data)
    return {"job": job_id, "rejected": rejected}


def _status(st: dict, takes: list[dict], images: list[dict]) -> str:
    if st.get("locked"):
        return "locked"
    if any(j["state"] in ("submitting", "submitted") for j in takes + images):
        return "generating"
    if any(j["state"] == "queued" for j in takes + images):
        return "queued"
    ready = [j for j in takes if j["state"] == "ready"]
    if st.get("approved") and any(j["id"] == st["approved"] for j in ready):
        # only takes that finished after the choice was made still need a look
        newer = [j for j in ready if j["id"] != st["approved"] and (j.get("finished") or j["created"]) > (st.get("approved_at") or 0)]
        return "needs_review" if newer else "ready"
    if ready:
        return "needs_review"
    latest = max(takes, key=lambda j: j["created"], default=None)
    if latest and latest["state"] in ("failed", "uncertain"):
        return "failed"
    return "planned"


# ---------------------------------------------------------------- thumbnails

def _ffmpeg() -> str:
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def thumbnail(d: str, src_rel: str, at: float | None = None, width: int = 480) -> str | None:
    """Cached JPEG for an image or video (frame from the middle of a video). Returns project-relative path."""
    from .safe import inside
    src = inside(d, src_rel)            # a shared project could name any file on this computer
    if not src or not os.path.exists(src):
        return None
    st = os.stat(src)
    key = _sha1(f"{src_rel}|{st.st_size}|{int(st.st_mtime)}|{at}|{width}".encode()).hexdigest()[:16]
    rel = f"thumbnails/{key}.jpg"
    out = os.path.join(d, rel)
    if os.path.exists(out):
        return rel
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if media_kind(src_rel) == "video":
        t = at if at is not None else 1.0
        args = [_ffmpeg(), "-y", "-loglevel", "error", "-ss", f"{t:.2f}", "-i", src, "-frames:v", "1",
                "-vf", f"scale={width}:-2", "-q:v", "4", out]
        flags = 0x08000000 if os.name == "nt" else 0
        r = subprocess.run(args, capture_output=True, creationflags=flags)
        if r.returncode != 0 or not os.path.exists(out):
            return None
    else:
        from PIL import Image
        with Image.open(src) as im:
            im = im.convert("RGB")
            im.thumbnail((width, width * 2))
            im.save(out, quality=82)
    return rel


def _duration(path: str) -> float | None:
    try:
        r = subprocess.run([_ffmpeg(), "-i", path], capture_output=True, text=True,
                           creationflags=0x08000000 if os.name == "nt" else 0)
        import re
        m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
        return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else None
    except OSError:
        return None


def _drift(project: dict, shot: dict):
    from .performance import drift_for
    return drift_for(project, shot)


def storyboard(d: str) -> dict:
    """Every shot with its status, thumbnail source, versions and references. Thumbnails are made on demand and cached."""
    plan_name, plan = _plan(d)
    jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
    state = shot_state(d)
    kfs = (_read(os.path.join(d, "keyframes.json"), {}) or {}).get(plan_name, {})
    p, lib = load(d)
    contexts = _pack_contexts(p, lib)
    story = (p.get("references") or {}).get("storyboard") or {}
    from .keyframeset import check_state, checks
    saved = checks(d)
    shots = []
    for sc in plan.get("scenes", []):
        for sh in sc.get("shots", []):
            sid = sh["id"]
            mine = [j for j in jobs if j["shot_id"] == sid and j["plan"] == plan_name and j["state"] != "dismissed"]
            takes = sorted([j for j in mine if j.get("kind", "video") != "image"], key=lambda j: j["created"])
            images = [j for j in mine if j.get("kind") == "image"]
            st = state.get(sid, {})
            chosen = chosen_take(d, sid, plan_name, jobs, state)
            kf = kfs.get(sid)
            kf_rel = kf[len("project:"):] if isinstance(kf, str) and kf.startswith("project:") else None
            thumb, source = None, "placeholder"
            if chosen:
                thumb, source = chosen["output"], "render"
            elif kf_rel and os.path.exists(os.path.join(d, kf_rel)):
                thumb, source = kf_rel, "keyframe"
            elif story.get(sid) and os.path.exists(os.path.join(d, story[sid])):
                thumb, source = story[sid], "storyboard"
            kf_job = next((j for j in sorted(images, key=lambda j: -j["created"]) if kf_rel and j.get("output") == kf_rel and j["state"] == "ready"), None)
            kf_check = check_state(saved.get(kf_rel) if kf_rel and saved.get(kf_rel) is not None else (kf_job or {}).get("still_check"))
            versions = [{"id": j["id"], "n": i + 1, "state": j["state"], "provider": j["provider"], "model": j["model"],
                         "output": j.get("output"), "kind": j.get("kind", "video"), "created": j["created"],
                         "error": j.get("error"), "error_kind": j.get("error_kind"), "cost": j.get("cost"),
                         "cost_unit": j.get("cost_unit"), "estimate_usd": j.get("estimate_usd"), "approved": st.get("approved") == j["id"],
                         "review": j.get("review"), "media_kind": j.get("media_kind"), "motion": j.get("motion")}
                        for i, j in enumerate(takes)]
            shots.append({
                "id": sid, "scene": sc.get("number"), "heading": sc.get("heading"), "start": sh["start"], "end": sh["end"],
                "framing": sh.get("framing"), "beat": " ".join(sh.get("beats") or [])[:220], "performers": sh.get("performers") or [],
                "status": _status(st, takes, images), "locked": bool(st.get("locked")), "approved": st.get("approved"), "end_mode": st.get("end_mode", "none"),
                "thumb_src": thumb, "thumb_source": source, "preview": chosen["output"] if chosen else None, "preview_proxy": _proxy_of(d, chosen),
                "keyframe": kf_rel, "keyframe_check": kf_check, "keyframe_model": (kf_job or {}).get("model"), "versions": versions, "transition": st.get("transition", "cut"), "transition_s": st.get("transition_s"),
                "fit": _clean_fit(st.get("fit")) or _auto_fit(sh, p, d), "take_seconds": _take_seconds(d, chosen),
                "preview_kind": (chosen.get("media_kind") or "video") if chosen else None,
                "preview_motion": chosen.get("motion") if chosen else None,
                "preview_drift": _drift(p, {**sh, "scene": sh.get("scene", sc.get("number"))}) if chosen and chosen.get("media_kind") == "image" else None,
                "earlier": _earlier(lib, st, chosen or kf_job, contexts),
                "references": [{"id": i["id"], "kind": i["kind"], "name": i["name"], "from": i["from"]}
                               for i in shot_items(lib, sh, sc.get("number"), _scene_text(sc))],
            })
    return {"plan": plan_name, "shots": shots, "library": lib}


def thumbs(d: str, srcs: list[str]) -> dict:
    """Make (or reuse) thumbnails for the given project files; {src: thumb_rel | None}."""
    out = {}
    for s in srcs:
        try:
            out[s] = thumbnail(d, s)
        except Exception:
            out[s] = None
    return out


BIBLE_FIELDS = ("world", "rules", "palette", "avoid")


@writes
def bible(d: str, new: dict | None = None) -> dict:
    """Production Bible basics: the world, its rules, the palette and what never appears. Every shot's prompt carries them."""
    path = os.path.join(d, "project.json")
    p = _read(path, {})
    b = {k: str((p.get("bible") or {}).get(k) or "") for k in BIBLE_FIELDS}
    if new is not None:
        b.update({k: str(new[k]).strip()[:1500] for k in BIBLE_FIELDS if k in new})
        p = _read(path, {})   # re-read: keep everything else as it is on disk
        p["bible"] = b
        _write(path, p)
    return b


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-library")
    ap.add_argument("action", choices=["storyboard", "thumbs", "library", "upsert", "delete", "assign", "reset",
                                       "approve", "approve_latest", "lock", "shot_refs",
                                       "pending_keyframes", "approve_keyframes", "bible",
                                       "keyframe_options", "choose_keyframe", "reject_keyframe", "replace", "restore",
                                       "affected", "adopt", "follow_latest", "set_role", "merge", "crop", "set_proportions", "describe_shot", "pose_attach", "pose_remove", "pose_status"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    data = json.loads(a.data)
    d = a.project
    try:
        if a.action == "storyboard":
            res = storyboard(d)
        elif a.action == "bible":
            res = bible(d, data.get("bible"))
        elif a.action == "thumbs":
            res = thumbs(d, data.get("srcs") or [])
        elif a.action == "library":
            res = load(d)[1]
        elif a.action == "upsert":
            res = upsert(d, data)
        elif a.action == "delete":
            res = delete(d, data["id"])
        elif a.action == "replace":
            res = replace(d, data["id"], data["file"], data.get("index", 0))
        elif a.action == "restore":
            res = restore(d, data["id"])
        elif a.action == "assign":
            res = assign(d, data["scope"], data.get("key"), data["id"], bool(data.get("on", True)))
        elif a.action == "reset":
            res = reset(d, data["scope"], data["key"], data["id"])
        elif a.action == "approve":
            res = approve(d, data["shot"], data.get("job"))
        elif a.action == "approve_latest":  # Director Command: "use the latest version of the chorus"
            plan_name, _ = _plan(d)
            jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
            res = {}
            for sid in data["shots"]:
                takes = [j for j in jobs if j["shot_id"] == sid and j["plan"] == plan_name and j["state"] == "ready"
                         and j.get("output") and j.get("kind", "video") != "image"]
                if takes and not shot_state(d).get(sid, {}).get("locked"):
                    res[sid] = approve(d, sid, max(takes, key=lambda j: j["created"])["id"])["approved"]
        elif a.action == "pending_keyframes":
            res = pending_keyframes(d, data.get("shots"))
        elif a.action == "approve_keyframes":
            res = approve_keyframes(d, data.get("shots"))
        elif a.action == "keyframe_options":
            res = keyframe_options(d, data.get("shots") or [])
        elif a.action == "describe_shot":
            res = describe_shot(d, data["shot"], data.get("text", ""), bool(data.get("restore")))
        elif a.action == "choose_keyframe":
            res = choose_keyframe(d, data["shot"], data["job"])
        elif a.action == "reject_keyframe":
            res = set_keyframe_flag(d, data["job"], bool(data.get("on", True)))
        elif a.action == "merge":
            res = merge(d, data["keep"], data["id"])
        elif a.action == "set_proportions":
            res = set_proportions(d, data["id"], data.get("profile"), data.get("words") or "")
        elif a.action == "crop":
            res = crop(d, data["id"], data["file"], data.get("box"), data.get("kind") or "", data.get("name") or "", data.get("to") or "new")
        elif a.action in ("pose_attach", "pose_remove", "pose_status"):
            from . import posepicture
            res = posepicture.attach(d, data.get("shot"), data.get("file")) if a.action == "pose_attach" else posepicture.remove(d, data.get("shot")) if a.action == "pose_remove" else posepicture.status(d, data.get("shot"))
        elif a.action == "set_role":
            res = set_role(d, data["id"], data["file"], data.get("role") or "")
        elif a.action == "affected":
            res = affected(d, data["id"])
        elif a.action == "adopt":
            res = adopt(d, data["id"], data.get("shots") or [])
        elif a.action == "follow_latest":
            res = follow_latest(d, data.get("shots") or [])
        elif a.action == "lock":
            res = lock(d, data["shot"], bool(data.get("on", True)))
        else:
            p, lib = load(d)
            name, plan = _plan(d)
            sh, sc = next(((s, c) for c in plan["scenes"] for s in c["shots"] if s["id"] == data["shot"]), (None, None))
            if not sh:
                raise SystemExit("Shot not found.")
            res = shot_items(lib, sh, sc.get("number"), _scene_text(sc))
        if isinstance(res, dict) and "items" in res and "assign" in res:     # the library: say which shots hold on to which pictures
            res = {**res, **pin_report(d, res)}
        emit(event="result", data=res)
    except SystemExit as e:
        emit(event="error", message=str(e))
        return 1
    except Exception as e:
        emit(event="error", message=f"{type(e).__name__}: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
