"""Text from a PDF with its lines intact.

Some writers (Google Docs and others) store every word as its own text run, which plain extraction returns one word per line:
scene headings, shot numbers and lyric lines all vanish. When that happens the page is read again by position (layout mode).
"""
from __future__ import annotations

import re


def _word_per_line(text: str) -> bool:
    lines = [ln.split() for ln in text.splitlines() if ln.strip()]
    return len(lines) > 20 and sum(len(w) == 1 for w in lines) > 0.8 * len(lines)


def pdf_text(path: str, pages=None) -> str:
    """The text of `path` (or of the given pypdf pages), one printed line per line."""
    if pages is None:
        from pypdf import PdfReader
        pages = PdfReader(path).pages
    pages = list(pages)
    text = "\n".join(p.extract_text() or "" for p in pages)
    if not _word_per_line(text):
        return text
    try:
        laid = "\n".join(p.extract_text(extraction_mode="layout") or "" for p in pages)
    except Exception:  # an old pypdf, or a page layout mode cannot place: keep what plain extraction gave
        return text
    if not laid.strip() or _word_per_line(laid):
        return text
    return "\n".join(re.sub(r"[ \t]{2,}", " ", ln).strip() for ln in laid.splitlines())
