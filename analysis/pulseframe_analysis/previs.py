"""A shot's rough animation (step 2 of docs/BLENDER_SHOT_BRIDGE_PLAN.md): look at a .shotbridge package or a plain video, attach it to a shot, keep earlier versions.

Import and rehearsal are free and local. Explicit routing helpers prepare frames, video or camera words for the normal priced render path; planning-only remains the default. Files are copied to previs/<shot>/v<n>/ and
listed in previs.json; the library and the takes are not changed.

  python -m pulseframe_analysis.previs status|inspect|attach|choose|map|rehearse <project> --data {...}
"""
from __future__ import annotations

import argparse
import contextlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import warnings
import zipfile

from . import safe, shotbridge
from .projectlock import locked, writes
from .shotbridge import Refused
from .projectlock import replace_keeping_damaged

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
PLAIN = (".mp4", ".mov", ".webm")
DEMUXER = {".mp4": "mov", ".mov": "mov", ".webm": "matroska"}      # named, so a playlist wearing a video's name is never followed
MAX_VERSIONS = 50
DECODE_TIMEOUT = 900


def _read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _store(d: str) -> dict:
    path = os.path.join(d, "previs.json")
    s = _read(path, None)
    if s is None and os.path.exists(path):
        raise SystemExit("This project's list of rough animations (previs.json) is damaged, so nothing was changed. Restore it from a backup.")
    return s if isinstance(s, dict) and isinstance(s.get("shots"), dict) else {"shots": {}}


