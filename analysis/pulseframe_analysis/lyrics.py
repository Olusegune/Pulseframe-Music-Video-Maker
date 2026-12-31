"""Lyric alignment: known lyrics + word-timestamped transcription -> timed lines and sections.

Transcription is only a timing source. The user's lyrics stay authoritative, so
pidgin, slang and mishearings don't corrupt the text — we align the two word
sequences and read timestamps off the matches.
"""
from __future__ import annotations

import difflib
import os
import re
import sys
from dataclasses import dataclass

TAG = re.compile(r"^\[(.+?)\]\s*$")


@dataclass
class LyricLine:
    section_index: int
    text: str
    start: float | None = None
    end: float | None = None
    singers: list[str] | None = None      # who voices it (cast names), when the lyrics say
    mode: str = ""                        # sung | spoken | rap | adlib | both, when the lyrics say


@dataclass
class LyricSection:
    tag: str        # as written, e.g. "Verse 1"
    label: str      # normalized: VERSE / PRE-CHORUS / CHORUS / BRIDGE / ...
    lines: list[LyricLine]
    singers: list[str] | None = None      # from a tag such as [Chorus: Amara + Sege]
    mode: str = ""                        # from a tag such as [Bridge: spoken] or [Verse 2 (rap)]


MODES = {"sung": "sung", "sing": "sung", "singing": "sung", "spoken": "spoken", "speak": "spoken", "speaking": "spoken", "talk": "spoken", "talking": "spoken", "spoken word": "spoken",
         "rap": "rap", "rapped": "rap", "rapping": "rap", "ad-lib": "adlib", "adlib": "adlib", "ad lib": "adlib", "ad-libs": "adlib", "both": "both", "together": "both", "duet": "both", "harmony": "both"}
EVERYONE = {"everyone", "all", "everybody", "group", "choir", "crowd"}


def _split_who(text: str, names: list[str] | None) -> tuple[list[str], str]:
    """The singers and the mode named in a piece of tag text such as "Amara + Sege, spoken". A word that is neither a mode nor (when the cast is known) a cast name is ignored,
    so a lyric such as "(Oh oh)" is never mistaken for a tag. Returns (singers, mode)."""
    known = {n.lower(): n for n in names or []}
    who: list[str] = []
    mode = ""
    for part in re.split(r"[,+&/]|\band\b", text, flags=re.I):
        w = " ".join(part.split()).strip(". ")
        if not w:
            continue
        if w.lower() in MODES:
            mode = MODES[w.lower()]
        elif w.lower() in EVERYONE:
            who += [n for n in (names or []) if n not in who]
            mode = mode or "both"
        elif w.lower() in known:
            who.append(known[w.lower()])
        else:
            return [], ""                     # something else: not a tag
    return list(dict.fromkeys(who)), mode


def _norm_label(tag: str) -> str:
    t = tag.lower()
    for key, label in (("pre", "PRE-CHORUS"), ("chorus", "CHORUS"), ("hook", "CHORUS"), ("verse", "VERSE"),
                       ("bridge", "BRIDGE"), ("intro", "INTRO"), ("outro", "OUTRO")):
        if key in t:
            return label
    return tag.upper()


LINE_TAG = re.compile(r"^\(([^()]{1,60})\)\s*(.+)$")


