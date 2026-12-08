"""Character reference pack: turnaround, expressions, poses, vocal performance and detail panels of one character.

Every panel is its own picture, drawn from a master picture the person approved. Nothing here sends or spends: panels are priced and queued by
refgen like any other picture. An approved panel is kept in the item's "pack" record. Only an explicit Use for shots action adds it to the character's reference pictures; existing pictures are never replaced. Earlier masters and replaced panels stay in the history.
"""
from __future__ import annotations

import os
import hashlib
import json
import time

from .projectlock import writes

PREFIX = "pack_"                                     # pack_<sheet>.<panel>__<item id>
SHOWS = ("face", "full_body", "side", "back")        # what the person says the master picture shows
SHOWS_SAYS = {"face": "The face clearly", "full_body": "The whole body, head to feet", "side": "The side (profile)", "back": "The back"}
UNSEEN = {"face": "facial features", "full_body": "legs, footwear, lower clothing and overall body proportions", "side": "the profile", "back": "the back of the hair and clothing"}
FIGURE = "One uncropped full-body figure, head and feet inside the frame, "
FACE = "One head-and-shoulders portrait, facing the camera, "
SHEETS = {
    "turnaround": ("Turnaround", [
        ("front", "Front", FIGURE + "seen straight from the front, relaxed neutral stance, arms slightly away from the body.", ("full_body",)),
        ("three_quarter", "Three-quarter front", FIGURE + "seen from a three-quarter front angle, relaxed neutral stance.", ("full_body", "side")),
        ("side", "Side", FIGURE + "seen exactly from the side (profile), relaxed neutral stance.", ("full_body", "side")),
        ("three_quarter_back", "Three-quarter rear", FIGURE + "seen from a three-quarter rear angle, relaxed neutral stance.", ("full_body", "back")),
        ("back", "Back", FIGURE + "seen from directly behind, relaxed neutral stance.", ("full_body", "back"))]),
    "expressions": ("Expressions", [(k, label, FACE + f"showing {says}. Same facial structure; only the expression changes.", ("face",)) for k, label, says in (
        ("neutral", "Neutral", "a neutral face with the mouth closed"), ("joy", "Joy", "a joyful smile"), ("curiosity", "Curiosity", "curiosity, one eyebrow raised"),
        ("surprise", "Surprise", "genuine surprise"), ("sadness", "Sadness", "quiet sadness"), ("anger", "Anger", "controlled anger"),
        ("fear", "Concern", "concern and fear"), ("determination", "Determination", "steady determination"))]),
    "poses": ("Poses", [(k, label, FIGURE + f"{says}. Believable balance, clear silhouette, natural hands.", ("full_body",)) for k, label, says in (
        ("relaxed", "Relaxed stance", "standing with the weight on one leg"), ("walk", "Walk", "walking with purpose, arms swinging"),
        ("welcome", "Welcoming gesture", "talking with an open, welcoming palm"), ("seated", "Seated listening", "sitting on a plain white cube, listening"),
        ("recoil", "Surprised recoil", "pulling back in surprise with hands raised"), ("confident", "Confident stance", "standing grounded with hands on hips"))]),
    "vocal": ("Vocal performance", [(k, label, FACE + f"the mouth {says}. Same head size and facial structure; natural teeth.", ("face",)) for k, label, says in (
        ("rest", "Rest", "at rest"), ("mbp", "M, B, P", "with the lips gently pressed together"), ("ah", "AH", "open on an AH sound"), ("ee", "EE", "wide on an EE sound"),
        ("oo", "OO", "rounded on an OO sound"), ("oh", "OH", "in a larger round on an OH sound"), ("fv", "F, V", "with the upper teeth touching the lower lip"),
        ("sing", "Singing", "open on a long sung note"))]),
    "detail": ("Details", [
        ("face", "Face close-up", "One close-up of the face, filling the frame, showing skin, eyes, nose and mouth.", ("face",)),
        ("hair", "Hair from behind", "One close view of the hair from behind, showing how it is built.", ("back",)),
        ("hands", "Hands", "One close view of both hands, five fingers each.", ("full_body",)),
        ("outfit", "Outfit and fabric", "One close view of the torso showing the clothing's cut, seams, fabric and colours.", ("full_body",)),
        ("footwear", "Footwear", "One close view of both feet and the footwear.", ("full_body",)),
        ("accessories", "Accessories", "One close view of the head and neck showing the jewellery and accessories the character wears.", ("face",))]),
}
SQUARE = ("expressions", "vocal")


