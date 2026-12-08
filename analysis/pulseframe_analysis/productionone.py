"""Read a ProducerOne (Production One) package, schema version 2, into the Reference library.

Only assets come across. A picture is used when ProducerOne marks it approved and current and its size, checksum and content check out; everything else is listed
in the report and left alone. Assets are matched by ProducerOne's project id and asset id, so importing again adds a new version of a picture instead of a second
item, and shots pinned to the earlier version keep it. Nothing here touches the song, the shot plan, choreography, a network or anything billable.

A package comes from someone else: its text is length-limited and never used as a path, and its file names are only opened inside the package folder.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import re
import time
import warnings

from . import safe
from .projectlock import writes
from .projectlock import replace_keeping_damaged

FORMAT = "production-one-package"
SCHEMA_VERSIONS = (2,)
MANIFEST = os.path.join("Manifests", "asset_manifest.json")
MAX_MANIFEST_BYTES = 20 * 1024 * 1024
MAX_PICTURE_BYTES = 100 * 1024 * 1024
MAX_ENTRIES = 2000
MAX_PREVIEWS = 200      # the review screen shows a small picture for the first this many
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.\- ]{0,119}")
PROJECT_ID = re.compile(r"[A-Za-z0-9\-]{8,64}")
PICTURE_EXT = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".avif")
GROUP = {"character": ("characters", "character"), "costume": ("wardrobe", "wardrobe"), "prop": ("props", "prop"),
         "set": ("environments", "set"), "environment": ("environments", "set")}


def is_package(data) -> bool:
    return isinstance(data, dict) and data.get("format") == FORMAT


def read_manifest(path: str) -> dict | None:
    """The manifest at `path`, if it is a ProducerOne one. None for anything else."""
    try:
        if os.path.getsize(path) > MAX_MANIFEST_BYTES:
            return None
        with open(path, encoding="utf-8-sig") as f:
            data = json.load(f)
    except (OSError, ValueError, RecursionError):
        return None
    return data if is_package(data) else None


def _clip(value, limit: int) -> str:
    return re.sub(r"\s+", " ", value).strip()[:limit] if isinstance(value, str) else ""


def _check_version(m: dict) -> None:
    version = m.get("schemaVersion")
    if version is None or not isinstance(m.get("entries"), list):
        raise SystemExit("This ProducerOne package was made before packages listed their pictures. Update ProducerOne, export the package again and import that one.")
    if type(version) is not int or version not in SCHEMA_VERSIONS:
        raise SystemExit(f"This ProducerOne package is version {_clip(str(version), 20)}, and this PULSEFRAME reads version 2. Update PULSEFRAME, then import it again.")
    if not isinstance(m.get("projectId"), str) or not PROJECT_ID.fullmatch(m["projectId"]):
        raise SystemExit("This ProducerOne package has no usable project ID, so its assets could not be matched. Export it again.")
    if len(m["entries"]) > MAX_ENTRIES:
        raise SystemExit(f"This ProducerOne package lists more than {MAX_ENTRIES} pictures and was not opened.")


def external_id(project_id: str, asset_id: str) -> str:
    """Short and stable: the library makes its item id from this, so it must stay different after shortening."""
    return "p1_" + safe.sha1(f"{project_id}/{asset_id}".encode("utf-8")).hexdigest()[:20]


def _check_picture(root: str, entry: dict) -> tuple[str | None, str]:
    """-> (full path, "") for a picture that is what the manifest says it is, else (None, why not)."""
    full = safe.inside(root, entry.get("relativePath"))
    digest, size = entry.get("sha256"), entry.get("size")
    if not isinstance(digest, str):
        return None, "its picture was already missing when the package was made"
    if not full or not os.path.isfile(full):
        return None, "its picture is not in the package"
    if not full.lower().endswith(PICTURE_EXT):
        return None, "its file is not a picture"
    actual = os.path.getsize(full)
    if type(size) is not int or size != actual or actual > MAX_PICTURE_BYTES:
        return None, "its picture is not the size the package says"
    h = hashlib.sha256()
    with open(full, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    if h.hexdigest() != digest.lower():
        return None, "its picture does not match the package checksum"
    try:
        from PIL import Image
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(full) as im:
                im.verify()
    except Exception:
        return None, "its file does not open as a picture"
    return full, ""


def read(root: str, m: dict) -> tuple[list[dict], list[dict]]:
    """-> (assets to use, assets left out with the reason). Changes nothing."""
    _check_version(m)
    analysis = m.get("analysis") if isinstance(m.get("analysis"), dict) else {}
    listed = analysis.get("assets") if isinstance(analysis.get("assets"), list) else []
    details = {a["id"]: a for a in listed if isinstance(a, dict) and isinstance(a.get("id"), str)}
    use, skipped, seen = [], [], set()
    for entry in m["entries"]:
        entry = entry if isinstance(entry, dict) else {}
        asset_id = entry.get("assetId")
        name = _clip(entry.get("name"), 120) or _clip(asset_id, 120) or "unnamed entry"
        why = ""
        if not isinstance(asset_id, str) or not ID.fullmatch(asset_id):
            why = "its asset ID is not usable"
        elif asset_id in seen:
            why = "the package lists it twice"
        elif entry.get("required") is False:
            why = "it is no longer part of the ProducerOne story"
        elif entry.get("approved") is not True:
            why = "it is not approved in ProducerOne"
        elif entry.get("stale") is not False:
            why = "it is out of date in ProducerOne"
        elif entry.get("type") not in GROUP:
            why = "PULSEFRAME does not know this kind of asset"
        full = None
        if not why:
            full, why = _check_picture(root, entry)
        if isinstance(asset_id, str):
            seen.add(asset_id)
        if why:
            skipped.append({"name": name, "why": why})
            continue
        detail = details.get(asset_id, {})
        group, kind = GROUP[entry["type"]]
        use.append({"external_id": external_id(m["projectId"], asset_id), "asset_id": asset_id, "name": name, "group": group, "kind": kind, "file": full,
                    "description": _clip(detail.get("description"), 600), "never": _clip(detail.get("never"), 300)})
    listed_ids = {e.get("assetId") for e in m["entries"] if isinstance(e, dict) and isinstance(e.get("assetId"), str)}
    skipped += [{"name": _clip(a.get("name"), 120) or "unnamed asset", "why": "it has no picture in the package"}
                for i, a in details.items() if i not in listed_ids]
    return use, skipped


def _title(m: dict) -> str:
    return _clip(m.get("project"), 120) or "ProducerOne production"


def _preview(path: str) -> str:
    """A small picture of an already checked file, carried inside the result: a ZIP's folder is deleted once it has been read."""
    try:
        from PIL import Image
        with Image.open(path) as im:
            im.thumbnail((96, 96))
            out = io.BytesIO()
            im.convert("RGB").save(out, "JPEG", quality=70)
        return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode("ascii")
    except Exception:
        return ""


