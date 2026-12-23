"""Send the film to Adobe Premiere Pro or DaVinci Resolve: one import file that fills the bin and builds the timelines.

Neither editor can be driven from outside reliably (Resolve's scripting only works in the paid Studio edition while it is running, and
Premiere has no stable external hook), but both import Final Cut Pro XML ("xmeml") natively. This writes one such file:

  <project>/exports/<title> - editor/<title> - Premiere Pro.xml      (or "... - DaVinci Resolve.xml")

with a bin of two timelines:

  <title>: finished film            the exported film as one clip, picture and sound, ready to trim, grade or add to
  <title>: shots (to re-edit)       every shot's chosen take laid out at its place in the song, over the film's own soundtrack
                                    (without the captions and text, which are drawn into the film), so any shot can be re-cut. The B-roll cutaways lie on their own video
                                    tracks above the shots, where the film shows them (their fades, size and place on screen, and a picture's gentle movement, are not carried over)

With `stems` the second timeline has the sound as separate audio tracks (music, vocals, dialogue, one per speaker, and the exported film's own mix switched off) instead of one
mixed track, and both timelines carry markers for the song's sections and the spoken lines. Beside the XML go the captions (.srt: the lyrics and the spoken lines) and an .edl of
the shots' cuts. "After Effects" does not read this XML: it gets a folder with an import script (see package_ae).

The media is referenced where it is (nothing is copied or moved), so the files must stay where they are, or be relinked. Names and
paths go into the file only as XML text and attribute values (escaped by the XML library), and the film must be a video inside this
project's own exports folder.

  python -m pulseframe_analysis.editor_export package <project> --data '{"target": "premiere"|"resolve", "film": "<path>"}'
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.parse
import copy
import xml.etree.ElementTree as ET

NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0
TARGETS = {"premiere": ("Premiere Pro", "File > Import, choose the .xml file. The bin \"{bin}\" appears in the Project panel with both timelines; double-click one to open it."),
           "resolve": ("DaVinci Resolve", "File > Import > Timeline, choose the .xml file (leave \"Automatically import source clips into media pool\" on). "
                                          "The finished film comes in as a timeline. For the shot-by-shot timeline, import the second file ending in \"shots.xml\" the same way.")}
FILM_EXT = (".mp4", ".mov", ".m4v")
MAX_CLIPS = 2000


def _ffmpeg() -> str:
    from .export import ffmpeg
    return ffmpeg()


def probe(path: str) -> dict:
    """What an editor needs to know about a media file: duration (s), frame rate, size and whether it has sound."""
    try:
        err = subprocess.run([_ffmpeg(), "-hide_banner", "-i", path], capture_output=True, text=True, creationflags=NO_WINDOW, timeout=60).stderr
    except subprocess.TimeoutExpired:                          # a damaged file that makes ffmpeg hang is reported as having no video, not waited on
        err = ""
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    vid = re.search(r"Video:.*?(\d{2,5})x(\d{2,5})", err)
    fps = re.search(r"([\d.]+) fps", err)
    aud = re.search(r"Audio:.*?(\d+) Hz", err)
    return {"duration": int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3)) if dur else 0.0,
            "fps": float(fps.group(1)) if fps else 24.0, "w": int(vid.group(1)) if vid else 0, "h": int(vid.group(2)) if vid else 0,
            "video": bool(vid), "audio": bool(aud), "rate": int(aud.group(1)) if aud else 48000}


def _timebase(fps: float) -> tuple[int, bool]:
    """xmeml writes a whole timebase plus an 'ntsc' flag: 23.976 is 24 + ntsc, 29.97 is 30 + ntsc."""
    tb = round(fps)
    return tb, abs(fps - tb) > 0.01


def _url(path: str) -> str:
    p = os.path.abspath(path).replace("\\", "/")
    if re.match(r"^[A-Za-z]:/", p):
        p = p[0] + "%3a" + urllib.parse.quote(p[2:], safe="/")      # C:/x -> C%3a/x, the way Premiere writes it
    else:
        p = urllib.parse.quote(p, safe="/")
    return "file://localhost" + (p if p.startswith("/") else "/" + p)


def _sub(parent, tag, text=None, **attrs):
    e = ET.SubElement(parent, tag, {k: str(v) for k, v in attrs.items()})
    if text is not None:
        e.text = str(text)
    return e


def _rate(parent, fps: float):
    tb, ntsc = _timebase(fps)
    r = _sub(parent, "rate")
    _sub(r, "timebase", tb)
    _sub(r, "ntsc", "TRUE" if ntsc else "FALSE")


def _file(parent, ids: dict, path: str, info: dict):
    """The first use of a file defines it in full; later uses just point at it."""
    if path in ids:
        return _sub(parent, "file", id=ids[path])
    fid = ids[path] = f"file-{len(ids) + 1}"
    f = _sub(parent, "file", id=fid)
    _sub(f, "name", os.path.basename(path))
    _sub(f, "pathurl", _url(path))
    _rate(f, info["fps"])
    _sub(f, "duration", max(1, round(info["duration"] * info["fps"])))
    tc = _sub(f, "timecode")
    _rate(tc, info["fps"])
    _sub(tc, "string", "00:00:00:00")
    _sub(tc, "frame", 0)
    _sub(tc, "displayformat", "NDF")
    media = _sub(f, "media")
    if info["video"]:
        sc = _sub(_sub(media, "video"), "samplecharacteristics")
        _rate(sc, info["fps"])
        _sub(sc, "width", info["w"])
        _sub(sc, "height", info["h"])
    if info["audio"]:
        audio = _sub(media, "audio")
        sc = _sub(audio, "samplecharacteristics")
        _sub(sc, "depth", 16)
        _sub(sc, "samplerate", info["rate"])
        _sub(audio, "channelcount", 2)
    return f


def _clip(track, ids: dict, n: list, name: str, path: str, info: dict, seq_fps: float, start: float, length: float, kind: str, link_to: str | None = None,
          src_in: float = 0.0):
    """One clip on a track: placed at `start` seconds for `length` seconds, taken from `src_in` seconds into its file."""
    tb, _ = _timebase(seq_fps)
    s = round(start * tb)
    e = s + max(1, round(length * tb))
    ftb, _ = _timebase(info["fps"])
    n[0] += 1
    cid = f"clipitem-{n[0]}"
    c = _sub(track, "clipitem", id=cid)
    _sub(c, "name", name)
    _sub(c, "enabled", "TRUE")
    _sub(c, "duration", max(1, round(info["duration"] * info["fps"])))
    _rate(c, info["fps"])
    _sub(c, "start", s)
    _sub(c, "end", e)
    first = max(0, round(src_in * ftb))
    _sub(c, "in", first)
    _sub(c, "out", first + max(1, round(length * ftb)))
    _file(c, ids, path, info)
    if kind == "audio":
        st = _sub(c, "sourcetrack")
        _sub(st, "mediatype", "audio")
        _sub(st, "trackindex", 1)
    if link_to:
        for ref, mt, idx in ((link_to, "video", 1), (cid, "audio", 1)):
            ln = _sub(c, "link")
            _sub(ln, "linkclipref", ref)
            _sub(ln, "mediatype", mt)
            _sub(ln, "trackindex", idx)
            _sub(ln, "clipindex", 1)
    return cid, e


def _sequence(parent, sid: str, name: str, fps: float, w: int, h: int, length_s: float):
    seq = _sub(parent, "sequence", id=sid)
    _sub(seq, "name", name)
    tb, _ = _timebase(fps)
    _sub(seq, "duration", max(1, round(length_s * tb)))
    _rate(seq, fps)
    tc = _sub(seq, "timecode")
    _rate(tc, fps)
    _sub(tc, "string", "00:00:00:00")
    _sub(tc, "frame", 0)
    _sub(tc, "displayformat", "NDF")
    media = _sub(seq, "media")
    video = _sub(media, "video")
    fmt = _sub(_sub(video, "format"), "samplecharacteristics")
    _rate(fmt, fps)
    _sub(fmt, "width", w)
    _sub(fmt, "height", h)
    _sub(fmt, "pixelaspectratio", "square")
    _sub(fmt, "fielddominance", "none")
    audio = _sub(media, "audio")
    return seq, _sub(video, "track"), _sub(audio, "track"), audio


def _markers(seq, fps: float, items: list[tuple[float, str, str]]) -> int:
    """Markers on a sequence: (second, name, comment). An editor shows them on its timeline ruler."""
    tb, _ = _timebase(fps)
    for sec, name, comment in sorted(items):
        m = _sub(seq, "marker")
        _sub(m, "name", name[:80])
        _sub(m, "comment", comment[:300])
        _sub(m, "in", max(0, round(sec * tb)))
        _sub(m, "out", -1)
    return len(items)


def _marker_items(d: str) -> list[tuple[float, str, str]]:
    """The song's sections and the spoken lines, as markers."""
    items: list[tuple[float, str, str]] = []
    try:
        with open(os.path.join(d, "songmap.json"), encoding="utf-8") as f:
            sm = json.load(f)
    except (OSError, ValueError):
        sm = {}
    for s in sm.get("sections") or []:
        if s.get("start") is not None:
            items.append((float(s["start"]), str(s.get("group") or s.get("label") or "section"), "Song section"))
    try:
        from . import spoken
        for p in spoken.placements(d):
            items.append((p["start"], f"{p['character']}: {p['text']}"[:80], "Spoken line"))
    except Exception:                       # noqa: BLE001
        pass
    return items[:400]


