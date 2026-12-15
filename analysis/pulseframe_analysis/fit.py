"""Take window: which part of a take a shot uses, and how much of the take is left over.

A shot occupies an exact slot of the song (a few seconds). The take a video model made for it is usually longer, because models only make clips of fixed lengths and
the Director asks for a little extra. The film can only show the slot, so something has to decide *which part* of the take that is. Until 1.37 the answer was always "the
first part", silently. Now it is a setting of the shot (shots.json: {"<shot>": {"fit": {...}}}), and everything that is left over is counted and reported.

  fit = {"mode": "head" | "tail" | "window" | "speed", "in_s": seconds, "speed": factor}
    head    start at the beginning of the take (what every project did before; still the default)
    tail    end the shot on the take's last frame
    window  start at `in_s`
    speed   play the whole usable part of the take faster (or slower) to fill the slot; `in_s` may still skip a start

  plan(slot_s, take_s, fit)    where the film starts reading the take, at what speed, and what is used, left over or held
  analyze(d)                   that plan for every shot of a project (what the Export check and the Take window panel show)
  set_fit / clear_fit          change it (one undoable step, never touches the take or the approved choice)

  python -m pulseframe_analysis.fit <list|set|clear> <project> [--data JSON]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

from .safe import inside
from .shothistory import tracked
from .jsoncache import read_only
from .projectlock import replace_keeping_damaged

FPS = 24
MODES = ("head", "tail", "window", "speed")
MIN_SPEED, MAX_SPEED = 0.5, 4.0
TOLERANCE_S = 0.25            # leftover or held footage up to this is not worth mentioning
NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0
_seconds_cache: dict[tuple, float] = {}


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _num(v, lo: float, hi: float, default: float) -> float:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return default
    return min(hi, max(lo, x)) if x == x and abs(x) != float("inf") else default


def clean(fit) -> dict | None:
    """A take window as it may be trusted: a known mode and numbers in range. Anything else (a project from elsewhere may hold anything) is no window at all."""
    if not isinstance(fit, dict) or fit.get("mode") not in MODES:
        return None
    out = {"mode": fit["mode"]}
    if fit["mode"] in ("window", "speed"):
        out["in_s"] = round(_num(fit.get("in_s", 0), 0.0, 3600.0, 0.0), 3)
    if fit["mode"] == "speed" and fit.get("speed") not in (None, "", "auto"):
        out["speed"] = round(_num(fit.get("speed"), MIN_SPEED, MAX_SPEED, 1.0), 4)
    return out


def plan(slot_s: float, take_s: float, fit=None) -> dict:
    """What the film does with one take.
    in_s      where it starts reading the take          speed   how fast it plays (1 = as made)
    used_s    seconds of the take the shot shows        unused_s  seconds of the take never shown (before the window and after it)
    frozen_s  seconds of the shot after the take runs out (its last frame is held)"""
    f = clean(fit) or {"mode": "head"}
    slot = max(0.0, float(slot_s))
    take = max(0.0, float(take_s))
    if take <= 0 or slot <= 0:
        return {"mode": f["mode"], "in_s": 0.0, "speed": 1.0, "used_s": 0.0, "unused_s": take, "frozen_s": slot if take <= 0 else 0.0}
    in_s, speed = 0.0, 1.0
    if f["mode"] == "tail":
        in_s = max(0.0, take - slot)
    elif f["mode"] == "window":
        in_s = min(f.get("in_s", 0.0), max(0.0, take - slot))
    elif f["mode"] == "speed":
        in_s = min(f.get("in_s", 0.0), max(0.0, take - 0.1))
        speed = f.get("speed") or min(MAX_SPEED, max(MIN_SPEED, (take - in_s) / slot))
    avail = take - in_s
    need = slot * speed
    used = min(avail, need)
    return {"mode": f["mode"], "in_s": round(in_s, 4), "speed": round(speed, 5), "used_s": round(used, 3),
            "unused_s": round(in_s + max(0.0, avail - need), 3), "frozen_s": round(max(0.0, slot - avail / speed), 3)}


# Shots whose action resolves at the END of the take (someone leaves, vanishes, embraces, a reveal lands, a door closes): the default window for them is the end of the take,
# so the payoff is never the part that is cut away. Everything else starts at the beginning, as every project did before 1.39.
RESOLVES_AT_END = re.compile(
    r"\b(walks? (away|out|off)|walking (away|out|off)|walked (away|out|off)|disappear(s|ed|ing)?|vanish(es|ed|ing)?|dissolv(es|ed|ing)|fad(es|ed|ing) (away|out)|"
    r"hugs?|hugg(ed|ing)|embrac(es|ed|ing)|turns? away|steps? (out|through)|(door|lid) (closes|shuts|falls shut)|collaps(es|ed|ing)|leaves? (the|him|her|them|behind|frame|through))\b", re.I)


_lip_cache: dict[tuple, bool] = {}
MAX_NUDGE = 0.5            # seconds the mouth can be moved against the song, either way
LIP_TOLERANCE_S = 0.15     # a window that starts this far into a lip-synced take already puts the mouth out of time


def lip_synced(d: str | None, shot: dict | None) -> bool:
    """Is a mouth in this shot synced to the recorded vocal? Then the take's own start is the song's start under it: any other part of the take shows a mouth out of time."""
    if not d or not shot:
        return False
    try:
        key = (d, shot.get("id"), os.path.getmtime(os.path.join(d, "songmap.json")), os.path.getmtime(os.path.join(d, "project.json")),
               os.path.getmtime(os.path.join(d, "directed.json" if os.path.exists(os.path.join(d, "directed.json")) else "production.json")))
    except OSError:
        return False
    if key not in _lip_cache:
        try:
            from .render import singing
            plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
            plan_ = read_only(os.path.join(d, f"{plan_name}.json"), {}) or {}
            project = read_only(os.path.join(d, "project.json"), {}) or {}
            _lip_cache[key] = bool(project.get("lip_sync", "auto") != "off" and singing(d, shot, plan_))
        except Exception:                                  # noqa: BLE001  a check that cannot run must not stop a render or an export
            _lip_cache[key] = False
    return _lip_cache[key]


def get_nudge(d: str, shot_id: str) -> float:
    from .library import shot_state
    return round(_num(shot_state(d).get(shot_id, {}).get("lip_nudge", 0), -MAX_NUDGE, MAX_NUDGE, 0.0), 3)


@tracked("Lip-sync nudge", lambda d, shot, *a, **k: [shot])
def set_nudge(d: str, shot: str, seconds) -> dict:
    """Move a shot's mouth against the song by up to half a second: positive when the mouth comes too late (the film shows the take from a little later), negative when it comes too early (the first picture is held a little first)."""
    from .library import set_shot, shot_state
    if shot not in _shot_ids(d):
        raise SystemExit(f"There is no shot {shot}.")
    if shot_state(d).get(shot, {}).get("locked"):
        raise SystemExit(f"{shot} is locked. Unlock it to change its lip-sync.")
    v = round(_num(seconds, -MAX_NUDGE, MAX_NUDGE, 0.0), 3)
    set_shot(d, shot, lip_nudge=v)
    return {"shot": shot, "seconds": v}