def inspect(root: str, mpath: str, m: dict) -> dict:
    use, skipped = read(root, m)
    counts = {g: sum(1 for a in use if a["group"] == g) for g in ("characters", "wardrobe", "props", "environments")}
    return {"source": "production-one", "title": _title(m), "schema_version": m["schemaVersion"], "mode": "verified" if m.get("mode") == "verified" else "draft",
            "counts": counts, "files": len(use), "missing": [], "without_images": [], "skipped": skipped, "song_file": None, "song_known": False,
            "lyrics_text": "", "shots_with_cues": 0, "readiness": None, "qa_report": None, "manifest": mpath,
            "items": [{"id": a["external_id"], "name": a["name"], "kind": a["kind"], "preview": _preview(a["file"]) if i < MAX_PREVIEWS else ""}
                      for i, a in enumerate(use)]}


@writes
def apply(d: str, path: str, root: str, m: dict, copy, only: set | None = None, skip: set | None = None) -> dict:
    """Bring the usable assets into project `d`. `copy` is the importer's own never-overwrite copy into assets/producer/."""
    from . import library
    use, skipped = read(root, m)
    use = [a for a in use if (only is None or a["external_id"] in only) and a["external_id"] not in (skip or ())]      # what the person ticked
    p, lib = library.load(d)
    by_ext = {i.get("external_id"): i for i in lib["items"] if i.get("external_id")}
    added, updated, unchanged = [], [], []
    for a in use:
        rel = copy(d, a["file"])
        item = by_ext.get(a["external_id"])
        if item is None:
            item = {"id": f"pf_{a['external_id']}", "files": []}
            lib["items"].append(item)
            added.append(a["name"])
        else:
            (unchanged if item.get("producerone_file") == rel and rel in item.get("files", []) else updated).append(a["name"])
        # Only the picture that came from ProducerOne is swapped; pictures added here (views, extra references) stay.
        old = item.get("producerone_file")
        files = [f for f in item.get("files") or [] if f not in (old, rel)]
        item["files"] = [rel] + files
        locked = [f"never {a['never']}" if not a["never"].lower().startswith("never") else a["never"]] if a["never"] else list(item.get("locked_rules") or [])
        notes = " ".join(x for x in ([f"Locked: {'; '.join(locked)}."] if locked else []) + [a["description"]] if x)
        item.update({"kind": a["kind"], "name": a["name"], "external_id": a["external_id"], "producerone_file": rel, "locked_rules": locked,
                     "notes": notes if a["description"] or a["never"] else item.get("notes", ""), "canonical": True,
                     "producerone": {"project_id": m["projectId"], "asset_id": a["asset_id"]}})
    library.save_library(d, p, lib)
    # The package's own record is kept whole, including fields this version does not understand.
    folder = os.path.join(d, "assets", "producer")
    os.makedirs(folder, exist_ok=True)
    kept = os.path.join(folder, f"productionone_{safe.sha1(m['projectId'].encode('utf-8')).hexdigest()[:12]}.json")
    with open(f"{kept}.{os.getpid()}.tmp", "w", encoding="utf-8") as f:
        json.dump(m, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(f"{kept}.{os.getpid()}.tmp", kept)
    report = {"at": int(time.time()), "package": os.path.basename(path), "source": "production-one", "added": added, "updated": updated, "unchanged": unchanged,
              "skipped": skipped, "imported": {"assets": len(use)}}
    project_file = os.path.join(d, "project.json")
    try:
        with open(project_file, encoding="utf-8") as f:
            project = json.load(f)
    except (OSError, ValueError):
        raise SystemExit("The project file could not be read, so the import report was not saved. The pictures were added to the library.")
    project["productionone_import"] = report
    with open(f"{project_file}.{os.getpid()}.tmp", "w", encoding="utf-8") as f:
        json.dump(project, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(f"{project_file}.{os.getpid()}.tmp", project_file)
    return report
