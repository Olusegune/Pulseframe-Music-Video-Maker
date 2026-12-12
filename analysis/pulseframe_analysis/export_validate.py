"""Export validator: eight checks on a finished film, each pass / warn / fail, written beside the film as export_report.json.

It builds on the Export Guardian (guardian.py), which already compares the film's pictures with the takes, finds black and frozen stretches and counts the film's frames, and on the take
windows (fit.py). What it adds is the accounting: a frame ledger per shot, the footage each shot leaves out and whether anyone decided that, the shots that fell back to a storyboard card,
and whether the sound starts where the song's does.

  1 duration     the film's picture is as long as the song, within one frame (and its sound close)
  2 ledger       the frames planned for each shot against the frames its piece of the film really has
  3 lost         per shot: the take, the shot's time, the part used, what was left out, and whether a take window (chosen or the default for that shot) records the decision
  4 picture      the film shows, in every shot, the part of the take the plan says (the Guardian's comparison of the film's pictures with the take's own)
  5 black        black stretches the plan does not call for
  6 frozen       stretches where the picture stands still although the take was long enough to keep moving
  7 media        every planned shot has a take that can be read; the shots that fell back to a card are listed
  8 sync         the first sound of the song and of the film are at the same moment, within one frame

It never fails an export: a problem in the validator is reported as a warning. Run it on a film that already exists:
  python -m pulseframe_analysis.export_validate <project> <film.mp4>
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time

from . import fit as fitmod
from . import guardian
from .safe import inside

NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0
LEVEL = {"pass": 0, "skip": 0, "warn": 1, "fail": 2}
MAX_DETAILS = 40                      # items kept per check in the result (the report file keeps all)
ONSET_HOP_S = 0.01


def _check(cid: str, title: str, status: str, summary: str, details: list | None = None) -> dict:
    return {"id": cid, "title": title, "status": status, "summary": summary, "details": details or []}


def worst(checks: list[dict]) -> str:
    return max((c["status"] for c in checks), key=lambda s: LEVEL[s], default="pass")


def _secs(x: float) -> str:
    return f"{x:.1f} s"


# ---------------------------------------------------------------- the checks

def check_duration(film: str, duration: float, fps: int, guard: dict) -> dict:
    want = round(duration * fps)
    got = guard.get("frames")
    if got is None:
        got = guardian._frame_count(film)
    info = guardian._info(film)
    off = got - want
    if abs(off) > 1:
        return _check("duration", "Film length against the song", "fail", f"The film has {got} pictures; the song needs {want} ({off:+d}).")
    if not info["audio"]:
        return _check("duration", "Film length against the song", "fail", "The film has no sound.")
    gap = info["duration"] - duration
    if abs(gap) > 2 / fps + 0.02:
        return _check("duration", "Film length against the song", "warn", f"The picture is right ({got} pictures) but the film runs {info['duration']:.2f} s against the song's {duration:.2f} s.")
    return _check("duration", "Film length against the song", "pass", f"{got} pictures for a {duration:.2f} s song, within one frame.")


def _count(item: dict) -> tuple[dict, int]:
    return item, guardian._frame_count(item["part"]) if item.get("part") and os.path.exists(item["part"]) else -1


def check_ledger(ledger: list[dict], duration: float, fps: int) -> dict:
    if not ledger:
        return _check("ledger", "Frames per shot", "skip", "Not checked: this needs the pieces of the film an export makes.")
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=4) as ex:
        counted = list(ex.map(_count, ledger))
    bad = [{"shot": it["shot"] or "gap", "planned": it["planned"], "found": n} for it, n in counted if n != it["planned"]]
    planned = sum(it["planned"] for it in ledger)
    want = round(duration * fps)
    if bad:
        return _check("ledger", "Frames per shot", "fail", f"{len(bad)} of {len(ledger)} pieces do not have the frames planned for them.", bad)
    if abs(planned - want) > 1:
        return _check("ledger", "Frames per shot", "warn", f"Every piece has its planned frames, but the plan adds up to {planned} against the song's {want}.")
    return _check("ledger", "Frames per shot", "pass", f"All {len(ledger)} pieces have exactly the frames planned ({planned} in all).")


def lost_footage(rows: list[dict]) -> list[dict]:
    """Per shot with a video take: what is left out, and whether a decision records it. decision: "chosen" (a take window on the shot), "auto_end" (the default for shots that resolve at the end), None."""
    out = []
    for r in rows:
        pl, tk = r.get("plan"), r.get("take")
        if not pl or not tk or tk.get("kind") not in ("video", None):
            continue
        out.append({"shot": r["shot"], "take_s": tk["seconds"], "slot_s": r["slot_s"], "window": [pl["in_s"], round(pl["in_s"] + pl["used_s"], 3)], "speed": pl["speed"],
                    "lost_s": pl["unused_s"], "held_s": pl["frozen_s"], "decision": r.get("decision"), "mode": pl["mode"]})
    return out


def check_lost(rows: list[dict]) -> dict:
    shots = lost_footage(rows)
    lost = [s for s in shots if s["lost_s"] > fitmod.TOLERANCE_S]
    total = round(sum(s["lost_s"] for s in lost), 1)
    undecided = [s for s in lost if not s["decision"]]
    if not lost:
        return _check("lost", "Footage left out", "pass", "Every shot uses all of its take.", [])
    if undecided:
        return _check("lost", "Footage left out", "warn",
                      f"{total} s of footage is left out of {len(lost)} shots; {len(undecided)} of them ({round(sum(s['lost_s'] for s in undecided), 1)} s) with no decision recorded: "
                      "the film shows the start of the take. Choose which part to use.", lost)
    return _check("lost", "Footage left out", "pass", f"{total} s of footage is left out of {len(lost)} shots, each by a recorded take window.", lost)


def check_picture(guard: dict, rows: list[dict]) -> dict:
    wrong = [f for f in guard.get("findings", []) if f["code"] == "wrong_footage"]
    checked = guard.get("checked_shots", 0)
    with_take = sum(1 for r in rows if r.get("plan") and r.get("take") and r["take"].get("kind") == "video")
    if wrong:
        return _check("picture", "Right picture shown", "fail", f"{len(wrong)} shots show a different part of the take than the plan says.",
                      [{"shot": f["shot"], "expected_s": f.get("expected"), "found_s": f.get("found")} for f in wrong])
    if with_take and not checked:
        return _check("picture", "Right picture shown", "warn", "No shot could be compared (the pictures are too still or the shots too short).")
    note = f" ({with_take - checked} nearly still or very short shots could not be told apart)" if with_take > checked else ""
    return _check("picture", "Right picture shown", "pass", f"{checked} shots compared with their takes: each shows the part the plan says{note}.")


def planned_cover_spans(d: str) -> list[tuple[float, float]]:
    """Stretches the person covered on purpose with a full-frame fill layer (a title sequence that opens on black, a fade through black): black and still there is the plan."""
    try:
        with open(os.path.join(d, "overlays.json"), encoding="utf-8-sig") as fh:
            items = (json.load(fh) or {}).get("overlays", [])
    except (OSError, ValueError, AttributeError):
        return []
    spans = []
    for o in items:
        if isinstance(o, dict) and o.get("kind") == "fill" and (o.get("cover") or float(o.get("opacity", 1.0) or 0) >= 0.95):
            try:
                spans.append((float(o["start"]), float(o["end"])))
            except (KeyError, TypeError, ValueError):
                continue
    spans.sort()
    merged: list[list[float]] = []
    for a, b in spans:
        if merged and a <= merged[-1][1] + 0.3:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    return [(a, b) for a, b in merged]


def _inside_cover(f: dict, covers: list[tuple[float, float]]) -> bool:
    return any(f.get("start", 0) >= a - 0.3 and f.get("end", 0) <= b + 0.3 for a, b in covers)


def check_black(guard: dict, covers: list[tuple[float, float]] | None = None) -> dict:
    found = [f for f in guard.get("findings", []) if f["code"] == "black_frames" and not _inside_cover(f, covers or [])]
    if found:
        return _check("black", "Unplanned black", "warn", f"{len(found)} black stretches the plan does not call for.", [{"from_s": f.get("start"), "to_s": f.get("end")} for f in found])
    return _check("black", "Unplanned black", "pass", "No black stretch beyond the planned dips and gaps.")


def check_frozen(guard: dict, rows: list[dict], fps: int, covers: list[tuple[float, float]] | None = None) -> dict:
    found = [f for f in guard.get("findings", []) if f["code"] == "frozen_picture" and not _inside_cover(f, covers or [])]
    held = sorted((r["start"], r["end"]) for r in rows if "no_take" in r["flags"] or (r.get("plan") and r["plan"]["frozen_s"] > fitmod.TOLERANCE_S))   # a storyboard card, or a take shorter than its shot (its last picture is held), as planned
    merged: list[list[float]] = []
    for a, b in held:                                           # neighbouring cards look alike, so the detector sees one long stillness
        if merged and a - merged[-1][1] < 0.3:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    real = [f for f in found if not any(f.get("start", 0) >= a - 0.3 and f.get("end", 0) <= b + 0.3 for a, b in merged)]
    if real:
        return _check("frozen", "Frozen picture", "warn", f"{len(real)} stretches where the picture stands still although the take was long enough to keep moving.",
                      [{"from_s": f.get("start"), "to_s": f.get("end")} for f in real])
    return _check("frozen", "Frozen picture", "pass", "No frozen picture" + (f" beyond {len(found)} planned hold{'s' if len(found) != 1 else ''} of a short take." if found else "."))


def check_media(rows: list[dict]) -> dict:
    unreadable = [r["shot"] for r in rows if "unreadable" in r["flags"]]
    cards = [r["shot"] for r in rows if "no_take" in r["flags"]]
    if unreadable:
        return _check("media", "Media present", "fail", f"{len(unreadable)} takes cannot be read.", [{"shot": s, "problem": "unreadable"} for s in unreadable])
    if cards:
        return _check("media", "Media present", "warn", f"{len(cards)} of {len(rows)} shots have no take and appear as storyboard cards.", [{"shot": s, "problem": "storyboard card"} for s in cards])
    return _check("media", "Media present", "pass", f"All {len(rows)} planned shots have a take that can be read.")


def first_onset(path: str) -> float | None:
    """The first moment the sound of a file rises clearly above its quiet (seconds), or None when it is silent."""
    import numpy as np
    r = subprocess.run([guardian._ff(), "-hide_banner", "-loglevel", "error", "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, creationflags=NO_WINDOW)
    x = np.frombuffer(r.stdout, dtype=np.int16).astype(np.float32) / 32768.0
    hop = int(16000 * ONSET_HOP_S)
    n = len(x) // hop
    if n < 3:
        return None
    rms = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1))
    thr = max(0.1 * float(np.percentile(rms, 95)), 0.002)
    above = np.nonzero(rms > thr)[0]
    return float(above[0] * ONSET_HOP_S) if len(above) else None


def check_sync(d: str, film: str, fps: int, shot_sound: bool) -> dict:
    title = "Sound starts with the song"
    proj = fitmod._read(os.path.join(d, "project.json"), {}) or {}
    song = os.path.join(d, proj.get("song", "song.wav"))
    if shot_sound:
        return _check("sync", title, "skip", "Not checked: the film also carries the shots' own sound, so its first sound is not the song's.")
    if not os.path.isfile(song):
        return _check("sync", title, "skip", "Not checked: the song file is missing.")
    a, b = first_onset(song), first_onset(film)
    if a is None or b is None:
        return _check("sync", title, "skip", "Not checked: the song or the film is silent.")
    off = b - a
    if abs(off) > 1 / fps + ONSET_HOP_S:
        return _check("sync", title, "fail", f"The song's first sound is at {a:.2f} s; the film's is at {b:.2f} s ({off * 1000:+.0f} ms).", [{"song_s": round(a, 3), "film_s": round(b, 3)}])
    return _check("sync", title, "pass", f"The first sound is at {a:.2f} s in the song and {b:.2f} s in the film, within one frame.")


# ---------------------------------------------------------------- all together

def validate(d: str, film: str, duration: float, fps: int, items: list[dict], planned_black: list, ledger: list[dict], guard: dict | None = None,
             shot_sound: bool = False, write: bool = True) -> dict:
    """Run the eight checks. `guard`: the Guardian's report on this film (made here when not given). Returns {"status", "summary", "checks", "lost_s", "undecided_shots", "report"}."""
    if guard is None:
        w, h = _size(film)
        guard = guardian.verify(d, film, duration, fps, w, h, items, planned_black)
    rows = fitmod.analyze(d, fps)["rows"]
    covers = planned_cover_spans(d)
    checks = [check_duration(film, duration, fps, guard), check_ledger(ledger, duration, fps), check_lost(rows), check_picture(guard, rows),
              check_black(guard, covers), check_frozen(guard, rows, fps, covers), check_media(rows), check_sync(d, film, fps, shot_sound)]
    lost = [s for s in lost_footage(rows) if s["lost_s"] > fitmod.TOLERANCE_S]
    status = worst(checks)
    bad = [c for c in checks if c["status"] in ("warn", "fail")]
    out = {"status": status, "summary": ("All eight checks passed." if not bad else "; ".join(f"{c['title']}: {c['summary']}" for c in bad[:2]) + (f" (and {len(bad) - 2} more)" if len(bad) > 2 else "")),
           "counts": {k: sum(1 for c in checks if c["status"] == k) for k in ("pass", "warn", "fail", "skip")},
           "lost_s": round(sum(s["lost_s"] for s in lost), 1), "undecided_shots": [s["shot"] for s in lost if not s["decision"]]}
    full = {"film": os.path.basename(film), "made": time.strftime("%Y-%m-%d %H:%M:%S"), **out, "checks": checks, "shots": lost_footage(rows)}
    if write:
        folder = os.path.dirname(film)
        for name in ("export_report.json", os.path.splitext(os.path.basename(film))[0] + ".export_report.json"):
            try:
                with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
                    json.dump(full, f, indent=1, ensure_ascii=False)
            except OSError:
                pass
        out["report"] = os.path.join(folder, "export_report.json")
    out["checks"] = [{**c, "details": c["details"][:MAX_DETAILS]} for c in checks]
    return out


