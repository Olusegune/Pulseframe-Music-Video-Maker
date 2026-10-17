"""How a finished take moves: for lip-sync timing and for "did the dancers actually move". Free, on this computer, no AI model.

Frames are read at a low size in grey with ffmpeg and the change from one frame to the next is measured. That gives a motion line over the take.
  - Lip-sync: for a singing shot the motion in the middle of the picture (where the face is in a close shot) is lined up against the loudness of the isolated vocal. The shift at which the two
    agree best says how early or late the mouth is, and PULSEFRAME suggests a nudge. It only suggests when the agreement is clear (a dance, a camera move or a wide shot can hide the mouth).
  - Dance: a dance take whose motion is close to none is a take where nobody moved (the model made a held pose). That is flagged in Check my video.
Both are measurements of movement, not of faces or bodies: they say "this moved" and "this moved in time with the voice", never "this is a good dance".
"""
from __future__ import annotations

import json
import os
import subprocess

W, H = 96, 54
MOTION_FPS = 12
MAX_LAG_S = 0.6
MIN_R = 0.30                     # the agreement below which no nudge is suggested
STILL = 0.004                    # mean change per frame (0 to 1) at or under which a take is called still


def frames_gray(path: str, fps: int = MOTION_FPS, start: float = 0.0, seconds: float | None = None):
    """The take as grey frames [n, H, W] (floats 0 to 1). Raises SystemExit when the file cannot be read."""
    import numpy as np
    from .export import NO_WINDOW, ffmpeg
    cmd = [ffmpeg(), "-hide_banner", "-loglevel", "error", "-ss", f"{start:.3f}", *(["-t", f"{seconds:.3f}"] if seconds else []), "-i", path,
           "-vf", f"fps={fps},scale={W}:{H},format=gray", "-f", "rawvideo", "-"]
    p = subprocess.run(cmd, capture_output=True, creationflags=NO_WINDOW)
    n = len(p.stdout) // (W * H)
    if p.returncode != 0 or n < 3:
        raise SystemExit("That take could not be read as video.")
    return np.frombuffer(p.stdout[: n * W * H], dtype=np.uint8).reshape(n, H, W).astype("float32") / 255.0


def motion_line(frames, region: tuple[float, float, float, float] | None = None):
    """Change between each frame and the next, over the whole picture or a region (x0, y0, x1, y1 as fractions)."""
    import numpy as np
    f = frames
    if region:
        x0, y0, x1, y1 = region
        f = frames[:, int(y0 * H):max(int(y1 * H), int(y0 * H) + 1), int(x0 * W):max(int(x1 * W), int(x0 * W) + 1)]
    return np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))


def lag_between(motion, vocal, fps: int = MOTION_FPS, max_s: float = MAX_LAG_S) -> dict:
    """How far the motion line trails the vocal line (positive: the mouth is LATE) and how well they agree. Both are z-scored; the lag is the shift with the best agreement."""
    import numpy as np
    n = min(len(motion), len(vocal))
    if n < 12:
        return {"verdict": "short", "detail": "The take is too short to measure."}
    m, v = np.asarray(motion[:n], dtype=float), np.asarray(vocal[:n], dtype=float)
    if m.std() < 1e-9 or v.std() < 1e-9:
        return {"verdict": "flat", "detail": "Nothing moved, or nothing was sung, to line up."}
    m, v = (m - m.mean()) / m.std(), (v - v.mean()) / v.std()
    maxlag = int(max_s * fps)
    scores = {}
    for lag in range(-maxlag, maxlag + 1):
        a, b = (v[: n - lag], m[lag:]) if lag >= 0 else (v[-lag:], m[: n + lag])
        if len(a) >= 8:
            scores[lag] = float(np.corrcoef(a, b)[0, 1])
    best = max(scores, key=scores.get)
    r = scores[best]
    far = [s for k, s in scores.items() if abs(k - best) > 2]
    sharp = r - (float(np.median(far)) if far else 0.0)
    return {"verdict": "ok" if r >= MIN_R and sharp >= 0.12 else "unclear", "lag_s": round(best / fps, 3), "r": round(r, 2), "sharp": round(sharp, 2)}


def _vocal_line(d: str, start: float, seconds: float, steps: int, fps: int = MOTION_FPS):
    """The loudness of the isolated vocal under a shot, one value per motion step."""
    import numpy as np
    from .lipsync_check import _samples
    from .render import _vocal_stem
    src = _vocal_stem(d)
    if not src:
        raise SystemExit("The singing voice has not been separated from the song yet. It is done when PULSEFRAME listens to the song with its lyrics.")
    y = np.asarray(_samples(src, start, seconds), dtype=float)
    if len(y) == 0:
        raise SystemExit("There is no vocal under this shot.")
    edges = np.linspace(0, len(y), steps + 1).astype(int)
    return np.array([float(np.sqrt(np.mean(y[a:b] ** 2))) if b > a else 0.0 for a, b in zip(edges[:-1], edges[1:])])


