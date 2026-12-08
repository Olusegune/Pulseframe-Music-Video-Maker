"""Scripts as people really write them: Markdown, scene headings, camera notes, time ranges, numbered shots with their own fields, or none of those.

`script_import.parse_script` reads one exact layout (a scene heading followed by LOGLINE:, SHOT 1: ... on one line). Scripts written by an AI or a person usually look different:

    ## SCENE 2: THE BAND            **00:12–00:36 | Musical introduction**           **INT. THE BLUE HOUR — NIGHT**
    **CAMERA — BAND WIDE SHOT**     SHOT 07 — Close on his hands             **CUT TO:**              plain paragraphs of action
    SHOT 12:  ACTION: ...  CAMERA: ...  FRAMING: ...  PERFORMANCE: ...  EXPRESSION: ...  LYRIC: ...

This reads those. A scene is a SCENE heading (or, when a script has none, an INT./EXT./INT./EXT. slugline). A shot starts at a numbered shot line (SHOT 1, SHOT 01, SHOT 1A, Shot 1., SHOT #1 -
...), a camera heading, a new slugline or a cut; a scene with none of these is cut into its action paragraphs. Labelled lines inside a shot (CAMERA:, FRAMING:, PERFORMANCE:, EXPRESSION:,
LIGHTING:, LYRIC:, ACTION: ...) belong to that shot and never start a scene or a shot. Everything before the first scene (title, logline, notes on the music, the cast) is kept as the project's
information, not mistaken for a scene. A time range such as 00:12–00:36 beside a scene says when it happens; without one, scenes share the song in proportion to their shots. The writer's words
are kept; the app only decides when each shot happens, on the beat. Used only when the strict reader finds no shots, so a script it already read is read exactly as before.
"""
from __future__ import annotations

import re

from .mentions import named

SLUG = re.compile(r"^(?:INT|EXT|INT\.?\s*/\s*EXT|EXT\.?\s*/\s*INT|I\s*/\s*E)\.?[\s\-—–]", re.I)
SCENE_H = re.compile(r"^(?:SCENE|SEQUENCE|ACT)\s+(?:\d+[A-Za-z]?|[IVXLC]+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN)\b[\s:.\-—–]*(.*)$", re.I)
SHOT_H = re.compile(r"^\(?\[?(?:SHOT|SH)\.?\s*#?\s*0*(\d+[A-Za-z]?)\]?\)?(?!\s*(?:minutes?|seconds?|hours?|days?|years?|times?|more)\b)[\s:.\-—–)]*(.*)$", re.I)
SHOT_ID = re.compile(r"^([A-Z]{1,5}-\d{1,4})\s*[:\-—–|]\s*(.*)$")
CAMERA_H = re.compile(r"^(?:CAMERA\b|ANGLE ON\b|CLOSE[- ]?UP\b|EXTREME CLOSE[- ]?UP\b|WIDE(?: SHOT)?\b|MEDIUM(?: SHOT| CLOSE[- ]?UP)?\b|INSERT\b|POV\b|P\.O\.V|TRACKING SHOT\b|OVERHEAD\b|AERIAL\b|ESTABLISHING\b|TWO[- ]SHOT\b|OVER[- ]THE[- ]SHOULDER\b)", re.I)
TRANSITION = re.compile(r"^(?:SMASH |MATCH |HARD |JUMP )?CUT TO\b|^DISSOLVE TO\b|^FADE (?:IN|OUT|TO)\b|^WIPE TO\b", re.I)
TIME = re.compile(r"(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\s*(?:[–—\-]|to)\s*(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?")
END = re.compile(r"^(?:THE )?END\b\.?$|^END CARD\b|^FADE OUT\b", re.I)
FIELD = re.compile(r"^([A-Za-z][A-Za-z /&()\-]{1,28}?)\s*:\s*(.*)$")
# what each labelled line is: the shot's text, how it is filmed, how it is acted, the face, the light, the sung line, or a note for the editor
KEY = {"ACTION": "action", "DESCRIPTION": "action", "VISUAL": "action", "WHAT HAPPENS": "action", "SCENE": "action", "SHOT DESCRIPTION": "action",
       "CAMERA": "camera", "FRAMING": "camera", "SHOT TYPE": "camera", "LENS": "camera", "MOVEMENT": "camera", "CAMERA MOVEMENT": "camera", "CAMERA MOVE": "camera", "ANGLE": "camera",
       "PERFORMANCE": "performance", "ACTING": "performance", "BODY": "performance", "EXPRESSION": "expression", "EXPRESSIONS": "expression", "FACE": "expression",
       "LIGHTING": "lighting", "LIGHT": "lighting", "LYRIC": "lyric", "LYRICS": "lyric", "LYRIC CUE": "lyric", "VOCAL": "lyric", "DIALOGUE": "lyric", "CUE": "lyric", "SING": "lyric",
       "AUDIO": "note", "MUSIC": "note", "SOUND": "note", "SFX": "note", "NOTE": "note", "NOTES": "note", "EDIT": "note", "EDITORIAL": "note", "TRANSITION": "note", "TIME": "note",
       "TIMECODE": "note", "DURATION": "note", "SECTION": "note", "SONG SECTION": "note", "TIMING": "note", "SYNC": "note", "VFX": "note", "CONTINUITY": "note", "PROPS": "note",
       "CHARACTERS": "scene", "CHARACTER": "scene", "CHARACTER(S)": "scene", "LOCATION": "scene", "SETTING": "scene", "ATMOSPHERE": "scene", "LOGLINE": "scene"}
