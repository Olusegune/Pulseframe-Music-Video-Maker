"""Export Guardian: checks a film before it is made and again once it exists, and says plainly what is wrong.

Before (check, free, takes seconds): every shot's take is found and readable, the song is there, and for each shot how much of its take the film will not show,
how much it will have to hold or freeze, and whether the take was ever chosen by you.
After (verify, on the finished file): the picture has exactly the frames the song needs, the sound is as long as the picture, no black or frozen stretch that
was not planned, and every shot really shows the part of its take the plan said it would (found by comparing small greyscale copies of the film's frames with the
take's own, so a wrong take, a wrong part of a take or a stale cached piece is seen).

Findings carry a level: "error" (do not deliver), "warn" (look at it), "info". `level` of a report is the worst of them.

  python -m pulseframe_analysis.guardian check <project> [--data JSON]     before exporting
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

from . import fit as fitmod

NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0
LEVELS = {"info": 0, "warn": 1, "error": 2}
SAMPLE_FPS = 8                     # how finely the film's pictures and the takes' pictures are compared (a 0.125 s step)
MATCH_TOLERANCE_S = 0.6            # a shot may show a part of its take this far from the planned one before it is called wrong
EDGE_S = 0.5                       # the first and last half second of a shot may be fading or dissolving, so they are not compared
LONG_TAKE_S = 45.0                  # a take longer than this is read only near where the plan says the shot comes from
LONG_TAKE_SLACK_S = 4.0             # how far either side of that the check looks (a shot more than this far out is still found wrong)
MIN_BLACK_S, MIN_FREEZE_S = 0.4, 1.5


def _finding(level: str, code: str, message: str, shot: str | None = None, fix: str | None = None, **extra) -> dict:
    return {"level": level, "code": code, "shot": shot, "message": message, **({"fix": fix} if fix else {}), **extra}


def worst(findings: list[dict]) -> str:
    return max((f["level"] for f in findings), key=lambda l: LEVELS[l], default="ok") if findings else "ok"


def _sec(s: float) -> str:
    return f"{s:.1f} s"


# ---------------------------------------------------------------- before

def check(d: str) -> dict:
    """The report before exporting. {"level", "findings", "summary", "rows"}."""
    findings: list[dict] = []
    proj = fitmod._read(os.path.join(d, "project.json"), {}) or {}
    song = os.path.join(d, proj.get("song", "song.wav"))
    if not os.path.isfile(song):
        findings.append(_finding("error", "no_song", "The song file is missing from the project, so there is nothing to lay the film on.", fix="Replace the song in Project."))
    if not os.path.exists(os.path.join(d, "songmap.json")) or not (os.path.exists(os.path.join(d, "directed.json")) or os.path.exists(os.path.join(d, "production.json"))):
        findings.append(_finding("error", "no_plan", "This project needs a song map and a shot plan before it can be exported."))
        return {"level": "error", "findings": findings, "summary": {}, "rows": []}
    a = fitmod.analyze(d)
    rows, s = a["rows"], a["summary"]
    for r in rows:
        sid, p, flags = r["shot"], r["plan"], r["flags"]
        if "unreadable" in flags:
            findings.append(_finding("error", "take_unreadable", f"{sid}: its take can't be read (the file is damaged or not a video).", sid, "Make the shot again or choose another take."))
        if "no_take" in flags:
            findings.append(_finding("warn", "no_take", f"{sid}: no finished take, so the film shows a storyboard card for {_sec(r['slot_s'])}.", sid, "Render the shot."))
        if "unused" in flags and p:
            findings.append(_finding("warn", "footage_unused", f"{sid}: {_sec(r['leftover_s'])} of its {_sec(r['take']['seconds'])} take is never shown (the shot lasts {_sec(r['slot_s'])}).",
                                     sid, "Choose which part to use: Take window.", unused_s=r["leftover_s"]))
        if "frozen" in flags and p:
            findings.append(_finding("warn", "footage_frozen", f"{sid}: its take is {_sec(r['take']['seconds'])} but the shot lasts {_sec(r['slot_s'])}, so the last picture is held for {_sec(p['frozen_s'])}.",
                                     sid, "Slow it to fit, or make a longer take.", frozen_s=p["frozen_s"]))
        if "not_approved" in flags:
            findings.append(_finding("info", "not_approved", f"{sid}: you have not approved a take, so the newest one is used.", sid, "Approve the take you want."))
        if r["slot_s"] < 0.5 and r["take"]:
            findings.append(_finding("info", "short_shot", f"{sid}: only {_sec(r['slot_s'])} long, too short to see.", sid))
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    last = 0.0
    for r in rows:                                          # the timeline itself
        if r["start"] - last > 0.5:                         # a shorter gap is not black: the shot before it holds until the next begins (export.hold_small_gaps)
            findings.append(_finding("info", "gap", f"A gap of {_sec(r['start'] - last)} before {r['shot']} is filled with black.", r["shot"]))
        last = max(last, r["end"])
    dur = (fitmod._read(os.path.join(d, "songmap.json"), {}) or {}).get("duration") or 0
    if dur and dur - last > 0.5:
        findings.append(_finding("info", "tail_gap", f"The last {_sec(dur - last)} of the song has no shot and ends in black."))
    if os.path.exists(os.path.join(d, "timeline.json")):          # B-roll: a clip with no take shows a slate, and a clip whose shot is gone shows nothing
        from . import timeline
        try:
            for c in timeline.state(d)["clips"]:
                if c["source_missing"]:
                    findings.append(_finding("error", "broll_source_missing", f"B-roll clip {c['id']} at {_sec(c['at_s'])}: its shot {c['source']} no longer exists.", c["source"], "Remove the clip."))
                elif c["take"] == "none" and timeline._picture_for(d, c["source"]):
                    findings.append(_finding("warn", "broll_still", f"B-roll clip {c['id']} ({c['name_of_source'] or c['source']}) at {_sec(c['at_s'])}: no video yet, so the film shows its picture as a slow-moving still.", c["source"], "Make its video for real movement, or leave it as a still."))
                elif c["take"] != "ready":
                    findings.append(_finding("warn", "broll_no_take", f"B-roll clip {c['id']} ({c['name_of_source'] or c['source']}) at {_sec(c['at_s'])}: no finished take, so the film shows a storyboard card there.", c["source"], "Make the B-roll shot, or remove the clip."))
            for sid, v in timeline.shot_view(d, [{"id": r["shot"], "start": r["start"], "end": r["end"]} for r in rows if r["take"] and r["take"]["kind"] != "image"]).items():
                if v["mostly_hidden"] and not any(c.get("shows") == sid for c in timeline.load(d)["clips"]):
                    findings.append(_finding("warn", "shot_hidden", f"{sid}: only {_sec(v['seen_s'])} of this {_sec(v['shot_s'])} shot is seen; cutaways or titles cover the rest, so its movement can be missed.",
                                             sid, "Open the shot's Video tab and press Show the whole take."))
        except SystemExit as e:                                  # an unreadable timeline is reported, never guessed at
            findings.append(_finding("error", "timeline_unreadable", str(e)))
    return {"level": worst(findings), "plan": plan_name, "findings": findings, "summary": s, "rows": rows}


# ---------------------------------------------------------------- after

def _ff() -> str:
    from .export import ffmpeg
    return ffmpeg()


def _info(path: str) -> dict:
    err = subprocess.run([_ff(), "-hide_banner", "-i", path], capture_output=True, text=True, creationflags=NO_WINDOW).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    return {"duration": int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 0.0, "audio": "Audio:" in err, "video": "Video:" in err}


def _frame_count(path: str) -> int:
    p = subprocess.run([_ff(), "-hide_banner", "-i", path, "-map", "0:v:0", "-c", "copy", "-f", "null", "-"], capture_output=True, text=True, creationflags=NO_WINDOW)
    m = re.findall(r"frame=\s*(\d+)", p.stderr)
    return int(m[-1]) if m else 0


def _detect(path: str) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
    """(black stretches, frozen stretches) of the picture, in seconds."""
    p = subprocess.run([_ff(), "-hide_banner", "-nostats", "-i", path, "-an", "-vf",
                        f"blackdetect=d={MIN_BLACK_S}:pix_th=0.04:pic_th=0.98,freezedetect=n=0.003:d={MIN_FREEZE_S}", "-f", "null", "-"],
                       capture_output=True, text=True, creationflags=NO_WINDOW)
    black = [(float(a), float(b)) for a, b in re.findall(r"black_start:([\d.]+)\s+black_end:([\d.]+)", p.stderr)]
    starts = [float(x) for x in re.findall(r"freeze_start:\s*([\d.]+)", p.stderr)]
    ends = [float(x) for x in re.findall(r"freeze_end:\s*([\d.]+)", p.stderr)]
    total = _info(path)["duration"]
    freeze = [(a, ends[i] if i < len(ends) else total) for i, a in enumerate(starts)]
    return black, freeze


def _grey(path: str, ss: float, t: float, w: int, h: int, fps: float, prefix: str = "") -> "list":
    """Small greyscale copies of a file's pictures, one every 1/fps, as arrays of w*h numbers."""
    import numpy as np
    cmd = [_ff(), "-hide_banner", "-loglevel", "error"] + (["-ss", f"{ss:.3f}"] if ss else []) + (["-t", f"{t:.3f}"] if t else []) + ["-i", path, "-an", "-vf",
           f"{prefix}fps={fps},scale={w}:{h}:flags=area,format=gray", "-f", "rawvideo", "-"]
    r = subprocess.run(cmd, capture_output=True, creationflags=NO_WINDOW)
    n = w * h
    buf = np.frombuffer(r.stdout, dtype=np.uint8)
    return buf[: len(buf) // n * n].reshape(-1, n).astype(np.float32) if len(buf) >= n else np.zeros((0, n), dtype=np.float32)


def _corr(a, b):
    """Correlation of each row of `a` with each row of `b` (rows are pictures); flat pictures give 0."""
    import numpy as np
    a = a - a.mean(axis=1, keepdims=True)
    b = b - b.mean(axis=1, keepdims=True)
    na, nb = np.linalg.norm(a, axis=1, keepdims=True), np.linalg.norm(b, axis=1, keepdims=True)
    return (a / np.maximum(na, 1e-6)) @ (b / np.maximum(nb, 1e-6)).T


def match_shot(film: str, film_start: float, slot_s: float, take_path: str, plan: dict, w: int, h: int, hidden: list | None = None) -> dict | None:
    """Where in its take a shot of the finished film really comes from, against where the plan says. None when it can't be told (a nearly still picture, or a very short shot).
    {"expected": s, "found": s, "delta": s}: seconds into the take, for the middle of the shot."""
    import numpy as np
    lo, hi = min(EDGE_S, slot_s / 3), max(slot_s - EDGE_S, slot_s * 2 / 3)
    if hi - lo < 0.25:
        return None
    gw = 48
    gh = max(8, round(gw * h / w))
    fit_to_film = f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"    # the same crop the film made, so both are the same part of the picture
    a = _grey(film, film_start + lo, hi - lo, gw, gh, SAMPLE_FPS)
    # a short take is read whole; a long one (a finished video that every shot reads a part of) only around where the plan says the shot comes from, or each shot would decode the whole file
    ss, span = 0.0, 0.0
    if _info(take_path)["duration"] > LONG_TAKE_S:
        ss = max(0.0, float(plan["in_s"]) - LONG_TAKE_SLACK_S)
        span = slot_s * float(plan["speed"]) + 2 * LONG_TAKE_SLACK_S
    b = _grey(take_path, ss, span, gw, gh, SAMPLE_FPS, fit_to_film)
    if len(a) < 2 or len(b) < 2 or b.std(axis=0).mean() < 2.0 or a.std(axis=0).mean() < 2.0:
        return None
    c = _corr(a, b)
    best = np.argmax(c, axis=1)
    deltas = []
    for i, j in enumerate(best):
        t_film = lo + i / SAMPLE_FPS
        if any(x <= film_start + t_film < y for x, y in hidden or []):     # a cutaway or card is on top here: the film is not showing this shot
            continue
        expected = plan["in_s"] + t_film * plan["speed"]
        deltas.append(ss + j / SAMPLE_FPS - expected)
    if len(deltas) < 2:
        return None
    mid = float(np.median(deltas))
    exp_mid = plan["in_s"] + ((lo + hi) / 2) * plan["speed"]
    return {"expected": round(exp_mid, 2), "found": round(exp_mid + mid, 2), "delta": round(mid, 2)}


def hidden_spans(d: str) -> list[tuple[float, float]]:
    """Film seconds where something the person placed fills the frame over the shots: a cutaway (its fades included) or a covering title card or picture."""
    spans: list[tuple[float, float]] = []
    try:
        from . import timeline
        if os.path.exists(os.path.join(d, "timeline.json")):
            spans = [(c["at"] / timeline.FPS, (c["at"] + c["len"]) / timeline.FPS) for c in timeline.resolve(d)
                     if c["opacity"] >= 0.5 and c["scale"] >= 0.999 and not c["x"] and not c["y"]]
    except (Exception, SystemExit):      # an unreadable timeline only means nothing is skipped
        spans = []
    try:
        with open(os.path.join(d, "overlays.json"), encoding="utf-8-sig") as fh:
            items = (json.load(fh) or {}).get("overlays", [])
        spans += [(float(o["start"]), float(o["end"])) for o in items
                  if isinstance(o, dict) and o.get("cover") and o.get("enabled", True) and o.get("kind") in ("fill", "image", "video")]
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        pass
    return spans


def verify(d: str, film: str, duration: float, fps: int, w: int, h: int, shots: list[dict], planned_black: list[tuple[float, float]] | None = None,
           progress=None) -> dict:
    """The report on the finished film. `shots`: [{"shot", "film_start", "slot_s", "take_path" (None for a card or still), "plan"}], film_start in seconds on the film."""
    findings: list[dict] = []
    info = _info(film)
    want = round(duration * fps)
    got = _frame_count(film)
    if got != want:
        findings.append(_finding("error", "frame_count", f"The film has {got} pictures; the song needs {want}.", fix="Export again."))
    if not info["audio"]:
        findings.append(_finding("error", "no_audio", "The film has no sound."))
    elif abs(info["duration"] - duration) > 0.25:
        findings.append(_finding("error", "length", f"The film runs {info['duration']:.2f} s but the song is {duration:.2f} s.", fix="Export again."))
    black, freeze = _detect(film)
    allowed = planned_black or []
    for a, b in black:
        if not any(a >= x - 0.5 and b <= y + 0.5 for x, y in allowed):
            findings.append(_finding("warn", "black_frames", f"Black picture from {a:.1f} s to {b:.1f} s that the plan does not call for.", fix="Check the shot there.", start=a, end=b))
    static = [(s["film_start"], s["film_start"] + s["slot_s"]) for s in shots if not s.get("take_path")]
    for a, b in freeze:
        if not any(a >= x - 0.3 and b <= y + 0.3 for x, y in static):
            findings.append(_finding("warn", "frozen_picture", f"The picture stands still from {a:.1f} s to {b:.1f} s.", fix="A held last frame? Choose a take window or a longer take.", start=a, end=b))
    checked = wrong = 0
    hidden = hidden_spans(d)
    for i, s in enumerate(shots):
        if progress:
            progress(i / max(1, len(shots)), s["shot"])
        if not s.get("take_path") or not s.get("plan"):
            continue
        m = match_shot(film, s["film_start"], s["slot_s"], s["take_path"], s["plan"], w, h, hidden)
        if m is None:
            continue
        checked += 1
        if abs(m["delta"]) > MATCH_TOLERANCE_S:
            wrong += 1
            findings.append(_finding("error", "wrong_footage", f"{s['shot']}: the film shows the take at about {m['found']:.1f} s, but the plan says {m['expected']:.1f} s.",
                                     s["shot"], "Export again; if it stays, send the report.", **m))
    return {"level": worst(findings), "findings": findings, "checked_shots": checked, "wrong_shots": wrong,
            "frames": got, "expected_frames": want, "film_seconds": round(info["duration"], 3)}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-guardian")
    ap.add_argument("action", choices=["check"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        res = check(a.project)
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
