"""Keeping a project in its chosen look: no drift to photorealism.

A project that says "feature 3D animation" can still end up with photographs, because the rest of a prompt keeps pulling the other way: a script's own VISUAL STYLE line ("cinematic
contemporary African realism"), the Director's shot wording ("photographic, 35mm film grain"), a Bible's world text ("realistic Lagos"). Image models weigh those words heavily, and the
Look is one sentence among many. The guard does two things for a stylised look (anything but photoreal CGI and live action):

  * it rewrites words that ask for a photograph in the text that comes from elsewhere (script style, Director wording, Bible), keeping the rest of the meaning, and
  * it adds one "style lock" sentence that is the last thing dropped when a prompt is too long, naming the look and what it is not.

The look chosen in the project always has the last word. Switch it off with `look.guard: false` in project.json.

`look.strength` sets how hard the look is held: "subtle" (the look is one line among many: no rewriting, no lock), "standard" (the default: rewriting and a lock that carries the look's
full wording and its never-list) or "strict" (as standard, and the lock also names the failure to avoid: a clean, smooth, generic render, and demands the material of the look).
"""
from __future__ import annotations

import re

STRENGTHS = ("subtle", "standard", "strict")
REAL_LOOKS = {"photoreal-cgi", "live-action"}      # these ask for real-looking pictures: nothing is rewritten
UNSURE_LOOKS = {"auto", "custom", ""}               # "match the references": the references decide, so nothing is rewritten

# words that ask for a photograph, and what to say instead ("" drops the word)
REALIST = [
    (r"photo-?realism", "naturalistic detail"), (r"photo-?realistic(?:ally)?", ""), (r"hyper-?realistic", ""), (r"hyper-?realism", ""),
    (r"cinematic realism", "cinematic grounding"), (r"realism", "grounding"), (r"realistically", "believably"), (r"realistic", "believable"),
    (r"live[- ]action", ""), (r"documentary(?:[- ]style| footage| look)?", ""), (r"photographic(?:ally)?", ""), (r"photograph(?:s|y)?", ""),
    (r"film grain", ""), (r"(?:35|16|70) ?mm film(?: stock)?", ""), (r"shot on (?:arri|red|film|a cinema camera)\w*", ""), (r"dslr", ""),
    (r"skin pores", "skin detail"), (r"real actors", "the characters"), (r"real locations", "the locations"),
]
_RX = [(re.compile(r"\b" + p + r"\b", re.I), r) for p, r in REALIST]

LOCK_PRIORITY = 11            # above every other block (the highest of those is 10), so a prompt that has to be cut loses anything else first


def family(look_id: str | None) -> str:
    """'real' (asks for real-looking pictures), 'unsure' (match the references) or 'stylised' (a drawn, modelled or crafted look)."""
    lid = (look_id or "").lower()
    if lid in REAL_LOOKS:
        return "real"
    if lid in UNSURE_LOOKS:
        return "unsure"
    return "stylised"


def strength(project: dict) -> str:
    """'subtle', 'standard' (the default) or 'strict'. Pure."""
    look = (project or {}).get("look")
    s = look.get("strength") if isinstance(look, dict) else None
    return s if s in STRENGTHS else "standard"


def base_id(project: dict) -> str:
    """The look the whole film is made in (a free-text look counts as 'custom')."""
    look = (project or {}).get("look")
    return (look.get("style") or "auto") if isinstance(look, dict) else "custom"


def is_own(project: dict, look_id: str | None) -> bool:
    """True when this picture is played in another look than the film's (a shot or a scene the filmmaker gave its own look). The film's reference pictures were made in the film's look, so for
    a picture in its own look they pull the wrong way and the look has to be held firmly."""
    return bool(look_id) and look_id != base_id(project)


def on(project: dict, look_id: str | None) -> bool:
    look = (project or {}).get("look")
    off = isinstance(look, dict) and look.get("guard") is False
    # a look the filmmaker chose for one shot or scene is held even when the film's own lock is subtle: choosing it is the instruction
    return family(look_id) == "stylised" and not off and (strength(project) != "subtle" or is_own(project, look_id))