MAX_SHOTS_PER_SCENE = 40
MIN_TEXT = 12

EXAMPLE = """INT. THE BLUE HOUR JAZZ CLUB - NIGHT
SHOT 1: Wide on the stage. A singer steps to the microphone.
CAMERA: slow push in   PERFORMANCE: calm, assured   EXPRESSION: eyes closed   LYRIC: "I no wan break"
SHOT 2: Close on the pianist's hands."""

REASON_NONE = ("I looked for scene headings (INT., EXT. or INT./EXT. lines, or SCENE 1 headings), numbered shots (SHOT 1: or SHOT 01 —), camera notes (CAMERA — WIDE SHOT) and action "
               "paragraphs, and found no scene text at all (the script has {n} characters).")
REASON_NO_SHOTS = "I found {scenes} scene headings but no text under them to make shots from."
REASON_NO_SCENES = ("I found {shots} numbered shots but no scene heading before them. Add a heading such as INT. CLUB - NIGHT, or SCENE 1, above the first shot, or keep the shots: the whole "
                    "script is read as one scene.")


def clean(line: str) -> str:
    s = line.strip().replace("’", "'")
    s = re.sub(r"^[#>\s]+", "", s)
    s = re.sub(r"^[●•▪◦\-–—]\s+", "", s)
    s = s.replace("**", "").replace("__", "")
    s = re.sub(r"^\*|\*$", "", s).strip()
    return re.sub(r"\s+", " ", s)


def _seconds(m: re.Match, off: int) -> float:
    frac = m.group(off + 3)
    return int(m.group(off + 1)) * 60 + int(m.group(off + 2)) + (int(frac) / (10 ** len(frac)) if frac else 0.0)


def _is_heading_like(s: str) -> bool:
    """A short line in capitals (a heading or a camera note), not a sentence of action."""
    letters = [c for c in s if c.isalpha()]
    return bool(letters) and len(s) <= 100 and sum(c.isupper() for c in letters) / len(letters) > 0.7


def shot_line(c: str):
    """The match when the line starts a numbered shot (SHOT 1, SHOT 01:, Shot 7 —, SH 3, (SHOT 4), SHOT #5, SHOT 2A, or an id such as EP-014:), else None."""
    return SHOT_H.match(c) or SHOT_ID.match(c)


def labelled(c: str):
    """(group, key, value) when the line is `KEY: value` for a key this reader knows, else None."""
    m = FIELD.match(c)
    if not m:
        return None
    key = re.sub(r"\s+", " ", m.group(1).strip().upper())
    return (KEY[key], key, m.group(2).strip()) if key in KEY else None