def _tc(frames: int, tb: int) -> str:
    return f"{frames // (tb * 3600):02d}:{frames // (tb * 60) % 60:02d}:{frames // tb % 60:02d}:{frames % tb:02d}"


def write_edl(path: str, title: str, fps: float, takes: list[dict]) -> int:
    """The shots' cuts as a CMX3600 edit list (video only, non-drop timecode): every editor reads it. Returns the number of events."""
    tb, _ = _timebase(fps)
    lines = [f"TITLE: {''.join(c for c in title if c.isalnum() or c in ' -_')[:60] or 'PULSEFRAME'}", "FCM: NON-DROP FRAME", ""]
    n = 0
    for t in takes:
        s = round(t["start"] * tb)
        e = s + max(1, round(t["length"] * tb))
        n += 1
        lines.append(f"{n:03d}  AX       V     C        {_tc(0, tb)} {_tc(e - s, tb)} {_tc(s, tb)} {_tc(e, tb)}")
        lines.append(f"* FROM CLIP NAME: {t['name']}")
        lines.append("")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    return n


def write_captions(d: str, path: str) -> int:
    """Every caption line the film shows (the lyrics and the spoken lines, with your edits) as an .srt next to the editor files. Returns the number of cues."""
    from . import captions
    from .show_finish import write_srt
    cfg = captions.load(d)
    cues = [(o["start"], o["end"], captions.caption_text(o, cfg["style"])) for o in captions.lines(d) if not o["hidden"] and o["text"].strip()]
    if not cues:
        return 0
    write_srt(path, cues)
    return len(cues)