def with_nudge(tplan: dict | None, nudge) -> dict | None:
    """A take plan moved by a lip-sync nudge: later in the take (positive) or a held first picture (negative)."""
    n = round(_num(nudge, -MAX_NUDGE, MAX_NUDGE, 0.0), 3)
    if not tplan or not n:
        return tplan
    return {**tplan, "in_s": round(tplan["in_s"] + max(n, 0.0), 4), "lead_s": round(max(-n, 0.0), 3)}


def lip_issues(d: str) -> list[dict]:
    """Lip-synced shots whose chosen window or speed shows the take from somewhere other than its start: [{shot, offset_s, why}]. Free."""
    out = []
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    by_id = {s["id"]: s for sc in (_read(os.path.join(d, f"{plan_name}.json"), {}) or {}).get("scenes", []) for s in sc.get("shots", [])}
    for r in analyze(d)["rows"]:
        sh = by_id.get(r["shot"])
        pl = r.get("plan")
        if not pl or not r.get("take") or r["take"]["kind"] != "video" or not lip_synced(d, sh):
            continue
        if pl["in_s"] > LIP_TOLERANCE_S:
            out.append({"shot": r["shot"], "offset_s": round(pl["in_s"], 2), "why": "window"})
        elif abs(pl["speed"] - 1.0) > 0.03:
            out.append({"shot": r["shot"], "offset_s": 0.0, "why": "speed"})
    return out


