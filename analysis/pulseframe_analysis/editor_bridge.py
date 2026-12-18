"""Editor bridge: OpenTimelineIO, a portable package, and a check that reads every file back.

editor_export.py already writes Final Cut Pro XML ("xmeml") for Premiere Pro and DaVinci Resolve, an EDL, captions and an After Effects script. This adds three things:

  otio       the film as OpenTimelineIO (an open, documented format, imported by DaVinci Resolve and many others): one file for the finished film and one for the shots
  portable   a folder that can be moved to another computer: the media copied in, the OTIO files with paths relative to it, the EDL, captions, markers, and a manifest with the size and
             SHA-256 of every file so a damaged or missing copy is found, not guessed
  validate   reads an .otio, an .xml or a package back and reports what an editor would trip on: missing media, a clip longer than its source, overlapping clips, a marker outside the timeline

No proprietary format is invented: OTIO is written to its published schema, and the XML is the one editor_export already writes. What an editor does with a file is only known by importing it in that
editor; docs/EDITOR_BRIDGE.md records what was tried for real and what was not.

Nothing here renders, spends or touches an editor. Media is copied only by `portable`, after `estimate` has said how much, and never over an existing folder.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import urllib.parse
import xml.etree.ElementTree as ET

from . import editor_export as X
from .projectlock import replace_keeping_damaged

EXACT = ((23.976, 24000 / 1001), (29.97, 30000 / 1001), (47.952, 48000 / 1001), (59.94, 60000 / 1001))


def rate(fps: float) -> float:
    """The exact rational frame rate editors use (23.976 is 24000/1001), else the rate as given."""
    for near, exact in EXACT:
        if abs(fps - near) < 0.01:
            return exact
    return float(round(fps, 3))


def _safe_title(d: str) -> str:
    try:
        title = json.load(open(os.path.join(d, "project.json"), encoding="utf-8")).get("title", "PULSEFRAME")
    except (OSError, ValueError):
        title = "PULSEFRAME"
    return "".join(c for c in str(title) if c.isalnum() or c in " -_").strip() or "PULSEFRAME"


def _film(d: str, film: str | None) -> tuple[str, dict]:
    film = film or X.latest_film(d)
    if not film or not os.path.isfile(film):
        raise SystemExit("Export the film first (Export, on the left), then send it to your editor.")
    if not X._ours(d, film):
        raise SystemExit("Choose a film from this project's exports.")
    fi = X.probe(film)
    if not fi["video"] or fi["duration"] <= 0:
        raise SystemExit("PULSEFRAME can't read that film. Export it again.")
    return film, fi


def model(d: str, film: str | None = None, stems: bool = False, audio_dir: str | None = None) -> dict:
    """The timeline as plain data, from the same sources the XML uses. {title, film, fps, w, h, duration, shots[], cutaways[], audio[], markers[], missing[]}
    A clip is {id, name, path, start, length, src_in, media_s}; start and length are seconds on the timeline, src_in seconds into the media."""
    film, fi = _film(d, film)
    takes, missing = X._takes(d)
    cuts, no_picture = X._cutaways(d, fi["duration"], fi["fps"])
    missing += no_picture
    shots = []
    for t in takes:
        ti = X.probe(t["path"])
        if not ti["video"] or ti["duration"] <= 0 or t["start"] >= fi["duration"]:
            missing.append(t["id"])
            continue
        length = max(0.04, min(t["end"] - t["start"], ti["duration"] - t["src_in"], fi["duration"] - t["start"]))
        shots.append({"id": t["id"], "name": f"{t['id']} - {os.path.basename(t['path'])}", "path": t["path"], "start": t["start"], "length": length, "src_in": t["src_in"], "media_s": ti["duration"]})
    cutaways = [{"id": c["id"], "name": f"{c['id']} - {os.path.basename(c['path'])}", "path": c["path"], "start": c["start"], "length": c["length"], "src_in": c["src_in"], "track": c["track"],
                 "media_s": c["info"]["duration"]} for c in cuts]
    audio = []
    if stems and audio_dir:
        from . import stems as stems_mod
        for s in stems_mod.make(d, audio_dir, fi["duration"], film):
            if s["kind"] == "mix":
                continue                                       # the finished mix is for the finished-film timeline; separate tracks replace it here
            si = X.probe(s["path"])
            audio.append({"id": s["name"], "name": s["name"], "path": s["path"], "start": 0.0, "length": min(fi["duration"], si["duration"]), "src_in": 0.0, "media_s": si["duration"]})
    elif fi["audio"]:
        audio.append({"id": "film", "name": os.path.basename(film) + " (sound)", "path": film, "start": 0.0, "length": fi["duration"], "src_in": 0.0, "media_s": fi["duration"]})
    markers = [{"t": round(s, 3), "name": n, "kind": k} for s, n, k in sorted(X._marker_items(d))]
    return {"title": _safe_title(d), "film": {"path": film, "name": os.path.basename(film), **fi}, "fps": fi["fps"], "w": fi["w"], "h": fi["h"], "duration": fi["duration"],
            "shots": shots, "cutaways": cutaways, "audio": audio, "markers": markers, "missing": sorted(set(missing))}


# ---------------------------------------------------------------- OpenTimelineIO (published schema: Timeline.1, Stack.1, Track.1, Clip.2, Gap.1, ExternalReference.1, Marker.2)
def _rt(value: float, r: float) -> dict:
    return {"OTIO_SCHEMA": "RationalTime.1", "rate": r, "value": float(value)}


def _range(start_f: int, dur_f: int, r: float) -> dict:
    return {"OTIO_SCHEMA": "TimeRange.1", "duration": _rt(dur_f, r), "start_time": _rt(start_f, r)}


def _clip(c: dict, r: float, url: str) -> dict:
    avail = max(1, round(c["media_s"] * r))
    return {"OTIO_SCHEMA": "Clip.2", "metadata": {"pulseframe": {"id": c["id"]}}, "name": c["name"], "source_range": _range(round(c["src_in"] * r), max(1, round(c["length"] * r)), r),
            "effects": [], "markers": [], "enabled": True,
            "media_references": {"DEFAULT_MEDIA": {"OTIO_SCHEMA": "ExternalReference.1", "metadata": {}, "name": os.path.basename(c["path"]), "available_range": _range(0, avail, r),
                                                   "available_image_bounds": None, "target_url": url}},
            "active_media_reference_key": "DEFAULT_MEDIA"}


def _track(name: str, kind: str, clips: list[dict], r: float, url_of) -> tuple[dict, list[str]]:
    """One track: the clips in time order with gaps between them. A clip that would start before the previous one ends is moved to the end of it (and reported), so a track never overlaps."""
    notes, children, cursor = [], [], 0
    for c in sorted(clips, key=lambda c: (c["start"], c["name"])):
        start = round(c["start"] * r)
        if start < cursor:
            notes.append(f"{c['id']} started {cursor - start} frames before the previous clip ended, so it was moved")
            start = cursor
        if start > cursor:
            children.append({"OTIO_SCHEMA": "Gap.1", "metadata": {}, "name": "", "source_range": _range(0, start - cursor, r), "effects": [], "markers": [], "enabled": True})
        clip = _clip(c, r, url_of(c))
        children.append(clip)
        cursor = start + int(clip["source_range"]["duration"]["value"])
    return {"OTIO_SCHEMA": "Track.1", "metadata": {}, "name": name, "source_range": None, "effects": [], "markers": [], "enabled": True, "children": children, "kind": kind}, notes


def to_otio(m: dict, which: str, url_of=None) -> tuple[dict, list[str]]:
    """An OTIO timeline dict: which is 'film' (the finished film, picture and sound) or 'shots' (every take in place, over the sound). url_of(clip) gives the media's target_url."""
    r = rate(m["fps"])
    url_of = url_of or (lambda c: os.path.abspath(c["path"]).replace("\\", "/"))      # a plain path: DaVinci Resolve imports this form and silently refuses a file:// URL on Windows
    film = {"id": "film", "name": m["film"]["name"], "path": m["film"]["path"], "start": 0.0, "length": m["duration"], "src_in": 0.0, "media_s": m["film"]["duration"]}
    notes: list[str] = []
    tracks = []
    if which == "film":
        t, n = _track("Picture", "Video", [film], r, url_of)
        tracks.append(t)
        notes += n
        if m["film"]["audio"]:
            t, n = _track("Sound", "Audio", [{**film, "name": film["name"] + " (sound)"}], r, url_of)
            tracks.append(t)
            notes += n
    else:
        t, n = _track("Shots", "Video", m["shots"], r, url_of)
        tracks.append(t)
        notes += n
        layers: dict = {}
        for c in m["cutaways"]:
            layers.setdefault(c["track"], []).append(c)
        for i, key in enumerate(sorted(layers, key=str), 1):
            t, n = _track(f"B-roll {i}", "Video", layers[key], r, url_of)
            tracks.append(t)
            notes += n
        for a in m["audio"]:
            t, n = _track(a["name"], "Audio", [a], r, url_of)
            tracks.append(t)
            notes += n
    markers = [{"OTIO_SCHEMA": "Marker.2", "metadata": {}, "name": k["name"], "color": "GREEN" if k["kind"] == "Song section" else "BLUE",
                "marked_range": _range(round(k["t"] * r), 1, r), "comment": k["kind"]} for k in m["markers"] if k["t"] < m["duration"]]
    stack = {"OTIO_SCHEMA": "Stack.1", "metadata": {}, "name": "tracks", "source_range": None, "effects": [], "markers": markers, "enabled": True, "children": tracks}
    title = f"{m['title']}: finished film" if which == "film" else f"{m['title']}: shots (to re-edit)"
    return {"OTIO_SCHEMA": "Timeline.1", "metadata": {"pulseframe": {"fps": m["fps"], "size": [m["w"], m["h"]], "missing_shots": m["missing"]}}, "name": title,
            "global_start_time": _rt(0, r), "tracks": stack}, notes