def split(panel_id: str) -> tuple[str, str, str]:
    """(sheet, panel, item id) of a panel id, or ("", "", "")."""
    key, sep, item_id = str(panel_id)[len(PREFIX):].partition("__")
    sheet, dot, panel = key.partition(".")
    if str(panel_id).startswith(PREFIX) and sep and dot and sheet in SHEETS and any(p[0] == panel for p in SHEETS[sheet][1]):
        return sheet, panel, item_id
    return "", "", ""


def _character(lib: dict, item_id: str) -> dict:
    it = next((i for i in lib.get("items") or [] if i.get("id") == item_id and i.get("kind") == "character"), None)
    if not it:
        raise SystemExit("That character is gone.")
    return it


def _master(d: str, it: dict) -> dict | None:
    """The approved master, if its picture is still one of the character's pictures."""
    m = (it.get("pack") or {}).get("master")
    from .safe import inside
    path = inside(d, m.get("file")) if isinstance(m, dict) else None
    if not (m and m.get("file") in (it.get("files") or []) and path and os.path.isfile(path)):
        return None
    if m.get("sha256"):
        from .revisions import _hash
        if _hash(path) != m["sha256"]:
            return None
    return m


def _shared_with(lib: dict, it: dict, file: str) -> list[str]:
    return [i["name"] for i in lib.get("items") or [] if i.get("kind") == "character" and i["id"] != it["id"] and file in (i.get("files") or [])]


@writes
def set_master(d: str, item_id: str, file: str, shows=(), only_them: bool = False, inferred: str = "", use_style: bool = False,
               use_proportions: bool = False, change: str = "") -> dict:
    """The person approves one picture as the design every panel is drawn from."""
    from . import library
    from .safe import inside
    p, lib = library.load(d)
    it = _character(lib, item_id)
    if file not in (it.get("files") or []) or library.media_kind(str(file)) != "image" or not (path := inside(d, file)) or not os.path.isfile(path):
        raise SystemExit("Choose one of this character's pictures.")
    others = _shared_with(lib, it, file)
    if others or it.get("sheet") or not only_them:
        who = f" It is also the picture of {', '.join(others)}." if others else ""
        raise SystemExit(f"The master picture must show {it['name']} and nobody else.{who} Cut {it['name']} out of it first, then approve the cut.")
    shows = [s for s in SHOWS if s in (shows or [])]
    inferred = " ".join(str(inferred or "").split())[:600]
    missing = [s for s in SHOWS if s not in shows]
    if missing and not inferred:
        raise SystemExit("The picture does not show everything. Approve a description of what should be drawn for the unseen parts.")
    pack = dict(it.get("pack") or {})
    old = pack.get("master")
    if old:
        pack["history"] = (pack.get("history") or []) + [{"master": old}]
    from .revisions import _hash
    pack["master"] = {"sha256": _hash(os.path.join(d, file)), "n": (old or {}).get("n", 0) + 1, "file": file, "shows": shows, "inferred": inferred if missing else "", "use_style": bool(use_style),
                      "use_proportions": bool(use_proportions), "change": " ".join(str(change or "").split())[:300], "at": int(time.time())}
    it["pack"] = pack
    library.save_library(d, p, lib)
    return state(d, item_id)


def design_context(project: dict, item: dict, master: dict) -> str:
    """Fingerprint only the choices used to draw panels; unrelated settings do not stale them."""
    from . import refgen
    data = {"master": master.get("n"), "words": refgen._design_context(project, item, {
        "use_style": master.get("use_style"), "use_proportions": master.get("use_proportions")})}
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


@writes
def route_panel(d: str, item_id: str, panel: str, enabled: bool) -> dict:
    """Explicitly add/remove an approved panel through the existing versioned reference library."""
    from . import library
    from .safe import inside
    p, lib = library.load(d)
    it = _character(lib, item_id)
    pack = it.get("pack") or {}
    approved = (pack.get("panels") or {}).get(panel)
    master = _master(d, it)
    if not split(f"{PREFIX}{panel}__{item_id}")[0] or not approved:
        raise SystemExit("Approve that panel first.")
    file = approved.get("file")
    full = inside(d, file) if isinstance(file, str) else None
    if not full or not os.path.isfile(full) or library.media_kind(file) != "image":
        raise SystemExit("That panel picture is missing from the project.")
    published = dict(pack.get("shot_panels") or {})
    if enabled:
        if not master or approved.get("design") != master["n"] or (approved.get("context") and approved["context"] != design_context(p, it, master)):
            raise SystemExit("This panel is from an earlier design. Make and approve a current panel before using it for new shots.")
        # A panel already present as an ordinary reference belongs to the user; never claim ownership of it.
        if file not in (it.get("files") or []):
            it["files"] = [*(it.get("files") or []), file]
            published[file] = panel
            sheet = panel.partition(".")[0]
            role = {"turnaround": "identity", "expressions": "expression", "poses": "pose", "vocal": "expression", "detail": "identity"}[sheet]
            if sheet == "detail":
                role = {"face": "face", "hair": "identity", "hands": "body", "outfit": "wardrobe", "footwear": "wardrobe", "accessories": "wardrobe"}[panel.partition(".")[2]]
            it["roles"] = {**(it.get("roles") or {}), file: role}
    elif file in published:
        it["files"] = [f for f in it.get("files") or [] if f != file]
        it["roles"] = {k: v for k, v in (it.get("roles") or {}).items() if k != file}
        published.pop(file)
    it["pack"] = {**pack, "shot_panels": published}
    library.save_library(d, p, lib, {item_id: {"how": "reference_pack", "panel": panel, "enabled": enabled}})
    return state(d, item_id)


