""".pulse: a whole project in one file, for sharing, archiving or moving to another computer.

The working project stays a folder (fast, safe while rendering, easy to recover). A .pulse file is a zip of that
folder: every song, image, video, take and setting, minus caches that are rebuilt on their own. Opening a .pulse
unpacks it into the PULSEFRAME projects folder under a new name, so it never overwrites anything.
Where the song or a package was imported from is kept as a file name only, so this computer's folders are not shared. Things the project uses that are not
inside it (an installed font, a picture elsewhere on the computer) cannot travel; pack lists them under "outside".

  python -m pulseframe_analysis.packer pack <project_dir> <dest.pulse>
  python -m pulseframe_analysis.packer unpack <file.pulse> <projects_root>
  python -m pulseframe_analysis.packer backup|backups|restore <project_dir> [name]
  python -m pulseframe_analysis.packer missing|recover <folder>      (a project folder that has lost project.json)

Backups are automatic snapshots of the project's decisions (plan, shots, keyframe choices, approvals, library, Bible):
the small .json files, not the media. Media is never deleted, so a snapshot is enough to go back to any earlier state.
The newest 20 are kept in <project>/backups; a restore first snapshots the current state, so it can be undone.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import sys
import tempfile
import time
import zipfile
import zlib

from .projectlock import locked, writes

FORMAT = 1
SKIP_DIRS = {"cache", "thumbnails", "__pycache__", "backups"}
KEEP_BACKUPS = 20
SKIP_FILES = re.compile(r"(\.tmp|\.lock|\.part\.mp4|\.tmp\.mp4|\.making\.mp4)$", re.I)
STORED = {".mp4", ".mov", ".webm", ".m4v", ".png", ".jpg", ".jpeg", ".webp", ".mp3", ".m4a", ".flac", ".zip", ".pdf"}


def emit(**kw) -> None:
    try:
        print(json.dumps(kw), flush=True)
    except (OSError, ValueError):   # the app went away: nobody to tell
        pass


PROJECT_MARKS = ("project.json", "directed.json", "production.json", "jobs.json", "songmap.json", "commands.json", "shots.json")


def looks_like_project(path: str) -> bool:
    """A folder that is (or was being made into) a project: it has project.json, a .pulseframe file, or at least two of a project's own files. A copy that stopped part way (the
    path got too long, or the disk filled) still counts, which is why project.json alone is not the test."""
    try:
        names = os.listdir(path)
    except OSError:
        return False
    if "project.json" in names or any(n.lower().endswith(".pulseframe") for n in names):
        return True
    return sum(1 for n in PROJECT_MARKS if n in names) >= 2


def _files(d: str, nested: list | None = None):
    """Every file of the project, except rebuildable caches and any other project that sits inside this one (a copy saved into the project folder by mistake): packing those would
    pack the project many times over, and when the copies contain each other the paths grow past what Windows allows. `nested` collects the folders left out."""
    for root, dirs, files in os.walk(d):
        keep = []
        for x in dirs:
            if x in SKIP_DIRS:
                continue
            sub = os.path.join(root, x)
            if looks_like_project(sub):
                if nested is not None:
                    nested.append(os.path.relpath(sub, d).replace(os.sep, "/"))
                continue
            keep.append(x)
        dirs[:] = keep
        for f in files:
            if not SKIP_FILES.search(f) and not (f.startswith("chat.json") and os.path.relpath(root, d) == "agent") and os.path.relpath(root, d).replace(os.sep, "/") not in ("agent/pictures", "agent/passes"):      # the conversation with the assistant stays here
                yield os.path.join(root, f)


VIDEO_EXT = (".mp4", ".mov", ".webm", ".m4v")
HISTORY = re.compile(r"^(jobs|undo|upscales)\.json$|^jobs[.-]|\.before[-.]", re.I)     # records of what was once made: naming a take there does not mean the film needs it


def spare_takes(d: str) -> dict[str, str]:
    """Video takes the film does not use, {project-relative path: job id or ""}. A take is kept when it is the one its shot would use (the approved
    one, else the newest), or when any current project file names it by path or by id. When the records cannot be read, nothing is spare."""
    from .library import chosen_take, shot_state
    try:
        with open(os.path.join(d, "jobs.json"), encoding="utf-8") as f:
            jobs = json.load(f)["jobs"]
        state = shot_state(d)
        keep = {t["output"] for sid, plan in {(j["shot_id"], j["plan"]) for j in jobs if j.get("shot_id") and j.get("plan")}
                if (t := chosen_take(d, sid, plan, jobs, state))}
        named = []
        for f in _files(d):
            if f.endswith(".json") and not HISTORY.search(os.path.basename(f)):
                with open(f, encoding="utf-8", errors="ignore") as h:
                    named.append(h.read())
    except (OSError, ValueError, KeyError, TypeError):
        return {}
    text = "\n".join(named)
    ids = {j["output"].replace("\\", "/"): str(j.get("id") or "") for j in jobs if isinstance(j.get("output"), str)}
    keep = {k.replace("\\", "/") for k in keep}
    spare = {}
    for f in _files(d):
        rel = os.path.relpath(f, d).replace(os.sep, "/")
        if not rel.startswith("generations/") or not rel.lower().endswith(VIDEO_EXT) or rel in keep:
            continue
        job = ids.get(rel, "")
        if os.path.basename(rel) in text or (job and f'"{job}"' in text):
            continue
        spare[rel] = job
    return spare


def _left_behind(d: str, rel: str, spare: dict) -> bool:
    """In the smaller copy: the spare takes, and the finished films (export again on the other computer)."""
    return rel in spare or rel.startswith("exports/")


def measure(d: str) -> dict:
    """How big each kind of .pulse would be, before making one."""
    spare = spare_takes(d)
    full = slim = films = 0
    for f in _files(d):
        rel = os.path.relpath(f, d).replace(os.sep, "/")
        try:
            size = os.path.getsize(f)
        except OSError:
            continue
        full += size
        films += size if rel.startswith("exports/") else 0
        slim += 0 if _left_behind(d, rel, spare) else size
    return {"full": full, "slim": slim, "spare_takes": len(spare), "films": films}


def _without_spares(path: str, spare: dict) -> str:
    """jobs.json for the smaller copy: takes that are not in it are put away, so the other computer does not show them as missing."""
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    for j in data.get("jobs", []):
        if str(j.get("output") or "").replace("\\", "/") in spare:
            j.update(state="dismissed", error="This take was left out of the smaller copy. It is still in the project it was saved from.")
    return json.dumps(data, indent=1, ensure_ascii=False)


ORIGINS = ("source_song", "producer_package")          # where something was imported from: nothing reads these paths back


def _name(path: str) -> str:
    return re.split(r"[\\/]", path)[-1]


def outside(d: str) -> list[dict]:
    """What the project uses that is not in its folder, so a copy on another computer will not have it."""
    from .safe import inside
    found: list[dict] = []

    def note(what: str, name: str) -> None:
        row = {"what": what, "name": name[:120]}
        if row not in found:
            found.append(row)

    def read(name: str):
        try:
            with open(os.path.join(d, name), encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError, RecursionError):
            return None

    project = read("project.json")
    library = project.get("library") if isinstance(project, dict) else None
    for item in (library.get("items") or []) if isinstance(library, dict) else []:
        for f in (item.get("files") or []) if isinstance(item, dict) else []:
            if isinstance(f, str) and f and (os.path.isabs(f) or not inside(d, f)):
                note(f"picture of {item.get('name') or 'a reference'}", _name(f))
    fonts: set[str] = set()
    stack = [read(f) for f in _state_files(d) if f.endswith(".json")]
    while stack:
        value = stack.pop()
        if isinstance(value, dict):
            stack.extend(value.values())
        elif isinstance(value, list):
            stack.extend(value)
        elif isinstance(value, str) and value.startswith("system:") and len(value) > 7:
            fonts.add(_name(value[7:]))
    for font in sorted(fonts):
        note("installed font", font)
    return found


def _without_origins(path: str) -> str | None:
    """project.json with import locations cut to file names, or None when there is nothing to change."""
    with open(path, encoding="utf-8") as f:
        project = json.load(f)
    changed = {k: _name(project[k]) for k in ORIGINS if isinstance(project.get(k), str) and _name(project[k]) != project[k]}
    return json.dumps({**project, **changed}, indent=2, ensure_ascii=False) if changed else None


def pack(d: str, dest: str, slim: bool = False) -> dict:
    if not os.path.exists(os.path.join(d, "project.json")):
        raise SystemExit("That isn't a PULSEFRAME project.")
    if not dest.lower().endswith(".pulse"):
        dest += ".pulse"
    # A package saved beside the working files is not itself part of the film.
    excluded = {os.path.normcase(os.path.realpath(p)) for p in (dest, dest + ".part")}
    left_out: list[str] = []
    files, sizes = [], {}
    spare = spare_takes(d) if slim else {}
    for f in _files(d, left_out):
        if os.path.normcase(os.path.realpath(f)) in excluded or (slim and _left_behind(d, os.path.relpath(f, d).replace(os.sep, "/"), spare)):
            continue
        try:
            sizes[f] = os.path.getsize(f)
        except OSError:
            continue                                 # a file that cannot be read (gone, or a path too long for Windows) is left out, not fatal
        files.append(f)
    total = sum(sizes.values()) or 1
    title = (json.load(open(os.path.join(d, "project.json"), encoding="utf-8")).get("title") or "Project")
    tmp, done = dest + ".part", 0
    with zipfile.ZipFile(tmp, "w", allowZip64=True) as z:
        z.writestr("pulse.json", json.dumps({"format": FORMAT, "title": title, "packed": int(time.time()), "files": len(files)}))
        for f in files:
            rel = os.path.relpath(f, d).replace(os.sep, "/")
            comp = zipfile.ZIP_STORED if os.path.splitext(f)[1].lower() in STORED else zipfile.ZIP_DEFLATED
            clean = _without_origins(f) if rel == "project.json" else _without_spares(f, spare) if rel == "jobs.json" and spare else None
            if clean is None:
                z.write(f, "project/" + rel, compress_type=comp)
            else:
                z.writestr("project/" + rel, clean, compress_type=comp)
            done += sizes[f]
            emit(event="progress", stage="packing", progress=round(done / total, 3))
    os.replace(tmp, dest)
    return {"path": dest, "files": len(files), "bytes": os.path.getsize(dest), "title": title, "slim": slim, "spare_takes": len(spare), "left_out": left_out, "outside": outside(d)}


def _park(jobs: list) -> bool:
    """Renders that were waiting when a record was saved are not sent from a restored or opened copy: the renderer starts by itself, so they would be paid for without being asked."""
    changed = False
    for j in jobs:
        if j.get("state") == "queued":
            j.update(state="dismissed", error="This was waiting when the copy was made, so it was not sent. Render the shot again if you want it.")
            changed = True
        elif j.get("state") == "submitting":
            j.update(state="uncertain", error="This was being sent when the copy was made. It may already be billed: check your provider before sending it again.")
            changed = True
    return changed


def _stop_spending(folder: str) -> None:
    """Make a restored or opened copy inert: nothing waiting to be sent, no overnight run still going, and no permission to run by itself."""
    from .render import read_jobs
    permit = os.path.join(folder, "autonomy.json")       # the "run by itself" permission, written here as plain data: only the Production run sheet may use that module
    try:
        with open(permit, encoding="utf-8-sig") as f:
            allowed = json.load(f)
    except (OSError, ValueError):
        allowed = None                                    # none, or damaged: a damaged one already keeps it off
    if isinstance(allowed, dict) and allowed.get("enabled"):
        allowed.update(enabled=False, pending_batch=None, ended={"t": int(time.time()), "why": "this project was opened from a package or restored from a backup"})
        with open(permit, "w", encoding="utf-8") as f:
            json.dump(allowed, f, indent=1, ensure_ascii=False)
    record = os.path.join(folder, "jobs.json")
    try:
        data = read_jobs(record)
        if _park(data["jobs"]):
            with open(record, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=1, ensure_ascii=False)
    except SystemExit:
        pass                                            # a damaged record is left as it is; nothing can be sent from it
    settings = os.path.join(folder, "project.json")
    if os.path.isfile(settings):
        with open(settings, encoding="utf-8-sig") as f:
            project = json.load(f)
        night = project.get("overnight") if isinstance(project, dict) else None
        if isinstance(night, dict) and night.get("active"):
            night["active"] = False
            with open(settings, "w", encoding="utf-8") as f:
                json.dump(project, f, indent=2, ensure_ascii=False)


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
            newer = meta.get("format", 0) > FORMAT
            title = str(meta.get("title") or "")
        except KeyError:
            raise SystemExit("That file isn't a PULSEFRAME .pulse project.")
        except (ValueError, TypeError, AttributeError, zipfile.BadZipFile, zlib.error):
            raise SystemExit("That .pulse file is damaged and was not opened.")
        if newer:
            raise SystemExit("This .pulse file was made by a newer PULSEFRAME. Update the app to open it.")
        names = [n for n in z.namelist() if n.startswith("project/") and not n.endswith("/")]
        if "project/project.json" not in names:
            raise SystemExit("That .pulse file has no project inside.")
        dest = _unique(root, title or os.path.splitext(os.path.basename(path))[0])
        total = sum(z.getinfo(n).file_size for n in names) or 1
        try:                                                  # a hostile or damaged file must not be able to fill the drive: say so before writing anything
            free = shutil.disk_usage(root if os.path.isdir(root) else os.path.dirname(root) or ".").free
        except OSError:
            free = None
        if free is not None and total > free:
            raise SystemExit(f"There isn't enough free space on this drive to open that project: it needs about {total / 1e9:.1f} GB and {free / 1e9:.1f} GB is free.")
        os.makedirs(root, exist_ok=True)
        stage = tempfile.mkdtemp(prefix=".opening-", dir=root)      # the project appears only once every file is in it
        real = os.path.realpath(stage)
        try:
            done = 0
            for n in names:
                target = os.path.realpath(os.path.join(stage, n[len("project/"):]))
                if not target.startswith(real + os.sep):   # never write outside the new project folder
                    raise SystemExit("That .pulse file contains an unsafe path and was not opened.")
                if os.path.relpath(target, real).replace(os.sep, "/").lower().startswith(("agent/chat.json", "agent/pictures/", "agent/passes/")):
                    continue                          # a conversation from someone else could put words in your mouth
                os.makedirs(os.path.dirname(target), exist_ok=True)
                with z.open(n) as src, open(target, "wb") as out:
                    while chunk := src.read(1 << 20):
                        out.write(chunk)
                done += z.getinfo(n).file_size
                emit(event="progress", stage="unpacking", progress=round(done / total, 3))
            _stop_spending(stage)
            name = os.path.basename(dest)
            if name != meta.get("title"):   # opened next to an existing copy: give this one its own name
                pj = os.path.join(stage, "project.json")
                with open(pj, encoding="utf-8-sig") as f:
                    p = json.load(f)
                p["title"] = name
                with open(pj, "w", encoding="utf-8") as f:
                    json.dump(p, f, indent=2, ensure_ascii=False)
            os.rename(stage, dest)
        except (zipfile.BadZipFile, zlib.error, ValueError, TypeError, EOFError):
            raise SystemExit("That .pulse file is damaged and was not opened.")
        except OSError as e:
            raise SystemExit(f"The project could not be opened, so nothing was kept: {e.strerror or e}.")
        finally:
            if os.path.isdir(stage):
                shutil.rmtree(stage, ignore_errors=True)
    return {"dir": dest, "title": name}


def _state_files(d: str) -> list[str]:
    return sorted(f for f in os.listdir(d) if f.endswith((".json", ".md")) and os.path.isfile(os.path.join(d, f)))


def _digest(d: str) -> str:
    from .safe import sha1 as _sha1
    import hashlib
    h = _sha1()
    for f in _state_files(d):
        h.update(f.encode())
        with open(os.path.join(d, f), "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()


def backups(d: str) -> list[dict]:
    root = os.path.join(d, "backups")
    out = []
    for f in sorted(os.listdir(root), reverse=True) if os.path.isdir(root) else []:
        if f.endswith(".zip"):
            try:
                with zipfile.ZipFile(os.path.join(root, f)) as z:
                    meta = json.loads(z.read("backup.json"))
            except (OSError, KeyError, ValueError, zipfile.BadZipFile):
                continue
            out.append({"name": f, **meta})
    seq = lambda b: (b.get("at_ns") or b.get("at", 0) * 10**9, b["name"])
    return sorted(out, key=seq, reverse=True)   # newest first, exact even within one millisecond


@writes
def backup(d: str, reason: str = "auto") -> dict:
    """Snapshot the project's state files. Skipped when nothing changed since the last snapshot."""
    if not os.path.exists(os.path.join(d, "project.json")):
        raise SystemExit("That isn't a PULSEFRAME project.")
    digest = _digest(d)
    prev = backups(d)
    if prev and prev[0].get("digest") == digest:
        return {"made": False, "latest": prev[0]["name"], "count": len(prev)}
    root = os.path.join(d, "backups")
    os.makedirs(root, exist_ok=True)
    now = time.time()
    stem = time.strftime("%Y%m%d-%H%M%S", time.localtime(now)) + f"-{int(now * 1000) % 1000:03d}"
    name, n = stem + ".zip", 1
    while os.path.exists(os.path.join(root, name)):   # two snapshots in the same millisecond never overwrite each other
        name, n = f"{stem}-{n}.zip", n + 1
    files = _state_files(d)
    tmp = os.path.join(root, name + ".part")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("backup.json", json.dumps({"at": int(now), "at_ns": max(time.time_ns(), (prev[0].get("at_ns") or 0) + 1 if prev else 0), "reason": reason, "digest": digest, "files": files}))
        for f in files:
            z.write(os.path.join(d, f), f)
    os.replace(tmp, os.path.join(root, name))
    for old in backups(d)[KEEP_BACKUPS:]:
        os.remove(os.path.join(root, old["name"]))
    return {"made": True, "latest": name, "count": min(len(prev) + 1, KEEP_BACKUPS)}


