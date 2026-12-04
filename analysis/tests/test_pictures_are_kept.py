"""Choosing another picture never destroys, or silently stands in for, one the project already has."""
import json
import os

from pulseframe_analysis import library, producer_import


def put(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


def read(d, rel):
    with open(os.path.join(d, rel), "rb") as f:
        return f.read()


def test_a_second_package_picture_of_the_same_name_does_not_stand_in_for_the_first(tmp_path):
    d = str(tmp_path / "project")
    a, b = str(tmp_path / "one" / "ada.png"), str(tmp_path / "two" / "ada.png")
    put(a, b"first picture")
    put(b, b"other picture")          # same name, same size
    first, second = producer_import._copy(d, a), producer_import._copy(d, b)
    assert first != second
    assert read(d, first) == b"first picture" and read(d, second) == b"other picture"
    assert producer_import._copy(d, a) == first and producer_import._copy(d, b) == second     # the same content is kept once


def test_a_new_materials_picture_keeps_the_other_files_of_that_character(tmp_path):
    d = str(tmp_path)
    for rel in ("assets/refs/character_ada.png", "assets/refs/character_ada 2.png", "assets/producer/ada.md"):
        put(os.path.join(d, rel), rel.encode())
    project = {"references": {"cast": {"Ada": "assets/refs/character_ada 2.png"}},
               "library": {"items": [{"id": "c1", "kind": "character", "name": "Ada", "files": ["assets/refs/character_ada.png", "assets/producer/ada.md"]}],
                           "assign": {"project": [], "scenes": {}, "shots": {}}}}
    with open(os.path.join(d, "project.json"), "w", encoding="utf-8") as f:
        json.dump(project, f)
    _, lib = library.load(d)
    assert lib["items"][0]["files"] == ["assets/refs/character_ada 2.png", "assets/producer/ada.md"]


def test_a_picture_chosen_for_a_character_is_not_undone_by_the_older_materials_slot(tmp_path):
    from pulseframe_analysis import refgen
    from PIL import Image
    d = str(tmp_path)
    os.makedirs(os.path.join(d, "assets", "refs"))
    for name, colour in (("old.png", "red"), ("new.png", "blue")):
        Image.new("RGB", (64, 64), colour).save(os.path.join(d, "assets", "refs", name))
    with open(os.path.join(d, "project.json"), "w", encoding="utf-8") as f:
        json.dump({"references": {"cast": {"Ada": "assets/refs/old.png"}}}, f)
    _, lib = library.load(d)
    refgen.own(d, lib["items"][0]["id"], "assets/refs/new.png")
    _, again = library.load(d)
    assert again["items"][0]["files"][0] == "assets/refs/new.png"