def auto_fit(shot: dict | None, project: dict | None = None, d: str | None = None) -> dict | None:
    """The default take window for a shot nobody has chosen one for: the end of the take when the shot's action resolves at the end, else None (start of the take).
    A shot whose mouth is synced to the vocal always starts at the start of the take (the recorded voice starts there). A project can opt out with {"take_default": "start"}."""
    if not shot or (project or {}).get("take_default") == "start" or lip_synced(d, shot):
        return None
    from .pacing import TRANSFORM       # the same words the Director's review calls a payoff
    beats = [str(b) for b in (shot.get("beats") or []) if b]
    text = beats[-1] if beats else " ".join([str(shot.get("visual_prompt") or ""), str(shot.get("description") or "")])    # the last beat is where a shot's action resolves
    return {"mode": "tail"} if RESOLVES_AT_END.search(text) or TRANSFORM.search(text) else None


def effective_fit(saved, shot: dict | None = None, project: dict | None = None, d: str | None = None) -> tuple[dict | None, str | None]:
    """(the window the film uses, who decided it): "chosen" (saved on the shot), "auto_end" (the default above) or None (start of the take, nobody decided)."""
    f = clean(saved)
    if f:
        return f, "chosen"
    a = auto_fit(shot, project, d)
    return (a, "auto_end") if a else (None, None)


def _probe_seconds(path: str) -> float:
    """How long a media file runs. Read to the microsecond (ffmpeg's own banner rounds down to a hundredth, which is a third of a frame at 24 fps and would shift the last frame of a take read to its very end)."""
    try:
        import av
        with av.open(path) as c:
            if c.duration:
                return round(float(c.duration) / 1_000_000, 6)
    except Exception:
        pass
    return _probe_seconds_banner(path)


def _probe_seconds_banner(path: str) -> float:
    from .export import ffmpeg
    err = subprocess.run([ffmpeg(), "-hide_banner", "-i", path], capture_output=True, text=True, creationflags=NO_WINDOW).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 0.0


def media_seconds(path: str, project: str | None = None) -> float:
    """How long a media file runs (0 when it can't be read). Remembered per file version, and, when the project is given, in the project's cache so the next check is instant."""
    try:
        st = os.stat(path)
    except OSError:
        return 0.0
    key = (path, st.st_mtime_ns, st.st_size)
    if key not in _seconds_cache:
        saved = _disk(project).get(os.path.relpath(path, project)) if project else None
        if saved and saved[0] == st.st_mtime_ns and saved[1] == st.st_size:
            _seconds_cache[key] = float(saved[2])
        else:
            _seconds_cache[key] = _probe_seconds(path)
    return _seconds_cache[key]


_disk_memo: dict[str, tuple] = {}


def _disk(project: str | None) -> dict:
    if not project:
        return {}
    path = os.path.join(project, "cache", "durations.json")
    try:
        stamp = os.stat(path).st_mtime_ns
    except OSError:
        return {}
    hit = _disk_memo.get(path)
    if hit and hit[0] == stamp:
        return dict(hit[1])
    v = _read(path, {})
    v = v if isinstance(v, dict) else {}
    _disk_memo[path] = (stamp, v)
    return dict(v)