def lip_measure(d: str, shot_id: str) -> dict:
    """Measure how early or late a singing shot's mouth is, from its take in use, and suggest the nudge: {shot, lag_s, r, suggest, confident, note}."""
    from .fit import MAX_NUDGE, _shot_ids, lip_synced
    from .library import chosen_take, shot_state
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    doc = json.load(open(os.path.join(d, f"{plan_name}.json"), encoding="utf-8"))
    shot = next((s for sc in doc.get("scenes", []) for s in sc.get("shots", []) if s["id"] == shot_id), None)
    if not shot:
        raise SystemExit(f"There is no shot {shot_id}.")
    if not lip_synced(d, shot):
        raise SystemExit("Nobody is synced to the voice in this shot, so there is no mouth to measure.")
    jobs = (json.load(open(os.path.join(d, "jobs.json"), encoding="utf-8")) or {}).get("jobs", []) if os.path.exists(os.path.join(d, "jobs.json")) else []
    take = chosen_take(d, shot_id, plan_name, jobs, shot_state(d))
    if not take or take.get("media_kind") == "image" or not take.get("output"):
        raise SystemExit("This shot has no video take to measure yet.")
    path = os.path.join(d, take["output"])
    slot = shot["end"] - shot["start"]
    frames = frames_gray(path, seconds=slot)
    motion = motion_line(frames, (0.25, 0.1, 0.75, 0.8))
    secs = len(frames) / MOTION_FPS
    res = lag_between(motion, _vocal_line(d, shot["start"], secs, len(motion)))
    out = {"shot": shot_id, "r": res.get("r"), "confident": res["verdict"] == "ok", "lag_s": res.get("lag_s"), "suggest": 0.0}
    if res["verdict"] != "ok":
        out["note"] = ("The mouth could not be told apart from the other movement in this shot (a wide shot, a dance or a camera move hides it). Judge it by eye and use the nudge buttons."
                       if res["verdict"] == "unclear" else res["detail"])
        return out
    lag = res["lag_s"]
    out["suggest"] = round(max(-MAX_NUDGE, min(MAX_NUDGE, lag)), 2)
    out["note"] = ("The mouth is in time." if abs(lag) < 0.1 else f"The mouth is about {abs(lag):.1f} s {'late' if lag > 0 else 'early'}. A nudge of {out['suggest']:+.1f} s fixes it when you export.")
    return out


def motion_level(path: str, seconds: float | None = None) -> dict:
    """How much a take moves: {mean, active} where mean is the average change per frame (0 to 1) and active the share of frames that changed noticeably."""
    import numpy as np
    line = motion_line(frames_gray(path, seconds=seconds))
    return {"mean": round(float(line.mean()), 5), "active": round(float((line > STILL * 2).mean()), 2)}


def dance_motion(d: str) -> list[dict]:
    """Dance shots whose take in use barely moves: [{shot, mean}]. Remembered per file so the next check is quick. Shots with no video take are not reported (Check my video says so already)."""
    from .dance import is_dancing
    from .library import chosen_take, shot_state
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    doc = json.load(open(os.path.join(d, f"{plan_name}.json"), encoding="utf-8"))
    jobs = (json.load(open(os.path.join(d, "jobs.json"), encoding="utf-8")) or {}).get("jobs", []) if os.path.exists(os.path.join(d, "jobs.json")) else []
    state = shot_state(d)
    cache_path = os.path.join(d, "cache", "motion.json")
    try:
        cache = json.load(open(cache_path, encoding="utf-8"))
    except (OSError, ValueError):
        cache = {}
    out, changed = [], False
    for sc in doc.get("scenes", []):
        for sh in sc.get("shots", []):
            if not is_dancing(d, sh):
                continue
            t = chosen_take(d, sh["id"], plan_name, jobs, state)
            if not t or t.get("media_kind") == "image" or t.get("provider") == "own" or not t.get("output"):
                continue
            path = os.path.join(d, t["output"])
            if not os.path.isfile(path):
                continue
            key = f"{t['output']}|{os.path.getmtime(path)}"
            if key not in cache:
                try:
                    cache[key] = motion_level(path, seconds=sh["end"] - sh["start"])
                except SystemExit:
                    continue
                changed = True
            if cache[key]["mean"] <= STILL:
                out.append({"shot": sh["id"], "mean": cache[key]["mean"]})
    if changed:
        os.makedirs(os.path.dirname(cache_path), exist_ok=True)
        json.dump(cache, open(cache_path, "w", encoding="utf-8"))
    return out
