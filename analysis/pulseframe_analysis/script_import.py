"""Screenplay-style script (PDF/text) + SongMap -> Scenes and Shot Contracts.

Deterministic first pass: the writer's scenes, shots and production notes are
preserved verbatim; PULSEFRAME only decides *when* each shot happens by
anchoring scenes to the timed lyric lines they sing and cutting on beats.
Director-Engine enrichment (OpenAI) layers on top of these contracts later.
"""
from __future__ import annotations

import json
import os
import re
import sys
from dataclasses import asdict, dataclass, field

FIELDS = ["LOGLINE", "SETTING", "ATMOSPHERE", "CHARACTER(S)", "ACTION", "DIALOGUE", "PRODUCTION NOTES", "SHOTS"]
NOTE_KEYS = ["CAMERA", "LIGHTING", "PERFORMANCE", "AUDIO", "VFX/EFFECTS", "CONTINUITY"]
SHOT_TYPES = [  # (pattern, framing, duration weight)
    (r"extreme close-up|macro", "extreme close-up", 0.8),
    (r"close-up|tight|close on|closeup", "close-up", 0.9),
    (r"medium", "medium", 1.0),
    (r"point[- ]of[- ]view|pov", "point of view", 1.0),
    (r"over .*shoulder|over-the-shoulder", "over the shoulder", 1.0),
    (r"two-shot", "two-shot", 1.1),
    (r"wide|establishing|aerial|silhouette|overhead", "wide", 1.3),
    (r"montage|series of", "montage", 1.3),
]
MOVES = [r"tracking", r"push", r"pullback|pull back", r"dolly", r"handheld", r"steadicam", r"circl", r"crane|aerial",
         r"static", r"match cut", r"long-lens"]

from .mentions import named
from .projectlock import replace_keeping_damaged


@dataclass
class Character:
    name: str
    archetype: str = ""
    appearance: str = ""
    motivation: str = ""
    acting_notes: str = ""


@dataclass
class Shot:
    id: str
    scene: int
    number: int
    description: str
    framing: str
    camera_moves: list[str]
    performers: list[str]
    start: float = 0.0
    end: float = 0.0
    section: str = ""
    lyrics: list[str] = field(default_factory=list)
    sync_accents: list[float] = field(default_factory=list)
    source_shots: list[str] = field(default_factory=list)  # script shot ids this contract covers
    beats: list[str] = field(default_factory=list)          # ordered story beats (merged shots)
    renderer: str = "auto"
    state: str = "planned"
    flags: list[str] = field(default_factory=list)
    performance: str = ""          # from PERFORMANCE: / EXPRESSION: / LIGHTING: / CAMERA: / LYRIC: lines inside a shot (script_flex)
    expression: str = ""
    lighting: str = ""
    camera_movement: str = ""
    lyric_cue: str = ""


@dataclass
class Scene:
    number: int
    heading: str
    fields: dict[str, str]
    notes: dict[str, str]
    characters: list[str]
    sung_lines: list[int] = field(default_factory=list)   # indexes into SongMap.lyrics
    start: float = 0.0
    end: float = 0.0
    shots: list[Shot] = field(default_factory=list)
    hint_start: float | None = None      # a time range the script gives the scene (00:12-00:36), when it does
    hint_end: float | None = None


def read_raw(path: str) -> str:
    """The script with its lines kept (the strict reader flattens them)."""
    if path.lower().endswith(".pdf"):
        from .pdftext import pdf_text
        return pdf_text(path)
    with open(path, encoding="utf-8") as f:
        return f.read()


def read_text(path: str) -> str:
    if path.lower().endswith(".pdf"):
        from .pdftext import pdf_text
        text = pdf_text(path)
    else:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    return re.sub(r"\s+", " ", text.replace("’", "'")).strip()


def _split_fields(body: str, keys: list[str]) -> dict[str, str]:
    pat = "|".join(re.escape(k) for k in keys)
    parts = re.split(rf"(?:●\s*)?\b({pat}):", body)
    out: dict[str, str] = {}
    for k, v in zip(parts[1::2], parts[2::2]):
        out.setdefault(k, v.strip(" ●"))
    return out