def _recorded(d: str) -> list[str]:
    """The films this project has exported, wherever they were saved (exports/films.json)."""
    try:
        with open(os.path.join(d, "exports", "films.json"), encoding="utf-8") as f:
            return [p for p in json.load(f)["films"] if isinstance(p, str) and os.path.isabs(p)]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def record_film(d: str, path: str) -> None:
    """Remember a finished film, so it can be handed to an editor later even when it was saved outside the project."""
    path = os.path.abspath(path)
    films = [p for p in _recorded(d) if p != path][-49:] + [path]
    os.makedirs(os.path.join(d, "exports"), exist_ok=True)
    with open(os.path.join(d, "exports", "films.json"), "w", encoding="utf-8") as f:
        json.dump({"films": films}, f, indent=1)


def latest_film(d: str) -> str | None:
    base = os.path.join(d, "exports")
    films = [os.path.join(base, f) for f in os.listdir(base) if f.lower().endswith(FILM_EXT) and not f.endswith((".part.mp4", ".overlay.mp4", ".making.mp4"))] if os.path.isdir(base) else []
    films += [p for p in _recorded(d) if p.lower().endswith(FILM_EXT) and os.path.isfile(p)]
    return max(films, key=os.path.getmtime) if films else None


def last_film(d: str) -> dict | None:
    """The newest finished film, as the Export window shows it."""
    path = latest_film(d)
    return {"path": path, "name": os.path.basename(path), "made_at": int(os.path.getmtime(path))} if path else None