@writes
def cancel_pending(d: str, item_id: str) -> dict:
    """Stop only this character's unsent pack jobs, under the renderer's project lock."""
    from . import library, render
    _character(library.load(d)[1], item_id)
    store = render.Store(d)
    for job in list(store.jobs):
        if job.get("kind") == "asset" and split(job.get("asset_id", ""))[2] == item_id and job.get("state") == "queued":
            store.cancel_pending(job)
    return state(d, item_id)


def candidates(d: str, ids) -> list[dict]:
    """One picture per requested panel. A character with no approved master has none."""
    wanted = [(pid, *split(pid)) for pid in ids]
    wanted = [w for w in wanted if w[1]]
    if not wanted:
        return []
    from . import library, refgen
    project, lib = library.load(d)
    items = {i["id"]: i for i in lib.get("items") or [] if i.get("kind") == "character"}
    out = []
    masters = {iid: _master(d, it) for iid, it in items.items() if iid in {w[3] for w in wanted}}
    for pid, sheet, key, item_id in wanted:
        it = items.get(item_id)
        m = masters.get(item_id)
        if not m:
            continue
        _, label, says, needs = next(p for p in SHEETS[sheet][1] if p[0] == key)
        name = it["name"]
        parts = [f"{says} The person is {name}."]
        change = m.get("change")
        design = refgen._design_context(project, it, {"use_style": m.get("use_style"), "use_proportions": m.get("use_proportions")})
        if design:
            parts.append(design)
        if change:
            parts.append(f"Requested change, and the only other change allowed: {change.rstrip('.')}.")
        kept = ["face", "age", "skin tone", "hair", "wardrobe", "footwear", "accessories"]
        kept += [] if m.get("use_proportions") else ["body proportions"]
        kept += [] if m.get("use_style") else ["art style and rendering"]
        parts.append(f"Image 1 is the approved design of {name}. Keep the {', '.join(kept)} exactly as there" + (", except for the requested change." if change else "."))
        if any(s not in m.get("shows", []) for s in needs) and m.get("inferred"):
            parts.append(f"The approved design for what image 1 does not show: {m['inferred'].rstrip('.')}.")
        parts.append("Show only this one view of one person, not a sheet or grid." + refgen.PLAIN["character"] + refgen.NO_TEXT)
        label_ref = f"the approved design of {name}: the same person; do not copy its layout or add its other views"
        out.append({"id": pid, "name": f"{name}, {SHEETS[sheet][0].lower()}: {label}", "kind": "character", "reason": "reference pack", "prompt": refgen._clip(" ".join(parts)),
                    "prompt_from": "the approved master", "refs": [{"path": m["file"], "label": label_ref}], "owner": "", "owner_ready": True,
                    "aspect_kind": "portrait" if sheet in SQUARE else "view", "keep_look": not m.get("use_style"), "design": m["n"], "design_context": design_context(project, it, m)})
    return out


