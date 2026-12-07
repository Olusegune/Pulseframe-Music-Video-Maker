"""A character's proportions are saved on the library item and asked for in every prompt that shows them."""
import pytest

from pulseframe_analysis import library, refgen
from tests.test_producer_import import _project

WORDS = "Body and face proportions (target, keep the same in every view): long legs."


def test_saved_read_back_cleared_and_only_for_characters(tmp_path):
    d = _project(tmp_path)
    library.upsert(d, {"id": "a", "kind": "character", "name": "Ada"})
    library.upsert(d, {"id": "p", "kind": "prop", "name": "Lamp"})
    library.set_proportions(d, "a", {"preset": "elongated"}, "  " + WORDS + " ")
    project = library.load(d)[0]
    assert library.shape_words(project, "ada") == WORDS and library.shape_words(project, "Lamp") == ""
    ada = next(i for i in project["library"]["items"] if i["id"] == "a")
    assert WORDS in refgen._proportion_words(ada)
    library.upsert(d, {"id": "a", "kind": "character", "name": "Ada", "notes": "tall"})
    assert library.shape_words(library.load(d)[0], "Ada") == WORDS          # editing the asset keeps it
    library.set_proportions(d, "a", None, "")
    assert library.shape_words(library.load(d)[0], "Ada") == ""
    for item, profile, words in (("p", {}, "x"), ("a", {"x": "y" * 30000}, "x"), ("a", "no", "x"), ("a", {}, 5)):
        with pytest.raises(SystemExit):
            library.set_proportions(d, item, profile, words)


def test_reference_pictures_ask_for_the_shape(tmp_path):
    d = _project(tmp_path)
    library.upsert(d, {"id": "a", "kind": "character", "name": "Ada", "notes": "a dancer"})
    before = [x["prompt"] for x in refgen.plan(d)["assets"] if x["id"].endswith("a")] if hasattr(refgen, "plan") else None
    library.set_proportions(d, "a", {}, WORDS)
    item = next(i for i in library.load(d)[0]["library"]["items"] if i["id"] == "a")
    assert WORDS in refgen._built_prompt(library.load(d)[0], item), before
