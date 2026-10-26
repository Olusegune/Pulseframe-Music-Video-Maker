"""Check my video: every free check in one go, as one short list of what to fix.

It runs the Export Guardian's check before exporting (the song, every take readable, footage left out or held, shots with no take, takes nobody approved), the Pacing report (shots that hold
more than their time can carry), the Director's review (cuts that miss the beat, jump cuts, a payoff in the cut-away part of a take, continuity) and the Supervisor's serious findings. None
of them sends anything anywhere or costs anything. The result is a list, worst first: `fix` (the film cannot be made, or is wrong), `look` (worth a look) and `note` (for your information),
each with the shots it is about and where in the app to deal with it.

  python -m pulseframe_analysis.checkup run <project>
"""
from __future__ import annotations

import argparse
import json
import re
import sys

MAX_SHOTS = 12                       # shots named in one item (the rest are counted)
ORDER = {"fix": 0, "look": 1, "note": 2}
WHY = {"identity": "A character may look different", "jump cut": "Jump cut"}      # the review's short names, in words


def _item(item_id: str, kind: str, level: str, title: str, detail: str, shots: list[str] | None = None, open_: str | None = None, label: str | None = None) -> dict:
    shots = list(dict.fromkeys(shots or []))
    return {"id": item_id, "kind": kind, "level": level, "title": title, "detail": detail, "shots": shots[:MAX_SHOTS], "more": max(0, len(shots) - MAX_SHOTS),
            **({"open": open_, "label": label} if open_ else {})}


def _plural(n: int, one: str, many: str) -> str:
    return one if n == 1 else many


# ---------------------------------------------------------------- one part per kind of check

def _guardian(d: str) -> list[dict]:
    from . import guardian
    rep = guardian.check(d)
    out: list[dict] = []
    by: dict[str, list[dict]] = {}
    for f in rep["findings"]:
        by.setdefault(f["code"], []).append(f)
    for code, title in (("no_song", "The song is missing"), ("no_plan", "There is no shot plan yet")):
        for f in by.get(code, []):
            out.append(_item(code, "export", "fix", title, f["message"], None, "project", "Open Project"))
    bad = by.get("take_unreadable", [])
    if bad:
        out.append(_item("unreadable", "export", "fix", f"{len(bad)} {_plural(len(bad), 'take', 'takes')} can't be read", "The file is damaged or is not a video. The film cannot be made until they are made again or another take is chosen.",
                         [f["shot"] for f in bad], "shots", "Show the shots"))
    nt = by.get("no_take", [])
    if nt:
        out.append(_item("no_take", "export", "look", f"{len(nt)} {_plural(len(nt), 'shot has', 'shots have')} no take yet", "They would appear as storyboard cards in the film. Render them, or export a draft.",
                         [f["shot"] for f in nt], "queue", "Open the Render queue"))
    s = rep.get("summary") or {}
    if s.get("unused_shots"):
        out.append(_item("footage", "export", "look", f"{round(s['unused_s'])} s of footage you generated won't appear",
                         f"{s['unused_shots']} {_plural(s['unused_shots'], 'shot has', 'shots have')} a take longer than the shot and the film shows only part of it. Choose which part to use: the end of a take, a second you pick, or fit by speed.",
                         [f["shot"] for f in by.get("footage_unused", [])], "export", "Choose which part to use"))
    if s.get("frozen_shots"):
        out.append(_item("held", "export", "look", f"{s['frozen_shots']} {_plural(s['frozen_shots'], 'take is', 'takes are')} shorter than the shot",
                         f"The last picture is held for {s['frozen_s']:.1f} s in all. Make a longer take, or slow the shot to fit.", [f["shot"] for f in by.get("footage_frozen", [])], "export", "Open Export"))
    if s.get("not_approved"):
        out.append(_item("approve", "export", "note", f"{s['not_approved']} {_plural(s['not_approved'], 'shot uses', 'shots use')} the newest take because none was approved",
                         "That is fine if the newest is the one you want. Approve the takes you chose so a later render never replaces them.", [], "review", "Open Review"))
    return out


