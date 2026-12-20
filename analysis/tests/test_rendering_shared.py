"""Rendering & Shading: the same settings and subject give the same words in PulseFrame and FilmCrafter.

FilmCrafter uses this module and rendering_presets.json unchanged (only its file helpers differ). rendering_cases.json was made by this module and is kept identical in both
repositories (FilmCrafter: analysis/tests/rendering_cases.json), so a change to the words in one app fails here until the other app is changed with it."""
import json
import os

import pytest

from pulseframe_analysis import rendering as RS

CASES = json.load(open(os.path.join(os.path.dirname(__file__), "rendering_cases.json"), encoding="utf-8"))["cases"]


@pytest.mark.parametrize("i", range(len(CASES)))
def test_every_shared_case_gives_the_same_words_as_filmcrafter(i):
    c = CASES[i]
    out = RS.compile_text(RS.resolve({"rendering": {"schema": 1, **c["state"]}}), c["kind"], c["text"], c["performers"], c["protected"])
    got = None if out is None else {"text": out["text"], "avoid": out["avoid"], "skipped": [s["control"] for s in out["skipped"]], "left_out": out["left_out"]}
    assert got == c["expect"]


def test_the_cases_cover_every_look_and_off():
    looks = {c["state"]["preset"] for c in CASES if c["state"].get("mode") == "on"}
    assert looks == {p["id"] for p in RS.data()["presets"]}
    assert any(c["expect"] is None for c in CASES)