def _ours(d: str, film: str) -> bool:
    """A film from this project: in its exports folder, or one it wrote somewhere else."""
    same = os.path.normcase(os.path.abspath(film))
    return film.lower().endswith(FILM_EXT) and (_inside(os.path.join(d, "exports"), film) or any(os.path.normcase(p) == same for p in _recorded(d)))


def _inside(base: str, path: str) -> bool:
    b, p = os.path.normcase(os.path.realpath(base)), os.path.normcase(os.path.realpath(path))
    try:
        return os.path.commonpath([b, p]) == b and p != b
    except ValueError:
        return False


def _takes(d: str) -> tuple[list[dict], list[str]]:
    """The chosen take of every shot, in time order, as [{id, start, end, path}], and the ids of shots with no video take yet."""
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    try:
        with open(os.path.join(d, f"{plan_name}.json"), encoding="utf-8") as f:
            plan = json.load(f)
        with open(os.path.join(d, "jobs.json"), encoding="utf-8") as f:
            jobs = json.load(f)["jobs"]
    except (OSError, ValueError, KeyError):
        return [], []
    from . import fit as fitmod
    from .library import chosen_take, shot_state
    state = shot_state(d)
    try:
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            project = json.load(f)
    except (OSError, ValueError):
        project = {}
    shots = sorted((sh for sc in plan.get("scenes", []) for sh in sc.get("shots", [])), key=lambda s: s["start"])
    out, missing = [], []
    for sh in shots:
        t = chosen_take(d, sh["id"], plan_name, jobs, state)
        p = os.path.join(d, t["output"]) if t else None
        if t and p and t.get("media_kind") != "image" and os.path.isfile(p):
            src_in = 0.0                                   # the part of the take the film shows (its window), so the editor opens each shot on the same picture as the film
            if t.get("provider") != "own":
                try:
                    pl = fitmod.plan(float(sh["end"]) - float(sh["start"]), fitmod.media_seconds(p, d), fitmod.effective_fit(state.get(sh["id"], {}).get("fit"), sh, project, d)[0])
                    src_in = max(0.0, float(pl["in_s"]))
                except Exception:                          # noqa: BLE001  a take that cannot be measured is placed from its start, as before
                    src_in = 0.0
            out.append({"id": sh["id"], "start": float(sh["start"]), "end": float(sh["end"]), "path": p, "src_in": round(src_in, 4)})
        else:
            missing.append(sh["id"])
    return out[:MAX_CLIPS], missing