def _write_json(path: str, doc: dict) -> None:
    tmp = path + ".part"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def write_otio(d: str, film: str | None = None, stems: bool = False) -> dict:
    """Two .otio files beside the XML ones (media referenced where it is), each read back and checked."""
    out_dir = os.path.join(d, "exports", f"{_safe_title(d)} - editor")
    os.makedirs(out_dir, exist_ok=True)
    m = model(d, film, stems, os.path.join(out_dir, "audio"))
    files, notes = [], []
    for which, suffix in (("film", "finished film"), ("shots", "shots")):
        if which == "shots" and not (m["shots"] or m["cutaways"]):
            continue
        doc, n = to_otio(m, which)
        p = os.path.join(out_dir, f"{m['title']} - {suffix}.otio")
        _write_json(p, doc)
        files.append(p)
        notes += n
    return {"files": files, "folder": out_dir, "shot_clips": len(m["shots"]), "cutaway_clips": len(m["cutaways"]), "missing": m["missing"], "notes": notes,
            "check": [validate(p) for p in files]}


# ---------------------------------------------------------------- portable package
def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _unique(name: str, used: set[str]) -> str:
    base, ext = os.path.splitext("".join(c if c.isalnum() or c in " ._-()" else "_" for c in name).strip() or "file")
    out, n = base + ext, 1
    while out.lower() in used:
        n += 1
        out = f"{base}_{n}{ext}"
    used.add(out.lower())
    return out