def restore(d: str, name: str) -> dict:
    with locked(d, check=False):                 # restoring is how a damaged project is put right
        return _restore(d, name)


def _restore(d: str, name: str) -> dict:
    """Go back to a snapshot. The current state is snapshotted first, so this can be undone."""
    path = os.path.join(d, "backups", os.path.basename(name))
    if not os.path.isfile(path):
        raise SystemExit("That backup no longer exists.")
    # Read and validate every entry before changing live state. Restore is a complete
    # snapshot of the managed root state, not an overlay on a possibly newer plan.
    stage = tempfile.mkdtemp(prefix="restore-", dir=os.path.join(d, "cache"))
    keep_stage = False
    try:
        incoming, rollback = os.path.join(stage, "incoming"), os.path.join(stage, "rollback")
        os.makedirs(incoming)
        os.makedirs(rollback)
        with zipfile.ZipFile(path) as z:
            meta = json.loads(z.read("backup.json"))
            files = meta.get("files")
            valid = isinstance(files, list) and bool(files) and all(
                isinstance(f, str) and f == os.path.basename(f) and f not in (".", "..")
                and "/" not in f and "\\" not in f and ":" not in f and "\0" not in f
                and f.endswith((".json", ".md")) for f in files
            )
            if not valid or len(set(files)) != len(files) or "project.json" not in files:
                raise SystemExit("That backup has an invalid state-file list. Nothing was changed.")
            for f in files:
                data = z.read(f)
                if f.endswith(".json"):
                    json.loads(data.decode("utf-8-sig"))
                with open(os.path.join(incoming, f), "wb") as out:
                    out.write(data)
        from .render import read_jobs
        try:
            read_jobs(os.path.join(d, "jobs.json"))
            record_ok = os.path.isfile(os.path.join(d, "jobs.json"))
        except SystemExit:
            record_ok = False
        if record_ok:
            files = [f for f in files if f != "jobs.json"]          # kept: going back must never forget, or resend, a paid render
        _stop_spending(incoming)
        current = [f for f in _state_files(d) if not (record_ok and f == "jobs.json")]
        for f in current:
            shutil.copy2(os.path.join(d, f), os.path.join(rollback, f))
        before = backup(d, "before restore")
        try:
            for f in files:
                os.replace(os.path.join(incoming, f), os.path.join(d, f))
            for f in set(current) - set(files):
                os.remove(os.path.join(d, f))
        except OSError:
            # A failed write/deletion must not leave half of each version active.
            try:
                for f in current:
                    os.replace(os.path.join(rollback, f), os.path.join(d, f))
                for f in set(files) - set(current):
                    if os.path.exists(os.path.join(d, f)):
                        os.remove(os.path.join(d, f))
            except OSError:
                keep_stage = True
                raise SystemExit(f"Restore could not finish or roll back. Recovery copies are kept in {stage}; the before-restore backup is {before['latest']}.") from None
            raise SystemExit("Restore could not finish. The previous state was put back; try again.") from None
    finally:
        if not keep_stage:
            shutil.rmtree(stage)
    return {"restored": name, "files": len(files), "undo": before["latest"]}


