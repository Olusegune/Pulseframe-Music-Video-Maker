"""A picture marked as a reference board is sent with a warning not to copy it, and counts as a sheet (left out beside a keyframe)."""
from PIL import Image

from pulseframe_analysis import library
from tests.test_producer_import import _project


def test_a_board_is_a_sheet_to_the_models_but_still_the_character(tmp_path):
    d = _project(tmp_path)
    (tmp_path / "P" / "assets" / "refs").mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (8, 8)).save(f"{d}/assets/refs/ada.png")
    library.upsert(d, {"id": "ada", "kind": "character", "name": "Ada", "files": ["assets/refs/ada.png"]})
    shot = {"id": "S01-01", "performers": ["Ada"]}
    [before] = library.reference_files(d, library.load(d)[0], shot, 1)
    library.set_role(d, "ada", "assets/refs/ada.png", "board")
    [after] = library.reference_files(d, library.load(d)[0], shot, 1)
    assert not before["sheet"] and after["sheet"] and "do not copy its panels" in after["label"]
    assert not library.load(d)[1]["items"][-1].get("sheet")          # the asset itself is still an ordinary character
