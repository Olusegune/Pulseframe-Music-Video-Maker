"""Performance review: findings about the acting that the Supervisor lists next to its technical ones. Free, on this computer, nothing sent.

Every finding says what it is:
  technical   Something that can be shown from the project's own numbers: a beat that runs past the cut, a shot marked as singing with no vocal under it, dance direction on a shot played as stillness.
  artistic    A judgement a filmmaker may reasonably overrule: no acting where the song turns, acting much bigger or smaller than the feeling there, a sudden jump in how big a person plays across a cut.
Each carries the reason in plain words and a suggested fix. This is a set of checks on direction and timing. It does NOT measure whether a performance is emotionally authentic, and it does NOT compare
faces: whether a person still looks like themselves from shot to shot needs a look at the pictures, and the one note about that says so.

A project that never used the Performance Director (no beats, emotion map, profiles or chosen moments) gets no findings from here.

  python -m pulseframe_analysis.performance_director review <project>
"""
from __future__ import annotations

from .acting import _txt

JUMP = 6                   # a change in how big a person plays that is large enough to read as a reset
BIG_GAP, SMALL_GAP = 4, 5  # how far above, or below, the feeling a beat has to be before it is mentioned
HANG = 0.5                 # seconds a beat may run past the cut before it is cut off


def _shots(d: str) -> list[dict]:
    from . import performance_craft as craft
    return sorted((s for s in craft._all_shots(d) if "start" in s and "end" in s), key=lambda s: (float(s["start"]), s["id"]))


def _clock(t: float) -> str:
    return f"{int(t // 60)}:{t % 60:04.1f}"


def used(d: str) -> bool:
    from . import performance_director as pd
    s = pd.load(d)
    return bool(s["beats"] or s["emotion_map"] or s["profiles"] or s["modes"])


def _on_screen(shot: dict, who: str) -> bool:
    return not who or who in [x for x in shot.get("performers") or [] if isinstance(x, str)]


