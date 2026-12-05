"""Whether a piece of script text names a person, place or thing.

Whole words only: a character called "Light" is not in "starlight". A name counts only where it is written as a name
(capital first letter), so a cast member called "Matter" is not summoned by "the matter that survived".
"""
from __future__ import annotations

import re


def named(name: str, text: str) -> bool:
    name = (name or "").strip()
    if not name:
        return False
    for m in re.finditer(rf"(?<!\w){re.escape(name)}(?!\w)", text or "", re.I):
        if m.group(0)[0] == m.group(0)[0].upper():
            return True
    return False


def places_named(names: list[str], text: str) -> set[str]:
    """Which of these place or object names the text mentions. Longer names are taken first, so "Tesseract Bridge" is not also "The Tesseract"."""
    left, found = text or "", set()
    for name in sorted(names, key=len, reverse=True):
        pat = re.compile(rf"(?<!\w){re.escape(name.strip())}(?!\w)", re.I)
        if name.strip() and pat.search(left):
            found.add(name)
            left = pat.sub(" ", left)
    return found