def parse_lyrics(text: str, names: list[str] | None = None) -> list[LyricSection]:
    """Tagged lyrics. Optional markup says who voices what, and the song's own words are never changed:
      [Chorus: Amara + Sege]   a whole section by these singers       [Bridge: spoken]   [Verse 2 (rap)]   [Verse 2: Sege, rap]
      (Amara) I called you home        (Sege, spoken) Yes, we know        (both) Come downstairs        (ad-lib) hey
    `names` are the cast's names; without them only the words for a mode (spoken, rap, ad-lib, both) are understood."""
    sections: list[LyricSection] = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = TAG.match(line)
        if m:
            tag = m.group(1)
            who, mode, label = [], "", tag
            if ":" in tag:
                label, rest = (x.strip() for x in tag.split(":", 1))
                who, mode = _split_who(rest, names)
                if not who and not mode:
                    label = tag
            pm = re.match(r"^(.*?)\s*\(([^()]+)\)\s*$", label)
            if pm:
                w2, m2 = _split_who(pm.group(2), names)
                if w2 or m2:
                    label, who, mode = pm.group(1), who or w2, mode or m2
            sections.append(LyricSection(label, _norm_label(label), [], who or None, mode))
            continue
        if not sections:
            sections.append(LyricSection("Verse", "VERSE", []))
        sec = sections[-1]
        lm = LINE_TAG.match(line)
        who, mode = _split_who(lm.group(1), names) if lm else ([], "")
        if lm and (who or mode):
            sec.lines.append(LyricLine(len(sections) - 1, lm.group(2).strip(), singers=who or sec.singers, mode=mode or sec.mode))
        else:
            sec.lines.append(LyricLine(len(sections) - 1, line, singers=sec.singers, mode=sec.mode))
    return sections


def _tokens(s: str) -> list[str]:
    return re.findall(r"[a-z0-9']+", s.lower().replace("’", "'"))


def _enable_cuda_dlls() -> None:
    """pip-installed NVIDIA wheels ship DLLs that Windows won't find on its own."""
    if sys.platform != "win32":
        return
    try:
        import nvidia  # type: ignore
    except ImportError:
        return
    for base in nvidia.__path__:
        for sub in os.listdir(base):
            d = os.path.join(base, sub, "bin")
            if os.path.isdir(d):
                os.add_dll_directory(d)
                os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]


def separate_vocals(audio: str, out_dir: str) -> str:
    """Isolate the vocal stem with Demucs (htdemucs). Returns the vocals WAV path; cached per file."""
    import subprocess
    stem = os.path.splitext(os.path.basename(audio))[0]
    vocals = os.path.join(out_dir, "htdemucs", stem, "vocals.wav")
    if not os.path.exists(vocals):
        subprocess.run([sys.executable, "-m", "demucs", "--two-stems", "vocals", "-n", "htdemucs",
                        "-o", out_dir, audio], check=True, capture_output=True,
                       creationflags=0x08000000 if sys.platform == "win32" else 0)  # no console window
    return vocals