def _tidy(text: str) -> str:
    out = re.sub(r"\s+([,.;:])", r"\1", text)                                      # "a  , b" -> "a, b"
    out = re.sub(r"([,;:])\s*([,;:.])", r"\2", out)                                # ", ," -> ","
    out = re.sub(r"\(\s*\)", "", out)
    out = re.sub(r"\b(a|an|the),\s+", r"\1 ", out, flags=re.I)                     # "A, believable close-up" -> "A believable close-up"
    out = re.sub(r"\b(with|and|or|of)\s+(and|or)\b", r"\1", out, flags=re.I)       # "with and visible skin" -> "with visible skin"
    out = re.sub(r"\b(with|of)\s+(?=[,.;])", "", out, flags=re.I)                  # "with." -> "."
    return re.sub(r"\s{2,}", " ", out).strip()


def sanitize(text: str, project: dict, look_id: str | None) -> str:
    """The text with every request for a photograph reworded or removed, when the guard is on for this project; otherwise unchanged."""
    if not text or not on(project, look_id):
        return text
    out = str(text)
    for rx, repl in _RX:
        out = rx.sub(repl, out)
    return _tidy(out)


STYLE_NOTE = re.compile(r"\b(look|style|styled|render(?:ed|ing)?|texture|material|plasticine|clay|painterly|painted|smooth|cgi|photo\w*|realistic|semi-realistic|stylis\w+|stylez?\w*)\b", re.I)


ASKS_FOR_REAL = re.compile(r"live[- ]action|real actors?|photo-?realis\w*|photograph(?:ic|y)\b|natural skin texture|film(?:ic)? grain|cinematic footage", re.I)


def drop_realist_notes(project: dict, look_id: str | None, fix_notes) -> list:
    """The corrections to send, minus any that ask for the opposite of a stylised look. A check that judged a picture against the wrong look (the film's, not the shot's) wrote notes such as
    'render this as cinematic live-action footage with real actors'; sent to a low-poly shot they undo the look. Only stylised looks that are locked are filtered; every other note is kept."""
    notes = list(fix_notes or [])
    if not on(project, look_id):
        return notes
    return [n for n in notes if not ASKS_FOR_REAL.search(str(n))]


def flagged_for_look(fix_notes) -> bool:
    """True when a review's correction is about the look (the rendering style), as opposed to a face, a hand or the framing. Pure."""
    return any(STYLE_NOTE.search(str(n)) for n in (fix_notes or []))


def retry_line(project: dict, look: dict, fix_notes) -> str | None:
    """On a retry the review flagged for the look: say outright that the reference pictures are for identity only and the look must be drawn in full. None otherwise."""
    if not on(project, look.get("id")) or not flagged_for_look(fix_notes):
        return None
    lead = str(look.get("prompt") or "").split(":")[0].rstrip(".").strip() or "the chosen look"
    return (f"The last take did not look like {lead}. Redraw everything in that look: faces, skin, hair, clothes, props and the set must all show its material and rendering. "
            "The reference pictures decide only who and what is shown, never how it is drawn.")


def lock(project: dict, look: dict, short: bool = False) -> str | None:
    """The style-lock sentence for a stylised look (the last thing dropped from a prompt), or None. It carries the look's own wording, not only its name."""
    if not on(project, look.get("id")):
        return None
    full = str(look.get("prompt") or "").strip()
    lead = full.split(":")[0].rstrip(".").strip()
    detail = full.split(":", 1)[1].strip().rstrip(".") if ":" in full else ""
    avoid = str(look.get("avoid") or "").strip().rstrip(".")
    base = f"Style lock: {lead}. This is not a photograph and not live-action footage."
    own = is_own(project, look.get("id"))
    if short:                                   # a prompt with no room left: the look's name, what it is not and its never-list
        return base + (" The reference pictures give identity only, never the rendering." if own else "") + (f" Never: {avoid}." if avoid else "")
    if detail:
        base += f" It must look like this: {detail}."
    if avoid:
        base += f" Never: {avoid}."
    if own:
        base += (" The reference pictures decide only who is shown, never how it is drawn: redraw the people from them (face, hair, skin tone and clothes) in this look, "
                 "with its own materials and rendering, and do not copy the reference pictures' photographic or live-action rendering.")
    if strength(project) == "strict":
        base += (f" Do not default to a clean, smooth, generic digital render: every surface, face and prop must visibly show the {lead.lower()} look, "
                 "whatever the reference pictures look like.")
    return base
