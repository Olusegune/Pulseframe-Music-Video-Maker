"""Script to show: turn a musical's script (text, Markdown, Fountain-style or PDF) into the acts, numbers and spoken scenes
of a show.

The script is plain lines. Markers go at the start of a line (any capitals):

  TITLE: My Musical              optional, first
  ACT 1                          starts an act (ACT ONE: The Market works too)
  SCENE: The Market              a spoken scene; the lines after it are dialogue
  ADA (happy): Fresh bread!      a spoken line (the emotion is optional)
  (Ada wipes the counter.)       a stage direction: kept as the scene's setting
  SONG: Opening Number           a number (NUMBER: works too); the lines after it are its lyrics
  [Verse 1] ...                  lyrics are kept exactly as written

Nothing is spent and nothing is run: the script is read as data. Reading is bounded (file size, pages, items, lines,
text length), every title becomes a folder name only through show._slug, and the importer only adds to a show, it never
deletes. Songs are not in a script, so a number starts without audio until a recorded song is attached (or matched by
name from a folder of songs).

  python -m pulseframe_analysis.show <preview_script|import_script> <show_dir> --data '{"file": "...", "songs_dir": "..."}'
"""
from __future__ import annotations

import os
import re

MAX_BYTES = 2_000_000
MAX_PDF_BYTES = 20_000_000
MAX_PAGES = 400
MAX_ITEMS = 300
MAX_LINES = 5000
MAX_LINE = 1500
MAX_WARNINGS = 20
AUDIO = {".mp3", ".wav", ".m4a", ".flac", ".aac", ".ogg"}
TEXT = {".txt", ".md", ".fountain", ".text", ""}

_ACT = re.compile(r"^act\s+(\d{1,3}|[ivxlc]{1,6}|one|two|three|four|five|six|seven|eight|nine|ten)\b\s*(?:[:\-–—]\s*(.{1,50}))?$", re.I)
_SCENE = re.compile(r"^scene\s*(?:\d+\s*)?[:\-–—]\s*(.{1,80})$", re.I)
_SONG = re.compile(r"^(?:song|number)\s*(?:\d+\s*)?[:\-–—]\s*(.{1,80})$", re.I)
_TITLE = re.compile(r"^title\s*:\s*(.{1,80})$", re.I)
_LINE = re.compile(r"^([A-Za-z][A-Za-z0-9'.\- ]{0,38}?)\s*(?:\(([^)\n]{1,30})\))?\s*:\s*(\S.*)$")
_DIRECTION = re.compile(r"^[(\[](.*)[)\]]$")


def read_script(path: str) -> str:
    """The script's text. Plain text files and PDFs only, within fixed size and page limits."""
    if not os.path.isfile(path):
        raise SystemExit("That script file can't be found.")
    ext = os.path.splitext(path)[1].lower()
    size = os.path.getsize(path)
    if ext == ".pdf":
        if size > MAX_PDF_BYTES:
            raise SystemExit("That PDF is too large to read as a script (20 MB at most).")
        try:
            from pypdf import PdfReader
        except ImportError:
            raise SystemExit("Reading PDFs needs the PULSEFRAME engine's PDF component. Save the script as a text file instead.")
        pages = PdfReader(path).pages
        if len(pages) > MAX_PAGES:
            raise SystemExit(f"That script has {len(pages)} pages; {MAX_PAGES} is the most PULSEFRAME reads.")
        return "\n".join(p.extract_text() or "" for p in pages)
    if ext not in TEXT:
        raise SystemExit("Use a text, Markdown or PDF file for the script.")
    if size > MAX_BYTES:
        raise SystemExit("That script file is too large (2 MB of text at most).")
    with open(path, "rb") as f:
        raw = f.read(MAX_BYTES + 1)
    if b"\x00" in raw[:4096]:
        raise SystemExit("That doesn't look like a text file.")
    return raw.decode("utf-8-sig", errors="replace")


