"""A place's master picture: one per place, sent with every shot set there, alone for its place, and never crowded out by spare pictures."""
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import library

SHOT = {"id": "S01-01", "performers": ["Ada"]}


@pytest.fixture
def d(tmp_path):
    d = str(tmp_path)
    os.makedirs(os.path.join(d, "assets/refs"))

    def pic(name, colour):
        Image.new("RGB", (32, 32), colour).save(os.path.join(d, "assets/refs", name))
        return f"assets/refs/{name}"
    items = [{"id": "c1", "kind": "character", "name": "Ada", "files": [pic("ada.png", "red"), pic("ada2.png", "pink")]},
             {"id": "s1", "kind": "set", "name": "Rooftop", "files": [pic("wide.png", "blue"), pic("other.png", "green")]}]
    pic("new.png", "white")
    for name, data in (("directed.json", {"scenes": [{"number": 1, "shots": [SHOT]}]}), ("jobs.json", {"jobs": []}),
                       ("project.json", {"library": {"items": items, "assign": {"project": ["s1"], "scenes": {}, "shots": {}}}})):
        with open(os.path.join(d, name), "w", encoding="utf-8") as f:
            json.dump(data, f)
    return d


def refs(d, job_refs=None):
    return library.reference_files(d, json.load(open(os.path.join(d, "project.json"), encoding="utf-8")), SHOT, 1, job_refs)


def place(d, job_refs=None):
    return [r for r in refs(d, job_refs) if r["kind"] == "set"]


def test_without_a_master_both_pictures_of_the_place_go(d):
    assert len(place(d)) == 2 and not any("the place itself" in r["label"] for r in refs(d))


def test_the_master_is_the_only_picture_sent_for_its_place(d):
    library.set_role(d, "s1", "assets/refs/other.png", "master")
    (r,) = place(d)
    assert r["role"] == "master" and r["label"].startswith("the place itself, Rooftop")
    assert Image.open(r["path"]).convert("RGB").getpixel((0, 0)) == (0, 128, 0)
    assert len([x for x in refs(d) if x["kind"] == "character"]) == 2


def test_a_place_has_one_master_and_only_a_place_can(d):
    library.set_role(d, "s1", "assets/refs/wide.png", "master")
    lib = library.set_role(d, "s1", "assets/refs/other.png", "master")
    assert next(i for i in lib["items"] if i["id"] == "s1")["roles"] == {"assets/refs/other.png": "master"}
    with pytest.raises(SystemExit, match="Only a picture of a place"):
        library.set_role(d, "c1", "assets/refs/ada.png", "master")


def test_replacing_the_master_keeps_the_place_mastered(d):
    library.set_role(d, "s1", "assets/refs/wide.png", "master")
    lib = library.replace(d, "s1", "assets/refs/new.png", 0)
    assert next(i for i in lib["items"] if i["id"] == "s1")["roles"] == {"assets/refs/new.png": "master"}


def test_a_queued_job_keeps_what_it_was_queued_with(d):
    def queue():
        return library.record_refs(d, library.load(d)[1], SHOT, 1)
    before = queue()
    library.set_role(d, "s1", "assets/refs/wide.png", "master")
    after = queue()
    library.set_role(d, "s1", "assets/refs/wide.png", "")
    assert len(place(d, before)) == 2 and [r["role"] for r in place(d, after)] == ["master"]


def test_the_master_keeps_its_seat_but_never_takes_a_face(d):
    library.set_role(d, "s1", "assets/refs/wide.png", "master")
    two, dropped = library.fit_to_model(refs(d), {"image": 2})
    assert [r["kind"] for r in two] == ["character", "set"] and len(dropped) == 1
    one, _ = library.fit_to_model(refs(d), {"image": 1})
    assert [r["kind"] for r in one] == ["character"]
    a, b = ({"label": n, "kind": "character", "names": [n]} for n in "ab")
    spare, master = {"label": "a again", "kind": "character", "names": ["a"]}, {"label": "place", "kind": "set", "role": "master", "names": ["p"]}
    assert library.fit_to_model([a, spare, b, master], {"image": 2})[0] == [a, b]
    assert library.fit_to_model([a, spare, b, master], {"image": 3})[0] == [a, b, master]


def test_the_model_is_told_about_the_master_in_plain_words(d, monkeypatch):
    from pulseframe_analysis import render
    blank = dict.fromkeys(("items", "enum", "default", "minimum", "maximum", "max_items", "max_length"))
    fields = [{**blank, "name": "prompt", "type": "string", "description": "", "required": True},
              {**blank, "name": "image_urls", "type": "array", "items": "string", "max_items": 10, "description": "List of URLs of input images", "required": True}]
    model = render._finish("kie", "google/nano-banana-edit", "Nano Banana Edit", "", fields)
    monkeypatch.setattr(render, "manifest", lambda provider, model_id, refresh=False: model)      # the real one is read from the provider's site
    library.set_role(d, "s1", "assets/refs/wide.png", "master")
    said = json.dumps(render.preview(d, "S01-01", "kie", "google/nano-banana-edit", {}, "image")["payload"])
    assert "reference image is the place itself, Rooftop" in said and "the the " not in said
