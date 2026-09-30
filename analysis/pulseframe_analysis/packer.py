""".pulse: a whole project in one file, for sharing, archiving or moving to another computer.

The working project stays a folder (fast, safe while rendering, easy to recover). A .pulse file is a zip of that
folder: every song, image, video, take and setting, minus caches that are rebuilt on their own. Opening a .pulse
unpacks it into the PULSEFRAME projects folder under a new name, so it never overwrites anything.

  python -m pulseframe_analysis.packer pack <project_dir> <dest.pulse>
  python -m pulseframe_analysis.packer unpack <file.pulse> <projects_root>
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import zipfile

FORMAT = 1
SKIP_DIRS = {"cache", "thumbnails", "__pycache__"}
SKIP_FILES = re.compile(r"(\.tmp|\.lock|\.part\.mp4|\.tmp\.mp4)$", re.I)
STORED = {".mp4", ".mov", ".webm", ".m4v", ".png", ".jpg", ".jpeg", ".webp", ".mp3", ".m4a", ".flac", ".zip", ".pdf"}


def emit(**kw) -> None:
    try:
        print(json.dumps(kw), flush=True)
    except (OSError, ValueError):   # the app went away: nobody to tell
        pass


def _files(d: str):
    for root, dirs, files in os.walk(d):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        for f in files:
            if not SKIP_FILES.search(f):
                yield os.path.join(root, f)


def pack(d: str, dest: str) -> dict:
    if not os.path.exists(os.path.join(d, "project.json")):
        raise SystemExit("That isn't a PULSEFRAME project.")
    if not dest.lower().endswith(".pulse"):
        dest += ".pulse"
    files = list(_files(d))
    total = sum(os.path.getsize(f) for f in files) or 1
    title = (json.load(open(os.path.join(d, "project.json"), encoding="utf-8")).get("title") or "Project")
    tmp, done = dest + ".part", 0
    with zipfile.ZipFile(tmp, "w", allowZip64=True) as z:
        z.writestr("pulse.json", json.dumps({"format": FORMAT, "title": title, "packed": int(time.time()), "files": len(files)}))
        for f in files:
            rel = os.path.relpath(f, d).replace(os.sep, "/")
            comp = zipfile.ZIP_STORED if os.path.splitext(f)[1].lower() in STORED else zipfile.ZIP_DEFLATED
            z.write(f, "project/" + rel, compress_type=comp)
            done += os.path.getsize(f)
            emit(event="progress", stage="packing", progress=round(done / total, 3))
    os.replace(tmp, dest)
    return {"path": dest, "files": len(files), "bytes": os.path.getsize(dest), "title": title}


def _unique(root: str, name: str) -> str:
    base = re.sub(r'[<>:"/\\|?*]+', " ", name).strip() or "Project"
    cand, n = os.path.join(root, base), 2
    while os.path.exists(cand):
        cand, n = os.path.join(root, f"{base} ({n})"), n + 1
    return cand


def unpack(path: str, root: str) -> dict:
    try:
        z = zipfile.ZipFile(path)
    except (OSError, zipfile.BadZipFile):
        raise SystemExit("That file isn't a readable .pulse project.")
    with z:
        try:
            meta = json.loads(z.read("pulse.json"))
        except KeyError:
            raise SystemExit("That file isn't a PULSEFRAME .pulse project.")
        if meta.get("format", 0) > FORMAT:
            raise SystemExit("This .pulse file was made by a newer PULSEFRAME. Update the app to open it.")
        names = [n for n in z.namelist() if n.startswith("project/") and not n.endswith("/")]
        if "project/project.json" not in names:
            raise SystemExit("That .pulse file has no project inside.")
        dest = _unique(root, meta.get("title") or os.path.splitext(os.path.basename(path))[0])
        real = os.path.realpath(dest)
        total = sum(z.getinfo(n).file_size for n in names) or 1
        done = 0
        for n in names:
            target = os.path.realpath(os.path.join(dest, n[len("project/"):]))
            if not target.startswith(real + os.sep):   # never write outside the new project folder
                raise SystemExit("That .pulse file contains an unsafe path and was not opened.")
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with z.open(n) as src, open(target, "wb") as out:
                while chunk := src.read(1 << 20):
                    out.write(chunk)
            done += z.getinfo(n).file_size
            emit(event="progress", stage="unpacking", progress=round(done / total, 3))
    name = os.path.basename(dest)
    if name != meta.get("title"):   # opened next to an existing copy: give this one its own name
        pj = os.path.join(dest, "project.json")
        p = json.load(open(pj, encoding="utf-8"))
        p["title"] = name
        with open(pj, "w", encoding="utf-8") as f:
            json.dump(p, f, indent=2, ensure_ascii=False)
    return {"dir": dest, "title": name}


def main(argv: list[str]) -> int:
    try:
        res = pack(argv[1], argv[2]) if argv[0] == "pack" else unpack(argv[1], argv[2])
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
