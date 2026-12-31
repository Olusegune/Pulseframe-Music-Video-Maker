"""Export: assemble rendered takes on the song's timeline into one finished video (PRD §31, §71 EXPORT).

The master song is the clock. Every shot occupies exactly [start, end) of the song, converted to
whole frames from absolute times (not by summing durations), so cuts never drift off the beat.
Each take is cut to the shot length by its take window (fit.py: from its start unless you chose otherwise) and crop-filled to the preset frame. Shots
without a finished take become storyboard slates, so a draft cut can be exported at any time.
The song is muxed untouched (re-encoded once to AAC) and the video is cut to the song's length.
"""
from __future__ import annotations

import argparse
import hashlib
from .safe import inside, sha1 as _sha1
from . import transitions
from . import fit as fitmod
import json
import os
import re
import subprocess
import sys
import time
import textwrap
from .projectlock import replace_keeping_damaged

FPS = 24
ENCODING = 3        # raise when how the parts are encoded changes, so parts made earlier are made again (2: all parts carry the same colour labels; 3: a take window starts on its own frame, and the last frame of a take is not held)
PRESETS = {
    "youtube": {"label": "YouTube 16:9", "w": 1920, "h": 1080},
    "youtube4k": {"label": "YouTube 4K 16:9", "w": 3840, "h": 2160},
    "vertical": {"label": "TikTok / Reels 9:16", "w": 1080, "h": 1920},
    "square": {"label": "Square 1:1", "w": 1080, "h": 1080},
    "portrait": {"label": "Feed portrait 4:5", "w": 1080, "h": 1350},
    "classic": {"label": "Classic 4:3", "w": 1440, "h": 1080},
    "flat": {"label": "Cinema flat 1.85:1", "w": 1920, "h": 1038},
    "cinema": {"label": "Cinema 2.39:1", "w": 1920, "h": 804},
    "cinema4k": {"label": "Cinema 4K 2.39:1", "w": 3840, "h": 1608},
    "ultrawide": {"label": "Ultra-wide 21:9", "w": 2560, "h": 1080},
    "preview": {"label": "Preview 16:9", "w": 640, "h": 360},          # small and quick, for checking a piece of the film
}
CUSTOM_MIN, CUSTOM_MAX = 160, 7680
NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0
PRESET_FOR_ASPECT = {"2.39:1": "cinema", "21:9": "ultrawide", "9:16": "vertical", "1:1": "square", "4:5": "portrait", "4:3": "classic", "1.85:1": "flat"}


def parse_size(text: str) -> tuple[int, int]:
    """'1920x1080' as (1920, 1080): whole, even numbers a video can have (yuv420p needs even sides), within reason."""
    m = re.fullmatch(r"\s*(\d{3,4})\s*[xX×]\s*(\d{3,4})\s*", str(text or ""))
    if not m:
        raise SystemExit("Give the size as width x height, for example 1920x1080.")
    w, h = int(m.group(1)), int(m.group(2))
    if not (CUSTOM_MIN <= w <= CUSTOM_MAX and CUSTOM_MIN <= h <= CUSTOM_MAX):
        raise SystemExit(f"A film's sides must be between {CUSTOM_MIN} and {CUSTOM_MAX} pixels.")
    return w - w % 2, h - h % 2


def preset_for(aspect: str | None) -> str:
    """The export format that matches a project's shape (cinema for 2.39:1 and 21:9), YouTube otherwise."""
    return PRESET_FOR_ASPECT.get(aspect or "", "youtube")


def emit(**kw) -> None:
    try:
        print(json.dumps(kw, ensure_ascii=False), flush=True)
    except (OSError, ValueError):   # the app went away: nobody to tell
        pass


def ffmpeg() -> str:
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def last_frame_png(src: str, out: str) -> bool:
    """Save the final frame of a video as a picture. Asking for "the last 0.08 s" finds nothing in a clip whose frames are longer than that (a 12 fps take), so it asks again for a little more each
    time. True when a picture was written."""
    for back in ("-0.1", "-0.3", "-1.0", "-3.0"):
        if os.path.exists(out):
            os.remove(out)
        p = subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-sseof", back, "-i", src, "-frames:v", "1", "-update", "1", out],
                           capture_output=True, text=True, creationflags=NO_WINDOW)
        if p.returncode == 0 and os.path.exists(out):
            return True
    return False


def _run(args: list[str]) -> None:
    p = subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", *args],
                       capture_output=True, text=True, creationflags=NO_WINDOW)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip().splitlines()[-1] if p.stderr.strip() else "ffmpeg failed")


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def slate(path: str, w: int, h: int, shot: dict, scene: dict | None) -> None:
    """Storyboard card for a shot that has no finished take yet."""
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (w, h), (12, 15, 20))
    d = ImageDraw.Draw(im)

    def font(size, bold=False):
        for name in (("segoeuib.ttf" if bold else "segoeui.ttf"), "arial.ttf", "DejaVuSans.ttf"):
            try:
                return ImageFont.truetype(name, size)
            except OSError:
                continue
        return ImageFont.load_default()

    u = min(w, h) / 1080
    pad = int(90 * u)
    y = int(h * 0.30)
    d.text((pad, pad), shot["id"], font=font(int(34 * u), True), fill=(138, 201, 255))
    if scene:
        d.text((pad, y), scene["heading"].upper(), font=font(int(26 * u)), fill=(104, 114, 129))
        y += int(56 * u)
    text = shot.get("visual_prompt") or " ".join(shot.get("beats", [])) or shot.get("description", "")
    chars = max(20, int((w - 2 * pad) / (22 * u)))
    for line in textwrap.wrap(text, chars)[:8]:
        d.text((pad, y), line, font=font(int(40 * u)), fill=(244, 247, 250))
        y += int(56 * u)
    d.text((pad, h - pad - int(30 * u)), "Not rendered yet", font=font(int(26 * u)), fill=(232, 180, 92))
    im.save(path)