def split_labels(line: str) -> list[str]:
    """`CAMERA: push in   PERFORMANCE: calm` is two labelled lines. Only a line that already starts with a label is split, at later labels written in capitals."""
    if not labelled(clean(line)):
        return [line]
    keys = "|".join(re.escape(k) for k in sorted(KEY, key=len, reverse=True))
    return [part for part in re.split(rf"(?<=\s)(?=(?:\*\*)?(?:{keys})(?:\*\*)?\s*:)", line) if part.strip()]


def _cells(line: str) -> list[str]:
    return [c.strip() for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]


def from_table(raw: str) -> str | None:
    """A shot list written as a Markdown table (a Shot column and a Picture, Action or Description column), rewritten as numbered shots. Only for a script with no scene headings,
    sluglines or numbered shots of its own; the rows are the shots, and a cue in quotes is the sung line. None when there is no such table."""
    lines = raw.replace("\r\n", "\n").split("\n")
    if any(SCENE_H.match(c) or SLUG.match(c) or shot_line(c) for c in (clean(l) for l in lines)):
        return None
    out: list[str] = []
    cols = None
    for l in lines:
        if not l.strip().startswith("|"):
            cols = None
            continue
        cells = _cells(l)
        if cols is None:
            names = [clean(c).lower() for c in cells]
            num = next((i for i, n in enumerate(names) if n in ("shot", "#", "shot #", "no", "no.")), None)
            text = next((i for i, n in enumerate(names) if i != num and re.search(r"picture|action|description|visual|what happens", n)), None)
            cue = next((i for i, n in enumerate(names) if re.search(r"lyric|cue", n)), None)
            cols = (num, text, cue) if num is not None and text is not None else ()
            continue
        if cols and len(cells) > max(cols[0], cols[1]):
            number, body = clean(cells[cols[0]]), clean(cells[cols[1]])
            if re.fullmatch(r"\d+[A-Za-z]?", number) and body:
                out.append(f"SHOT {number}: {body}")
                if cols[2] is not None and len(cells) > cols[2] and re.search(r"[\"“]", cells[cols[2]]):
                    out.append(f"LYRIC: {clean(cells[cols[2]])}")
    if not out:
        return None
    title = next((l for l in lines if l.startswith("# ")), "")
    return "\n".join([title, "SCENE 1", *out])