def prefetch_seconds(project: str, paths: list[str], workers: int = 8) -> None:
    """Find the length of many files at once (each is a separate ffmpeg start, which is most of the time a check takes), and remember them in the project."""
    from concurrent.futures import ThreadPoolExecutor
    known = _disk(project)
    todo = []
    for p in dict.fromkeys(paths):
        try:
            st = os.stat(p)
        except OSError:
            continue
        saved = known.get(os.path.relpath(p, project))
        if (p, st.st_mtime_ns, st.st_size) not in _seconds_cache and not (saved and saved[0] == st.st_mtime_ns and saved[1] == st.st_size):
            todo.append((p, st))
    if todo:
        with ThreadPoolExecutor(max_workers=min(workers, len(todo))) as ex:
            for (p, st), secs in zip(todo, ex.map(lambda t: _probe_seconds(t[0]), todo)):
                _seconds_cache[(p, st.st_mtime_ns, st.st_size)] = secs
                known[os.path.relpath(p, project)] = [st.st_mtime_ns, st.st_size, round(secs, 4)]
        try:
            os.makedirs(os.path.join(project, "cache"), exist_ok=True)
            tmp = os.path.join(project, "cache", f"durations.json.{os.getpid()}.tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(known, f)
            replace_keeping_damaged(tmp, os.path.join(project, "cache", "durations.json"))
        except OSError:
            pass                                    # only a memory: the answers above are right either way


def slot_frames(shot: dict, fps: int = FPS) -> int:
    return max(0, round(shot["end"] * fps) - round(shot["start"] * fps))


def analyze(d: str, fps: int = FPS) -> dict:
    """The plan for every shot: {"rows": [...], "summary": {...}}. A row: shot, scene, start, end, slot_s, take (or None), approved, fit (saved), plan (computed), flags."""
    from .library import chosen_take, shot_state
    plan_name = "directed" if os.path.exists(os.path.join(d, "directed.json")) else "production"
    doc = _read(os.path.join(d, f"{plan_name}.json"), {"scenes": []}) or {"scenes": []}
    jobs = (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {"jobs": []}).get("jobs", [])
    state = shot_state(d)
    project = _read(os.path.join(d, "project.json"), {}) or {}
    rows = []
    shots = sorted(((sh, sc) for sc in doc.get("scenes", []) for sh in sc.get("shots", [])), key=lambda x: x[0]["start"])
    wanted = []
    for sh, _ in shots:
        t = chosen_take(d, sh["id"], plan_name, jobs, state)
        if t and t.get("media_kind") != "image" and t.get("provider") != "own" and inside(d, t.get("output")):
            wanted.append(inside(d, t["output"]))
    prefetch_seconds(d, wanted)
    for sh, sc in shots:
        sid = sh["id"]
        slot = slot_frames(sh, fps) / fps
        take = chosen_take(d, sid, plan_name, jobs, state)
        st = state.get(sid, {})
        row = {"shot": sid, "scene": sc.get("heading"), "start": sh["start"], "end": sh["end"], "slot_s": round(slot, 3), "take": None,
               "approved": bool(take and st.get("approved") == take["id"]), "locked": bool(st.get("locked")), "fit": clean(st.get("fit")), "plan": None, "leftover_s": 0.0, "flags": [], "decision": None}
        if take:
            path = inside(d, take["output"]) or os.path.join(d, "no-such-take")        # a take that is not inside the project is treated as unreadable, never opened
            image = take.get("media_kind") == "image"
            own_clip = take.get("provider") == "own" and not image
            secs = 0.0 if image else media_seconds(path, d)
            row["take"] = {"id": take["id"], "output": take["output"], "model": take.get("model"), "provider": take.get("provider"),
                           "kind": "image" if image else "own" if own_clip else take.get("kind", "video"), "seconds": round(secs, 3)}
            if image or own_clip:                      # a still moves for the whole shot, and your own short clip repeats: neither has a leftover to place
                row["plan"] = plan(slot, slot, None)
            elif secs <= 0:
                row["flags"].append("unreadable")
            else:
                eff, row["decision"] = effective_fit(st.get("fit"), sh, project, d)
                row["plan"] = plan(slot, secs, eff)
                row["lip_nudge"] = round(_num(st.get("lip_nudge", 0), -MAX_NUDGE, MAX_NUDGE, 0.0), 3)
                # footage you chose to skip (a start you picked, or the end) is not "left over"; only what no choice covers is
                pl = row["plan"]
                row["leftover_s"] = pl["unused_s"] if not eff else round(max(0.0, pl["unused_s"] - pl["in_s"]), 3) if eff["mode"] == "speed" else 0.0
                if row["leftover_s"] > TOLERANCE_S:
                    row["flags"].append("unused")
                if row["plan"]["frozen_s"] > TOLERANCE_S:
                    row["flags"].append("frozen")
            if not row["approved"] and len([j for j in jobs if j["shot_id"] == sid and j["state"] == "ready" and j.get("kind", "video") != "image"]) > 0:
                row["flags"].append("not_approved")
        else:
            row["flags"].append("no_take")
        rows.append(row)
    def total(key): return round(sum((r["plan"] or {}).get(key, 0.0) for r in rows if r["plan"]), 1)
    return {"rows": rows, "summary": {
        "shots": len(rows), "with_take": sum(1 for r in rows if r["take"]), "no_take": sum(1 for r in rows if "no_take" in r["flags"]),
        "unused_shots": sum(1 for r in rows if "unused" in r["flags"]), "unused_s": round(sum(r.get("leftover_s", 0.0) for r in rows if "unused" in r["flags"]), 1),
        "frozen_shots": sum(1 for r in rows if "frozen" in r["flags"]), "frozen_s": total("frozen_s"),
        "not_approved": sum(1 for r in rows if "not_approved" in r["flags"]), "unreadable": sum(1 for r in rows if "unreadable" in r["flags"])}}


# ---------------------------------------------------------------- changing it

def _shot_ids(d: str) -> set[str]:
    from .library import _plan_shot_ids
    return set(_plan_shot_ids(d))


@tracked("Take window", lambda d, shots, *a, **k: list(shots))
def set_fit(d: str, shots: list[str], fit: dict) -> dict:
    """Give these shots a take window. A locked shot is left alone (and reported)."""
    from .library import shot_state, set_shot
    f = clean(fit)
    if not f:
        raise SystemExit("Choose how the shot should use its take: start, end, from a time, or fit by speed.")
    known = _shot_ids(d)
    state = shot_state(d)
    done, skipped = [], []
    for sid in dict.fromkeys(shots):
        if sid not in known:
            raise SystemExit(f"There is no shot {sid}.")
        if state.get(sid, {}).get("locked"):
            skipped.append(sid)
            continue
        set_shot(d, sid, fit=f)
        done.append(sid)
    return {"set": done, "locked": skipped, "fit": f}


@tracked("Take window", lambda d, shots, *a, **k: list(shots))
def clear_fit(d: str, shots: list[str]) -> dict:
    from .library import shot_state, _write
    from .projectlock import locked
    with locked(d):
        s = shot_state(d)
        done = []
        for sid in dict.fromkeys(shots):
            if sid in s and "fit" in s[sid] and not s[sid].get("locked"):
                del s[sid]["fit"]
                done.append(sid)
        _write(os.path.join(d, "shots.json"), s)
        return {"cleared": done}


def suggest(d: str) -> dict:
    """A starting point for each shot with leftover footage: nothing is applied. For each, what each choice would show."""
    out = []
    for r in analyze(d)["rows"]:
        if "unused" not in r["flags"] or not r["take"]:
            continue
        slot, take = r["slot_s"], r["take"]["seconds"]
        out.append({"shot": r["shot"], "slot_s": slot, "take_s": take,
                    "choices": {m: plan(slot, take, {"mode": m}) for m in ("head", "tail", "speed")}})
    return {"shots": out}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-fit")
    ap.add_argument("action", choices=["list", "set", "clear", "suggest", "nudge", "measure"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        if not isinstance(x, dict):
            raise SystemExit("Bad request.")
        shots = x.get("shots") or []
        if not isinstance(shots, list) or not all(isinstance(s, str) for s in shots):
            raise SystemExit("Bad request.")
        if a.action == "list":
            res = analyze(a.project)
        elif a.action == "suggest":
            res = suggest(a.project)
        elif a.action == "measure":
            from .videomotion import lip_measure, lip_measure_vision
            res = (lip_measure_vision if x.get("eye") else lip_measure)(a.project, str(x.get("shot") or ""))
        elif a.action == "nudge":
            sid = str(x.get("shot") or "")
            res = set_nudge(a.project, sid, x.get("seconds")) if "seconds" in x else {"shot": sid, "seconds": get_nudge(a.project, sid)}
        elif a.action == "set":
            res = set_fit(a.project, shots, x.get("fit"))
        else:
            res = clear_fit(a.project, shots)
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
