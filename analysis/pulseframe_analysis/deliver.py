"""Delivery: the finished film in the quality, sound and shape a place asks for.

The film is built once, at high quality (H.264, 24 frames a second, the song's sound as AAC 320). What is asked for here is applied AFTER that, so nothing about how the shots are cut changes:

  Small    H.264, light, AAC 128          to preview or send
  Medium   H.264, AAC 192                 everyday sharing
  Large    the film as it was made        no second encode of the picture
  Master   ProRes 422 HQ, 24-bit PCM      for editing and keeping, in a .mov

The sound is its own choice. It never depends on the picture's size or quality, and a compressed copy is made from the SOUNDTRACK FILE (the song as it is, or the mix of song, spoken lines and the shots' own sound),
not from the AAC inside the film, so the music is encoded from the original once. Nothing here levels, compresses or limits the music. Frame rate stays at the film's 24.

Sizes, platforms and audio choices are in delivery_profiles.json (the screen reads the same file).

  python -m pulseframe_analysis.deliver estimate --data '{"w":1920,"h":1080,"seconds":180,"quality":"medium"}'
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

FPS = 24
_PROFILES: dict | None = None


def profiles() -> dict:
    global _PROFILES
    if _PROFILES is None:
        with open(os.path.join(os.path.dirname(__file__), "delivery_profiles.json"), encoding="utf-8") as f:
            _PROFILES = json.load(f)
    return _PROFILES


def _fail(text: str):
    raise SystemExit(text)


def resolve(quality: str | None, audio: str | None = None) -> dict:
    """The quality's settings, with the sound the person chose (or the quality's own). Unknown names are refused, never guessed."""
    p = profiles()
    q = quality or "large"
    if q not in p["qualities"]:
        _fail(f"Choose a quality: {', '.join(p['qualities'])}.")
    spec = dict(p["qualities"][q])
    a = audio or spec["audio"]
    if a not in p["audio"]:
        _fail(f"Choose a sound quality: {', '.join(p['audio'])}.")
    snd = p["audio"][a]
    container = "mov" if (spec["container"] == "mov" or snd.get("needs") == "mov") else "mp4"      # lossless sound goes in a .mov: an .mp4 would have to hide it
    return {"quality": q, "label": spec["label"], "video": spec["video"], "audio_id": a, "audio": snd, "container": container, "bpp": spec["bpp"], "own_audio": a == spec["audio"]}


def platform(pid: str, natural_preset: str) -> dict:
    """A platform's profile with its frame shape filled in: 'natural' is the project's own shape, 'natural16' its shape if that is 16:9 or wider-than-tall, else YouTube's."""
    p = profiles()["platforms"].get(pid)
    if not p:
        _fail(f"Choose a platform: {', '.join(profiles()['platforms'])}.")
    pre = p["preset"]
    if pre == "natural":
        pre = natural_preset
    elif pre == "natural16":
        pre = natural_preset if natural_preset in ("youtube", "youtube4k", "ultrawide", "cinema", "flat", "cinema4k", "classic") else "youtube"
    return {**p, "id": pid, "preset": pre}


def estimate(w: int, h: int, seconds: float, quality: str, audio: str | None = None) -> dict:
    """What a film of this size will weigh: a range in megabytes, from how much picture a quality usually keeps. An estimate, never a promise."""
    r = resolve(quality, audio)
    px = w * h * FPS * max(0.0, seconds)
    snd = r["audio"]["kbps"] * 1000 * max(0.0, seconds)
    lo, hi = ((px * b + snd) / 8 / 1e6 for b in r["bpp"])
    return {"low_mb": round(lo, 1), "high_mb": round(hi, 1), "container": r["container"], "video_codec": {"h264": "H.264", "copy": "H.264", "prores": "ProRes 422 HQ"}[r["video"]["codec"]],
            "audio_codec": r["audio"]["label"], "fps": FPS, "w": w, "h": h}


