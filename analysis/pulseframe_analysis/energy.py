"""Music energy: one short line of direction that makes a performer move and feel like the song does.

The acting, micro-animation and dance engines write long blocks that a model with a short prompt limit (Kling takes 2,500 characters) drops to make room for the look, so the
video came back slow and blank. This line is small, is built from the song itself (tempo, how loud the section is, the words being sung) and is never dropped.

The filmmaker's choices still win: a shot, scene or character set to Restrained or Dramatic, or a shot whose own words ask for stillness, gets a line about feeling instead of energy.

Project setting `music_energy` in project.json: "auto" (default), "max" or "off". Free and local; nothing here sends anything.
"""
from __future__ import annotations

import os
import re

from . import emotion
from .jsoncache import read_only

CHOICES = ("auto", "max", "off")
HOOK = re.compile(r"chorus|hook|refrain|drop", re.I)
RAP = re.compile(r"\brap\w*|\bspit\w*|\bflows?\b", re.I)
PLAYS = re.compile(r"\b(pipa|lute|guitar|drum\w*|piano|violin|bass|sax\w*|trumpet|flute|cello|keys|strings|instrument)\b", re.I)
# a picture of one detail (strings, a hand, an eye) has no body to bounce
INSERT = re.compile(r"\b(macro|extreme close[- ]?up of|insert|detail of)\b", re.I)
MOVES = re.compile(r"\b(fl(?:y|ies|ying)|soar\w*|glid\w*|leap\w*|jump\w*|run\w*|sprint\w*|fall\w*|spin\w*|climb\w*|ride\w*|rides)\b", re.I)
# the feeling in the words being sung, so the face is not the same in every shot
FEELINGS = (
    (r"\b(cry|cried|tears?|pain|hurt|lost|alone|broke\w*|miss(?:ing)?|goodbye)\b", "raw hurt: brows knit, eyes shine, then the chin lifts"),
    (r"\b(fight|war|enemy|never|burn\w*|break|kill|rage|back down)\b", "fierce defiance: a hard stare, flared nostrils, teeth showing on the stressed words"),
    (r"\b(love|heart|hold|kiss|home|mama|baby)\b", "open warmth: soft eyes, a real smile that reaches them"),
    (r"\b(star\w*|dream\w*|rise|risin\w*|fly\w*|sky|light|universe|galax\w*|cosmic|shine|king|crown|reign|power|rule)\b", "triumphant swagger: eyes lit with wonder, a proud grin, chin up"),
)
DEFAULT_FEELING = "total confidence: lively brows and eyes, a half grin that comes and goes"
GESTURES = (
    "one hand chops the air on every stressed word",
    "both hands open wide on the big word, then snap back in",
    "points straight down the lens, then sweeps an arm across the frame",
    "a fist pumps with the beat and the shoulders roll",
)


def choice(project: dict) -> str:
    v = project.get("music_energy")
    return v if v in CHOICES else "auto"


def _section(song: dict, t: float) -> dict:
    return next((s for s in song.get("sections") or [] if s.get("start", 0) <= t < s.get("end", 0)), {})


def _feeling(words: str) -> str:
    return next((text for rx, text in FEELINGS if re.search(rx, words, re.I)), DEFAULT_FEELING)


def read(d: str, shot: dict, spoken: bool = False) -> dict | None:
    """{level: high | lively | feeling, text, why} for a shot with people in it, or None when it should be left alone."""
    project = read_only(os.path.join(d, "project.json"), {}) or {}
    wanted = choice(project)
    performers = shot.get("performers") or []
    if wanted == "off" or not performers or spoken or INSERT.search(emotion.shot_text(shot)):
        return None
    song = read_only(os.path.join(d, "songmap.json"), {}) or {}
    if not song.get("bpm"):
        return None
    from .performance import resolve
    profile, source = resolve(project, shot)
    mid = (float(shot["start"]) + float(shot["end"])) / 2
    section = _section(song, mid)
    loud = float(section.get("energy") or 5)
    name = f"{section.get('label') or ''} {section.get('group') or ''}"
    lines = [str(x.get("text") or "") for x in song.get("lyrics") or []
             if x.get("start") is not None and x["start"] < shot["end"] and (x.get("end") or x["start"]) > shot["start"]]
    words = " ".join(shot.get("lyrics") or lines)
    own = emotion.shot_text(shot)
    who = performers[0]
    bpm = round(float(song["bpm"]))
    # a choice made for this shot, scene or person is theirs; a project-wide "natural" is only the starting value, not a request to stand still
    held = (source != "project" and profile in ("restrained", "dramatic")) or profile == "restrained"
    quiet = emotion.RESTRAIN.search(own) or emotion.STORY.search(own)
    if wanted != "max" and (held or quiet or loud <= 3):
        return {"level": "feeling", "why": "this shot is played from the inside",
                "text": f"Acting: {who} feels every word. The expression visibly changes during the shot ({_feeling(words)}), the eyes move and think, the breath shows, "
                        "and one clear movement carries the feeling. Alive from the first frame, never a blank stare or a frozen pose."}
    sings = bool(words)
    high = wanted == "max" or profile == "energetic" or loud >= 7 or bool(HOOK.search(name)) or bool(RAP.search(own))
    gesture = GESTURES[sum(map(ord, str(shot.get("id")))) % len(GESTURES)]
    if MOVES.search(own):
        text = (f"Energy ({bpm} BPM): {who} moves fast and with force, driving through the frame, body and clothes whipping with the speed, the camera chasing the movement. "
                f"Face: {_feeling(words)}. Real-time speed, never slow motion, never hovering in place.")
    elif PLAYS.search(own) and not re.search(r"\b(sing\w*|rap\w*)\b", own, re.I):
        text = (f"Energy ({bpm} BPM): {who} plays hard and with joy, hands striking in time, the whole upper body swaying and dipping with each beat, head moving, "
                "eyes closing then flashing open. Real-time speed, never slow motion.")
    elif sings:
        verb = "raps" if RAP.search(own) or re.search(r"verse|hook", name, re.I) else "sings"
        size = "like a headline act at full power" if high else "with drive and feeling"
        text = (f"Energy ({bpm} BPM): {who} {verb} {size}, bouncing on every beat, head nodding, shoulders working, {gesture}, leaning into the camera. "
                f"Face: {_feeling(words)}, changing with each line. Real-time speed, never slow motion, never a still pose or blank face.")
    else:
        text = (f"Energy ({bpm} BPM): {who} moves on the beat with clear attitude, weight shifting and head moving in time, {'a big decisive movement' if high else 'a clear confident movement'}, "
                "the expression changing during the shot. Real-time speed, never slow motion, never a frozen pose.")
    return {"level": "high" if high else "lively", "text": text, "why": f"{section.get('group') or section.get('label') or 'this part'} of a {bpm} BPM song"}