def _recovery_source(d: str) -> tuple[str, dict, list[str]] | None:
    """The newest readable backup that holds project.json, with its file list. Only plain state-file names are accepted."""
    for b in backups(d):
        files = b.get("files")
        if not (isinstance(files, list) and "project.json" in files and all(
                isinstance(f, str) and f == os.path.basename(f) and ":" not in f and "\\" not in f and f.endswith((".json", ".md")) for f in files)):
            continue
        path = os.path.join(d, "backups", b["name"])
        try:
            with zipfile.ZipFile(path) as z:
                json.loads(z.read("project.json").decode("utf-8-sig"))
        except (OSError, KeyError, ValueError, zipfile.BadZipFile, zlib.error):
            continue
        return path, b, files
    return None


def missing(d: str) -> dict:
    """Whether a folder that lost its project.json can get it back from its own backups. Changes nothing."""
    if os.path.exists(os.path.join(d, "project.json")):
        return {"available": False}
    found = _recovery_source(d)
    if not found:
        return {"available": False}
    _, meta, files = found
    return {"available": True, "at": meta.get("at", 0), "files": sum(1 for f in files if not os.path.exists(os.path.join(d, f)))}


def recover(d: str) -> dict:
    """Put back the data files a folder has lost, from its newest good backup. A file that is there is never overwritten."""
    with locked(d, check=False):
        if os.path.exists(os.path.join(d, "project.json")):
            raise SystemExit("This project is not missing its project file. Nothing was changed.")
        found = _recovery_source(d)
        if not found:
            raise SystemExit("There is no usable backup in this folder. Nothing was changed.")
        path, meta, files = found
        put: list[str] = []
        with zipfile.ZipFile(path) as z:
            # project.json goes last: until it is there the folder is not a project, so a stop part way can simply be run again
            for f in sorted(files, key=lambda f: f == "project.json"):
                target = os.path.join(d, f)
                if os.path.exists(target):
                    continue
                try:
                    data = z.read(f)
                except (KeyError, zipfile.BadZipFile, zlib.error):
                    continue
                with open(target, "xb") as out:
                    out.write(data)
                put.append(f)
        _stop_spending(d)                     # nothing that was waiting to be sent when the backup was made is sent now
    return {"recovered": len(put), "at": meta.get("at", 0)}


def main(argv: list[str]) -> int:
    try:
        if argv[0] in ("missing", "recover"):
            res = missing(argv[1]) if argv[0] == "missing" else recover(argv[1])
        elif argv[0] in ("backup", "backups", "restore"):
            res = backup(argv[1], argv[2] if len(argv) > 2 else "auto") if argv[0] == "backup" else                 {"backups": backups(argv[1])} if argv[0] == "backups" else restore(argv[1], argv[2])
        elif argv[0] == "measure":
            res = measure(argv[1])
        elif argv[0] == "pack":
            res = pack(argv[1], argv[2], "--slim" in argv[3:])
        else:
            res = unpack(argv[1], argv[2])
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