def plan(film: str, audio_src: str | None, out: str, quality: str, audio: str | None, seconds: float) -> list[str]:
    """The ffmpeg arguments for one delivery file (pure: nothing is run here, so a test can read exactly what would happen to the sound)."""
    r = resolve(quality, audio)
    v = r["video"]
    args = ["-i", film]
    use_src = bool(audio_src) and os.path.exists(audio_src or "")
    if use_src:
        args += ["-i", audio_src]
    amap = ["-map", "0:v:0", "-map", "1:a:0" if use_src else "0:a:0"]
    if v["codec"] == "copy":
        vc = ["-c:v", "copy"]
    elif v["codec"] == "prores":
        vc = ["-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", "-pix_fmt", "yuv422p10le", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
    else:
        vc = ["-c:v", "libx264", "-preset", "medium", "-crf", str(v["crf"]), "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
    a = r["audio"]
    if a["codec"] == "aac":
        if not use_src and a["kbps"] == 320 and v["codec"] == "copy":     # the film's own sound is already AAC 320: nothing to encode twice
            ac = ["-c:a", "copy"]
        else:
            ac = ["-c:a", "aac", "-b:a", f"{a['kbps']}k"]
    else:
        ac = ["-c:a", a["codec"]]
    # no -af anywhere: the music is not levelled, compressed or limited here
    return args + amap + vc + ac + ["-t", f"{seconds:.3f}", "-movflags", "+faststart" if r["container"] == "mp4" else "+write_colr", out]


def _free_name(film: str, label: str, ext: str) -> str:
    stem = f"{os.path.splitext(film)[0]} - {label}"
    out, n = f"{stem}.{ext}", 2
    while os.path.exists(out):
        out, n = f"{stem} ({n}).{ext}", n + 1
    return out


def probe(path: str) -> dict:
    """What a file really holds: duration, picture and sound codecs, size and the sound's rate. Read from the file, not from what was asked for."""
    from .export import NO_WINDOW, ffmpeg
    err = subprocess.run([ffmpeg(), "-hide_banner", "-i", path], capture_output=True, text=True, errors="replace", creationflags=NO_WINDOW).stderr
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    seconds = int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3)) if dur else None
    vid = re.search(r"Video: (\w+)[^\n]*?, (\d{2,5})x(\d{2,5})", err)
    snd = re.search(r"Audio: (\w+)[^\n]*?, (\d+) Hz", err)
    return {"seconds": seconds, "video": vid.group(1) if vid else None, "w": int(vid.group(2)) if vid else None, "h": int(vid.group(3)) if vid else None,
            "audio": snd.group(1) if snd else None, "audio_hz": int(snd.group(2)) if snd else None, "bytes": os.path.getsize(path)}


def make(film: str, audio_src: str | None, quality: str, audio: str | None, seconds: float) -> dict:
    """Write the delivery file beside the film ('<film> - Master.mov'); a name already there is never replaced. For Large with its own sound the film IS the delivery file."""
    from .export import _run
    r = resolve(quality, audio)
    if r["video"]["codec"] == "copy" and r["container"] == "mp4" and r["audio_id"] == "aac320":
        info = probe(film)
        return {"path": film, "quality": r["label"], "same_as_film": True, "audio": r["audio"]["label"], "container": "mp4", "info": info}
    out = _free_name(film, r["label"], r["container"])
    tmp = out + ".making." + r["container"]
    try:
        _run(plan(film, audio_src, tmp, quality, audio, seconds))
        info = probe(tmp)
        want = probe(film)["seconds"]
        if info["seconds"] is None or want is None or abs(info["seconds"] - want) > 2 / FPS or not info["audio"]:
            raise RuntimeError(f"The {r['label']} file did not come out right (length {info['seconds']} s against {want} s, sound {info['audio']}). The film itself is fine.")
        os.replace(tmp, out)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return {"path": out, "quality": r["label"], "same_as_film": False, "audio": r["audio"]["label"], "container": r["container"], "info": info, "bytes": os.path.getsize(out),
            "audio_from": "the soundtrack file" if audio_src and os.path.exists(audio_src) else "the film's own sound"}


def reframe_filter(w: int, h: int, fit: str = "fill", focus: float = 0.5) -> str:
    """The picture filter that shapes a take into the frame. fill: crop to fill, the crop placed sideways by `focus` (0 left, 0.5 centre, 1 right).
    blur: the whole take is kept, centred over a blurred, enlarged copy of itself, so nothing is cut off."""
    if fit not in ("fill", "blur"):
        _fail("Choose how to fit the picture: fill or blur.")
    f = min(1.0, max(0.0, float(focus)))
    if fit == "blur":
        return (f"split[a][b];[a]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},boxblur=24:4[bg];"
                f"[b]scale={w}:{h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1")
    return f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}:x='(iw-{w})*{f:.4f}':y='(ih-{h})/2',setsar=1"


def main(argv: list[str]) -> int:
    import argparse
    p = argparse.ArgumentParser(prog="pulseframe-deliver")
    p.add_argument("action", choices=["estimate", "profiles"])
    p.add_argument("--data", default="{}")
    a = p.parse_args(argv)
    try:
        data = json.loads(a.data)
        out = profiles() if a.action == "profiles" else estimate(int(data["w"]), int(data["h"]), float(data["seconds"]), data.get("quality", "large"), data.get("audio"))
        print(json.dumps(out, ensure_ascii=False))
        return 0
    except SystemExit as e:
        print(json.dumps({"error": str(e)}))
        return 1
    except (KeyError, ValueError) as e:
        print(json.dumps({"error": f"Missing or odd value: {e}"}))
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
