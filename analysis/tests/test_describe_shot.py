"""Simple Mode's "what we see": the filmmaker's words replace the planned ones, and the planned ones can come back."""
import json

import pytest

from pulseframe_analysis import library


def _project(tmp_path):
    plan = {"scenes": [{"number": 1, "shots": [{"id": "S01-01", "beats": ["A hand on strings."], "visual_prompt": "A hand on strings, warm light."}]}]}
    (tmp_path / "production.json").write_text(json.dumps(plan), encoding="utf-8")
    return str(tmp_path)


def _shot(d):
    with open(f"{d}/production.json", encoding="utf-8") as f:
        return json.load(f)["scenes"][0]["shots"][0]


def test_new_words_replace_the_planned_ones(tmp_path):
    d = _project(tmp_path)
    r = library.describe_shot(d, "S01-01", "  She looks  up at the stars. ")
    assert r == {"shot": "S01-01", "words": "She looks up at the stars.", "edited": True}
    assert _shot(d)["beats"] == ["She looks up at the stars."]


def test_the_planned_words_come_back_even_after_two_edits(tmp_path):
    d = _project(tmp_path)
    library.describe_shot(d, "S01-01", "One")
    library.describe_shot(d, "S01-01", "Two")
    r = library.describe_shot(d, "S01-01", restore=True)
    assert r["words"] == "A hand on strings, warm light." and r["edited"] is False
    assert _shot(d)["beats"] == ["A hand on strings."] and "description" not in _shot(d)


def test_empty_words_an_unknown_shot_and_a_locked_shot_are_refused(tmp_path):
    d = _project(tmp_path)
    with pytest.raises(SystemExit):
        library.describe_shot(d, "S01-01", "   ")
    with pytest.raises(SystemExit):
        library.describe_shot(d, "S09-09", "x")
    library.set_shot(d, "S01-01", locked=True)
    with pytest.raises(SystemExit, match="locked"):
        library.describe_shot(d, "S01-01", "x")