def _pacing(d: str) -> list[dict]:
    from . import pacing
    rep = pacing.report(d)
    crowded = [s for s in rep["shots"] if "too_many_beats" in s["issues"]]
    if not crowded:
        return []
    worst = max(crowded, key=lambda s: s.get("needs_s", 0) - s.get("seconds", 0))
    return [_item("crowded", "pacing", "look", f"{len(crowded)} {_plural(len(crowded), 'shot holds', 'shots hold')} more than {_plural(len(crowded), 'its', 'their')} time can carry",
                  f"A shot needs about 1.5 s for each thing in it. The worst is {worst['shot']}: {len(worst['beats'])} things in {worst['seconds']:.1f} s. Export suggests keeping the one that matters and asks for it alone in the next take.",
                  [s["shot"] for s in crowded], "export", "Use the suggestions")]


def _review(d: str) -> list[dict]:
    """The Director's review, with what the other parts already say left out, and findings of one kind about many shots ("S04-03: jump cut", "S07-07: jump cut") as one item."""
    from . import directors_review
    groups: dict[tuple, dict] = {}
    out = []
    for f in directors_review.review(d)["findings"]:
        if f["kind"] in ("footage_left_out", "too_many_beats"):      # the footage item and the pacing item say these
            continue
        level = "look" if f["level"] == "warn" else "note"
        m = re.match(r"^(S\d+-\d+): (.+)$", f["title"])
        if m:
            g = groups.setdefault((f["kind"], level, m.group(2)), {"f": f, "shots": [], "why": m.group(2)})
            g["shots"] += f.get("shots") or [m.group(1)]
            continue
        out.append(_item(f"review:{f['id']}", f["kind"], level, f["title"], f["detail"], f.get("shots") or [], "review_cut", "Open the Director's review" if f.get("proposal") else None))
    for (kind, level, why), g in groups.items():
        n = len(set(g["shots"]))
        label = WHY.get(why, f"{why[:1].upper()}{why[1:]}")
        title = f"{label} in {n} shots" if n > 1 else f"{g['shots'][0]}: {label.lower() if why not in WHY else label}"
        detail = g["f"]["detail"] + (" The others are the same kind of problem." if n > 1 else "")
        out.append(_item(f"review:{kind}:{why}", kind, level, title, detail, g["shots"], "review_cut", "Open the Director's review"))
    return out


def _cast(d: str) -> list[dict]:
    """Frames you added and asked to be generated that have nobody assigned: with no people and no references the model invents them."""
    from . import customframe
    bare = [s["id"] for s in customframe.state(d)["shots"] if s["generated"] and not s["performers"]]
    if not bare:
        return []
    return [_item("bare_frames", "cast", "look", f"{len(bare)} added {_plural(len(bare), 'frame has', 'frames have')} nobody assigned",
                  "Nobody and nothing is attached, so the video model would invent the people and the place (it may draw a family that is not yours). Open Insert a frame, and under the frame choose Same people and place as its neighbour. If it should show nobody, you can ignore this.",
                  bare, "frames", "Fix in Insert a frame")]


def _lipsync(d: str) -> list[dict]:
    """Shots whose mouth is synced to the vocal but whose chosen take window shows another part of the take: the mouth would be out of time."""
    from . import fit
    bad = fit.lip_issues(d)
    if not bad:
        return []
    shots = [b["shot"] for b in bad]
    worst = max(bad, key=lambda b: b["offset_s"])
    return [_item("lip_window", "lipsync", "look", f"{len(bad)} {_plural(len(bad), 'singing shot shows', 'singing shots show')} a part of its take that is out of time with the voice",
                  f"The recorded voice starts at the start of each take, so showing a later part (or changing the speed) puts the mouth out of time" + (f", by about {worst['offset_s']:.1f} s in {worst['shot']}" if worst["offset_s"] else "") +
                  ". Set these shots to start at the beginning of the take, or nudge the mouth on the Video tab.", shots, "export", "Choose which part to use")]


def _dance_motion(d: str) -> list[dict]:
    """Dance shots whose take in use hardly moves: the model made a held pose. A measurement of movement, so it says nothing about how good the dance is."""
    from . import videomotion
    still = videomotion.dance_motion(d)
    if not still:
        return []
    return [_item("dance_still", "dance", "look", f"{len(still)} dance {_plural(len(still), 'take barely moves', 'takes barely move')}",
                  "The take is almost a still picture, so nobody danced in it. Render it again (a simpler move, a shorter shot or a different model helps), or use the shot as a held pose.",
                  [s["shot"] for s in still], "shots", "Show the shots")]