def _cutaways(d: str, film_s: float, fps: float) -> tuple[list[dict], list[str]]:
    """The B-roll as the film shows it (visible tracks only), bottom track first: [{id, track, start, length, src_in, path, info}], and the ids of cutaways with nothing to show yet."""
    if not os.path.isfile(os.path.join(d, "timeline.json")):
        return [], []
    from . import timeline
    out, missing = [], []
    for c in timeline.resolve(d):
        start, src_in = c["at"] / timeline.FPS, c["src_in"] / timeline.FPS
        if start >= film_s:
            continue
        info = probe(c["file"]) if c["file"] else None
        if not info or not info["video"] or (c["kind"] == "video" and info["duration"] <= src_in):
            missing.append(c["source"])
            continue
        length = min(c["len"] / timeline.FPS, film_s - start)
        if c["kind"] == "image":                       # a still lasts as long as it is asked to
            info, src_in = {**info, "duration": film_s, "fps": fps, "audio": False}, 0.0
        else:
            length = min(length, info["duration"] - src_in)
        out.append({"id": c["source"], "track": c["order"], "start": start, "length": max(0.04, length), "src_in": src_in, "path": c["file"], "info": info})
    return out[:MAX_CLIPS], missing


AE_JSX = r"""// PULSEFRAME: builds the project in After Effects.  File > Scripts > Run Script File...  (not tested against a real After Effects here: see README.txt)
(function () {
  var TITLE = %(title)s, FPS = %(fps)s, W = %(w)d, H = %(h)d, DUR = %(dur)s;
  var SHOTS = %(shots)s;      // [{id, start, length, path}]
  var AUDIO = %(audio)s;      // [{name, path}]
  var MARKERS = %(markers)s;  // [{t, name}]
  var FILM = %(film)s;
  var missing = [];
  function bring(p) {
    var f = new File(p);
    if (!f.exists) { missing.push(p); return null; }
    return app.project.importFile(new ImportOptions(f));
  }
  app.beginUndoGroup("PULSEFRAME import");
  var comp = app.project.items.addComp(TITLE, W, H, 1, DUR, FPS);
  var i, it, layer;
  for (i = 0; i < AUDIO.length; i++) {
    it = bring(AUDIO[i].path);
    if (it) { layer = comp.layers.add(it); layer.name = AUDIO[i].name; layer.startTime = 0; }
  }
  for (i = 0; i < SHOTS.length; i++) {
    it = bring(SHOTS[i].path);
    if (it) {
      layer = comp.layers.add(it);
      layer.name = SHOTS[i].id;
      layer.startTime = SHOTS[i].start - (SHOTS[i].offset || 0);
      layer.inPoint = SHOTS[i].start;
      layer.outPoint = SHOTS[i].start + SHOTS[i].length;
      if (layer.hasAudio) { layer.audioEnabled = false; }   // the shots' own sound is in the film mix; the stems are the sound to balance
    }
  }
  if (FILM) {
    it = bring(FILM);
    if (it) { layer = comp.layers.add(it); layer.name = "finished film (reference)"; layer.enabled = false; layer.audioEnabled = false; layer.moveToEnd(); }
  }
  for (i = 0; i < MARKERS.length; i++) {
    comp.markerProperty.setValueAtTime(MARKERS[i].t, new MarkerValue(MARKERS[i].name));
  }
  comp.openInViewer();
  app.endUndoGroup();
  if (missing.length) { alert("These files could not be found:\n" + missing.join("\n")); }
})();
"""

AE_README = """PULSEFRAME for After Effects
============================

After Effects cannot read the XML file made for Premiere Pro and DaVinci Resolve, so this folder has a script that builds the project for you.

1. In After Effects: File > Scripts > Run Script File... and choose  import.jsx  from this folder.
   (If it says scripts may not write files or access the network: Edit > Preferences > Scripting & Expressions > "Allow Scripts to Write Files and Access Network".)
2. It makes one composition the size and length of your film, with:
   - the audio tracks (music, vocals, dialogue, one per speaker) from "{audio}",
   - every shot's chosen take, placed where it sits in the song,
   - the finished film as a hidden reference layer,
   - markers for the song's sections and the spoken lines.
3. Captions: shots.csv and markers.csv are plain lists; the captions are in "{srt}" (After Effects does not import .srt itself: use it in Premiere Pro, or copy the lines).

The files are used where they are (nothing is copied), so keep them where they are.
This script has not been run in a real copy of After Effects by PULSEFRAME's makers; if something is off, send the message it shows.
"""


