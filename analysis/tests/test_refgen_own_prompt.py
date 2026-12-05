"""A picture made from the person's own words: any visual item, nothing sent without confirmation, other pictures kept."""
import os

import pytest
from PIL import Image

from pulseframe_analysis import library, refgen
from pulseframe_analysis.render import Store


def _project(tmp_path):
    d = str(tmp_path)
    (tmp_path / "project.json").write_text("{}", encoding="utf-8")
    (tmp_path / "assets").mkdir()
    for name in ("main", "extra"):
        Image.new("RGB", (64, 32), "red").save(tmp_path / "assets" / f"{name}.png")
    library.upsert(d, {"id": "p1", "kind": "prop", "name": "Radio", "files": ["assets/main.png", "assets/extra.png"]})
    return d


def _item(d):
    return next(i for i in library.load(d)[1]["items"] if i["id"] == "p1")


def test_your_words_and_the_current_picture_are_what_is_sent(tmp_path):
    d = _project(tmp_path)
    c = refgen.candidates(d, prompts={"p1": {"text": "a brass radio"}})[0]
    assert c["prompt"].startswith("a brass radio.") and c["refs"][0]["path"] == "assets/main.png"
    assert refgen.candidates(d, prompts={"p1": {"text": "a brass radio", "use_picture": False}})[0]["refs"] == []


@pytest.mark.parametrize("text", ["", "   ", "x" * (refgen.MAX_OWN + 1)])
def test_an_empty_or_overlong_description_is_refused(tmp_path, text):
    with pytest.raises(SystemExit, match="Nothing was sent"):
        refgen.candidates(_project(tmp_path), prompts={"p1": {"text": text}})


def test_nothing_is_queued_without_confirmation(tmp_path):
    d = _project(tmp_path)
    with pytest.raises(SystemExit, match="Confirm the price"):
        refgen.queue(d, ["p1"], "kie", "any", prompts={"p1": {"text": "a radio"}})
    assert Store(d).jobs == []


def test_using_the_result_swaps_only_the_main_picture(tmp_path):
    d = _project(tmp_path)
    os.makedirs(os.path.join(d, "generations"))
    Image.new("RGB", (64, 32), "blue").save(os.path.join(d, "generations", "new.png"))
    store = Store(d)
    store.jobs.append({"id": "j1", "kind": "asset", "asset_id": "p1", "asset_own": True, "state": "ready", "output": "generations/new.png",
                       "created": 1, "shot_id": "asset:p1", "plan": "asset", "provider": "kie", "model": "m"})
    store.save()
    refgen.use(d, "j1")
    assert _item(d)["files"] == ["generations/new.png", "assets/extra.png"]


def test_the_description_is_saved_with_the_item(tmp_path):
    d = _project(tmp_path)
    library.upsert(d, {"id": "p1", "kind": "prop", "name": "Radio", "prompt": "  a brass radio  "})
    assert _item(d)["prompt"] == "a brass radio"
    assert _item(d)["files"] == ["assets/main.png", "assets/extra.png"]