def parse_script(text: str) -> tuple[dict[str, str], list[Character], list[Scene]]:
    heading_re = re.compile(r"((?:INT\.|EXT\.)[^:]*?-\s*[A-Z][A-Z ]+?)(?=\s+LOGLINE:)")
    heads = list(heading_re.finditer(text))
    preamble = text[: heads[0].start()] if heads else text

    char_chunks = re.split(r"\bCHARACTER:\s*", preamble)
    meta = _split_fields(char_chunks[0], ["TITLE", "LOGLINE", "GENRE", "THEMES", "TONE", "TARGET AUDIENCE",
                                          "DURATION", "SETTING", "VISUAL STYLE"])
    characters = []
    for chunk in char_chunks[1:]:
        m = re.match(r"([A-Z][A-Z ]+?)\s+ARCHETYPE:", chunk)
        if not m:
            continue
        f = _split_fields(chunk, ["ARCHETYPE", "APPEARANCE", "MOTIVATION", "ACTING NOTES"])
        characters.append(Character(m.group(1).title(), f.get("ARCHETYPE", ""), f.get("APPEARANCE", ""),
                                    f.get("MOTIVATION", ""), f.get("ACTING NOTES", "")))

    names = sorted((c.name for c in characters), key=len, reverse=True)
    scenes = []
    for i, h in enumerate(heads):
        body = text[h.end(): heads[i + 1].start() if i + 1 < len(heads) else len(text)]
        f = _split_fields(body, FIELDS)
        notes = _split_fields(f.get("PRODUCTION NOTES", ""), NOTE_KEYS)
        cast = [n for n in names if n.lower() in f.get("CHARACTER(S)", "").lower()]
        scene = Scene(i + 1, h.group(1).strip(), f, notes, cast)
        shot_text = re.sub(r"\bEND CARD:.*$", "", f.get("SHOTS", ""))
        for n, desc in re.findall(r"SHOT (\d+):\s*(.*?)(?=\s*●?\s*SHOT \d+:|$)", shot_text):
            scene.shots.append(_make_shot(scene, int(n), desc.strip(" ●"), names))
        scenes.append(scene)
    end_card = re.search(r"END CARD:\s*(.*?)(?:FADE OUT\.|$)", text)
    if end_card:
        meta["END CARD"] = end_card.group(1).strip()
    return meta, characters, scenes


def _make_shot(scene: Scene, n: int, desc: str, names: list[str]) -> Shot:
    low = desc.lower()
    framing, _ = next(((fr, w) for p, fr, w in SHOT_TYPES if re.search(p, low)), ("medium", 1.0))
    moves = [m.split("|")[0] for m in MOVES if re.search(m, low)]
    performers = []
    for name in names:  # "Young Sege" must not also count as "Sege"
        if named(name, re.sub("(?i)young sege", " ", desc) if name == "Sege" else desc):  # "Young Sege" is not also "Sege"
            performers.append(name)
    if not performers and re.search(r"\b(his|he|him)\b", low) and "Sege" in scene.characters:
        performers = ["Sege"]
    sid = f"S{scene.number:02d}-{n:02d}"
    return Shot(sid, scene.number, n, desc, framing, moves, performers, source_shots=[sid], beats=[desc])


FRAMING_ORDER = ["extreme close-up", "close-up", "point of view", "over the shoulder", "medium", "two-shot",
                 "montage", "wide"]
MIN_SHOT = 2.0        # seconds; below this a generated shot doesn't read
LONG_TAKE_MIN = 2.5   # scenes whose camera notes ask for long takes / minimal movement
MAX_BEATS = 3         # more story beats than this can't be carried by one generated shot