def package_ae(d: str, film: str | None = None) -> dict:
    """A folder for After Effects: import.jsx (builds the composition), shots.csv, markers.csv, captions.srt and README.txt. The stems it uses are written beside the XML ones."""
    film = film or latest_film(d)
    exports = os.path.join(d, "exports")
    if not film or not os.path.isfile(film):
        raise SystemExit("Export the film first (Export, on the left), then send it to your editor.")
    if not _ours(d, film):
        raise SystemExit("Choose a film from this project's exports.")
    fi = probe(film)
    if not fi["video"] or fi["duration"] <= 0:
        raise SystemExit("PULSEFRAME can't read that film. Export it again.")
    try:
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            title = json.load(f).get("title", "PULSEFRAME")
    except (OSError, ValueError):
        title = "PULSEFRAME"
    safe = "".join(c for c in str(title) if c.isalnum() or c in " -_").strip() or "PULSEFRAME"
    out_dir = os.path.join(exports, f"{safe} - After Effects")
    os.makedirs(out_dir, exist_ok=True)
    from . import stems as stems_mod
    audio_dir = os.path.join(exports, f"{safe} - editor", "audio")
    files = [s for s in stems_mod.make(d, audio_dir, fi["duration"], film) if s["kind"] != "mix"]
    takes, missing = _takes(d)
    shots = []
    for tk in takes:
        ti = probe(tk["path"])
        if not ti["video"] or ti["duration"] <= 0 or tk["start"] >= fi["duration"]:
            missing.append(tk["id"])
            continue
        shots.append({"id": tk["id"], "start": round(tk["start"], 3), "length": round(max(0.04, min(tk["end"] - tk["start"], ti["duration"] - tk["src_in"], fi["duration"] - tk["start"])), 3),
                      "offset": tk["src_in"], "path": tk["path"].replace("\\", "/")})
    cuts, no_picture = _cutaways(d, fi["duration"], fi["fps"])
    missing += no_picture
    n_shots = len(shots)
    shots += [{"id": c["id"], "start": round(c["start"], 3), "length": round(c["length"], 3), "offset": round(c["src_in"], 3), "path": c["path"].replace("\\", "/")} for c in cuts]   # added last: on top
    markers = [{"t": round(s, 3), "name": n} for s, n, _ in sorted(_marker_items(d))]
    audio = [{"name": s["name"], "path": s["path"].replace("\\", "/")} for s in files]
    jsx = AE_JSX % {"title": json.dumps(safe), "fps": json.dumps(round(fi["fps"], 3)), "w": fi["w"], "h": fi["h"], "dur": json.dumps(round(fi["duration"], 3)),
                    "shots": json.dumps(shots), "audio": json.dumps(audio), "markers": json.dumps(markers), "film": json.dumps(film.replace("\\", "/"))}
    with open(os.path.join(out_dir, "import.jsx"), "w", encoding="utf-8", newline="\n") as f:
        f.write(jsx)
    import csv
    for name, head, rows in (("shots.csv", ["shot", "start_s", "length_s", "file"], [[s["id"], s["start"], s["length"], s["path"]] for s in shots]),
                             ("markers.csv", ["time_s", "name"], [[m["t"], m["name"]] for m in markers])):
        with open(os.path.join(out_dir, name), "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f)
            w.writerow(head)
            w.writerows(rows)
    cap = os.path.join(out_dir, "captions.srt")
    n_cap = write_captions(d, cap)
    with open(os.path.join(out_dir, "README.txt"), "w", encoding="utf-8") as f:
        f.write(AE_README.format(audio=audio_dir, srt=cap if n_cap else "(none: the film has no captions)"))
    return {"path": os.path.join(out_dir, "import.jsx"), "folder": out_dir, "target": "aftereffects", "app": "After Effects", "film": os.path.basename(film),
            "sequences": 1, "shot_clips": n_shots, "cutaway_clips": len(cuts), "missing": sorted(set(missing)), "markers": len(markers), "stems": [{"name": s["name"], "kind": s["kind"], "speaker": s.get("speaker")} for s in files],
            "captions": cap if n_cap else None, "edl": None,
            "steps": "In After Effects: File > Scripts > Run Script File, choose import.jsx. See README.txt in the folder."}


def _write_xmeml(root, out: str) -> None:
    tmp = out + ".part"
    ET.ElementTree(root).write(tmp, encoding="UTF-8", xml_declaration=True)
    with open(tmp, "r+", encoding="utf-8") as f:                 # the doctype line editors expect, after the XML declaration
        body = f.read()
        f.seek(0)
        f.write(body.replace("?>", "?>\n<!DOCTYPE xmeml>", 1))
    os.replace(tmp, out)


def _only_sequence(root, keep: str):
    """A copy of the document holding one of its sequences. A media file is described once and referred to afterwards, so a description
    that lived in a removed sequence is carried over to its first reference."""
    full = {f.get("id"): f for f in root.iter("file") if len(f)}
    out = copy.deepcopy(root)
    for parent in out.iter("children"):
        for seq in parent.findall("sequence"):
            if seq.get("id") != keep:
                parent.remove(seq)
    have = {f.get("id") for f in out.iter("file") if len(f)}
    for f in out.iter("file"):
        if not len(f) and f.get("id") not in have and f.get("id") in full:
            f.extend(copy.deepcopy(list(full[f.get("id")])))
            have.add(f.get("id"))
    return out


def package(d: str, target: str, film: str | None = None, stems: bool = False) -> dict:
    if target == "aftereffects":
        return package_ae(d, film)
    if target not in TARGETS:
        raise SystemExit("Choose Premiere Pro, DaVinci Resolve or After Effects.")
    film = film or latest_film(d)
    if not film or not os.path.isfile(film):
        raise SystemExit("Export the film first (Export, on the left), then send it to your editor.")
    exports = os.path.join(d, "exports")
    if not _ours(d, film):
        raise SystemExit("Choose a film from this project's exports.")
    fi = probe(film)
    if not fi["video"] or fi["duration"] <= 0:
        raise SystemExit("PULSEFRAME can't read that film. Export it again.")
    try:
        with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
            title = json.load(f).get("title", "PULSEFRAME")
    except (OSError, ValueError):
        title = "PULSEFRAME"
    safe = "".join(c for c in str(title) if c.isalnum() or c in " -_").strip() or "PULSEFRAME"
    app, steps = TARGETS[target]
    bin_name = f"{safe} (PULSEFRAME)"

    root = ET.Element("xmeml", {"version": "4"})
    proj = _sub(root, "project")
    _sub(proj, "name", f"{safe} - PULSEFRAME")
    bin_ = _sub(_sub(proj, "children"), "bin")
    _sub(bin_, "name", bin_name)
    kids = _sub(bin_, "children")
    ids: dict[str, str] = {}
    n = [0]
    fps, w, h = fi["fps"], fi["w"], fi["h"]

    out_dir = os.path.join(exports, f"{safe} - editor")
    os.makedirs(out_dir, exist_ok=True)
    markers = _marker_items(d)
    seq, vt, at, _a1 = _sequence(kids, "sequence-1", f"{safe}: finished film", fps, w, h, fi["duration"])
    vid, _ = _clip(vt, ids, n, os.path.basename(film), film, fi, fps, 0, fi["duration"], "video")
    if fi["audio"]:
        _clip(at, ids, n, os.path.basename(film), film, fi, fps, 0, fi["duration"], "audio", link_to=vid)

    _markers(seq, fps, markers)
    takes, missing = _takes(d)
    cuts, no_picture = _cutaways(d, fi["duration"], fps)
    missing += no_picture
    clips = 0
    edl_takes: list[dict] = []
    stem_files: list[dict] = []
    if stems:
        from . import stems as stems_mod
        stem_files = stems_mod.make(d, os.path.join(out_dir, "audio"), fi["duration"], film)
    if takes or cuts:
        seq2, vt2, at2, audio2 = _sequence(kids, "sequence-2", f"{safe}: shots (to re-edit)", fps, w, h, fi["duration"])
        for t in takes:
            ti = probe(t["path"])
            if not ti["video"] or ti["duration"] <= 0:
                missing.append(t["id"])
                continue
            length = max(0.04, min(t["end"] - t["start"], ti["duration"] - t["src_in"], fi["duration"] - t["start"]))
            if t["start"] >= fi["duration"]:
                continue
            _clip(vt2, ids, n, f"{t['id']} - {os.path.basename(t['path'])}", t["path"], ti, fps, t["start"], length, "video", src_in=t["src_in"])
            edl_takes.append({"name": f"{t['id']} - {os.path.basename(t['path'])}", "start": t["start"], "length": length})
            clips += 1
        mixes = [s for s in stem_files if s["kind"] == "mix"]
        parts = [s for s in stem_files if s["kind"] != "mix"]
        if parts:                                            # separate tracks to balance, and the finished mix beside them, switched off so nothing is heard twice
            first = True
            for s in parts + mixes:
                si = probe(s["path"])
                track = at2 if first else _sub(audio2, "track")
                first = False
                _clip(track, ids, n, s["name"], s["path"], si, fps, 0, min(fi["duration"], si["duration"]), "audio")
                if s["kind"] == "mix":
                    _sub(track, "enabled", "FALSE")          # after the clips, where the format wants it
        elif fi["audio"]:
            _clip(at2, ids, n, os.path.basename(film) + " (sound)", film, fi, fps, 0, fi["duration"], "audio")
        upper: dict = {}
        for c in cuts:                                       # one video track per B-roll layer, above the shots, in the same order
            track = upper[c["track"]] if c["track"] in upper else upper.setdefault(c["track"], _sub(seq2.find("media/video"), "track"))
            _clip(track, ids, n, f"{c['id']} - {os.path.basename(c['path'])}", c["path"], c["info"], fps, c["start"], c["length"], "video", src_in=c["src_in"])
        _markers(seq2, fps, markers)
    ET.indent(root)
    out = os.path.join(out_dir, f"{safe} - {app}.xml")
    _write_xmeml(root, out)
    shots_xml = None
    if target == "resolve" and (takes or cuts):        # Resolve imports only the first timeline of a file: the shots go in a file of their own too
        shots_xml = os.path.join(out_dir, f"{safe} - {app} shots.xml")
        _write_xmeml(_only_sequence(root, "sequence-2"), shots_xml)
    cap = os.path.join(out_dir, f"{safe} - captions.srt")
    n_cap = write_captions(d, cap)
    edl = os.path.join(out_dir, f"{safe} - shots.edl")
    n_edl = write_edl(edl, safe, fps, edl_takes) if edl_takes else 0
    return {"path": out, "shots_path": shots_xml, "folder": out_dir, "target": target, "app": app, "film": os.path.basename(film), "sequences": 2 if takes or cuts else 1,
            "shot_clips": clips, "cutaway_clips": len(cuts), "missing": sorted(set(missing)), "steps": steps.format(bin=bin_name), "markers": len(markers),
            "stems": [{"name": s["name"], "kind": s["kind"], "speaker": s.get("speaker")} for s in stem_files],
            "captions": cap if n_cap else None, "edl": edl if n_edl else None}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-editor-export")
    ap.add_argument("action", choices=["package", "last"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        res = last_film(a.project) if a.action == "last" else package(a.project, x.get("target", ""), x.get("film"), bool(x.get("stems")))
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