def _name(raw: str) -> str:
    raw = " ".join(raw.split())
    return raw.title() if raw.isupper() else raw


def _emotion(raw: str | None) -> str | None:
    from .voices import EMOTIONS
    e = (raw or "").strip().lower()
    return e if e in EMOTIONS else None


def parse(text: str) -> dict:
    """The script as {title, acts: [{name, items: [number | scene]}], characters, warnings, totals}. Pure: no files, no network."""
    warnings: list[str] = []

    def warn(msg: str) -> None:
        if len(warnings) < MAX_WARNINGS:
            warnings.append(msg)

    title, acts, cur, item = "", [], None, None
    chars: dict[str, str] = {}
    ignored = total_lines = 0

    def new_act(name: str):
        nonlocal cur
        cur = {"name": name[:60], "items": []}
        acts.append(cur)

    def new_item(kind: str, name: str):
        nonlocal item
        if cur is None:
            new_act("Act 1")
        if sum(len(a["items"]) for a in acts) >= MAX_ITEMS:
            raise SystemExit(f"That script has more than {MAX_ITEMS} numbers and scenes; split it into several scripts.")
        item = {"kind": kind, "title": " ".join(name.split())[:80] or ("Song" if kind == "number" else "Scene")}
        item.update({"lyrics": []} if kind == "number" else {"setting": "", "lines": []})
        cur["items"].append(item)

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            if item and item["kind"] == "number" and item["lyrics"] and item["lyrics"][-1] != "":
                item["lyrics"].append("")
            continue
        if m := _TITLE.match(line):
            title = title or " ".join(m.group(1).split())
        elif m := _ACT.match(line):
            g = m.group(1)
            num = g.upper() if re.fullmatch(r"[ivxlc]{1,6}", g, re.I) else g.title()
            new_act(f"Act {num}" + (f": {' '.join(m.group(2).split())}" if m.group(2) else ""))
            item = None
        elif m := _SONG.match(line):
            new_item("number", m.group(1))
        elif m := _SCENE.match(line):
            new_item("scene", m.group(1))
        elif item is None:
            ignored += 1
        elif item["kind"] == "number":
            item["lyrics"].append(line[:MAX_LINE])
        else:
            total_lines += 1
            if total_lines > MAX_LINES:
                raise SystemExit(f"That script has more than {MAX_LINES} lines of dialogue; split it into several scripts.")
            d = _DIRECTION.match(line)
            m = None if d else _LINE.match(line)
            if d:
                item["setting"] = (item["setting"] + " " + d.group(1).strip()).strip()[:1500]
            elif m:
                who = _name(m.group(1))
                key = who.lower()
                chars.setdefault(key, who)
                item["lines"].append({"character": chars[key], "text": m.group(3).strip()[:MAX_LINE], "emotion": _emotion(m.group(2))})
                if m.group(2) and not item["lines"][-1]["emotion"]:
                    item["lines"][-1]["text"] = f"({m.group(2).strip()}) " + item["lines"][-1]["text"]
            elif item["lines"]:                      # a wrapped line continues the one before it
                item["lines"][-1]["text"] = (item["lines"][-1]["text"] + " " + line)[:MAX_LINE]
            else:
                item["setting"] = (item["setting"] + " " + line).strip()[:1500]
    if ignored:
        warn(f"{ignored} line{'s' if ignored != 1 else ''} before the first SONG or SCENE {'were' if ignored != 1 else 'was'} ignored.")
    for a in acts:
        for it in a["items"]:
            if it["kind"] == "number":
                it["lyrics"] = "\n".join(it["lyrics"]).strip()
            elif not it["lines"]:
                warn(f"The scene \"{it['title']}\" has no spoken lines.")
    acts = [a for a in acts if a["items"]]
    if not acts:
        raise SystemExit("No SONG or SCENE found. Start a number with \"SONG: Title\" and a scene with \"SCENE: Title\".")
    items = [i for a in acts for i in a["items"]]
    return {"title": title, "acts": acts, "characters": sorted(chars.values()), "warnings": warnings,
            "totals": {"acts": len(acts), "numbers": sum(i["kind"] == "number" for i in items),
                       "scenes": sum(i["kind"] == "scene" for i in items), "lines": sum(len(i.get("lines", [])) for i in items)}}


