"""Part of a board cut out into an asset of its own."""
import os

import pytest
from PIL import Image

from pulseframe_analysis import library
from tests.test_producer_import import _project


def board(tmp_path):
    d = _project(tmp_path)
    os.makedirs(f"{d}/assets/refs", exist_ok=True)
    im = Image.new("RGB", (400, 200), "red")
    im.paste((0, 0, 255), (200, 0, 400, 200))
    im.save(f"{d}/assets/refs/board.png")
    library.upsert(d, {"id": "b", "kind": "character", "name": "Cast", "files": ["assets/refs/board.png"]})
    return d


def cut(d, box=(0.5, 0, 0.5, 1), name="Ben", file="assets/refs/board.png"):
    return library.crop(d, "b", file, list(box), "character", name)


def crops(d):
    return [f for f in os.listdir(f"{d}/assets/refs") if f.startswith("crop_")]


def test_the_marked_part_becomes_a_new_asset_and_the_board_is_untouched(tmp_path):
    d = board(tmp_path)
    lib = cut(d)
    new = next(i for i in lib["items"] if i["name"] == "Ben")
    with Image.open(f"{d}/{new['files'][0]}") as im:
        assert im.size == (200, 200) and im.getpixel((0, 0)) == (0, 0, 255)
    with Image.open(f"{d}/assets/refs/board.png") as im:
        assert im.size == (400, 200)


@pytest.mark.parametrize("box, name, file", [((0.9, 0, 0.5, 1), "Ben", "assets/refs/board.png"), ((0, 0, 0.05, 0.05), "Ben", "assets/refs/board.png"),
                                             (("x", 0, 1, 1), "Ben", "assets/refs/board.png"), ((float("nan"), 0, 1, 1), "Ben", "assets/refs/board.png"),
                                             ((0, 0, 1, 1), "Ben", "../board.png"), ((0, 0, 1, 1), "Cast", "assets/refs/board.png")])
def test_refused_without_leaving_a_file(tmp_path, box, name, file):
    d = board(tmp_path)
    with pytest.raises(SystemExit):
        cut(d, box, name, file)
    assert crops(d) == []


def test_the_cut_can_become_the_assets_own_main_picture(tmp_path):
    d = board(tmp_path)
    lib = library.crop(d, "b", "assets/refs/board.png", [0, 0, 0.5, 1], "", "", "main")
    [cast] = [i for i in lib["items"] if i["id"] == "b"]
    assert cast["files"][0].startswith("assets/refs/crop_") and cast["files"][1] == "assets/refs/board.png"
    assert cast["roles"] == {"assets/refs/board.png": "board"}
    lib = library.crop(d, "b", "assets/refs/board.png", [0.5, 0, 0.5, 1], "", "", "add")
    assert len(next(i for i in lib["items"] if i["id"] == "b")["files"]) == 3
    with pytest.raises(SystemExit):
        library.crop(d, "b", "assets/refs/board.png", [0, 0, 1, 1], "", "", "elsewhere")
