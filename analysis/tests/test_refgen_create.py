"""What the Create window sends: added reference pictures, a chosen shape, a price before the asset exists, and the prompt helper."""
import pytest
from PIL import Image

from pulseframe_analysis import director, library, refgen


def _project(tmp_path):
    (tmp_path / "project.json").write_text("{}", encoding="utf-8")
    (tmp_path / "assets").mkdir()
    for name in ("main", "extra"):
        Image.new("RGB", (64, 32), "red").save(tmp_path / "assets" / f"{name}.png")
    library.upsert(str(tmp_path), {"id": "p1", "kind": "prop", "name": "Radio", "files": ["assets/main.png"]})
    return str(tmp_path)


def _asked(**more):
    return {refgen.DRAFT: {"text": "a brass radio", "kind": "prop", "name": "Radio two", **more}}


def test_an_asset_not_made_yet_is_priced_but_never_queued(tmp_path):
    d = _project(tmp_path)
    assert refgen.candidates(d, prompts=_asked())[0]["name"] == "Radio two"
    with pytest.raises(SystemExit):
        refgen.queue(d, [refgen.DRAFT], "kie", "google/nano-banana-edit", confirmed=True, prompts=_asked())


def test_added_pictures_must_be_pictures_in_the_project(tmp_path):
    d = _project(tmp_path)
    c = refgen.candidates(d, prompts=_asked(refs=["assets/extra.png"]))[0]
    assert [r["path"] for r in c["refs"]] == ["assets/extra.png"]
    for bad in (["../outside.png"], ["project.json"], ["assets/gone.png"], [f"assets/{n}.png" for n in "abcd"]):
        with pytest.raises(SystemExit):
            refgen.candidates(d, prompts=_asked(refs=bad))


def test_only_listed_shapes_and_the_nearest_a_model_can_make(tmp_path):
    d = _project(tmp_path)
    assert refgen.candidates(d, prompts=_asked(shape="9:16"))[0]["shape"] == "9:16"
    with pytest.raises(SystemExit):
        refgen.candidates(d, prompts=_asked(shape="5:1"))
    man = {"inputs": [{"name": "aspect_ratio", "enum": ["1:1", "16:9"]}], "roles": {"aspect_ratio": "aspect_ratio"}}
    assert refgen._shape(man, "3:2") == ("16:9", "aspect_ratio")
    assert refgen._shape({"inputs": [{"name": "size", "flex": True}], "roles": {}}, "2:3") == ("2:3", "size")
    assert refgen._shape({"inputs": [], "roles": {}}, "2:3") == (None, "")


def test_without_an_ai_brain_the_helper_keeps_your_words_and_lists_what_to_add(tmp_path, monkeypatch):
    def no_brain():
        raise SystemExit("no key")
    monkeypatch.setattr(director, "_client", no_brain)
    got = refgen.improve(_project(tmp_path), "prop", "Radio", "a brass radio")
    assert got["source"] == "template" and got["prompt"] == "a brass radio." and "materials" in got["add"]
    with pytest.raises(SystemExit):
        refgen.improve(str(tmp_path), "prop", "", "  ")
