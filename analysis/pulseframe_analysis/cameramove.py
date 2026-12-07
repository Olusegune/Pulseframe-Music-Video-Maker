"""A rough animation's camera path said in words ("slowly pushes in, then pans left"), for models that cannot take the video itself.

Pure arithmetic on the shot package's camera rows: a Blender world matrix (row-major 4x4; the camera looks along its own -Z, +X is its right, the world's +Z is up) and a focal length per
frame. Nothing is looked at in the picture, so only what the camera did is described, never what is in front of it."""
from __future__ import annotations

import math

MOVE_M, TURN_DEG, ZOOM = 0.12, 4.0, 1.08      # less than this is a camera holding still


def _frame(row: dict):
    m = [float(x) for x in row["matrix"]]
    lens = float(row["focalLengthMm"])
    if len(m) != 16 or not all(map(math.isfinite, m + [lens])) or lens <= 0:
        raise ValueError
    right, back = (m[0], m[4], m[8]), (m[2], m[6], m[10])
    size = math.hypot(*back) or 1.0
    return {"pos": (m[3], m[7], m[11]), "right": right, "lens": lens,
            "yaw": math.degrees(math.atan2(right[1], right[0])),                                    # + turns left
            "pitch": math.degrees(math.asin(max(-1.0, min(1.0, -back[2] / size)))),                  # + looks up
            "roll": math.degrees(math.asin(max(-1.0, min(1.0, right[2] / (math.hypot(*right) or 1.0)))))}


def _turn(a: float, b: float) -> float:
    return (b - a + 180) % 360 - 180


def _moves(frames: list[dict], seconds: float) -> list[tuple[str, str, float]]:
    """(kind, words, strength) for what the camera did over these frames. strength: how many times over the threshold."""
    a, b = frames[0], frames[-1]
    dx, dy, dz = (b["pos"][i] - a["pos"][i] for i in range(3))
    rx, ry = a["right"][0], a["right"][1]
    flat = math.hypot(rx, ry) or 1.0
    rx, ry = rx / flat, ry / flat
    side, ahead = dx * rx + dy * ry, -dx * ry + dy * rx
    yaw = sum(_turn(p["yaw"], q["yaw"]) for p, q in zip(frames, frames[1:]))                        # summed, so a turn past 180 keeps its direction
    pitch, roll = b["pitch"] - a["pitch"], _turn(a["roll"], b["roll"])
    zoom = b["lens"] / a["lens"]
    out = []

    def add(kind, value, threshold, rate_slow, rate_fast, plus, minus, unit_value=None):
        if abs(value) < threshold:
            return
        rate = abs(value if unit_value is None else unit_value) / max(seconds, 0.1)
        pace = "slowly " if rate < rate_slow else "quickly " if rate > rate_fast else ""
        out.append((kind, pace + (plus if value > 0 else minus), abs(value) / threshold))

    # an arc: travelling sideways one way while turning the other, so the same subject stays in view
    if abs(side) >= MOVE_M and abs(yaw) >= 2 * TURN_DEG and side * yaw > 0:
        ahead -= side * math.tan(math.radians(max(-150.0, min(150.0, yaw))) / 2)        # going round a circle also goes forward a little: that is not a push
        add("arc", yaw, TURN_DEG, 10, 45, "arcs to the right around the subject", "arcs to the left around the subject")
    else:
        add("truck", side, MOVE_M, 0.3, 1.5, "tracks to the right", "tracks to the left")
        add("pan", yaw, TURN_DEG, 10, 45, "pans left", "pans right")
    add("push", ahead, MOVE_M, 0.3, 1.5, "pushes in", "pulls back")
    add("rise", dz, MOVE_M, 0.3, 1.5, "rises", "lowers")
    add("tilt", pitch, TURN_DEG, 8, 35, "tilts up", "tilts down")
    add("roll", roll, TURN_DEG, 8, 35, "rolls counterclockwise", "rolls clockwise")
    if zoom >= ZOOM or zoom <= 1 / ZOOM:
        add("zoom", math.log(zoom), math.log(ZOOM), 0.1, 0.5, "zooms in", "zooms out")
    return sorted(out, key=lambda x: -x[2])[:3]              # the three strongest: more than that and a model follows none


def _join(words: list[str]) -> str:
    return words[0] if len(words) == 1 else ", ".join(words[:-1]) + " and " + words[-1]


def describe(manifest) -> str:
    """"The camera ..." for a shot package's manifest, or "" when it has no usable camera data."""
    try:
        rate = manifest["frameRate"]
        fps = rate["num"] / rate["den"]
        frames = [_frame(r) for r in manifest["camera"]["frames"][:20000]]
        seconds = len(frames) / fps
        if len(frames) < 2 or not math.isfinite(seconds) or seconds <= 0:
            return ""
    except (KeyError, TypeError, ValueError, ZeroDivisionError, IndexError, OverflowError):
        return ""
    parts = 3 if seconds >= 2 and len(frames) >= 7 else 1
    cuts = [round(i * (len(frames) - 1) / parts) for i in range(parts + 1)]
    spans: list[list] = []                                    # [first, last, kinds]
    for a, b in zip(cuts, cuts[1:]):
        kinds = frozenset((m[0], m[1].replace("slowly ", "").replace("quickly ", "")) for m in _moves(frames[a:b + 1], (b - a) / fps))
        if spans and spans[-1][2] == kinds:
            spans[-1][1] = b
        else:
            spans.append([a, b, kinds])
    said = []
    for a, b, _ in spans:
        moves = _moves(frames[a:b + 1], (b - a) / fps)
        said.append(_join([m[1] for m in moves]) if moves else "holds still")
    if said == ["holds still"]:
        # thresholds are per third: a very slow move can pass under each and still add up over the whole shot
        moves = _moves(frames, seconds)
        said = [_join([m[1] for m in moves])] if moves else said
    return "The camera " + ", then ".join(said) + "."
