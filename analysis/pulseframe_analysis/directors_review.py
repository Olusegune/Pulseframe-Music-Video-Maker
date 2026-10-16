"""The Director's Review: a look at the whole cut as a viewer would see it, with fixes the filmmaker can accept one by one.

It reads what the project already knows (the song's beats, sections and energy; every shot's time, beats, framing, take and take window; the continuity rules) and reports what
is likely to read badly: cuts that miss the beat, a change of section that cuts hard, a climax that is no faster than the verse, a shot asked to do more than its time holds,
footage the film leaves out, and the continuity notes. Everything is checked by rules, free and offline; nothing is rendered, charged or changed.

A finding that has a fix carries a `proposal` (one of the agent tools). `propose` files those as suggestions for the filmmaker, who applies or rejects each in Agent suggestions;
that is the only way anything here changes the project, and it is one undoable step per suggestion.

  python -m pulseframe_analysis.directors_review <review|propose> <project> [--data JSON]
"""
from __future__ import annotations

import argparse
import bisect
import json
import os
import statistics
import sys

OFF_BEAT_S = 0.15            # a cut this far from the nearest beat is felt as late or early
ENERGY_JUMP = 3              # a change of this much (of 10) between sections is a change worth marking
SAME_FRAMING_RUN = 4         # this many shots in a row at the same size and angle is a stare
LEVEL = {"warn": 0, "info": 1}


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _section_at(sections: list[dict], t: float) -> dict | None:
    for s in sections:
        if s["start"] <= t < s["end"]:
            return s
    return sections[-1] if sections and t >= sections[-1]["end"] else None