def _size(film: str) -> tuple[int, int]:
    err = subprocess.run([guardian._ff(), "-hide_banner", "-i", film], capture_output=True, text=True, creationflags=NO_WINDOW).stderr
    m = re.search(r"Video:.*?,\s(\d{2,5})x(\d{2,5})", err)
    return (int(m.group(1)), int(m.group(2))) if m else (1920, 1080)


def validate_film(d: str, film: str, fps: int = fitmod.FPS) -> dict:
    """The validator on a film that already exists, with the plan as the project holds it now (no piece ledger: the pieces are an export's own)."""
    songmap = fitmod._read(os.path.join(d, "songmap.json"), {}) or {}
    duration = songmap.get("duration") or 0
    if not duration or not os.path.isfile(film):
        raise SystemExit("Give a project with a song map and a film that exists.")
    rows = fitmod.analyze(d, fps)["rows"]
    items = [{"shot": r["shot"], "film_start": round(r["start"] * fps) / fps, "slot_s": r["slot_s"],
              "take_path": inside(d, r["take"]["output"]) if r.get("plan") and r.get("take") and r["take"].get("kind") == "video" else None, "plan": r.get("plan")} for r in rows]
    return validate(d, film, duration, fps, items, [], [])


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-export-validate")
    ap.add_argument("project")
    ap.add_argument("film")
    a = ap.parse_args(argv)
    try:
        res = validate_film(a.project, a.film)
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0 if res["status"] != "fail" else 2
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:                                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
