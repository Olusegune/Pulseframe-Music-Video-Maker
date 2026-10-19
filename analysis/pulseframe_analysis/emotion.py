"""Emotional direction: what a scene or shot is about, and so how much it should move. A danceable song is not a dance video.

The dance planner used to give a move to every shot from the tempo and the song's energy alone, so a quiet embrace in a memory got a soca jump. This reads the STORY first: the shot's own words
(someone kneels, waits, argues, remembers, holds a child) against the words that really ask for dancing, what the screenplay says outright ("no flashy transitions", "the music carries the
moment", "hold on the embrace"), whether the words under the shot are spoken, the acting profile chosen for it (restrained, natural, dramatic...), and only then how loud the song is there.

What the filmmaker decided always wins, in this order:
  1. a shot marked to dance, or not to dance, in its Acting panel               2. the screenplay's own words about this shot or scene
  3. the acting profile of the shot, scene, character or project                4. the shot's words against the dance words
  5. how energetic the section is and whether it is a chorus, a hook or a drop

Every answer carries its reasons in words, so the app can say why. Free and local; nothing here sends anything.
"""
from __future__ import annotations

import re

# what the shot is: the quiet, human, story-bearing moments
STORY = re.compile(r"\b(embrac\w*|hug\w*|kneel\w*|argu\w*|cr(?:y|ies|ied|ying)|tears?|weep\w*|remember\w*|memor(?:y|ies)|flashback|listen\w*|wait\w*|whisper\w*|silen(?:t|ce)|alone|conversation|"
                   r"confess\w*|apolog\w*|grie\w*|mourn\w*|tense|frighten\w*|afraid|fear\w*|anxious|anxiety|trauma\w*|comfort\w*|prayer|prays?|journal\w*|therap\w*|counsel\w*|"
                   r"doorway|hallway|packs?|packing|suitcase|bag slips|rests? (?:his|her|their) head|sits? (?:down|beside|near|on the floor)|hold(?:s|ing)? (?:on|his|her)|reconcil\w*|forgive\w*|"
                   r"vulnerab\w*|ashamed|shame|lonely|abandon\w*|goodbye|farewell|funeral|hospital|bedside|dies|death|breakdown|trembl\w*|hands shak\w*)\b", re.I)
# the screenplay saying how a shot or scene should be played
RESTRAIN = re.compile(r"\b(no flashy\w*|no quick \w+|no dancing|do not dance|don'?t dance|without dancing|no choreograph\w*|restrained|understated|naturalistic|the music carries (?:the|this) moment|"
                      r"let the music carry|hold on the \w+|hold the \w+|no cutaways?|no musician cutaways?|stillness|minimal movement|slow(?:ly)? pushes? in|quiet moment)\b", re.I)
DANCE_ASK = re.compile(r"\b(danc\w*|choreograph\w*|groov\w*|shimmy\w*|twirl\w*|strut\w*|footwork|formation|routine|step[- ]touch|bounc\w* to the (?:beat|music))\b", re.I)
QUIET_PROFILES = {"restrained", "natural"}
LOUD_PROFILES = {"energetic", "expressive"}
HOOK = re.compile(r"chorus|hook|refrain|drop|bridge|break", re.I)
MIN_ENERGY_RESTRAINED = 7.5      # on 2..9: a restrained project dances only in a section this loud, and only when nothing in the shot is quiet story


def shot_text(shot: dict) -> str:
    return (" ".join(str(shot.get(k) or "") for k in ("description", "performance", "movement", "visual_prompt", "purpose", "expression")) + " " + " ".join(str(b) for b in shot.get("beats") or [])).strip()


def _hits(rx: re.Pattern, text: str, n: int = 3) -> list[str]:
    seen: list[str] = []
    for m in rx.finditer(text):
        w = m.group(0).lower()
        if w not in seen:
            seen.append(w)
        if len(seen) >= n:
            break
    return seen


def dance_call(shot: dict, *, profile: str = "natural", override: str = "auto", energy: float = 5.0, section: str = "", spoken: float = 0.0, scene_text: str = "") -> dict:
    """Should this shot be given a dance? {dance: bool, why: str, story: [...], asked: [...], restrained_by: [...]}. `override` is the shot's own on/off from the Acting panel, `energy` the section's energy on 2..9,
    `spoken` the share of the words under the shot that are spoken, `scene_text` the scene's own heading and notes."""
    text = shot_text(shot)
    story, asked = _hits(STORY, text), _hits(DANCE_ASK, text)
    stop = _hits(RESTRAIN, f"{text} {scene_text}")
    hook = bool(HOOK.search(section or ""))
    out = {"story": story, "asked": asked, "restrained_by": stop}

    def done(dance: bool, why: str) -> dict:
        return {**out, "dance": dance, "why": why}

    if override == "on":
        return done(True, "You marked this shot to dance.")
    if override == "off":
        return done(False, "You marked this shot not to dance.")
    if stop and not asked:
        return done(False, f"The screenplay asks for restraint here ({', '.join(stop)}).")
    if spoken >= 0.6:
        return done(False, "The words under this shot are spoken, so it is acted.")
    if asked:
        return done(True, f"The shot asks for dancing ({', '.join(asked)}).")
    if story and not (hook and energy >= 8.5 and len(story) < 2 and profile in LOUD_PROFILES):
        return done(False, f"The shot is a quiet story moment ({', '.join(story)}).")
    if profile in QUIET_PROFILES:
        if hook and energy >= MIN_ENERGY_RESTRAINED:
            return done(True, f"A {profile} project, but this is a loud {section.lower() or 'section'} and nothing in the shot is quiet story.")
        return done(False, f"The acting here is {profile}, and this part of the song is not loud enough to dance in.")
    if profile in LOUD_PROFILES:
        return done(hook or energy >= 6.0, "The acting here is energetic and the song is lively." if (hook or energy >= 6.0) else "The song is calm here.")
    return done(hook and energy >= 6.0, "A chorus or hook in a lively part of the song." if (hook and energy >= 6.0) else "Neither a chorus nor a loud part of the song.")