def review(d: str) -> dict:
    from . import fit, pacing
    from .library import _plan, shot_state
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    plan = _plan(d)[1]
    state = shot_state(d)
    beats = sorted(float(b) for b in sm.get("beats") or [])
    sections = [s for s in sm.get("sections") or [] if "start" in s and "end" in s]
    shots = sorted(((sh, sc) for sc in plan.get("scenes", []) for sh in sc.get("shots", [])), key=lambda x: x[0]["start"])
    rows = {r["shot"]: r for r in fit.analyze(d)["rows"]}
    findings: list[dict] = []

    def add(kind, level, title, detail, shots_=None, proposal=None, **extra):
        fid = f"{kind}:{','.join(shots_ or [])[:60] or 'film'}"
        findings.append({"id": fid, "kind": kind, "level": level, "title": title, "detail": detail, "shots": shots_ or [], **({"proposal": proposal} if proposal else {}), **extra})

    # 1. cuts that miss the beat
    if beats:
        late = []
        for sh, _ in shots[1:]:
            i = bisect.bisect_left(beats, sh["start"])
            near = min((abs(beats[j] - sh["start"]) for j in (i - 1, i) if 0 <= j < len(beats)), default=0.0)
            if near > OFF_BEAT_S:
                late.append((near, sh["id"]))
        if late:
            late.sort(reverse=True)
            add("off_beat", "warn" if len(late) > max(3, len(shots) // 5) else "info", f"{len(late)} cut{'s' if len(late) != 1 else ''} land off the beat",
                "A cut a little before or after the beat reads as a stumble. The worst: " + ", ".join(f"{sid} ({n * 1000:.0f} ms)" for n, sid in late[:5]) + ".",
                [sid for _, sid in late[:5]])

    # 2. a hard cut where the music changes character
    first_in_section: dict[int, dict] = {}
    for sh, _ in shots:
        s = _section_at(sections, sh["start"])
        if s is not None:
            first_in_section.setdefault(id(s), sh)
    for prev, nxt in zip(sections, sections[1:]):
        try:
            jump = float(nxt.get("energy", 0)) - float(prev.get("energy", 0))
        except (TypeError, ValueError):
            continue
        sh = first_in_section.get(id(nxt))
        if sh and abs(jump) >= ENERGY_JUMP and (state.get(sh["id"], {}).get("transition") or "cut") == "cut":
            rising = jump > 0
            kind = "white" if rising else "dissolve"
            add("section_change", "info", f"{nxt.get('group') or nxt.get('label')} {'lifts' if rising else 'drops'} the energy, and the film cuts hard",
                f"At {sh['start']:.1f} s the music goes from energy {prev.get('energy')} to {nxt.get('energy')} ({'up' if rising else 'down'}). " +
                ("A flash of white lands the lift." if rising else "A slow dissolve lets the drop be felt."), [sh["id"]],
                {"tool": "set_transition", "args": {"shots": [sh["id"]], "kind": kind, "reason": f"The music {'lifts' if rising else 'drops'} here."}, "label": f"{'Flash of white' if rising else 'Cross-dissolve'} into {sh['id']}"})

    # 3. the climax should be the most intense cutting of the film
    if sections and len(shots) > 6:
        peak = max(float(s.get("energy", 0)) for s in sections)
        tops = [s for s in sections if float(s.get("energy", 0)) == peak]
        top = next((s for s in reversed(tops) if "CHORUS" in str(s.get("label", "")).upper() or "DROP" in str(s.get("label", "")).upper()), tops[-1])       # of equally strong sections, the last chorus
        inside = [sh for sh, _ in shots if top["start"] <= sh["start"] < top["end"]]
        rest = [sh for sh, _ in shots if sh not in inside]
        if inside and rest:
            m_in = statistics.mean(float(s["end"]) - float(s["start"]) for s in inside)
            m_rest = statistics.mean(float(s["end"]) - float(s["start"]) for s in rest)
            if m_in >= m_rest * 0.95:
                add("climax_pace", "info", f"The high point ({top.get('group') or top.get('label')}) is cut no faster than the rest",
                    f"Its shots average {m_in:.1f} s against {m_rest:.1f} s for the rest of the film. Shorter shots, a punchier transition or a take that lands on the accents would lift it.",
                    [s["id"] for s in inside[:6]])

    # 4. the same size and angle many times in a row
    run: list[dict] = []
    for sh, _ in shots + [({"id": "", "framing": None}, None)]:
        f = str(sh.get("framing") or "").lower().strip()
        if run and f and f == str(run[-1].get("framing") or "").lower().strip():
            run.append(sh)
            continue
        if len(run) >= SAME_FRAMING_RUN:
            add("same_framing", "info", f"{len(run)} shots in a row have the same framing", "Vary the size or angle somewhere in the run: " + ", ".join(s["id"] for s in run[:6]) + ".", [s["id"] for s in run[:6]])
        run = [sh] if f else []

    # 5. a shot asked to do more than its time holds, and footage the film leaves out
    pr = pacing.report(d)
    for s in pr["shots"]:
        if "too_many_beats" in s["issues"] and s.get("advice"):
            a = s["advice"]
            add("too_many_beats", "warn", f"{s['shot']} holds more than {s['seconds']:.1f} s can carry", a["message"], [s["shot"]],
                {"tool": "focus_on_beat", "args": {"shot": s["shot"], "beat": a["focus_beat"], "reason": "A shot needs about 1.5 s for each thing that happens in it."}, "label": f"Keep only: {a['focus_text'][:60]}"})
    left = []
    for sh, _ in shots:
        r = rows.get(sh["id"])
        if not r or "unused" not in r["flags"] or any(f["id"] == f"too_many_beats:{sh['id']}" for f in findings):
            continue
        beats_ = pacing.beats_of(sh)
        payoff = bool(beats_ and pacing.TRANSFORM.search(beats_[-1]))
        left.append((r["leftover_s"], sh, r, payoff))
        if payoff:                                       # the last beat is the point of the shot: showing the end of the take can keep it
            add("payoff_cut_away", "warn", f"{sh['id']}: the end of the take may hold the payoff",
                f"The take runs {r['take']['seconds']:.1f} s and the shot {r['slot_s']:.1f} s; the film shows it from the start, and the last beat (\"{beats_[-1][:80]}\") looks like the payoff.",
                [sh["id"]], {"tool": "set_take_window", "args": {"shots": [sh["id"]], "fit": {"mode": "tail"}, "reason": "The last beat is the payoff."}, "label": "Show the end of the take"})
    quiet = [x for x in left if not x[3]]
    if quiet:
        quiet.sort(key=lambda x: x[0], reverse=True)
        total = sum(x[0] for x in quiet)
        add("footage_left_out", "warn" if total >= 10 else "info", f"{len(quiet)} shot{'s' if len(quiet) != 1 else ''} leave footage out ({total:.0f} s in all)",
            "Each take runs longer than its shot and the film shows it from the start. Export > Choose which part to use lets you show the end, a start you choose, or fit by speed. The most: "
            + ", ".join(f"{x[1]['id']} ({x[0]:.1f} s)" for x in quiet[:5]) + ".", [x[1]["id"] for x in quiet[:5]])

    # 6. the continuity rules and the Director's own cautions
    try:
        from . import continuity
        for i in continuity.check(d).get("issues", [])[:40]:
            add("continuity", "warn" if i.get("severity") == "warning" else "info", f"{i['shot']}: {i['kind']}", f"{i['detail']} {i.get('fix', '')}".strip(), [i["shot"]])
    except Exception:                                   # noqa: BLE001  a project without continuity data simply has none of these
        pass
    for sh, _ in shots:
        for fl in sh.get("flags") or []:
            add("director_caution", "info", f"{sh['id']}: {fl}", "Noted when the shot list was made.", [sh["id"]])

    findings.sort(key=lambda f: (LEVEL.get(f["level"], 2), f["kind"], f["id"]))
    seen, out = set(), []
    for f in findings:
        if f["id"] not in seen:
            seen.add(f["id"])
            out.append(f)
    return {"findings": out, "summary": {"shots": len(shots), "findings": len(out), "with_fix": sum(1 for f in out if f.get("proposal")), "warnings": sum(1 for f in out if f["level"] == "warn")}}


def propose(d: str, ids: list[str] | None = None, who: str = "director") -> dict:
    """File the fixes as suggestions for the filmmaker (nothing is applied). `ids`: which findings; None: every finding that has a fix."""
    from . import agentapi
    made, skipped = [], []
    for f in review(d)["findings"]:
        if not f.get("proposal") or (ids is not None and f["id"] not in ids):
            continue
        try:
            r = agentapi.call(d, f["proposal"]["tool"], f["proposal"]["args"], mode="propose", who=who)
            made.append({"finding": f["id"], "proposal": r["proposal"]})
        except agentapi.ToolError as e:
            skipped.append({"finding": f["id"], "why": str(e)})
    return {"proposed": made, "skipped": skipped}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-review")
    ap.add_argument("action", choices=["review", "propose"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        if not isinstance(x, dict):
            raise SystemExit("Bad request.")
        if a.action == "review":
            res = review(a.project)
        else:
            ids = x.get("ids")
            if ids is not None and not (isinstance(ids, list) and all(isinstance(i, str) for i in ids) and len(ids) <= 200):
                raise SystemExit("Bad request.")
            res = propose(a.project, ids)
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