def findings(d: str) -> list[dict]:
    """[{shot, nature: 'technical'|'artistic'|'not measured', severity, title, detail, fix, basis}], most important first."""
    from . import performance_craft as craft, performance_director as pd
    if not used(d):
        return []
    s = pd.load(d)
    shots = _shots(d)
    out: list[dict] = []

    def add(shot, nature, severity, title, detail, fix, basis):
        out.append({"shot": shot, "nature": nature, "severity": severity, "title": title, "detail": detail, "fix": fix, "basis": basis})

    def shot_at(t: float) -> dict | None:
        return next((x for x in shots if float(x["start"]) <= t < float(x["end"])), None)

    # a beat that runs past the shot it starts in, into a shot the person is not in
    for b in s["beats"]:
        sh = shot_at(b["t"])
        if not sh or not _on_screen(sh, b["character"]):
            continue
        end = b["t"] + b["duration"]
        over = end - float(sh["end"])
        if over > HANG:
            nxt = next((x for x in shots if float(x["start"]) >= float(sh["end"]) - 0.05 and float(x["start"]) < end and x["id"] != sh["id"]), None)
            if nxt is None or not _on_screen(nxt, b["character"]):
                add(sh["id"], "technical", "minor", "Acting beat runs past the cut",
                    f"{b['character'] or 'The beat'}'s beat at {_clock(b['t'])} lasts {b['duration']:g} s, but the shot ends {_clock(float(sh['end']))}, so the last {over:.1f} s is never seen "
                    "(the action would resolve after the cut).",
                    f"Shorten the beat to end by {_clock(float(sh['end']))}, or move the cut later.", f"beat:{b['id']}:{sh['id']}:{round(over, 1)}")

    # the kind of moment against the sound
    for sh in shots:
        m = craft.mode_for_shot(d, sh)
        if m["source"] != "you":
            continue
        heard, _ = craft._vocal_share(d, sh)
        if m["mode"] in ("sing_camera", "sing_world") and not heard:
            add(sh["id"], "technical", "minor", "Marked as singing, but no vocal is under this shot",
                f"You chose “{m['label']}” for {sh['id']}, and no lyric is sung between {_clock(float(sh['start']))} and {_clock(float(sh['end']))}, so the mouth would move over nothing.",
                "Choose “Instrumental storytelling” or “Acting” for this shot, or move the shot to a sung line.", f"sing:{sh['id']}")
        if m["mode"] in ("instrumental", "still") and heard:
            from .render import singing
            if singing(d, sh, pd._plan(d)):
                add(sh["id"], "technical", "minor", "A vocal is heard and someone on screen would sing it",
                    f"You chose “{m['label']}” for {sh['id']}, but a lyric is sung under it and a person on screen is set to sing it.",
                    "Mark the shot “off” for singing (a voice-over), or choose “Sings inside the story”.", f"mouth:{sh['id']}")
        if m["mode"] in craft.NO_DANCE:
            from .onboarding import movement_for
            if movement_for(d, {**sh}, "video"):
                add(sh["id"], "technical", "major" if m["mode"] in ("still", "instrumental") else "minor", "Dance direction on a shot played without dancing",
                    f"{sh['id']} is set to “{m['label']}”, but choreography is still going into its prompt, so the model is asked to dance.",
                    "Mark this shot “never dance” (Less dancing), or choose “Choreographed dance” for it.", f"dance:{sh['id']}")

    # the song turns and nobody acts
    for seg in s["emotion_map"]:
        if not (seg["turning_point"] or seg["tension"] >= 8) or seg["end"] - seg["start"] < 3.0:
            continue
        if any(b["t"] < seg["end"] and b["t"] + b["duration"] > seg["start"] for b in s["beats"]):
            continue
        sh = shot_at((seg["start"] + seg["end"]) / 2) or shot_at(seg["start"])
        if sh:
            why = "a turning point" if seg["turning_point"] else f"very tense ({seg['tension']}/10)"
            add(sh["id"], "artistic", "minor", "No acting beat where the song turns" if seg["turning_point"] else "No acting beat at a moment of high tension",
                f"{_clock(seg['start'])}–{_clock(seg['end'])} is {why} ({seg['felt'] or 'felt'}), and no beat is written for it. A quiet held look is a valid choice.",
                "Add a beat here, even a held stillness, or leave it if the song carries the moment on its own.", f"turn:{seg['id']}")

    # how big the acting is against how big the feeling is
    for b in s["beats"]:
        seg = next((x for x in s["emotion_map"] if x["start"] <= b["t"] < x["end"]), None)
        sh = shot_at(b["t"])
        if not seg or not sh:
            continue
        if b["intensity"] - seg["intensity"] >= BIG_GAP:
            add(sh["id"], "artistic", "minor", "Acting bigger than the feeling",
                f"The beat at {_clock(b['t'])} is played at {b['intensity']}/10 while the emotion map puts the feeling there at {seg['intensity']}/10.",
                "Play it smaller (Less exaggerated), or raise the feeling in the emotion map if it is stronger than you wrote.", f"big:{b['id']}")
        elif seg["intensity"] - b["intensity"] >= SMALL_GAP and seg["tension"] >= 7:
            add(sh["id"], "artistic", "info", "Acting much quieter than a tense moment",
                f"The beat at {_clock(b['t'])} is played at {b['intensity']}/10 in a moment the emotion map rates {seg['intensity']}/10 with high tension. That can be deliberate (held back).",
                "Keep it if the stillness is the point; otherwise let it show a little more (More emotionally expressive).", f"small:{b['id']}")

    # a sudden jump in how big a person plays, within a scene or across a cut
    by_person: dict[str, list[dict]] = {}
    for b in s["beats"]:
        by_person.setdefault(b["character"], []).append(b)
    for who, bs in by_person.items():
        for a, c in zip(bs, bs[1:]):
            if c["t"] - (a["t"] + a["duration"]) > 2.0 or abs(c["intensity"] - a["intensity"]) < JUMP:
                continue
            if any(x["turning_point"] and x["start"] < c["t"] and x["end"] > a["t"] for x in s["emotion_map"]):
                continue                                       # the song turns here: a change is the point
            sa, sc = shot_at(a["t"]), shot_at(c["t"])
            if not sc:
                continue
            across = sa is not None and sa["id"] != sc["id"]
            add(sc["id"], "artistic", "minor", "Emotional jump across the cut" if across else "Sudden change in how big the acting is",
                f"{who or 'The performance'} goes from {a['intensity']}/10 at {_clock(a['t'])} to {c['intensity']}/10 at {_clock(c['t'])} with no turning point in the emotion map between them.",
                "Add a beat that bridges them, mark the moment as a turning point, or bring the two closer.", f"jump:{a['id']}:{c['id']}")

    # what is not measured, said once
    if s["beats"] and shots:
        add(shots[0]["id"], "not measured", "info", "Faces are not compared automatically",
            "Whether each person still looks like themselves from shot to shot is not measured here: it needs a look at the pictures. The Continuity check and your own eye are the evidence.",
            "Compare the approved keyframes side by side (Keyframes) before spending on video.", "not-measured:identity")
    order = {"major": 0, "minor": 1, "info": 2}
    out.sort(key=lambda f: (order[f["severity"]], f["shot"]))
    return [{**f, "detail": _txt(f["detail"], 400), "fix": _txt(f["fix"], 300)} for f in out]