def _save(d: str, s: dict) -> None:
    path = os.path.join(d, "previs.json")
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(s, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _shot(d: str, shot_id) -> dict:
    from .library import _plan
    safe.check_id(shot_id, "shot")
    try:
        for sc in _plan(d)[1]["scenes"]:
            for s in sc["shots"]:
                if s["id"] == shot_id:
                    return s
    except (OSError, KeyError, ValueError, TypeError):
        pass
    raise SystemExit("That shot is not in this project's shot list.")


def _plain(name: str) -> str:
    return "".join(c for c in name.lower() if c.isalnum())


def _items(d: str) -> list[dict]:
    lib = _read(os.path.join(d, "project.json"), {}).get("library") or {}
    return [{"id": i["id"], "name": str(i.get("name", "")), "kind": i["kind"]} for i in lib.get("items") or [] if isinstance(i, dict) and i.get("kind") in shotbridge.ROLES]


def probe(path: str) -> dict:
    """Decode the whole picture track. -> {"width", "height", "fps", "frames", "audio"}. Refused when it does not decode."""
    from .export import ffmpeg
    demuxer = DEMUXER[os.path.splitext(path)[1].lower()]
    try:
        run = subprocess.run([ffmpeg(), "-hide_banner", "-nostdin", "-xerror", "-protocol_whitelist", "file", "-f", demuxer, "-i", path,
                              "-map", "0:v:0", "-fps_mode", "passthrough", "-frames:v", str(shotbridge.MAX_FRAMES + 1), "-f", "null", "-"],
                             capture_output=True, text=True, errors="replace", timeout=DECODE_TIMEOUT, creationflags=NO_WINDOW)
    except subprocess.TimeoutExpired:
        raise Refused("This video was not opened: checking it took too long.")
    log = run.stderr
    size = re.search(r"Stream #0:.*?Video:.*?\b(\d{2,5})x(\d{2,5})\b", log)
    fps = re.search(r"([\d.]+) (?:fps|tbr)", log)
    counted = re.findall(r"frame=\s*(\d+)", log)
    if run.returncode or not size or not fps or not counted or int(counted[-1]) < 1:
        raise Refused("This video was not opened: it is damaged or has no picture that can be read.")
    frames = int(counted[-1])
    if frames > shotbridge.MAX_FRAMES:
        raise Refused(f"This video was not opened: it is longer than {shotbridge.MAX_FRAMES} frames. Export just the shot.")
    return {"width": int(size.group(1)), "height": int(size.group(2)), "fps": float(fps.group(1)), "frames": frames,
            "audio": bool(re.search(r"Stream #0:.*?Audio:", log))}


def _still(path: str) -> None:
    from PIL import Image
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(path, formats=("PNG", "JPEG")) as im:
                im.verify()
    except Exception:
        raise Refused("This shot package was not opened: one of its stills is not a readable picture.")


@contextlib.contextmanager
def _staged(source: str, workdir: str):
    """Copy the chosen file aside, check that copy completely, and hand over its parts. What is checked is what gets attached."""
    if not isinstance(source, str) or not os.path.isfile(source):
        raise SystemExit("Choose a .shotbridge package or a video file.")
    ext = os.path.splitext(source)[1].lower()
    if ext != ".shotbridge" and ext not in PLAIN:
        raise SystemExit(f"Choose a .shotbridge package or a video ({', '.join(PLAIN)}).")
    limit = shotbridge.MAX_ARCHIVE if ext == ".shotbridge" else shotbridge.MAX_VIDEO
    if os.path.getsize(source) > limit:
        raise Refused("This file was not opened: it is too large.")
    os.makedirs(workdir, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="previs-", dir=workdir) as tmp:
        copy = os.path.join(tmp, "source" + ext)
        shutil.copyfile(source, copy)
        if ext != ".shotbridge":
            info = probe(copy)
            yield {"manifest": None, "video": copy, "ext": ext, "stills": [], "probe": info, "warnings": ["A plain video: it has no camera data."]}
            return
        res = shotbridge.check(copy)
        m = res["manifest"]
        out = []
        with zipfile.ZipFile(copy) as z:
            for n, entry in enumerate([m["video"], *m.get("stills", [])]):
                name = "video.mp4" if n == 0 else f"still{n}{os.path.splitext(entry['file'])[1].lower()}"      # our names, never the package's
                path = os.path.join(tmp, name)
                with z.open(entry["file"]) as src, open(path, "wb") as dst:
                    shutil.copyfileobj(src, dst, 1 << 20)
                out.append(path)
        info = probe(out[0])
        count = m["frames"]["end"] - m["frames"]["start"] + 1
        rate = m["frameRate"]["num"] / m["frameRate"]["den"]
        if (info["width"], info["height"]) != (m["resolution"]["width"], m["resolution"]["height"]):
            raise Refused(f"This shot package was not opened: the video is {info['width']}x{info['height']}, not the size the package says.")
        if info["frames"] != count:
            raise Refused(f"This shot package was not opened: the video has {info['frames']} frames, the package says {count}.")
        if abs(info["fps"] - rate) > 0.02:
            raise Refused("This shot package was not opened: the video's frame rate is not the one the package says.")
        for path in out[1:]:
            _still(path)
        yield {"manifest": m, "video": out[0], "ext": ".mp4", "stills": out[1:], "probe": info, "warnings": res["warnings"]}


def _summary(part: dict, shot: dict, items: list[dict]) -> dict:
    m, info = part["manifest"], part["probe"]
    seconds = round(info["frames"] / (m["frameRate"]["num"] / m["frameRate"]["den"] if m else info["fps"]), 3)
    length = round(float(shot.get("end", 0)) - float(shot.get("start", 0)), 3)
    notes = list(part["warnings"])
    if m and m["shot"]["id"] != shot["id"]:
        notes.append(f"The package was made for shot {m['shot']['id']}, and you are attaching it to {shot['id']}.")
    if length > 0 and abs(seconds - length) > 0.1:
        notes.append(f"It runs {seconds:.2f} s; the shot is {length:.2f} s. Nothing is stretched.")
    if m and abs(m["song"]["startSeconds"] - float(shot.get("start", 0))) > 0.1:
        notes.append(f"It was planned to start {m['song']['startSeconds']:.2f} s into the song; this shot starts at {float(shot.get('start', 0)):.2f} s.")
    if info["audio"]:
        notes.append("The video has sound of its own. The song stays the clock; that sound will not be used.")
    by_id = {i["id"]: i for i in items}
    rows = []
    for a in (m or {}).get("assignments", []):
        match = by_id.get(a["assetId"])
        if not match:      # the add-on lets a person type the asset's name: "Young-Sege" is Young Sege
            called = [i for i in items if i["kind"] == a["role"] and _plain(i["name"]) and _plain(i["name"]) == _plain(a["assetId"])]
            match = called[0] if len(called) == 1 else None
        if not match:
            named = [i for i in items if i["kind"] == a["role"] and i["name"] and i["name"].lower() in a["objectName"].lower()]
            match = named[0] if len(named) == 1 else None
        rows.append({"objectName": a["objectName"], "assetId": a["assetId"], "role": a["role"], "item": match["id"] if match else None})
    return {"shot": shot["id"], "source": "package" if m else "video", "camera": bool(m and m.get("camera")), "seconds": seconds, "shotSeconds": length,
            "width": info["width"], "height": info["height"], "fps": round(info["fps"], 3), "frames": info["frames"], "stills": len(part["stills"]),
            "cues": (m or {}).get("cues", []), "assignments": rows, "warnings": notes}


def inspect(d: str, shot_id: str, source: str) -> dict:
    """What attaching would bring in. Changes nothing in the project."""
    shot, items = _shot(d, shot_id), _items(d)
    with tempfile.TemporaryDirectory(prefix="pf-previs-") as work:
        with _staged(source, work) as part:
            return {**_summary(part, shot, items), "items": items}


def _chosen_items(rows: list[dict], mapping, items: list[dict]) -> list[dict]:
    known = {i["id"] for i in items}
    mapping = mapping if isinstance(mapping, dict) else {}
    out = []
    for r in rows:
        pick = mapping.get(r["objectName"], r["item"])
        if pick is not None and pick not in known:
            raise SystemExit("One of the chosen assets is not in this project's library.")
        out.append({**r, "item": pick})
    return out


def attach(d: str, shot_id: str, source: str, mapping: dict | None = None) -> dict:
    shot, items = _shot(d, shot_id), _items(d)
    with _staged(source, os.path.join(d, "cache")) as part:
        summary = _summary(part, shot, items)
        rows = _chosen_items(summary["assignments"], mapping, items)
        with locked(d):
            s = _store(d)
            entry = s["shots"].setdefault(shot_id, {"current": None, "versions": []})
            if len(entry["versions"]) >= MAX_VERSIONS:
                raise SystemExit(f"This shot already has {MAX_VERSIONS} rough animations.")
            base = safe.file_part(shot_id, 40)
            n = max([v["v"] for v in entry["versions"]], default=0) + 1
            while os.path.exists(os.path.join(d, "previs", base, f"v{n}")):      # never write over a folder, listed or not
                n += 1
            rel = f"previs/{base}/v{n}"
            folder = os.path.join(d, *rel.split("/"))
            os.makedirs(folder)
            video = f"{rel}/video{part['ext']}"
            replace_keeping_damaged(part["video"], os.path.join(d, *video.split("/")))
            stills = []
            m = part["manifest"]
            for path, meta in zip(part["stills"], (m or {}).get("stills", [])):
                name = os.path.basename(path)
                replace_keeping_damaged(path, os.path.join(folder, name))
                stills.append({"file": f"{rel}/{name}", "frame": meta["frame"]})
            if m:
                with open(os.path.join(folder, "manifest.json"), "w", encoding="utf-8") as f:
                    json.dump(m, f, indent=1, ensure_ascii=False)
            entry["versions"].append({**{k: v for k, v in summary.items() if k not in ("shot", "assignments", "stills")}, "v": n, "added": int(time.time()),
                                      "name": os.path.basename(source)[:120], "video": video, "stills": stills, "assignments": rows,
                                      "songStart": m["song"]["startSeconds"] if m else float(shot.get("start", 0))})
            entry["current"], entry["since"] = n, int(time.time())
            _save(d, s)
    return status(d, shot_id)


@writes
def choose(d: str, shot_id: str, version: int | None) -> dict:
    """Use an earlier version, or none. No file is removed."""
    _shot(d, shot_id)
    s = _store(d)
    entry = s["shots"].get(shot_id)
    if not entry or (version is not None and version not in [v["v"] for v in entry["versions"]]):
        raise SystemExit("There is no such rough animation for this shot.")
    if entry["current"] != version:
        entry["current"], entry["since"] = version, int(time.time())
        _save(d, s)
    return status(d, shot_id)


ROUTES = ("planning", "frames", "video", "words")


@writes
def set_route(d: str, shot_id: str, route: str) -> dict:
    """What a render of this shot is sent of its rough animation. "planning" (the default): nothing."""
    _shot(d, shot_id)
    if route not in ROUTES:
        raise SystemExit("Choose planning only, chosen frames, the video or the camera move in words.")
    s = _store(d)
    entry = s["shots"].get(shot_id)
    if not entry:
        raise SystemExit("Attach a rough animation to this shot first.")
    entry["route"] = route
    _save(d, s)
    return status(d, shot_id)


def chosen_route(d: str, shot_id: str) -> dict | None:
    """What a new render of this shot should carry: {"route", "version"}, or None when nothing is to be sent."""
    entry = _store(d)["shots"].get(shot_id) or {}
    if entry.get("route") not in ("frames", "video", "words") or entry.get("current") is None:
        return None
    return {"route": entry["route"], "version": entry["current"]}


# the member of each family that does take a video, to name when the chosen one cannot (checked against each provider's schema, 2026-12-07)
VIDEO_SIBLINGS = {"kie": {"kling": "kling/v4-flash-reference-to-video", "seedance": "bytedance/seedance-2", "wan": "wan/3-0-video", "happy": "happywan/video"},
                  "fal": {"kling": "kling/v4/reference-to-video", "seedance": "bytedance/seedance-2.0/reference-to-video",
                          "wan": "alibaba/wan-3.0/reference-to-video", "minimax": "minimax/h3/reference-to-video"}}


def _sibling(man: dict) -> str:
    mid = str(man.get("model", "")).lower()
    return next((v for k, v in VIDEO_SIBLINGS.get(man.get("provider"), {}).items() if k in mid and v != mid), "")


def camera_words(d: str, video) -> str:
    """The camera move of one version in words, from the package kept beside its video. "" for a plain video or unreadable camera data."""
    from . import cameramove
    path = safe.inside(d, video)
    return cameramove.describe(_read(os.path.join(os.path.dirname(path), "manifest.json"), None)) if path else ""


def with_words(d: str, shot: dict, use: dict | None) -> dict:
    """The shot as it is to be prompted: on the words route it carries the rough camera move, which then replaces the plan's own."""
    if not use or use.get("route") != "words":
        return shot
    row = next((v for v in (_store(d)["shots"].get(shot["id"]) or {}).get("versions", []) if v["v"] == use.get("version")), None)
    words = camera_words(d, row.get("video")) if row else ""
    return {**shot, "camera_words": words} if words else shot


def route_refs(d: str, shot_id: str, use: dict, man: dict) -> list[dict]:
    """The references the chosen route adds to a request. Raises SystemExit when this model or this version cannot do it: nothing is ever swapped for something weaker."""
    from . import render
    row = next((v for v in (_store(d)["shots"].get(shot_id) or {}).get("versions", []) if v["v"] == use.get("version")), None)
    name, roles = man.get("title") or man.get("model"), man.get("roles") or {}
    stop = f"{{}} Choose another model, or set the rough animation of shot {shot_id} to Planning only (nothing has been charged)."
    if not row:
        raise SystemExit(f"The rough animation shot {shot_id} was to send is gone.")
    if use.get("route") == "words":                   # no file goes: any model can be told
        if not camera_words(d, row.get("video")):
            raise SystemExit(stop.format("This rough animation has no camera data to describe (a plain video has none)."))
        return []
    if use.get("route") == "video":
        if "ref_videos" not in roles:
            other = _sibling(man)
            hint = f" The model {other} does take one." if other else " For a package with camera data you can choose Describe its camera move instead."
            raise SystemExit(stop.format(f"{name} takes no reference video, so the rough animation cannot be sent.{hint}"))
        path = safe.inside(d, row.get("video"))
        if not path or not os.path.isfile(path):
            raise SystemExit(f"The rough video of shot {shot_id} is missing from the project.")
        return [{"label": "rough animation of this shot: follow its camera move, positions and timing only, never its plain grey look", "path": path,
                 "media": "video", "kind": "rough", "sheet": False, "role": ""}]
    if "ref_images" not in roles or render.frames_only(man):
        raise SystemExit(stop.format(f"{name} takes no reference pictures (a picture there would become the first frame), so the chosen frames cannot be sent."))
    paths = [p for p in (safe.inside(d, s.get("file")) for s in row.get("stills") or []) if p and os.path.isfile(p)]
    if not paths:
        raise SystemExit(stop.format("This rough animation has no chosen frames (a plain video has none)."))
    return [{"label": "composition guide from the rough animation: copy its framing and positions only, never its plain grey look", "path": p,
             "media": "image", "kind": "rough", "sheet": False, "role": ""} for p in paths[:2]]


def sent_seconds(d: str, shot_id: str, use: dict | None) -> float:
    """How long the video is that this choice sends; 0 when it sends no video."""
    if not use or use.get("route") != "video":
        return 0.0
    row = next((v for v in (_store(d)["shots"].get(shot_id) or {}).get("versions", []) if v["v"] == use.get("version")), None)
    try:
        return max(0.0, float(row["seconds"]))
    except (KeyError, TypeError, ValueError):
        return 0.0


def add_to(d: str, shot_id: str, use: dict | None, man: dict, files: list[dict]) -> list[dict]:
    """The shot's reference files with the rough animation's first in line, so a model's limit drops something else and says so."""
    return route_refs(d, shot_id, use, man) + files if use else files


def compare(d: str, shot_id: str) -> dict:
    """The version in use beside the finished takes, for the eye. Nothing looks at them for you, and the answer says so."""
    st = status(d, shot_id)
    v = next((x for x in st["versions"] if x["v"] == st["current"]), None)
    if not v or v["missing"]:
        raise SystemExit("Attach a rough animation to this shot first.")
    takes = []
    for j in _read(os.path.join(d, "jobs.json"), {}).get("jobs") or []:
        if j.get("shot_id") != shot_id or j.get("state") != "ready" or j.get("kind", "video") != "video":
            continue
        out = safe.inside(d, j.get("output"))
        if out and os.path.isfile(out):
            takes.append({"id": j.get("id"), "model": str(j.get("model", ""))[:120], "video": j["output"], "sent": j.get("previs")})
    return {"shot": shot_id, "version": v["v"], "rough": v["video"], "seconds": v["seconds"], "takes": takes[::-1][:30], "review": "not run"}


@writes
def remap(d: str, shot_id: str, version: int, mapping: dict) -> dict:
    s = _store(d)
    row = next((v for v in (s["shots"].get(shot_id) or {}).get("versions", []) if v["v"] == version), None)
    if not row:
        raise SystemExit("There is no such rough animation for this shot.")
    row["assignments"] = _chosen_items(row["assignments"], mapping, _items(d))
    _save(d, s)
    return status(d, shot_id)


def status(d: str, shot_id: str) -> dict:
    safe.check_id(shot_id, "shot")
    entry = _store(d)["shots"].get(shot_id) or {"current": None, "versions": []}
    older = 0
    if entry["current"] is not None:
        jobs = _read(os.path.join(d, "jobs.json"), {}).get("jobs") or []
        older = sum(1 for j in jobs if j.get("shot_id") == shot_id and j.get("state") == "ready" and j.get("kind", "video") != "image"
                    and (j.get("created") or 0) < entry.get("since", 0))
    versions = []
    for v in entry["versions"]:                       # a project from elsewhere may name any path: only files inside it are handed to the screen
        video = safe.inside(d, v.get("video"))
        versions.append({**v, "video": v["video"] if video else "", "missing": not video or not os.path.isfile(video),
                         "stills": [s for s in v.get("stills") or [] if isinstance(s, dict) and (path := safe.inside(d, s.get("file"))) and os.path.isfile(path)],
                         "cameraWords": camera_words(d, v.get("video")) if v["v"] == entry["current"] else ""})
    return {"shot": shot_id, "current": entry["current"], "versions": versions, "olderTakes": older, "items": _items(d),
            "route": entry.get("route") if entry.get("route") in ROUTES else "planning"}


def rehearse(d: str, shot_id: str) -> dict:
    """The version in use laid on the song's clock: where it starts, the words sung under it, its cues and chosen frames, and what does not line up.
    The song is never stretched or moved; only the rough picture is placed on it. Read-only."""
    from . import rehearsal
    shot = _shot(d, shot_id)
    st = status(d, shot_id)
    v = next((x for x in st["versions"] if x["v"] == st["current"]), None)
    if not v or v["missing"]:
        raise SystemExit("Attach a rough animation to this shot first.")
    try:
        start, end = float(shot["start"]), float(shot["end"])
        seconds, fps, planned = float(v["seconds"]), float(v["frames"]) / float(v["seconds"]), float(v.get("songStart", shot["start"]))
        if not all(map(math.isfinite, (start, end, seconds, fps, planned))) or end <= start or seconds <= 0 or planned < 0:
            raise ValueError
    except (KeyError, TypeError, ValueError, ZeroDivisionError):
        raise SystemExit("This shot or its rough animation has no usable timing.")
    video = safe.inside(d, v["video"])
    manifest = _read(os.path.join(os.path.dirname(video), "manifest.json"), {}) or {}
    first = (manifest.get("frames") or {}).get("start", 0)
    at = lambda frame: round(max(0.0, (frame - first) / fps), 3)              # seconds into the rough video
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    low, high = min(start, planned), max(end, planned + seconds)
    lines = []
    for l in sm.get("lyrics") or []:
        try:
            a, b, text = float(l["start"]), float(l.get("end") or l["start"]), " ".join(str(l["text"]).split())[:160]
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
        if text and a < high and b > low:
            lines.append({"start": round(a, 2), "end": round(b, 2), "text": text})
    notes = []
    gap = (end - start) - seconds
    if gap > 0.1:
        notes.append(f"The last {gap:.2f} s of the shot have no rough picture.")
    elif gap < -0.1:
        notes.append(f"The rough video runs {-gap:.2f} s past the end of the shot.")
    if abs(planned - start) > 0.1:
        notes.append(f"It was planned to start at {planned:.2f} s in the song; the shot starts at {start:.2f} s.")
    return {"shot": shot_id, "version": v["v"], "video": v["video"], "seconds": seconds, "start": round(start, 3), "end": round(end, 3), "planned": round(planned, 3),
            "song": rehearsal._song(d), "lyrics": lines[:200], "notes": notes,
            "cues": [{"t": at(c["frame"]), "text": c["text"]} for c in v.get("cues") or []],
            "stills": [{"t": at(s["frame"]), "file": s["file"]} for s in v["stills"]]}


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(prog="pulseframe-previs")
    p.add_argument("action", choices=["status", "inspect", "attach", "choose", "map", "rehearse", "route", "compare"])
    p.add_argument("project")
    p.add_argument("--data", default="{}")
    a = p.parse_args(argv)
    x = json.loads(a.data)
    d, shot = a.project, x.get("shot")
    run = {"status": lambda: status(d, shot), "inspect": lambda: inspect(d, shot, x.get("path")),
           "attach": lambda: attach(d, shot, x.get("path"), x.get("mapping")), "choose": lambda: choose(d, shot, x.get("version")),
           "map": lambda: remap(d, shot, x.get("version"), x.get("mapping")), "rehearse": lambda: rehearse(d, shot),
           "route": lambda: set_route(d, shot, x.get("route")), "compare": lambda: compare(d, shot)}[a.action]
    try:
        print(json.dumps({"event": "result", "data": run()}), flush=True)
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