def transcribe_words(audio: str, prompt: str = "", model_size: str = "large-v3") -> list[tuple[str, float, float]]:
    _enable_cuda_dlls()
    from faster_whisper import WhisperModel
    try:
        model = WhisperModel("small" if os.environ.get("PF_LIGHT") == "1" else model_size, device="cuda", compute_type="int8_float16" if os.environ.get("PF_LIGHT") == "1" else "float16")
    except Exception:
        model = WhisperModel("small", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(audio, word_timestamps=True, vad_filter=True,
                                   initial_prompt=prompt[:800] or None, condition_on_previous_text=False)
    return [(w.word, w.start, w.end) for seg in segments for w in seg.words]


MAX_ALIGN_CELLS = 4_000_000      # about 2,000 x 2,000 words, several times a long song


def _ordered_matches(a: list[str], b: list[str]) -> list[tuple[int, int]]:
    """The pairs (lyric word, heard word) that match the most words in order across the whole song, favouring unbroken runs.
    Taking the longest identical block first (difflib) pairs a first chorus with the second one and leaves the verse between them no time."""
    n, m = len(a), len(b)
    if n * m > MAX_ALIGN_CELLS:   # a whole book pasted as lyrics must not take all the memory: difflib needs almost none
        blocks = difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_matching_blocks()
        return [(x.a + k, x.b + k) for x in blocks for k in range(x.size)]
    run = [[0.0] * (m + 1) for _ in range(n + 1)]       # best score ending in a match here
    best = [[0.0] * (m + 1) for _ in range(n + 1)]      # best score so far
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            if a[i - 1] == b[j - 1]:
                run[i][j] = 1.0 + max(run[i - 1][j - 1] + 0.5 if run[i - 1][j - 1] else 0.0, best[i - 1][j - 1])
            best[i][j] = max(best[i - 1][j], best[i][j - 1], run[i][j])
    pairs: list[tuple[int, int]] = []
    i, j, in_run = n, m, False
    while i > 0 and j > 0:
        if in_run or (run[i][j] and best[i][j] == run[i][j]):
            pairs.append((i - 1, j - 1))
            before = run[i - 1][j - 1]
            in_run = bool(before) and run[i][j] == 1.0 + before + 0.5
            i, j = i - 1, j - 1
        elif best[i - 1][j] >= best[i][j - 1]:
            i -= 1
        else:
            j -= 1
    return pairs[::-1]


def align(sections: list[LyricSection], words: list[tuple[str, float, float]]) -> float:
    """Fill line start/end in place. Returns fraction of lyric words matched."""
    lyric_tokens: list[tuple[str, LyricLine]] = [(t, ln) for s in sections for ln in s.lines for t in _tokens(ln.text)]
    heard: list[tuple[str, float, float]] = [(t, a, b) for w, a, b in words for t in _tokens(w)]
    matched = 0
    for i, j in _ordered_matches([t for t, _ in lyric_tokens], [t for t, _, _ in heard]):
        _, line = lyric_tokens[i]
        _, a, b = heard[j]
        line.start = a if line.start is None else min(line.start, a)
        line.end = b if line.end is None else max(line.end, b)
        matched += 1
    # Lines that received no matches share the gap between their timed neighbours, in order.
    lines = [ln for s in sections for ln in s.lines]
    i = 0
    while i < len(lines):
        if lines[i].start is not None:
            i += 1
            continue
        k = i
        while k < len(lines) and lines[k].start is None:
            k += 1
        prev = lines[i - 1].end if i else None
        nxt = lines[k].start if k < len(lines) else None
        if prev is not None and nxt is not None:
            step = max(0.0, nxt - prev) / (k - i)
            for n, ln in enumerate(lines[i:k]):
                ln.start, ln.end = prev + n * step, prev + (n + 1) * step
        i = k
    # A stray early match stretches a line across an instrumental gap; clamp outliers to the
    # line's own tail, which is anchored by its last matched words.
    spans = sorted(ln.end - ln.start for ln in lines if ln.start is not None)
    if spans:
        typical = spans[len(spans) // 2]
        for ln in lines:
            if ln.start is not None and ln.end - ln.start > 3 * typical:
                ln.start = ln.end - 1.5 * typical
    return matched / max(1, len(lyric_tokens))


def sections_from_lyrics(sections: list[LyricSection], duration: float, downbeats: list[float]) -> list[dict]:
    """Song sections bounded by sung lyrics: each starts at the bar containing its first line
    (catching pickups), runs until the next one; instrumental intro/outro fill the edges."""
    def bar_start(t: float) -> float:
        prior = [d for d in downbeats if d <= t + 0.15]
        return prior[-1] if prior else t

    timed = [(s, min(ln.start for ln in s.lines if ln.start is not None))
             for s in sections if any(ln.start is not None for ln in s.lines)]
    if not timed:
        return []          # not one line was heard (an instrumental, say): the caller keeps the sections found from the music
    out: list[dict] = []
    starts = [bar_start(t) for _, t in timed]
    if starts and starts[0] > 2.0:
        out.append({"label": "INTRO", "tag": "Intro", "start": 0.0, "end": starts[0]})
    for i, (s, _) in enumerate(timed):
        end = starts[i + 1] if i + 1 < len(timed) else max(ln.end for ln in s.lines if ln.end is not None)
        out.append({"label": s.label, "tag": s.tag, "start": starts[i], "end": end})
    last_end = out[-1]["end"] if out else 0.0
    if duration - last_end > 2.0:
        out[-1]["end"] = bar_start(last_end + 1.0) if bar_start(last_end + 1.0) > last_end else last_end
        out.append({"label": "OUTRO", "tag": "Outro", "start": out[-1]["end"], "end": duration})
    return out