def _key(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", s.lower())


def match_songs(plan: dict, songs_dir: str | None) -> dict[str, str]:
    """{number title: audio file} from a folder of songs, by name. Only a single clear match counts; the folder isn't
    searched below its top level and a file that resolves outside the folder (a link) is skipped."""
    if not songs_dir:
        return {}
    if not os.path.isdir(songs_dir):
        raise SystemExit("That songs folder can't be found.")
    root = os.path.realpath(songs_dir)
    files = []
    for n in sorted(os.listdir(songs_dir))[:2000]:
        p = os.path.join(songs_dir, n)
        if os.path.splitext(n)[1].lower() in AUDIO and os.path.isfile(p) and os.path.realpath(p).startswith(root + os.sep):
            files.append((_key(os.path.splitext(n)[0]), p))
    out = {}
    for a in plan["acts"]:
        for it in a["items"]:
            if it["kind"] != "number" or not _key(it["title"]):
                continue
            k = _key(it["title"])
            exact = [p for fk, p in files if fk == k]
            near = exact or [p for fk, p in files if fk and (k in fk or fk in k)]
            if len(near) == 1:
                out[it["title"]] = near[0]
    return out


def preview(file: str, songs_dir: str | None = None) -> dict:
    plan = parse(read_script(file))
    songs = match_songs(plan, songs_dir)
    for a in plan["acts"]:
        for it in a["items"]:
            if it["kind"] == "number":
                it["song"] = songs.get(it["title"])
    plan["totals"]["songs_matched"] = len(songs)
    plan["totals"]["songs_missing"] = plan["totals"]["numbers"] - len(songs)
    return plan


def import_script(show: str, file: str, songs_dir: str | None = None) -> dict:
    """Add the script's acts, numbers and scenes to the show. Existing items are never touched. The script is read again
    here, so what is imported is what the file says now, whatever a screen showed earlier."""
    from . import library, show as S, voices
    plan = preview(file, songs_dir)
    data = S._show(show)
    if data["items"] and not data["acts"]:
        raise SystemExit("This show has no acts.")
    if len(data["items"]) + plan["totals"]["numbers"] + plan["totals"]["scenes"] > 1000:
        raise SystemExit("A show can hold 1,000 numbers and scenes at most.")
    # Characters first, so every voice and dialogue line has someone to belong to.
    cast = os.path.join(show, "cast")
    have = {(i.get("name") or "").strip().lower() for i in library.load(cast)[1]["items"] if i.get("kind") == "character"}
    added = 0
    for name in plan["characters"]:
        if name.lower() not in have:
            library.upsert(cast, {"kind": "character", "name": name, "files": []})
            added += 1
    reuse_empty = len(data["acts"]) == 1 and not data["acts"][0]["items"]
    made = {"numbers": 0, "scenes": 0}
    for n, a in enumerate(plan["acts"]):
        if n == 0 and reuse_empty:
            S.rename(show, None, a["name"], act=0)
            act = 0
        else:
            act = len(S._show(show)["acts"])
            S.add_act(show, a["name"])
        for it in a["items"]:
            if it["kind"] == "number":
                S.add_number(show, it.get("song"), it["title"], lyrics=it["lyrics"] or None, act=act)
                made["numbers"] += 1
            else:
                r = S.add_scene(show, it["title"], it["setting"], act=act)
                if it["lines"]:
                    voices.set_dialogue(r["dir"], {"setting": it["setting"], "lines": it["lines"]})
                made["scenes"] += 1
    return {**S.status(show), "imported": {**made, "characters_added": added, "songs_matched": plan["totals"]["songs_matched"],
                                          "songs_missing": plan["totals"]["songs_missing"], "warnings": plan["warnings"]}}