FADE_S = 0.3
ENCODE_WORKERS = max(1, min(3, (os.cpu_count() or 2) // 4))          # pieces of the film encoded at the same time; each uses several cores, so more than two or three stops helping (measured: 24 shots, 27 s -> 20 s)


def _fades(tin: str, tout: str, frames: int, tin_s=None, tout_s=None) -> str:
    """How a shot enters (and the next one leaves it): a dip to black or a flash of white (0.3 s unless a length was chosen)."""
    return transitions.fades(tin, tout, frames, FPS, tin_s, tout_s)


DISSOLVE_S = 0.5


def _dissolve(prev: str, cur: str, frames: int, enc: list[str]) -> None:
    """The previous shot's final frame fades out over the start of this one (a cross-dissolve that keeps every cut
    exactly on its frame: nothing is shifted or overlapped in time)."""
    n = max(2, min(round(DISSOLVE_S * FPS), frames // 2))
    last = cur + ".last.png"
    _run(["-sseof", "-0.1", "-i", prev, "-frames:v", "1", "-update", "1", last])
    tmp = cur + ".dx.mp4"
    _run(["-i", cur, "-loop", "1", "-framerate", str(FPS), "-i", last, "-filter_complex",
          f"[1:v]format=rgba,fade=t=out:s=0:n={n}:alpha=1,trim=end_frame={n}[ov];[0:v][ov]overlay=eof_action=pass,format=yuv420p",
          "-frames:v", str(frames), *enc, tmp])
    os.replace(tmp, cur)
    os.remove(last)


def _enter(prev: str, cur: str, frames: int, enc: list[str], kind: str, chosen, w: int, h: int) -> None:
    """Every transition except the cut and the two dips: the previous shot's last frame is taken away over the start of this one."""
    transitions.enter(_run, prev, cur, frames, enc, kind, chosen, w, h, FPS)


def ken_burns(motion: str | None, frames: int, w: int, h: int, drift: dict | None = None) -> str:
    """A slow camera move over a still: zoom in/out or pan, ending exactly on the shot's last frame.
    drift (performance micro-animation): a gentle breathing push and sway, sized by the performance profile."""
    n = max(1, frames - 1)
    W, H = w * 2, h * 2   # work at double size so the move stays smooth
    pre = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
    cx, cy = "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)"
    z, x, y = "1", cx, cy
    if motion == "zoom_in":
        z = f"1+0.18*on/{n}"
    elif motion == "zoom_out":
        z = f"1.18-0.18*on/{n}"
    elif motion in ("pan_left", "pan_right", "pan_up", "pan_down"):
        z = "1.18"
        t = f"on/{n}" if motion in ("pan_right", "pan_down") else f"(1-on/{n})"
        if motion in ("pan_left", "pan_right"):
            x = f"(iw-iw/zoom)*{t}"
        else:
            y = f"(ih-ih/zoom)*{t}"
    if drift:
        a, per = float(drift["amp"]), max(0.5, float(drift["period"])) * FPS
        z = f"({z})+{a}*(1+sin(2*PI*on/{per}))/2"          # breathing: never below the move's own zoom
        x = f"({x})+iw*{a / 3:.5f}*sin(2*PI*on/{per * 1.7:.1f})"   # a slow sway at a different rhythm
    return (f"{pre},zoompan=z='{z}':x='{x}':y='{y}':d=1:s={w}x{h}:fps={FPS},"
            f"setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p")       # a picture is converted with the HD colour matrix the file is labelled with


NATIVE_RATE = 44100
NATIVE_FADE = 0.04          # seconds: a clip's edges fade so a cut never clicks
NATIVE_TARGET_RMS = 0.08    # about -22 dBFS: every shot's speech is brought near the same loudness


def _has_audio(path: str) -> bool:
    err = subprocess.run([ffmpeg(), "-hide_banner", "-i", path], capture_output=True, text=True, creationflags=NO_WINDOW).stderr
    return "Audio:" in err


def native_track(d: str, clips: list[tuple[float, float, str]], duration: float, out: str) -> dict:
    """The soundtrack of a scene the video model spoke itself: each rendered shot's own sound, cut to its shot and laid at its start,
    brought to a common loudness, with silence where a shot has no sound (a still, a model without sound, a gap).
    clips: [(start_s, end_s, take_path)]. Returns {"path", "with_sound", "silent"}."""
    import numpy as np
    import soundfile as sf
    from .voices import _decode, _rms
    total = int(round(duration * NATIVE_RATE))
    track = np.zeros(total, dtype=np.float32)
    used = 0
    for a, b, src in clips:
        if not _has_audio(src):
            continue
        try:
            x = _decode(src)
        except SystemExit:
            continue
        i0, i1 = int(round(a * NATIVE_RATE)), min(total, int(round(b * NATIVE_RATE)))
        x = x[: max(0, i1 - i0)].copy()
        if len(x) < 2 or _rms(x) < 0.003:       # nothing audible: leave the shot silent
            continue
        x *= min(3.0, max(0.4, NATIVE_TARGET_RMS / _rms(x)))
        n = min(len(x) // 2, int(NATIVE_FADE * NATIVE_RATE))
        if n:
            ramp = np.linspace(0, 1, n, dtype=np.float32)
            x[:n] *= ramp
            x[-n:] *= ramp[::-1]
        track[i0:i0 + len(x)] += x
        used += 1
    peak = float(np.max(np.abs(track))) if total else 0.0
    if peak > 0.95:
        track *= 0.95 / peak
    sf.write(out, np.stack([track, track], axis=1), NATIVE_RATE, subtype="PCM_16")
    return {"path": out, "with_sound": used, "silent": len(clips) - used}


_RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}     # names Windows will not let a file have


def safe_name(text: str | None, limit: int = 120) -> str:
    """A file name (without its extension) a person typed, made safe: letters, digits, spaces, - _ ( ) only, no path, no dots at the ends, not a reserved Windows name.
    A trailing .mp4 is dropped. Empty when nothing usable is left (the caller then uses the default name)."""
    t = (text or "").strip()
    if t.lower().endswith(".mp4"):
        t = t[:-4]
    t = "".join(c for c in t if c.isalnum() or c in " -_()").strip(" .-_")[:limit].strip()
    return t + "_" if t.upper() in _RESERVED else t


def output_path(d: str, title: str, preset_label: str, stamp: str, status: str, folder: str | None = None, name: str | None = None) -> str:
    """Where the finished film goes. By default <project>/exports/<title> - <format> - <stamp><status>.mp4. `folder`: any folder (made if it is not there); `name`: the file's name.
    A name that is already taken gets " (2)", " (3)"...: an export never overwrites a file it did not make."""
    if folder is not None:
        if not os.path.isabs(folder) or "\0" in folder:
            raise SystemExit("Choose a folder by its full path.")
        out_dir = os.path.normpath(folder)
        if os.path.isfile(out_dir):
            raise SystemExit("That folder is a file. Choose another place for the film.")
    else:
        out_dir = os.path.join(d, "exports")
    clean = safe_name(name)
    if name and not clean:
        raise SystemExit("That file name has nothing usable in it. Use letters, numbers, spaces, - _ ( ).")
    stem = clean or f"{title} - {preset_label.split(' ')[0]} - {stamp}{status}"
    path = os.path.join(out_dir, stem + ".mp4")
    # never replace a film that is already there: two exports in the same minute (the default name changes once a minute) kept only the last one
    n = 2
    while os.path.exists(path):
        path = os.path.join(out_dir, f"{stem} ({n}).mp4")
        n += 1
    return path


GAP_HOLD_S = 0.5            # a gap shorter than this between two shots (or at the very start or end of the song) is not black: the shot before it simply lasts until the next one starts


def hold_small_gaps(shots: list, duration: float) -> list:
    """The shots as the film shows them. A shot plan laid on the beats can leave a few frames between two shots (0.17 s was seen in a real film), and the export used to fill each with black, which
    shows as a flash of black in the middle of a shot-to-shot cut. A gap under GAP_HOLD_S now goes to the shot before it (the first shot starts at the start of the song, the last runs to its end);
    a longer gap stays black, because someone meant it (an intro, a silence). The song stays the clock: no shot starts or ends anywhere new except by that gap."""
    out = []
    for i, (sh, sc) in enumerate(shots):
        start, end = float(sh["start"]), float(sh["end"])
        new_start = 0.0 if i == 0 and 0 < start < GAP_HOLD_S else start
        if i + 1 < len(shots):
            nxt = float(shots[i + 1][0]["start"])
            new_end = nxt if 0 < nxt - end < GAP_HOLD_S else end
        else:
            new_end = duration if 0 < duration - end < GAP_HOLD_S else end
        out.append(({**sh, "start": new_start, "end": new_end} if (new_start, new_end) != (start, end) else sh, sc))
    return out


def build(d: str, preset_key: str, window: tuple[float, float] | None = None, size: tuple[int, int] | None = None, force: bool = False, tag: str = "",
          folder: str | None = None, name: str | None = None, fit: str = "fill", focus: float = 0.5, clean: bool = False) -> dict:
    """The film. `window` (seconds, start and end): only that part, drawn with its layers, captions and the sound for it (a preview).
    `size` (width, height): a size of your own instead of a preset. `force`: export even when the Export Guardian finds something that should stop it.
    `tag`: a word put in a preview's file name (two previews made in the same minute, such as the two cuts of a comparison, then keep their own files).
    `fit` and `focus`: how a take that is not the frame's shape is shaped to it (deliver.reframe_filter): cropped to fill, the crop placed sideways by `focus`, or kept whole over a blurred copy of itself.
    `clean`: draw no on-screen text and no captions (the captions file beside the film is still written, and nothing in the project is switched off)."""
    preset = {"label": f"Custom {size[0]}x{size[1]}", "w": size[0], "h": size[1]} if size else PRESETS[preset_key]
    if size:
        preset_key = f"custom_{size[0]}x{size[1]}"
    w, h = preset["w"], preset["h"]
    project = _read(os.path.join(d, "project.json"), {})
    song_map = _read(os.path.join(d, "songmap.json"))
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    plan = _read(os.path.join(d, f"{plan_name}.json"))
    if not song_map or not plan:
        raise SystemExit("This project needs a song map and a shot plan before it can be exported.")
    jobs = _read(os.path.join(d, "jobs.json"), {"jobs": []})["jobs"]
    from . import guardian
    from .library import chosen_take, shot_state
    state = shot_state(d)
    if not window and not force:                   # the Export Guardian's errors (a take that can't be read, no song) stop the film before an hour is spent making it
        errors = [f for f in guardian.check(d)["findings"] if f["level"] == "error"]
        if errors:
            raise SystemExit("The export was stopped: " + " ".join(f["message"] for f in errors[:3]) + (f" (and {len(errors) - 3} more)" if len(errors) > 3 else ""))  # the approved take per shot; otherwise the latest finished take
    takes: dict[str, dict] = {}
    for sid in {j["shot_id"] for j in jobs}:
        t = chosen_take(d, sid, plan_name, jobs, state)
        if t:
            takes[sid] = t

    duration = song_map["duration"]
    total_frames = round(duration * FPS)
    shots = hold_small_gaps(sorted(((sh, sc) for sc in plan["scenes"] for sh in sc["shots"]), key=lambda x: x[0]["start"]), duration)
    work = os.path.join(d, "cache", "export", preset_key)
    os.makedirs(work, exist_ok=True)

    # Timeline of segments in whole frames; gaps (if any) are filled with black.
    segments, cursor = [], 0
    for sh, sc in shots:
        f0, f1 = max(cursor, round(sh["start"] * FPS)), min(total_frames, round(sh["end"] * FPS))
        if f0 > cursor:
            segments.append(("gap", None, None, f0 - cursor))
        if f1 > f0:
            segments.append(("shot", sh, sc, f1 - f0))
        cursor = max(cursor, f1)
    if cursor < total_frames:
        segments.append(("gap", None, None, total_frames - cursor))

    base = 0                                   # in a preview: the frame the assembled pieces start at
    win = None
    if window:
        lo, hi = max(0.0, float(window[0])), min(float(duration), float(window[1]))
        if hi - lo < 0.5:
            raise SystemExit("A preview needs at least half a second of the film.")
        win = (lo, hi)
        fa, fb = round(lo * FPS), round(hi * FPS)
        kept, pos = [], 0
        for seg in segments:
            end = pos + seg[3]
            if end > fa and pos < fb:
                if not kept:
                    base = pos
                kept.append(seg)
            pos = end
        segments = kept
    transition_of = {sh["id"]: state.get(sh["id"], {}).get("transition", "cut") for sh, _ in shots}
    transition_len = {sh["id"]: state.get(sh["id"], {}).get("transition_s") for sh, _ in shots}
    shot_segs = [s for s in segments if s[0] == "shot"]
    next_of = {a[1]["id"]: b[1]["id"] for a, b in zip(shot_segs, shot_segs[1:])}
    # the frame rate is set first: after a scale, ffmpeg drops the very last frame of a take that is read to its end and holds the one before instead
    from . import deliver
    vf_fill = f"fps={FPS}," + deliver.reframe_filter(w, h, fit, focus) + ",format=yuv420p"
    # every part is labelled the same way (HD colour, studio range): parts labelled differently made players and ffmpeg re-set themselves where one met the next
    enc = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-an"]
    from . import hwenc
    chip = hwenc.pick(ffmpeg(), w, h)     # the video chip, only when the person asked and it really works
    enc = hwenc.video_args(chip, enc)
    parts, rendered = [], 0
    verify_items: list[dict] = []                         # where each shot sits on the film and which part of its take it should show: the finished film is checked against this
    planned_black: list[tuple[float, float]] = []
    ledger: list[dict] = []                               # every piece of the film: the frames planned for it and the file that holds them (the frame ledger of the export report)
    mix_items: list[dict] = []                            # each shot's take and where its shot sits on the film: its own sound is mixed from this (Sound layers)
    from .render import native_mode
    native = native_mode(d)
    pieces: list[dict] = []                               # the pieces that have to be made (the rest are kept from earlier exports), in film order
    for i, (kind, sh, sc, frames) in enumerate(segments):
        take = takes.get(sh["id"]) if sh else None
        src = inside(d, take["output"]) if take else None            # a take must be a file inside the project (a shared project could name any file on this computer)
        if src and not os.path.exists(src):
            src = None
        tin = transition_of.get(sh["id"], "cut") if sh else "cut"
        tout = transition_of.get(next_of.get(sh["id"]), "cut") if sh else "cut"
        tin_s = transition_len.get(sh["id"]) if sh else None
        tout_s = transition_len.get(next_of.get(sh["id"])) if sh else None
        motion = take.get("motion") if take and take.get("media_kind") == "image" else None
        from .performance import drift_for
        drift = drift_for(project, sh) if motion is not None else None
        own_clip = bool(take and take.get("provider") == "own" and take.get("media_kind") != "image")
        tplan = None
        if src and take.get("media_kind") != "image" and not own_clip:
            tplan = fitmod.with_nudge(fitmod.plan(frames / FPS, fitmod.media_seconds(src, d), fitmod.effective_fit(state.get(sh["id"], {}).get("fit"), sh, project, d)[0]),
                                      state.get(sh["id"], {}).get("lip_nudge"))
        from . import colormatch, grading
        grade = colormatch.filter_for(d, sh["id"]) if sh else ""        # a colour correction for this shot (Colour match), applied here and never to the take itself
        creative = grading.filter_for(d, sh["id"], sc.get("number") if sc else None) if sh else ""     # then the creative grade (Colour Studio): film, scene, shot; also never on the take
        grade = ",".join(x for x in (grade, creative) if x)
        from . import editing
        edit = editing.recipe_for(d, sh["id"]) if sh else {}                # a shot's free treatment (reverse, freeze, close-ups), applied here and never to the take
        punch = ""
        if edit.get("punch") and src:
            from . import beatcuts
            at_s = (base + sum(s[3] for s in segments[:i])) / FPS
            punch = beatcuts.punch_filter(beatcuts.punch_frames(d, at_s, frames, edit["punch"]["every"]), w, h, edit["punch"]["zoom"])
        key = _sha1(json.dumps([ENCODING, *([chip] if chip else []), vf_fill, grade, edit, kind, sh and sh["id"], src, src and os.path.getmtime(src), frames, w, h, tin, tout, tin_s, tout_s, motion, own_clip, drift, tplan, parts[-1] if tin not in ("cut", "black", "white") and parts else None,
                                       sh and (sh.get("visual_prompt") or sh.get("beats")), *([punch] if punch else [])], default=str).encode()).hexdigest()[:12]
        out = os.path.join(work, f"{i:04d}_{key}.mp4")
        if not os.path.exists(out):
            pieces.append({"i": i, "out": out, "frames": frames, "kind": kind, "sh": sh, "sc": sc, "src": src, "take": take, "tin": tin, "tout": tout, "tin_s": tin_s, "tout_s": tout_s,
                           "motion": motion, "drift": drift, "own_clip": own_clip, "punch": punch, "tplan": tplan, "grade": grade, "edit": edit,
                           "enter_from": parts[-1] if tin not in ("cut", "black", "white") and parts else None})   # a dissolve, wipe, slide, whip or zoom starts from the end of the previous shot
        rendered += 1 if src else 0
        if src and sh and take.get("media_kind") != "image" and take.get("provider") != "own":
            start = (base + sum(s[3] for s in segments[:i])) / FPS      # the shot's place on the whole song, in whole frames like its picture
            mix_items.append({"shot": sh["id"], "start": start, "end": start + frames / FPS, "take": take, **({"in_s": tplan["in_s"], "speed": tplan["speed"]} if tplan else {})})
        if sh:
            at = (base + sum(s[3] for s in segments[:i])) / FPS
            verify_items.append({"shot": sh["id"], "film_start": at, "slot_s": frames / FPS, "take_path": src if tplan else None, "plan": tplan})
            ledger.append({"shot": sh["id"], "planned": frames, "part": out, "has_take": bool(src)})
            if "black" in (tin, tout):
                planned_black += [(max(0.0, at - 0.5), at + 1.0), (at + frames / FPS - 1.0, at + frames / FPS + 0.5)]
        else:
            ledger.append({"shot": None, "planned": frames, "part": out, "has_take": False})
            planned_black.append(((base + sum(s[3] for s in segments[:i])) / FPS, (base + sum(s[3] for s in segments[:i + 1])) / FPS))
        parts.append(out)

    def make(pc: dict) -> None:
        """One piece of the film, encoded on its own: it needs nothing from the pieces beside it, unless it starts with a transition (done afterwards, in order)."""
        out, frames, src, take, sh = pc["out"], pc["frames"], pc["src"], pc["take"], pc["sh"]
        tmp = out + ".tmp.mp4"
        fades = _fades(pc["tin"], pc["tout"], frames, pc["tin_s"], pc["tout_s"])
        grade, tplan = pc["grade"], pc["tplan"]
        if src and take.get("media_kind") == "image":
            _run(["-loop", "1", "-framerate", str(FPS), "-i", src, "-vf", ken_burns(pc["motion"], frames, w, h, pc["drift"]) + (f",{grade}" if grade else "") + (f",{pc['punch']}" if pc.get("punch") else "") + fades,
                  "-frames:v", str(frames), *enc, tmp])
        elif src:
            own_clip = pc["own_clip"]
            loop = ["-stream_loop", "-1"] if own_clip else []   # your own short clip repeats to fill the shot
            ed = pc.get("edit") or {}
            fz = ed.get("freeze") or {}
            speed = tplan["speed"] if tplan else 1.0
            treated = bool(ed.get("reverse") or fz)             # a reversed or frozen shot reads exactly the part it plays and then holds, instead of looping your own short clip
            if treated:
                loop = []
            hold = "" if own_clip and not treated else ",tpad=stop_mode=clone:stop=-1"   # a take shorter than its shot holds its last frame
            # the take window: where in the take the shot starts. Half a frame early, so the frame that is meant is the first one read however the time is rounded (12.6667 s is later than frame 304 of 24 fps and would start on 305)
            seek = ["-ss", f"{max(0.0, tplan['in_s'] - 0.5 / FPS):.4f}"] if tplan and tplan["in_s"] else []
            slot_s = frames / FPS
            # the part of the take that is read, in the take's own time: all the slot, less a freeze at the end (which holds the last picture instead). Needed to reverse, and to freeze.
            played = max(1 / FPS, slot_s - (fz["seconds"] if fz.get("where") == "end" else 0.0) - (fz["seconds"] if fz.get("where") == "start" else 0.0)) * speed
            limit = ["-t", f"{played:.4f}"] if treated else []
            retime = "reverse,setpts=PTS-STARTPTS," if ed.get("reverse") else ""
            retime += f"setpts=(PTS-STARTPTS)/{tplan['speed']:.6f}," if tplan and tplan["speed"] != 1 else ""
            if tplan and tplan.get("lead_s"):                  # a lip-sync nudge for a mouth that comes too early: the first picture is held a little first
                retime += f"tpad=start_mode=clone:start_duration={tplan['lead_s']:.3f},"
            if fz.get("where") == "start":                     # a freeze at the start: the first picture is held, then the take plays
                retime += f"tpad=start_mode=clone:start_duration={fz['seconds']:.3f},"
            _run([*loop, *seek, *limit, "-i", src, "-vf", retime + vf_fill + (f",{grade}" if grade else "") + hold + (f",{pc['punch']}" if pc.get("punch") else "") + fades, "-frames:v", str(frames), *enc, tmp])
        else:
            img = out + ".png"
            if sh:
                slate(img, w, h, sh, pc["sc"])
            else:
                from PIL import Image
                Image.new("RGB", (w, h), (0, 0, 0)).save(img)
            _run(["-loop", "1", "-framerate", str(FPS), "-i", img, "-vf", f"setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
                  "-frames:v", str(frames), *enc, tmp])
            os.remove(img)
        if not pc["enter_from"]:
            _check_frames(tmp, frames)
            replace_keeping_damaged(tmp, out)

    if pieces:
        from concurrent.futures import ThreadPoolExecutor
        import threading
        done, lock = [0], threading.Lock()

        def run_piece(pc: dict) -> None:
            make(pc)
            with lock:
                done[0] += 1
                emit(event="progress", stage="assembling", progress=round(done[0] / len(pieces) * 0.9, 3), detail=pc["sh"]["id"] if pc["sh"] else "gap")
        emit(event="progress", stage="assembling", progress=0.0, detail=pieces[0]["sh"]["id"] if pieces[0]["sh"] else "gap")
        workers = max(1, min(ENCODE_WORKERS, len(pieces)))
        with ThreadPoolExecutor(max_workers=workers) as ex:
            for _ in ex.map(run_piece, pieces):        # pieces that fail raise here, with ffmpeg's own words
                pass
        for pc in pieces:                              # transitions that start from the end of the previous shot, in film order, once that shot exists
            if pc["enter_from"]:
                tmp = pc["out"] + ".tmp.mp4"
                _enter(pc["enter_from"], tmp, pc["frames"], enc, pc["tin"], pc["tin_s"], w, h)
                _check_frames(tmp, pc["frames"])
                replace_keeping_damaged(tmp, pc["out"])

    emit(event="progress", stage="adding the song", progress=0.93)
    listfile = os.path.join(work, "concat.txt")
    with open(listfile, "w", encoding="utf-8") as f:
        for p in parts:
            f.write(f"file '{p.replace(os.sep, '/')}'\n")
    title = "".join(c for c in project.get("title", "PULSEFRAME") if c.isalnum() or c in " -_").strip() or "PULSEFRAME"
    stamp = time.strftime("%Y-%m-%d %H%M")
    status = "" if rendered == sum(1 for s in segments if s[0] == "shot") else " (draft)"
    out_path = output_path(d, title, preset["label"], stamp, status, folder, name)
    if win:
        label = ("".join(c for c in tag if c.isalnum() or c in " -_").strip() + " ") if tag else ""
        out_path = os.path.join(d, "exports", "previews", f"preview {label}{win[0]:.1f}-{win[1]:.1f} s {stamp}.mp4")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    # The film is built under a working name and takes its real name only when the cutaways and the text are in it: a file with the film's name is always the whole film.
    final_path, out_path = out_path, out_path + ".making.mp4"
    song = os.path.join(d, project.get("song", "song.wav"))
    sound = {}
    from . import shotsound   # the song plus any of the shots' own sound the person has switched on (a native-dialogue scene: only the shots' own sound)
    emit(event="progress", stage="mixing the sound", progress=0.92)
    from . import spoken as _spoken   # the spoken lines of the video, laid on the soundtrack with the song turned down under them
    mixed = shotsound.mix_track(d, mix_items, duration, None if native else song, os.path.join(work, "mix.wav"), spoken=_spoken.placements(d))
    if mixed:
        sound, song = mixed, mixed["path"]
    length = sum(s[3] for s in segments) / FPS if win else duration
    _run(["-f", "concat", "-safe", "0", "-i", listfile] + (["-ss", f"{base / FPS:.4f}"] if win else []) + ["-i", song,
          "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k",
          "-t", f"{length:.3f}", "-movflags", "+faststart", out_path + ".part.mp4"])
    replace_keeping_damaged(out_path + ".part.mp4", out_path)
    from . import timeline   # B-roll clips laid over the finished main picture, before text is drawn on top (nothing happens without B-roll)
    if os.path.exists(os.path.join(d, "timeline.json")):
        emit(event="progress", stage="adding B-roll", progress=0.95)
        timeline.composite(d, out_path, w, h, origin_frame=base, length_frames=sum(s[3] for s in segments),
                           cuts={base + sum(s[3] for s in segments[:i]) for i in range(1, len(segments))})
    from . import overlays   # on-screen text, drawn over the finished picture (one more pass, only when there is any)
    from . import captions
    if not clean and (any(o.get("enabled", True) for o in overlays.load(d)) or captions.load(d)["enabled"]):
        emit(event="progress", stage="adding on-screen text", progress=0.97)
    ov = {"count": 0, "captions": 0} if clean else overlays.burn(d, out_path, w, h, FPS, length, origin=base / FPS)
    if win:                                    # cut the assembled pieces down to exactly the part asked for
        cut = out_path + ".cut.mp4"
        _run(["-ss", f"{win[0] - base / FPS:.4f}", "-i", out_path, "-t", f"{win[1] - win[0]:.3f}", "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p",
              "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", cut])
        replace_keeping_damaged(cut, out_path)
        replace_keeping_damaged(out_path, final_path)
        out_path = final_path
        emit(event="progress", stage="done", progress=1.0)
        return {"path": out_path, "preset": preset["label"], "width": w, "height": h, "fps": FPS, "duration": win[1] - win[0], "window": list(win), "shots": 0, "rendered": 0, "draft": True,
                "loudness": measure_loudness(out_path),
                "overlays": ov.get("count", 0), "captions": ov.get("captions", 0), "subtitles": None, "preview": True, **({"overlay_error": ov["error"]} if ov.get("error") else {}), **({"overlay_skipped": ov["skipped"]} if ov.get("skipped") else {})}
    replace_keeping_damaged(out_path, final_path)
    out_path = final_path
    srt = captions.write_srt(d, out_path)
    loud = measure_loudness(out_path)
    emit(event="progress", stage="checking the film", progress=0.985)
    report = _guard(d, out_path, duration, w, h, verify_items, planned_black, native)
    validation = _validate(d, out_path, duration, w, h, verify_items, planned_black, ledger, report, bool(sound))
    emit(event="progress", stage="done", progress=1.0)
    shot_count = sum(1 for s in segments if s[0] == "shot")
    if not win:
        from .editor_export import record_film
        record_film(d, out_path)
    return {"path": out_path, "audio_source": song, "guardian": report, "validation": validation, "preset": preset["label"], "width": w, "height": h, "fps": FPS,
            "duration": duration, "shots": shot_count, "rendered": rendered, "draft": rendered < shot_count, "loudness": loud,
            **({"native_sound": sound["with_sound"], "native_silent": sound["silent"]} if sound and native else {}),
            **({"shot_sound": sound["with_sound"], "sound_layers": sound["layers"]} if sound and not native else {}),
            "overlays": ov.get("count", 0), "captions": ov.get("captions", 0), "subtitles": srt,
            **({"overlay_error": ov["error"]} if ov.get("error") else {}), **({"overlay_skipped": ov["skipped"]} if ov.get("skipped") else {})}


def _guard(d: str, out_path: str, duration: float, w: int, h: int, items: list[dict], planned_black: list, native: bool) -> dict:
    """The Export Guardian's look at the finished film. Written beside it as <name>.report.json; a failure of the check itself never fails the export."""
    from . import guardian
    try:
        before = guardian.check(d)
        rep = guardian.verify(d, out_path, duration, FPS, w, h, items, planned_black)
        findings = [f for f in before["findings"] if f["level"] != "error"] + rep["findings"]
        out = {"level": guardian.worst(findings), "counts": {lv: sum(1 for f in findings if f["level"] == lv) for lv in ("error", "warn", "info")},
               "unused_s": before["summary"].get("unused_s", 0), "frozen_s": before["summary"].get("frozen_s", 0), "unused_shots": before["summary"].get("unused_shots", 0),
               "checked_shots": rep["checked_shots"], "wrong_shots": rep["wrong_shots"], "findings": findings,
               "frames": rep["frames"], "expected_frames": rep["expected_frames"]}
        base = os.path.splitext(out_path)[0]
        with open(base + ".report.json", "w", encoding="utf-8") as f:
            json.dump({"film": os.path.basename(out_path), "made": time.strftime("%Y-%m-%d %H:%M:%S"), **out, "frames": rep["frames"], "expected_frames": rep["expected_frames"],
                       "shots": before["rows"]}, f, indent=1, ensure_ascii=False)
        out["report"] = base + ".report.json"
        return out
    except Exception as e:                                       # noqa: BLE001
        return {"level": "warn", "counts": {"error": 0, "warn": 1, "info": 0}, "findings": [{"level": "warn", "code": "check_failed", "shot": None,
                "message": f"The film was made, but it could not be checked: {type(e).__name__}: {e}"}]}


def _validate(d: str, out_path: str, duration: float, w: int, h: int, items: list[dict], planned_black: list, ledger: list[dict], guard: dict, shot_sound: bool) -> dict:
    """The export validator's eight checks on the finished film (export_validate.py). Written beside the film as export_report.json; a failure of the check itself never fails the export."""
    try:
        from . import export_validate
        return export_validate.validate(d, out_path, duration, FPS, items, planned_black, ledger, guard, shot_sound)
    except Exception as e:                                       # noqa: BLE001
        return {"status": "warn", "checks": [], "summary": f"The film was made, but the export validator could not run: {type(e).__name__}: {e}"}


PHONE_LONG = 1280          # the phone copy's longer side, in pixels


def phone_copy(path: str) -> str:
    """A small copy of a finished film to download or send on a phone, written beside it as '<name> - phone.mp4'. Nothing is replaced."""
    stem = os.path.splitext(path)[0] + " - phone"
    out, n = stem + ".mp4", 2
    while os.path.exists(out):
        out, n = f"{stem} ({n}).mp4", n + 1
    scale = f"scale='if(gte(iw,ih),min({PHONE_LONG},iw),-2)':'if(gte(iw,ih),-2,min({PHONE_LONG},ih))'"
    _run(["-i", path, "-vf", scale, "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1200k", "-bufsize", "2400k", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out + ".making.mp4"])
    os.replace(out + ".making.mp4", out)
    return out


def measure_loudness(path: str) -> dict | None:
    """How loud the finished film sounds: integrated loudness (LUFS, the unit streaming sites level to), loudness range (LU) and true peak (dBFS).
    None when the film has no sound or it is silent."""
    import re
    p = subprocess.run([ffmpeg(), "-hide_banner", "-nostats", "-i", path, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, creationflags=NO_WINDOW)
    tail = p.stderr.split("Summary:")[-1] if "Summary:" in p.stderr else ""
    num = lambda label, unit: (lambda m: float(m.group(1)) if m else None)(re.search(label + r":\s+(-?[\d.]+|-inf)\s+" + unit, tail))
    i, lra, peak = num("I", "LUFS"), num("LRA", "LU"), num("Peak", "dBFS")
    if i is None or i < -69:                                  # -70 is what the meter reads for silence
        return None
    return {"lufs": round(i, 1), "range_lu": round(lra, 1) if lra is not None else None, "true_peak_db": round(peak, 1) if peak is not None else None}


def _check_frames(path: str, want: int) -> None:
    """Guard against off-by-one-frame drift, which would accumulate into lost sync."""
    p = subprocess.run([ffmpeg(), "-hide_banner", "-i", path, "-map", "0:v:0", "-c", "copy", "-f", "null", "-"],
                       capture_output=True, text=True, creationflags=NO_WINDOW)
    import re
    m = re.findall(r"frame=\s*(\d+)", p.stderr)
    got = int(m[-1]) if m else want
    if got != want:
        raise RuntimeError(f"Segment has {got} frames, expected {want}.")


def deliver_qualities() -> list[str]:
    from . import deliver
    return list(deliver.profiles()["qualities"])


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(prog="pulseframe-export")
    p.add_argument("project")
    p.add_argument("--preset", choices=list(PRESETS), default="youtube")
    p.add_argument("--window", help="start,end in seconds: export only that part (a preview)")
    p.add_argument("--size", help="a size of your own, width x height, instead of a preset")
    p.add_argument("--phone", action="store_true", help="also write a small copy of the film for phones")
    p.add_argument("--quality", choices=list(deliver_qualities()), help="the delivery quality: small, medium, large (the film as made) or master (ProRes with lossless sound)")
    p.add_argument("--audio", help="the sound quality of the delivery file: aac128, aac192, aac256, aac320 or pcm24 (its own choice, whatever the picture's quality)")
    p.add_argument("--platform", help="a platform's profile (youtube, tiktok, reels...): its frame shape and quality, unless you give them")
    p.add_argument("--fit", choices=["fill", "blur"], default="fill", help="fill: crop to the frame; blur: keep the whole picture over a blurred copy")
    p.add_argument("--focus", type=float, default=0.5, help="where a crop sits sideways, 0 (left) to 1 (right)")
    p.add_argument("--clean", action="store_true", help="leave out all on-screen text and captions; the project is not changed")
    p.add_argument("--force", action="store_true", help="export even if the Export Guardian finds a problem that would stop it")
    p.add_argument("--folder", help="the folder the film is written to (full path); by default <project>/exports")
    p.add_argument("--name", help="the file's name, without .mp4; by default '<title> - <format> - <date and time>'")
    a = p.parse_args(argv)
    try:
        win = tuple(float(x) for x in a.window.split(",")) if a.window else None
        if win and len(win) != 2:
            raise SystemExit("Give the preview as start,end in seconds.")
        from . import deliver
        quality, preset = a.quality, a.preset
        if a.platform:
            prof = deliver.platform(a.platform, preset_for((_read(os.path.join(a.project, "project.json"), {}) or {}).get("aspect_ratio")))
            quality = quality or prof["quality"]
            preset = prof["preset"] if "--preset" not in argv else preset
        try:
            result = build(a.project, "preview" if win and preset == "youtube" else preset, win, parse_size(a.size) if a.size else None, a.force, folder=a.folder, name=a.name, fit=a.fit, focus=a.focus, clean=a.clean)
        except RuntimeError:
            from . import hwenc
            if not hwenc.wanted():
                raise
            os.environ["PF_HW_ENCODE"] = "0"       # a chip that fails part-way: make the whole film again on the processor, never a mix of the two
            emit(event="progress", stage="the video chip stopped, using the processor", progress=0.01)
            result = build(a.project, "preview" if win and preset == "youtube" else preset, win, parse_size(a.size) if a.size else None, a.force, folder=a.folder, name=a.name, fit=a.fit, focus=a.focus, clean=a.clean)
        if quality and not win:
            emit(event="progress", stage="making the delivery file", progress=0.99)
            try:
                result["delivery"] = deliver.make(result["path"], result.get("audio_source"), quality, a.audio, result["duration"])
            except Exception as e:                             # noqa: BLE001  (the film itself is made: a failed delivery file does not undo that)
                result["delivery_error"] = f"{type(e).__name__}: {e}"
        if a.phone and not win:
            emit(event="progress", stage="making the phone copy", progress=0.99)
            try:
                result["phone"] = phone_copy(result["path"])
                result["phone_bytes"] = os.path.getsize(result["phone"])
            except Exception as e:                             # noqa: BLE001  (the film itself is made: a failed small copy does not undo that)
                result["phone_error"] = f"{type(e).__name__}: {e}"
        emit(event="result", data=result)
    except SystemExit as e:
        emit(event="error", message=str(e))
        return 1
    except Exception as e:
        emit(event="error", message=f"{type(e).__name__}: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