def media_of(m: dict) -> list[str]:
    """Every distinct media file the timelines use, film first."""
    seen, out = set(), []
    for p in [m["film"]["path"]] + [c["path"] for c in m["shots"] + m["cutaways"] + m["audio"]]:
        k = os.path.normcase(os.path.abspath(p))
        if k not in seen:
            seen.add(k)
            out.append(p)
    return out


def estimate(d: str, film: str | None = None, stems: bool = False) -> dict:
    """How much a portable package would copy, and whether there is room. Free; copies nothing (stems, if asked for, are mixed into the editor folder first)."""
    out_dir = os.path.join(d, "exports", f"{_safe_title(d)} - editor")
    return _room(d, model(d, film, stems, os.path.join(out_dir, "audio")))


def _room(d: str, m: dict) -> dict:
    files = media_of(m)
    size = sum(os.path.getsize(p) for p in files if os.path.isfile(p))
    free = shutil.disk_usage(d).free
    return {"files": len(files), "bytes": size, "free_bytes": free, "room": size * 1.02 + (50 << 20) < free, "missing": m["missing"]}


def portable(d: str, film: str | None = None, stems: bool = False, dest: str | None = None) -> dict:
    """<exports>/<title> - editor package/: media/, the OTIO files (relative paths), the EDL, captions.srt, markers.csv, manifest.json and README.txt. Never writes into a folder that exists."""
    title = _safe_title(d)
    base = dest or os.path.join(d, "exports", f"{title} - editor package")
    if os.path.exists(base):
        raise SystemExit(f"{os.path.basename(base)} already exists. Move or rename it first; nothing is overwritten.")
    m = model(d, film, stems, os.path.join(d, "exports", f"{title} - editor", "audio"))
    est = _room(os.path.dirname(base) if os.path.isdir(os.path.dirname(base)) else d, m)
    if not est["room"]:
        raise SystemExit(f"The package needs about {est['bytes'] // (1 << 20)} MB and the drive does not have room for it.")
    tmp = base + ".making"
    if os.path.exists(tmp):
        shutil.rmtree(tmp)
    os.makedirs(os.path.join(tmp, "media"))
    used: set[str] = set()
    placed: dict[str, str] = {}
    entries = []
    for p in media_of(m):
        if not os.path.isfile(p):
            continue
        name = _unique(os.path.basename(p), used)
        shutil.copy2(p, os.path.join(tmp, "media", name))
        placed[os.path.normcase(os.path.abspath(p))] = f"media/{name}"
        entries.append({"file": f"media/{name}", "bytes": os.path.getsize(os.path.join(tmp, "media", name)), "sha256": _sha256(os.path.join(tmp, "media", name))})
    url_of = lambda c: placed[os.path.normcase(os.path.abspath(c["path"]))]            # relative, with forward slashes: resolved against the .otio file's own folder  # noqa: E731
    otios, notes = [], []
    for which, suffix in (("film", "finished film"), ("shots", "shots")):
        if which == "shots" and not (m["shots"] or m["cutaways"]):
            continue
        doc, n = to_otio(m, which, url_of)
        fn = f"{title} - {suffix}.otio"
        _write_json(os.path.join(tmp, fn), doc)
        otios.append(fn)
        notes += n
    edl_takes = [{"name": s["name"], "start": s["start"], "length": s["length"]} for s in m["shots"]]
    n_edl = X.write_edl(os.path.join(tmp, f"{title} - shots.edl"), title, m["fps"], edl_takes) if edl_takes else 0
    n_cap = X.write_captions(d, os.path.join(tmp, f"{title} - captions.srt"))
    import csv
    with open(os.path.join(tmp, "markers.csv"), "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["time_s", "name", "kind"])
        w.writerows([[k["t"], _csv_safe(k["name"]), _csv_safe(k["kind"])] for k in m["markers"]])
    manifest = {"made_by": "PULSEFRAME editor bridge", "fps": m["fps"], "size": [m["w"], m["h"]], "duration_s": round(m["duration"], 3), "timelines": otios, "missing_shots": m["missing"], "media": entries}
    _write_json(os.path.join(tmp, "manifest.json"), manifest)
    with open(os.path.join(tmp, "README.txt"), "w", encoding="utf-8") as f:
        f.write(README.format(otio=otios[0], n=len(entries)))
    os.replace(tmp, base)
    return {"folder": base, "files": len(entries), "bytes": sum(e["bytes"] for e in entries), "timelines": otios, "edl": bool(n_edl), "captions": bool(n_cap), "missing": m["missing"], "notes": notes,
            "check": validate(base)}


README = """PULSEFRAME editor package

This folder can be moved or copied to another computer as it is. Keep media/ beside the .otio files.

  *.otio            OpenTimelineIO: File > Import > Timeline in DaVinci Resolve (leave "Automatically import source clips into media pool" on).
  *.edl, *.srt      the shots' cuts, and the captions
  markers.csv       the song's sections and the spoken lines, with their times
  manifest.json     every media file with its size and SHA-256, to check a copy

{n} media files. The first timeline, "{otio}", is the finished film. If an editor shows media offline, point it at the media folder.
"""


# ---------------------------------------------------------------- reading it all back
def _num(x) -> float:
    return float(x["value"]) if isinstance(x, dict) else float(x)


def _resolve(url: str, base: str) -> str:
    if os.path.isabs(url):
        return os.path.normpath(url)
    if url.startswith("file:"):
        p = urllib.parse.unquote(urllib.parse.urlparse(url).path)
        return p[1:] if os.name == "nt" and len(p) > 2 and p[0] == "/" and p[2] == ":" else p
    return os.path.normpath(os.path.join(base, urllib.parse.unquote(url)))


def _csv_safe(v):
    """A spreadsheet treats a cell that starts with = + - @ (or a tab or return) as a formula: a section label or spoken line must not become one."""
    s = str(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


MAX_OTIO = 64 << 20                                         # bytes read from an .otio when checking it: this app's own are a few hundred KB


def validate_otio(path: str) -> dict:
    """Read an .otio back and list what an editor would trip on."""
    problems, clips, media = [], 0, set()
    try:
        with open(path, "rb") as fh:
            raw = fh.read(MAX_OTIO + 1)
        if len(raw) > MAX_OTIO:
            return {"file": os.path.basename(path), "ok": False, "clips": 0, "problems": ["too large to be a timeline this app wrote"]}
        doc = json.loads(raw.decode("utf-8"))
    except (OSError, ValueError) as e:
        return {"file": os.path.basename(path), "ok": False, "clips": 0, "problems": [f"cannot be read: {e}"]}
    if doc.get("OTIO_SCHEMA", "").split(".")[0] != "Timeline":
        problems.append("not an OTIO timeline")
        return {"file": os.path.basename(path), "ok": False, "clips": 0, "problems": problems}
    base = os.path.dirname(os.path.abspath(path))
    stack = doc.get("tracks") or {}
    end = 0.0
    r0 = float((doc.get("global_start_time") or {}).get("rate", 0))
    for tr in stack.get("children", []):
        cursor = 0.0
        for it in tr.get("children", []):
            sr = it.get("source_range") or {}
            dur, rate_ = _num(sr["duration"]), float(sr["duration"]["rate"])
            if it["OTIO_SCHEMA"].startswith("Clip"):
                clips += 1
                ref = (it.get("media_references") or {}).get(it.get("active_media_reference_key")) or {}
                url = ref.get("target_url")
                if not url:
                    problems.append(f"{it['name']}: no media")
                else:
                    f = _resolve(url, base)
                    media.add(f)
                    if not os.path.isfile(f):
                        problems.append(f"{it['name']}: media not found ({os.path.basename(f)})")
                av = ref.get("available_range")
                if av and _num(sr["start_time"]) + dur > _num(av["duration"]) + 1:
                    problems.append(f"{it['name']}: runs past the end of its media")
                if r0 and abs(rate_ - r0) > 1e-6:
                    problems.append(f"{it['name']}: frame rate {rate_} differs from the timeline's {r0}")
            cursor += dur / rate_
        end = max(end, cursor)
    for mk in stack.get("markers", []):
        mr = mk["marked_range"]
        if _num(mr["start_time"]) / float(mr["start_time"]["rate"]) > end + 1e-6:
            problems.append(f"marker {mk['name']!r} is after the end of the timeline")
    if not clips:
        problems.append("no clips")
    return {"file": os.path.basename(path), "ok": not problems, "clips": clips, "media": len(media), "seconds": round(end, 3), "problems": problems}


def validate_xmeml(path: str) -> dict:
    """Read a Final Cut Pro XML back: media present, in/out inside each file, no overlap on a track."""
    problems, clips = [], 0
    try:
        with open(path, "rb") as f:
            raw = f.read(64 << 20)
        if raw[:3] == b"\xef\xbb\xbf":
            raw = raw[3:]
        if not raw.lstrip()[:1] == b"<" or raw[:2] in (b"\xff\xfe", b"\xfe\xff") or b"\x00" in raw[:64]:
            return {"file": os.path.basename(path), "ok": False, "clips": 0, "problems": ["not plain UTF-8 XML, which is all this app writes"]}
        if b"<!ENTITY" in raw.upper():                              # the XML this app writes has a bare DOCTYPE and no entities: anything else is refused, not expanded
            return {"file": os.path.basename(path), "ok": False, "clips": 0, "problems": ["contains entity declarations, which this app never writes"]}
        root = ET.fromstring(raw)  # nosec B314 - read-only, size-capped, entity declarations refused above, and only files inside this project's exports folder reach it
    except (OSError, ET.ParseError) as e:
        return {"file": os.path.basename(path), "ok": False, "clips": 0, "problems": [f"cannot be read: {e}"]}
    files = {}
    for fe in root.iter("file"):
        fid = fe.get("id")
        if fid and fe.find("pathurl") is not None:
            files[fid] = (fe.findtext("pathurl") or "", float(fe.findtext("duration") or 0))
    for seq in root.iter("sequence"):
        for track in list(seq.iter("track")):
            prev_end = 0
            for ci in track.findall("clipitem"):
                clips += 1
                name = ci.findtext("name") or "clip"
                try:
                    s, e, i, o = (int(float(ci.findtext(k) or 0)) for k in ("start", "end", "in", "out"))
                except ValueError:
                    problems.append(f"{name}: unreadable times")
                    continue
                if e - s != o - i:
                    problems.append(f"{name}: timeline length {e - s} differs from source length {o - i}")
                if s < prev_end:
                    problems.append(f"{name}: overlaps the previous clip on its track")
                prev_end = max(prev_end, e)
                fe = ci.find("file")
                fid = fe.get("id") if fe is not None else None
                url, dur = files.get(fid, ("", 0))
                if not url:
                    problems.append(f"{name}: no media")
                    continue
                p = urllib.parse.unquote(urllib.parse.urlparse(url).path)
                if os.name == "nt" and len(p) > 2 and p[0] == "/" and p[2] == ":":
                    p = p[1:]
                if not os.path.isfile(p):
                    problems.append(f"{name}: media not found ({os.path.basename(p)})")
                if dur and o > dur + 1:
                    problems.append(f"{name}: runs past the end of its media")
    if not clips:
        problems.append("no clips")
    return {"file": os.path.basename(path), "ok": not problems, "clips": clips, "problems": problems}


def validate(path: str) -> dict:
    """An .otio, an .xml, or a portable package folder (its manifest's hashes included)."""
    if os.path.isdir(path):
        problems, results = [], []
        try:
            man = json.load(open(os.path.join(path, "manifest.json"), encoding="utf-8"))
        except (OSError, ValueError):
            return {"file": os.path.basename(path), "ok": False, "problems": ["manifest.json is missing or damaged"]}
        for e in man.get("media", []):
            f = os.path.join(path, str(e.get("file", "")))
            if not X._inside(path, f):
                problems.append(f"{e.get('file')} points outside the package")
            elif not os.path.isfile(f):
                problems.append(f"{e['file']} is missing")
            elif os.path.getsize(f) != e["bytes"] or _sha256(f) != e["sha256"]:
                problems.append(f"{e['file']} does not match the manifest (damaged or changed)")
        for t in man.get("timelines", []):
            if not X._inside(path, os.path.join(path, str(t))):
                problems.append(f"{t} points outside the package")
                continue
            r = validate_otio(os.path.join(path, t))
            results.append(r)
            problems += [f"{t}: {p}" for p in r["problems"]]
        return {"file": os.path.basename(path), "ok": not problems, "clips": sum(r["clips"] for r in results), "media": len(man.get("media", [])), "problems": problems}
    return validate_xmeml(path) if path.lower().endswith(".xml") else validate_otio(path)


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-editor-bridge")
    ap.add_argument("action", choices=["otio", "estimate", "portable", "validate"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        film, stems = x.get("film"), bool(x.get("stems"))
        if a.action == "validate":
            p = os.path.abspath(str(x.get("path") or ""))
            if not X._inside(os.path.join(a.project, "exports"), p):
                raise SystemExit("Choose a file from this project's exports.")
            res = validate(p)
        else:
            res = {"otio": lambda: write_otio(a.project, film, stems), "estimate": lambda: estimate(a.project, film, stems), "portable": lambda: portable(a.project, film, stems)}[a.action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