def _actions(d: str) -> list[dict]:
    """Shots that list more actions than their time can show, or whose picture prompt describes only a later moment: the clip would start from the wrong place. Free; reads the plan."""
    from . import integrity
    flagged = integrity.coverage(d)["shots"]
    if not flagged:
        return []
    later = [c["shot"] for c in flagged if c["later"]]
    crowded = [c["shot"] for c in flagged if c["crowded"]]
    out = []
    if later:
        out.append(_item("actions", "integrity", "look", f"{len(later)} {_plural(len(later), 'shot starts', 'shots start')} from the wrong moment",
                         "The picture prompt describes only the last of the actions the shot lists, so the video model starts there and the first actions never happen. Use the Start and End frames, or split the shot by its actions, before you pay for video.",
                         later, "integrity", "Open Shot integrity"))
    if crowded:
        out.append(_item("crowded_actions", "integrity", "note", f"{len(crowded)} {_plural(len(crowded), 'shot lists', 'shots list')} more actions than {_plural(len(crowded), 'its', 'their')} time can show",
                         "About one action a second or less. A generated clip can carry two or three; the rest are skipped or rushed. Splitting a shot by its actions keeps all of them.", crowded, "integrity", "Open Shot integrity"))
    return out


def _voices(d: str) -> list[dict]:
    from . import singers
    return [_item(f["id"], "voices", f["level"], f["title"], f["detail"], f["shots"], "voices", "Open Voices") for f in singers.review(d)]


def _supervisor(d: str) -> list[dict]:
    from . import supervisor
    s = (supervisor.listing(d) or {}).get("summary") or {}
    n = int(s.get("major") or 0)
    if not n:
        return []
    return [_item("supervisor", "supervisor", "fix", f"{n} serious {_plural(n, 'finding is', 'findings are')} still open in the Supervisor", "These are things the Supervisor found that would show in the film.", [], "supervisor", "Open the Supervisor")]


def _dance(d: str) -> list[dict]:
    from . import dance_plan
    return [_item(f["id"], "dance", f["level"], f["title"], f["detail"], f["shots"], "dance", "Open Dance Studio") for f in dance_plan.review(d)]


def _look(d: str) -> list[dict]:
    """The free look check over the keyframes (cast, noise, waxy skin, shots that stand out): what is still wrong is raised before video is paid for."""
    from . import keyframecheck
    try:
        r = keyframecheck.check(d)
    except SystemExit:
        return []
    return [_item(f"look:{f['id']}", "look", "look", f["title"], f["advice"], f["shots"], "keyframes", "Open Select & review")
            for f in r["findings"] if not f["applied"]]


PARTS = (("Export check", _guardian), ("Pacing", _pacing), ("Director's review", _review), ("Dance", _dance), ("Dance takes", _dance_motion), ("Shot actions", _actions), ("Added frames", _cast), ("Look of the keyframes", _look), ("Voices", _voices), ("Lip-sync", _lipsync), ("Supervisor", _supervisor))


def run(d: str) -> dict:
    """Every free check, as one list. A check that cannot run is reported in `ran` and does not stop the others."""
    items: list[dict] = []
    ran: list[dict] = []
    for name, fn in PARTS:
        try:
            found = fn(d)
            items += found
            ran.append({"name": name, "ok": True, "found": len(found)})
        except SystemExit as e:
            ran.append({"name": name, "ok": False, "error": str(e)})
        except Exception as e:                           # noqa: BLE001  one check failing must not hide what the others found
            ran.append({"name": name, "ok": False, "error": f"{type(e).__name__}: {e}"})
    items.sort(key=lambda i: ORDER[i["level"]])
    counts = {lv: sum(1 for i in items if i["level"] == lv) for lv in ORDER}
    return {"items": items, "summary": counts, "ran": ran, "clean": not items}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-checkup")
    ap.add_argument("action", choices=["run"])
    ap.add_argument("project")
    a = ap.parse_args(argv)
    try:
        res = run(a.project)
        from .guide import record_check
        record_check(a.project, res["summary"])
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:                               # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