def consolidate(scene: Scene) -> None:
    """Merge adjacent shots until the scene's average shot meets the minimum readable length.

    Prefers pairs that share performers (one continuous move can cover both beats) and keeps
    every original description as an ordered beat, so no story information is lost.
    """
    cam = scene.notes.get("CAMERA", "").lower()
    floor = LONG_TAKE_MIN if re.search(r"long(er)? takes|minimal movement", cam) else MIN_SHOT
    span = scene.end - scene.start
    target = max(1, min(len(scene.shots), int(span // floor)))

    def affinity(a: Shot, b: Shot) -> float:
        shared = len(set(a.performers) & set(b.performers))
        return shared + (0.5 if a.framing == b.framing else 0) - 0.1 * (len(a.beats) + len(b.beats))

    while len(scene.shots) > target:
        pairs = [k for k in range(len(scene.shots) - 1)
                 if len(scene.shots[k].beats) + len(scene.shots[k + 1].beats) <= MAX_BEATS]
        if not pairs:
            break
        i = max(pairs, key=lambda k: affinity(scene.shots[k], scene.shots[k + 1]))
        a, b = scene.shots[i], scene.shots[i + 1]
        wider = max(a.framing, b.framing, key=FRAMING_ORDER.index)
        moves = list(dict.fromkeys(a.camera_moves + b.camera_moves))
        if a.framing != b.framing:
            moves.append(f"continuous move {a.framing} -> {b.framing}")
        j = lambda x, y: " / ".join(t for t in (x, y) if t)
        scene.shots[i:i + 2] = [Shot(a.id, scene.number, a.number, " Then: ".join([a.description, b.description]),
                                     wider, moves, list(dict.fromkeys(a.performers + b.performers)),
                                     source_shots=a.source_shots + b.source_shots, beats=a.beats + b.beats,
                                     performance=j(a.performance, b.performance), expression=j(a.expression, b.expression), lighting=a.lighting or b.lighting,
                                     camera_movement=j(a.camera_movement, b.camera_movement), lyric_cue=a.lyric_cue or b.lyric_cue)]
    for k, sh in enumerate(scene.shots, 1):
        sh.number, sh.id = k, f"S{scene.number:02d}-{k:02d}"


def _norm(s: str) -> str:
    return " ".join(re.findall(r"[a-z0-9']+", s.lower()))


def anchor_scenes(scenes: list[Scene], song_map: dict) -> None:
    """Claim timed lyric lines for each scene in order, then set scene spans."""
    lines = song_map.get("lyrics", [])
    ptr = 0
    for sc in scenes:
        dialog = _norm(sc.fields.get("DIALOGUE", ""))
        while ptr < len(lines) and _norm(lines[ptr]["text"]) in dialog:
            sc.sung_lines.append(ptr)
            ptr += 1
    downbeats = song_map["downbeats"]

    def bar_start(t: float) -> float:
        prior = [d for d in downbeats if d <= t + 0.15]
        return prior[-1] if prior else 0.0

    if scenes and not any(sc.sung_lines for sc in scenes):         # a script that names no sung lines: its own time ranges, else the song shared in proportion to the shots
        dur = float(song_map["duration"])
        if all(sc.hint_start is not None and sc.hint_end is not None for sc in scenes):
            t = 0.0
            for i, sc in enumerate(scenes):
                sc.start = t
                sc.end = dur if i == len(scenes) - 1 else min(dur, max(sc.start + 2.0, bar_start(sc.hint_end)))
                t = sc.end
        else:
            weights = [max(1, len(sc.shots)) for sc in scenes]
            total, t = sum(weights), 0.0
            for i, (sc, w) in enumerate(zip(scenes, weights)):
                sc.start = t
                sc.end = dur if i == len(scenes) - 1 else max(sc.start + 2.0, bar_start(sc.start + dur * w / total))
                t = sc.end
        return

    firsts = [lines[sc.sung_lines[0]]["start"] if sc.sung_lines else None for sc in scenes]
    for i, sc in enumerate(scenes):
        sc.start = 0.0 if i == 0 else scenes[i - 1].end
        nxt = next((t for t in firsts[i + 1:] if t is not None), None)
        sc.end = bar_start(nxt) if nxt is not None else song_map["duration"]
        if sc.end <= sc.start:
            sc.end = sc.start + 2.0


def time_shots(scenes: list[Scene], song_map: dict) -> None:
    """Split each scene across its shots by framing weight, cutting on the beat grid."""
    beats = song_map["beats"]
    lines = song_map.get("lyrics", [])
    sections = song_map["sections"]
    for sc in scenes:
        if not sc.shots:
            continue
        weights = [next((w for p, fr, w in SHOT_TYPES if fr == s.framing), 1.0) for s in sc.shots]
        total, span, t = sum(weights), sc.end - sc.start, sc.start
        cuts = [sc.start]
        for w in weights[:-1]:
            t += span * w / total
            cuts.append(min((b for b in beats if cuts[-1] < b < sc.end), key=lambda b: abs(b - t), default=t))
        cuts.append(sc.end)
        for shot, a, b in zip(sc.shots, cuts[:-1], cuts[1:]):
            shot.start, shot.end = round(a, 3), round(b, 3)
            mid = (a + b) / 2
            shot.section = next((s["section"] if "section" in s else s["group"] for s in sections
                                 if s["start"] <= mid < s["end"]), "")
            shot.lyrics = [ln["text"] for ln in lines if ln["start"] is not None
                           and ln["start"] < b and ln["end"] > a]
            shot.sync_accents = [x for x in song_map.get("accents", []) if a <= x < b]
            if (b - a) / len(shot.beats) < 1.2 - 0.05:
                shot.flags.append("overloaded: under 1.2s per story beat")
            if b - a < MIN_SHOT - 0.05:
                shot.flags.append("short: under 2s")


def read_script(script_path: str):
    """(meta, characters, scenes, how): the strict layout when the script has it, else the way scripts are usually written (script_flex)."""
    meta, characters, scenes = parse_script(read_text(script_path))
    if any(sc.shots for sc in scenes):
        return meta, characters, scenes, "strict"
    from .script_flex import parse_flexible
    meta, characters, scenes = parse_flexible(read_raw(script_path))
    return meta, characters, scenes, "flexible"


def preview(script_path: str, song_map_path: str | None = None) -> dict:
    """What PULSEFRAME will take from a script, before anything is changed: scenes and shots as they were written, how many of the shots carried a number, and (when the song has been listened to)
    how they will sit on it. When nothing could be read, the exact reason and an example of a layout that works."""
    from .script_flex import EXAMPLE, REASON_NO_SCENES, REASON_NO_SHOTS, REASON_NONE, diagnose
    raw = read_raw(script_path)
    seen = diagnose(raw)
    try:
        meta, characters, scenes, how = read_script(script_path)
    except Exception as e:                                           # an unreadable PDF
        return {"ok": False, "reason": f"The script could not be read: {e}", "example": EXAMPLE, "found": seen, "scenes": [], "shots": 0}
    shots = sum(len(sc.shots) for sc in scenes)
    out = {"ok": shots > 0, "format": how, "found": seen, "shots": shots, "numbered_shots": sum(getattr(sc, "numbered", 0) for sc in scenes) if how == "flexible" else shots,
           "characters": [c.name for c in characters], "info": [k for k in meta][:8], "example": EXAMPLE, "reason": "", "planned": None,
           "scenes": [{"number": sc.number, "heading": sc.heading, "shots": len(sc.shots), "numbered": getattr(sc, "numbered", len(sc.shots)),
                       "hint": [sc.hint_start, sc.hint_end] if sc.hint_start is not None else None, "first": (sc.shots[0].description[:110] if sc.shots else "")} for sc in scenes]}
    if not out["ok"]:
        out["reason"] = (REASON_NO_SHOTS.format(scenes=seen["scene_headings"] + seen["sluglines"]) if seen["scene_headings"] + seen["sluglines"] else
                         REASON_NO_SCENES.format(shots=seen["numbered_shots"]) if seen["numbered_shots"] else REASON_NONE.format(n=len(raw.strip())))
        return out
    if song_map_path and os.path.exists(song_map_path):
        try:
            with open(song_map_path, encoding="utf-8") as f:
                sm = json.load(f)
            anchor_scenes(scenes, sm)
            for sc in scenes:
                consolidate(sc)
            time_shots(scenes, sm)
            planned = [len(sc.shots) for sc in scenes]
            out["planned"] = {"shots": sum(planned), "per_scene": planned, "merged": shots - sum(planned),
                              "starts": [round(sc.shots[0].start, 1) for sc in scenes if sc.shots], "ends": round(max((s.end for sc in scenes for s in sc.shots), default=0.0), 1)}
        except Exception:                                            # a song map that cannot place them: the preview of the script still stands
            out["planned"] = None
    return out


def build(script_path: str, song_map_path: str) -> dict:
    with open(song_map_path, encoding="utf-8") as f:
        song_map = json.load(f)
    meta, characters, scenes, _ = read_script(script_path)
    anchor_scenes(scenes, song_map)
    for sc in scenes:
        consolidate(sc)
    time_shots(scenes, song_map)
    return {"schema_version": 1, "meta": meta, "characters": [asdict(c) for c in characters],
            "scenes": [asdict(s) for s in scenes]}


def adopt(d: str, script_path: str) -> dict:
    """Make `script_path` the plan of an analysed project. The previous plan, its takes, keyframes and approvals are
    archived under a timestamp (never deleted) so they can't attach to the new shots, which reuse shot ids.
    Raises SystemExit without changing anything when the script has no scenes."""
    import os
    import time
    sm = os.path.join(d, "songmap.json")
    if not os.path.exists(sm):
        raise SystemExit("PULSEFRAME needs to listen to the song before it can place a script on it.")
    out = build(script_path, sm)
    shots = sum(len(sc["shots"]) for sc in out["scenes"])
    if not shots:
        p = preview(script_path)
        raise SystemExit(f"No scenes or shots were found in this script. {p['reason']} PULSEFRAME reads scene headings (INT., EXT., INT./EXT. or SCENE 1), numbered shots "
                         f"(SHOT 1:, SHOT 01 -) and camera notes, for example:\n{p['example']}\nYou can also use the text as the brief for creative directions instead.")
    stamp = time.strftime("%Y%m%d-%H%M%S")
    old = [n for n in ("production", "directed") if os.path.exists(os.path.join(d, f"{n}.json"))]
    for n in old:
        replace_keeping_damaged(os.path.join(d, f"{n}.json"), os.path.join(d, f"{n}.before-{stamp}.json"))
    if old:
        from .render import Store
        store = Store(d)
        for j in list(store.jobs):
            if j.get("plan") in old:
                store.update(j, plan=f"{j['plan']}.before-{stamp}")
        kp = os.path.join(d, "keyframes.json")
        if os.path.exists(kp):
            kf = json.load(open(kp, encoding="utf-8"))
            for n in old:
                if n in kf:
                    kf[f"{n}.before-{stamp}"] = kf.pop(n)
            tmp = kp + f".{os.getpid()}.tmp"
            json.dump(kf, open(tmp, "w", encoding="utf-8"), indent=2)
            replace_keeping_damaged(tmp, kp)
        sp = os.path.join(d, "shots.json")
        if os.path.exists(sp):
            replace_keeping_damaged(sp, os.path.join(d, f"shots.before-{stamp}.json"))
    tmp = os.path.join(d, f"production.json.{os.getpid()}.tmp")
    json.dump(out, open(tmp, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, os.path.join(d, "production.json"))
    return {"scenes": len(out["scenes"]), "shots": shots, "archived": [f"{n}.before-{stamp}" for n in old]}


def main(argv: list[str]) -> int:
    """script song_map out: never overwrites a plan with an empty one."""
    try:
        out = build(argv[0], argv[1])
    except Exception as e:  # unreadable PDF, missing song map…
        print(json.dumps({"event": "error", "message": f"The script couldn't be read: {e}"}), flush=True)
        return 1
    shots = sum(len(sc["shots"]) for sc in out["scenes"])
    if not shots:
        print(json.dumps({"event": "error", "message": "No scenes or shots were found in this script. PULSEFRAME reads screenplays "
                          "with scene headings (INT./EXT. …) and numbered shots (SHOT 1: …). You can use the text as the brief for "
                          "creative directions instead."}), flush=True)
        return 1
    tmp = argv[2] + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, argv[2])
    print(json.dumps({"event": "result", "data": {"scenes": len(out["scenes"]), "shots": shots,
                                                   "title": out["meta"].get("TITLE", "")}}), flush=True)
    return 0


if __name__ == "__main__":
    if sys.argv[1:2] == ["preview"]:
        try:
            print(json.dumps({"event": "result", "data": preview(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)}, ensure_ascii=False), flush=True)
            sys.exit(0)
        except Exception as e:                                       # noqa: BLE001
            print(json.dumps({"event": "error", "message": f"The script could not be read: {e}"}), flush=True)
            sys.exit(1)
    if sys.argv[1:2] == ["adopt"]:
        try:
            print(json.dumps({"event": "result", "data": adopt(sys.argv[2], sys.argv[3])}), flush=True)
            sys.exit(0)
        except SystemExit as e:
            if e.code in (0, None):
                raise
            print(json.dumps({"event": "error", "message": str(e)}), flush=True)
            sys.exit(1)
    sys.exit(main(sys.argv[1:]))