def state(d: str, item_id: str) -> dict:
    """Everything the screen shows: the master, what each panel has, and its newest job."""
    from . import library
    from .render import ACTIVE, Store
    project, lib = library.load(d)
    it = _character(lib, item_id)
    m = _master(d, it)
    pack = it.get("pack") or {}
    approved = pack.get("panels") or {}
    jobs = sorted((j for j in Store(d).jobs if j.get("kind") == "asset" and j["state"] != "dismissed"), key=lambda j: j["created"])
    newest = {j["asset_id"]: j for j in jobs}            # ties keep the order they were queued in
    pictures = [f for f in it.get("files") or [] if library.media_kind(f) == "image" and os.path.isfile(os.path.join(d, f))]
    sheets = []
    for sheet, (title, panels) in SHEETS.items():
        rows = []
        for key, label, _, needs in panels:
            pid = f"{PREFIX}{sheet}.{key}__{item_id}"
            j, a = newest.get(pid), approved.get(f"{sheet}.{key}")
            status = "approved" if a else "not_started"
            if j and j["state"] in ACTIVE:
                status = "generating"
            elif j and j["state"] in ("failed", "uncertain"):
                status = "failed"
            elif j and j["state"] == "ready" and not j.get("used") and not j.get("replaced"):
                status = "review"
            rows.append({"id": pid, "key": key, "label": label, "status": status, "file": (a or {}).get("file"), "outdated": bool(a and m and (a.get("design") != m["n"] or (a.get("context") and a["context"] != design_context(project, it, m)))),
                         "in_shots": bool(a and a.get("file") in (it.get("files") or [])),
                         "inferred": [UNSEEN[s] for s in needs if m and s not in m.get("shows", [])],
                         "job": {"id": j["id"], "output": j.get("output"), "error": j.get("error"), "state": j["state"]} if j else None})
        sheets.append({"id": sheet, "title": title, "panels": rows, "contact_sheet": (pack.get("sheets") or {}).get(sheet)})
    return {"name": it["name"], "master": m, "stale": bool(pack.get("master") and not m), "pictures": pictures,
            "shared": {f: n for f in pictures if (n := _shared_with(lib, it, f))}, "combined": bool(it.get("sheet")),
            "shows": [{"id": s, "label": SHOWS_SAYS[s], "unseen": UNSEEN[s]} for s in SHOWS], "sheets": sheets}


def adopt(d: str, job: dict) -> None:
    """The person chose a finished panel. Called from refgen.use, which holds the project lock."""
    from . import library
    sheet, key, item_id = split(job["asset_id"])
    p, lib = library.load(d)
    it = _character(lib, item_id)
    pack = dict(it.get("pack") or {})
    panels = dict(pack.get("panels") or {})
    old = panels.get(f"{sheet}.{key}")
    if old:
        pack["history"] = (pack.get("history") or []) + [{"panel": f"{sheet}.{key}", **old}]
    panels[f"{sheet}.{key}"] = {"file": job["output"], "job": job["id"], "design": job.get("asset_design"), "context": job.get("asset_design_context"), "model": job.get("model"),
                                "provider": job.get("provider"), "at": int(time.time())}
    pack["panels"] = panels
    it["pack"] = pack
    library.save_library(d, p, lib)


@writes
def contact_sheet(d: str, item_id: str, sheet: str) -> dict:
    """Put the approved panels of one sheet in a grid, on this computer. An earlier sheet is never written over."""
    from PIL import Image, ImageOps, ImageDraw, ImageFont
    from . import library
    from .safe import file_part, inside
    if sheet not in SHEETS:
        raise SystemExit("There is no such sheet.")
    p, lib = library.load(d)
    it = _character(lib, item_id)
    approved = (it.get("pack") or {}).get("panels") or {}
    entries = [(label, inside(d, approved[k]["file"])) for key, label, *_ in SHEETS[sheet][1] if (k := f"{sheet}.{key}") in approved]
    entries = [(label, path) for label, path in entries if path and os.path.isfile(path)]
    paths = [path for _, path in entries]
    if not paths:
        raise SystemExit("Approve at least one panel first.")
    cols = len(paths) if sheet == "turnaround" else min(len(paths), 4 if sheet in SQUARE else 3)
    cell_w, cell_h, gap = (768, 768, 24) if sheet in SQUARE else (768, 1152, 24)
    out = Image.new("RGB", (gap + cols * (cell_w + gap), gap + ((len(paths) + cols - 1) // cols) * (cell_h + gap)), "white")
    draw = ImageDraw.Draw(out)
    font = ImageFont.load_default(size=24)
    for n, (label, path) in enumerate(entries):
        with Image.open(path) as im:
            fitted = ImageOps.contain(ImageOps.exif_transpose(im).convert("RGB"), (cell_w, cell_h - 44))
        out.paste(fitted, (gap + (n % cols) * (cell_w + gap) + (cell_w - fitted.width) // 2, gap + (n // cols) * (cell_h + gap) + (cell_h - fitted.height) // 2))
        draw.text((gap + (n % cols) * (cell_w + gap) + cell_w // 2, gap + (n // cols) * (cell_h + gap) + cell_h - 32), label, fill="black", font=font, anchor="mt")
    n = 1
    while os.path.exists(os.path.join(d, rel := f"assets/sheets/{file_part(item_id)}_{sheet}_{n}.png")):
        n += 1
    dest = inside(d, rel)
    if not dest:
        raise SystemExit("The sheets folder leads outside the project.")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    out.save(dest)
    it["pack"] = {**it["pack"], "sheets": {**(it["pack"].get("sheets") or {}), sheet: rel}}
    library.save_library(d, p, lib)
    return state(d, item_id)
