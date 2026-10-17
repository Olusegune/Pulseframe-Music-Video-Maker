"""The 8-count sheet: the designed dance written out the way a choreographer or a dance captain reads it, to rehearse from or to hand to real dancers.

For each section: the group's shape and how they relate. For each shot: when it starts, who is in it, and each move with the time it begins, its 8 counts, its start and end pose and (if the
filmmaker attached one) its reference clips. It is plain Markdown saved in the project as `dance_sheet.md`, so any editor, a print dialog or a phone can open it. Free and local.
"""
from __future__ import annotations

import os

from . import moves as lib
from .choreo import _plan, _read
from .onboarding import choreo_get


def _t(x: float) -> str:
    return f"{int(x // 60)}:{x % 60:05.2f}"


def build(d: str) -> str:
    plan = choreo_get(d).get("plan") or {}
    if plan.get("source") != "library" or not plan.get("shots"):
        raise SystemExit("Design the dance in Dance Studio first; the sheet is written from it.")
    _, production = _plan(d)
    shots = {s["id"]: s for sc in production.get("scenes", []) for s in sc.get("shots", [])}
    bpm = float(plan.get("bpm") or 120)
    eight = 8 * 60 / bpm
    attached = lib.refs(d)
    title = (_read(os.path.join(d, "project.json"), {}) or {}).get("title") or "Untitled"
    sig = lib.get(d, plan.get("signature", ""))
    lines = [f"# {title}: 8-count dance sheet", "",
             f"- Tempo: {bpm:.0f} BPM. One 8-count is {eight:.2f} s.",
             f"- Signature move (the chorus): {sig['name'] if sig else 'none'}",
             f"- Traditions: {', '.join(plan.get('traditions') or []) or 'any that fit the tempo'}",
             "- Descriptions are drafted from general knowledge, not reviewed by dancers of each tradition. Check them with a dancer before teaching them.", ""]
    sections = {s["name"]: s for s in plan.get("sections") or []}
    last_section = None
    for sid in sorted(plan["shots"], key=lambda i: shots.get(i, {}).get("start", 1e9)):
        sh, sp = shots.get(sid), plan["shots"][sid]
        if not sh:
            continue
        sec_name = _section_name(plan, sh, d)
        if sec_name != last_section:
            info = sections.get(sec_name, {})
            lines += [f"## {sec_name}", f"Energy {info.get('energy', '?')} of 10. " + (f"Group {info.get('formation', '')}, {info.get('relation', '')}." if info.get("formation") else ""), ""]
            last_section = sec_name
        who = ", ".join(sh.get("performers") or []) or "the performer"
        lines.append(f"### {sid}  ({_t(sh['start'])} to {_t(sh['end'])}, {who})")
        for k, mid in enumerate(sp.get("moves") or []):
            m = lib.get(d, mid) or {"name": mid, "start_pose": "", "motion": "", "end_pose": ""}
            lines += [f"**Move {k + 1}: {m['name']}**  begins {_t(sh['start'] + k * eight)}, counts 1 to 8",
                      f"- Start: {m['start_pose']}", f"- Do: {m['motion']}", f"- End: {m['end_pose']}"]
            for r in attached.get(mid, []):
                lines.append(f"- Reference: {r['file']}" + (f" ({r['note']})" if r.get("note") else ""))
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def _section_name(plan: dict, shot: dict, d: str) -> str:
    from .choreo import numbered_sections, section_at
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    return (section_at(numbered_sections(sm), (shot["start"] + shot["end"]) / 2) or {}).get("name", "Song")


def write(d: str) -> dict:
    text = build(d)
    path = os.path.join(d, "dance_sheet.md")
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)
    return {"path": path, "file": "dance_sheet.md", "shots": text.count("\n### "), "moves": text.count("**Move ")}