def parse_flexible(raw: str):
    """-> (meta, characters, scenes) like script_import.parse_script; scenes may be empty. `scenes[i].numbered` is how many of its shots had a number in the script."""
    from .script_import import Character, Scene, _make_shot
    raw = from_table(raw) or raw
    lines = [part for line in raw.replace("\r\n", "\n").split("\n") for part in split_labels(line)]
    meta: dict[str, str] = {}
    chars: list[Character] = []
    has_scene_h = any(SCENE_H.match(clean(l)) for l in lines)

    # ---- the cast: a CHARACTERS section whose sub-headings are the names
    in_chars, cur = False, None
    for l in lines:
        c = clean(l)
        if re.fullmatch(r"(?:THE )?(?:CHARACTERS?|CAST)(?: LIST)?:?", c, re.I):
            in_chars = True
            continue
        if in_chars:
            if SCENE_H.match(c) or SLUG.match(c) or (l.lstrip().startswith("## ") and not l.lstrip().startswith("###")):
                in_chars = False
                continue
            if l.lstrip().startswith("###") and c:
                cur = Character(c.title())
                chars.append(cur)
            elif cur and c and not cur.appearance:
                cur.appearance = c[:400]
    names = sorted((c.name for c in chars), key=len, reverse=True)
    for l in lines[:60]:
        c = clean(l)
        m = re.match(r"(?i)^(logline|genre|duration|tone|themes|setting|visual style|visual treatment|format|soundtrack|production approach)\s*:\s*(.+)$", c)
        if m:
            meta[m.group(1).upper().replace("VISUAL TREATMENT", "VISUAL STYLE")] = m.group(2)
        if l.startswith("# ") and "TITLE" not in meta:
            meta["TITLE"] = clean(l)
        if re.match(r"(?i)^note\b", c) and "NOTES" not in meta:
            meta["NOTES"] = c

    scenes: list = []
    blocks: dict[int, list[dict]] = {}                         # scene number -> shots: {head, text, fields, numbered}
    cur_scene = None
    cur_block: dict | None = None
    since_scene = 99
    done = False
    end_card: list[str] | None = None
    pending_loc = ""                                           # a slugline inside a SCENE: the place, added to the next shot unless that shot is a numbered one

    def flush():
        nonlocal cur_block
        if cur_block is not None and cur_scene is not None:
            text = " ".join(cur_block["text"]).strip()
            if len(text) >= MIN_TEXT or cur_block["fields"] or cur_block["numbered"] or (cur_block["head"] and len(text) >= 3):
                blocks[cur_scene.number].append(cur_block)
        cur_block = None

    def open_scene(heading: str):
        nonlocal cur_scene, cur_block, since_scene
        flush()
        cur_scene = Scene(len(scenes) + 1, heading[:120] or f"Scene {len(scenes) + 1}", {"SETTING": heading}, {}, [])
        scenes.append(cur_scene)
        blocks[len(scenes)] = []
        cur_block = None
        since_scene = 0

    def start_block(head: str = "", numbered: bool = False):
        nonlocal cur_block
        flush()
        if cur_scene is None:
            open_scene("Scene 1")
        cur_block = {"head": head, "text": [], "fields": {}, "numbered": numbered}
        nonlocal_pending()

    def nonlocal_pending():
        nonlocal pending_loc
        if pending_loc and not cur_block["numbered"]:
            cur_block["text"].append(f"Location: {pending_loc}.")
        pending_loc = ""

    for l in lines:
        c = clean(l)
        if done:
            continue
        since_scene += 1
        if not c or re.fullmatch(r"[-=_*]{3,}", c):
            continue
        if end_card is not None and not re.match(r"(?i)^(?:the )?end\b\.?$|^fade out", c):
            end_card.append(c)                                     # the words of the end card are for the edit, not a shot
            meta["END CARD"] = " ".join(end_card)
            continue
        if END.match(c):
            flush()
            if re.match(r"(?i)^end card", c):
                end_card = [c]
                meta["END CARD"] = c
                continue
            done = bool(re.match(r"(?i)^(?:the )?end\b\.?$|^fade out", c))
            continue
        m = SCENE_H.match(c)
        if m:
            open_scene(m.group(1).strip(" :.-—–") or c)
            continue
        lab = labelled(c)
        if lab and lab[0] != "scene" or (lab and cur_scene is not None and cur_block is not None):
            group, key, val = lab
            if group == "scene" and cur_scene is not None:
                cur_scene.fields[key] = val
                continue
            if cur_scene is None:
                continue                                         # a field before the first scene is part of the project's information
            if cur_block is None:
                start_block()
            if group == "action":
                cur_block["text"].append(val)
            else:
                cur_block["fields"].setdefault(group, []).append(val)
            continue
        if lab and lab[0] == "scene":
            if cur_scene is None:
                if lab[1] in ("LOGLINE", "SETTING", "ATMOSPHERE"):
                    meta.setdefault(lab[1], lab[2])
            else:
                cur_scene.fields[lab[1]] = lab[2]
            continue
        sm = shot_line(c)
        if sm:
            start_block(numbered=True)
            if sm.group(2):
                rest = labelled(sm.group(2))
                if rest and rest[0] != "scene":
                    cur_block["fields"].setdefault(rest[0], []).append(rest[2]) if rest[0] != "action" else cur_block["text"].append(rest[2])
                else:
                    cur_block["text"].append(sm.group(2))
            continue
        if cur_scene is None and not SLUG.match(c):
            continue                                              # the title page, the notes and the cast come before the first scene
        t = TIME.search(c)
        if t and cur_scene is not None and since_scene <= 3 and cur_scene.hint_start is None:
            cur_scene.hint_start, cur_scene.hint_end = _seconds(t, 0), _seconds(t, 3)
            rest = re.sub(r"^[\s|:\-—–]+|[\s|:\-—–]+$", "", TIME.sub("", c))
            if rest:
                cur_scene.notes["PURPOSE"] = rest.lstrip("| ").strip()
            continue
        if SLUG.match(c):
            if has_scene_h and cur_scene is not None:
                flush()
                cur_scene.fields["SETTING"] = c
                pending_loc = c.title() if c.isupper() else c
            else:
                open_scene(c)
                start_block()
            continue
        if TRANSITION.match(c):
            flush()
            continue
        if CAMERA_H.match(c) and _is_heading_like(c) and len(c) <= 120:
            start_block(c.rstrip(":").title() if c.isupper() else c.rstrip(":"))
            continue
        if cur_block is None:
            start_block()
        cur_block["text"].append(c)
    flush()

    for sc in scenes:
        shots = blocks.get(sc.number, [])
        if len(shots) > MAX_SHOTS_PER_SCENE and not any(b["numbered"] for b in shots):      # numbered shots are never merged here: the writer counted them
            k = -(-len(shots) // MAX_SHOTS_PER_SCENE)
            shots = [{"head": shots[i]["head"], "text": sum((s["text"] for s in shots[i:i + k]), []), "fields": {}, "numbered": False} for i in range(0, len(shots), k)]
        sc.numbered = 0
        for n, b in enumerate(shots, 1):
            body = " ".join(b["text"]).strip()
            cam = " ".join(b["fields"].get("camera", []))
            desc = (f"{b['head']}. {body}".strip(". ") + "." if b["head"] else body) or cam or " ".join(sum(b["fields"].values(), []))
            sh = _make_shot(sc, n, desc, names)
            if cam:                                             # framing and movement named in a CAMERA: line are read as well as the words
                from .script_import import MOVES, SHOT_TYPES
                low = (cam + " " + desc).lower()
                fr = next((fr for p, fr, w in SHOT_TYPES if re.search(p, cam.lower())), None)
                if fr:
                    sh.framing = fr
                sh.camera_moves = list(dict.fromkeys(sh.camera_moves + [m.split("|")[0] for m in MOVES if re.search(m, low)]))
                sh.camera_movement = cam
            sh.performance = " ".join(b["fields"].get("performance", []))
            sh.expression = " ".join(b["fields"].get("expression", []))
            sh.lighting = " ".join(b["fields"].get("lighting", []))
            sh.lyric_cue = " ".join(b["fields"].get("lyric", [])).strip(" \"“”")
            if b["numbered"]:
                sc.numbered += 1
            sc.shots.append(sh)
        blob = " ".join([sc.heading] + [s.description + " " + s.performance for s in sc.shots] + [sc.fields.get("CHARACTERS", ""), sc.fields.get("CHARACTER(S)", "")])
        sc.characters = [n for n in names if named(n, blob)]
        for s in sc.shots:
            if not s.performers:
                s.performers = [n for n in sc.characters if named(n, s.description + " " + s.performance)]
                if not s.performers and len(sc.characters) == 1 and re.search(r"\b(he|his|him|she|her|they|their)\b", s.description.lower()):
                    s.performers = list(sc.characters)
    scenes = [sc for sc in scenes if sc.shots]
    for i, sc in enumerate(scenes, 1):                              # numbers stay in step with the scenes that were kept
        sc.number = i
        for s in sc.shots:
            s.scene, s.id = i, f"S{i:02d}-{s.number:02d}"
            s.source_shots = [s.id]
    return meta, chars, scenes


def diagnose(raw: str) -> dict:
    """What a script contains, for the preview and for an error that says what is missing: counts of every kind of marker, and a plain reason when nothing could be read."""
    lines = [clean(l) for l in raw.replace("\r\n", "\n").split("\n")]
    c = {"scene_headings": sum(1 for l in lines if SCENE_H.match(l)), "sluglines": sum(1 for l in lines if SLUG.match(l)),
         "numbered_shots": sum(1 for l in lines if shot_line(l)), "camera_notes": sum(1 for l in lines if CAMERA_H.match(l) and _is_heading_like(l)),
         "time_ranges": sum(1 for l in lines if TIME.search(l)), "characters": len(raw)}
    return c
