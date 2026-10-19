"""The cast board: who wears what, scene by scene, and where it changes or drifts.

Each shot of a directed plan describes its wardrobe in words. This reads those words per person (the sentences that name them), keeps the clothing they name (garments and colours),
and lays it out as a grid: one row per person, one column per scene. Two things are worth a look and are marked:

  drift    two shots of the same scene dress the same person in clothes that share (almost) nothing: the model will draw two different outfits in one scene
  change   a person's clothes differ from the last scene they were in: fine if it is a costume change, a continuity error if not

It reads text only, offline and free; it can miss what words do not say, and it never changes the project.

  python -m pulseframe_analysis.castboard <project>
"""
from __future__ import annotations

import json
import os
import re
import sys

GARMENTS = {
    "shirt", "tshirt", "t-shirt", "tee", "blouse", "top", "sweater", "jumper", "cardigan", "hoodie", "jacket", "coat", "blazer", "suit", "vest", "waistcoat", "dress", "gown", "skirt", "trousers",
    "pants", "jeans", "shorts", "leggings", "overalls", "uniform", "robe", "shawl", "scarf", "hat", "cap", "headwrap", "gele", "tie", "bowtie", "apron", "boots", "shoes", "sandals", "sneakers",
    "slippers", "undershirt", "singlet", "kaftan", "agbada", "buba", "wrapper", "iro", "ankara", "lace", "denim", "leather", "glasses", "watch", "necklace", "earrings", "bracelet", "ring", "bag",
    "backpack", "suitcase", "satchel",
}
COLOURS = {
    "white", "black", "grey", "gray", "red", "blue", "navy", "green", "olive", "yellow", "mustard", "gold", "golden", "orange", "pink", "purple", "violet", "brown", "tan", "beige", "cream", "khaki",
    "maroon", "burgundy", "teal", "turquoise", "silver", "ivory", "indigo", "amber", "crimson",
}
VOCAB = GARMENTS | COLOURS
DRIFT_BELOW = 0.34           # the clothing two shots name overlaps less than this (Jaccard) and each names at least MIN_WORDS
MIN_WORDS = 2


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _stem(w: str) -> str:
    return w[:-1] if len(w) > 4 and w.endswith("s") and not w.endswith("ss") else w


def clothing_words(text: str) -> set[str]:
    return {_stem(w) for w in re.findall(r"[a-z][a-z\-]+", (text or "").lower()) if _stem(w) in VOCAB or w in VOCAB}


def about(text: str, name: str, others: list[str]) -> str:
    """The sentences of a wardrobe note that name this person; a note that names nobody (or everybody) belongs to everyone in the shot."""
    sents = [s for s in re.split(r"(?<=[.;])\s+", text or "") if s.strip()]
    named = [s for s in sents if re.search(r"\b" + re.escape(name) + r"\b", s, re.I)]
    if named:
        return " ".join(named)
    return " ".join(s for s in sents if not any(re.search(r"\b" + re.escape(o) + r"\b", s, re.I) for o in others))


def _jaccard(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a | b else 1.0


def board(d: str) -> dict:
    plan = _read(os.path.join(d, "directed.json")) or _read(os.path.join(d, "production.json")) or {"scenes": []}
    people: dict[str, dict[int, dict]] = {}
    heads: dict[int, str] = {}
    for sc in plan.get("scenes", []):
        n = int(sc.get("number", 0))
        heads[n] = str(sc.get("heading") or "")
        for sh in sc.get("shots", []):
            who = [p for p in (sh.get("performers") or []) if isinstance(p, str)]
            for p in who:
                words = clothing_words(about(str(sh.get("wardrobe") or ""), p, [o for o in who if o != p]))
                cell = people.setdefault(p, {}).setdefault(n, {"shots": [], "sets": []})
                cell["shots"].append(sh["id"])
                cell["sets"].append(words)
    order = sorted(people, key=lambda p: -sum(len(c["shots"]) for c in people[p].values()))
    rows, issues = [], []
    for p in order:
        cells, prev = {}, None
        for n in sorted(people[p]):
            c = people[p][n]
            named = [s for s in c["sets"] if s]
            union = set().union(*named) if named else set()
            drift = []
            for i in range(len(c["sets"])):
                for j in range(i + 1, len(c["sets"])):
                    a, b = c["sets"][i], c["sets"][j]
                    if len(a) >= MIN_WORDS and len(b) >= MIN_WORDS and _jaccard(a, b) < DRIFT_BELOW:
                        drift.append((c["shots"][i], c["shots"][j]))
            changed = bool(prev is not None and union and prev[1] and _jaccard(union, prev[1]) < DRIFT_BELOW and len(union) >= MIN_WORDS and len(prev[1]) >= MIN_WORDS)
            cell = {"words": sorted(union), "shots": c["shots"], "drift": drift[:3], "changed": changed, "unknown": not union}
            cells[str(n)] = cell
            if drift:
                issues.append({"person": p, "scene": n, "kind": "drift", "shots": list(drift[0]), "detail": f"{p} is dressed differently in {drift[0][0]} and {drift[0][1]} (same scene)."})
            if changed:
                issues.append({"person": p, "scene": n, "kind": "change", "shots": c["shots"][:1], "detail": f"{p}'s clothes change from scene {prev[0]} to scene {n}. Fine if it is a costume change."})
            if union:
                prev = (n, union)
        rows.append({"person": p, "cells": cells})
    return {"scenes": [{"number": n, "heading": heads[n]} for n in sorted(heads)], "people": rows, "issues": issues,
            "summary": {"people": len(rows), "drift": sum(1 for i in issues if i["kind"] == "drift"), "changes": sum(1 for i in issues if i["kind"] == "change")}}


def main(argv: list[str]) -> int:
    try:
        if len(argv) < 1:
            raise SystemExit("Give the project folder.")
        print(json.dumps({"event": "result", "data": board(argv[0])}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
