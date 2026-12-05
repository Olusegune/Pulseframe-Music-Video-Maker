"""The asset-studio acceptance criteria that had no test of their own (docs/ASSET_STUDIO_ACCEPTANCE.md lists where each one is checked)."""
import json
import os
import shutil

from pulseframe_analysis import continuity, library, producer_import as PI, render as R, shot_direction
from tests.test_producer_import import _project
from tests.test_productionone import one

WORDS = "Body and face proportions (target, keep the same in every view): long legs."


def items(d):
    return {i["id"]: i for i in library.load(d)[1]["items"]}


def test_characters_outfits_props_and_places_can_all_be_created(tmp_path):
    d = _project(tmp_path)
    for kind in ("character", "wardrobe", "prop", "set"):
        library.upsert(d, {"id": kind, "kind": kind, "name": f"A {kind}"})
    assert {i["kind"] for i in items(d).values()} == {"character", "wardrobe", "prop", "set"}


def test_art_style_and_body_proportions_are_independent(tmp_path):
    d = _project(tmp_path)
    library.upsert(d, {"id": "a", "kind": "character", "name": "Ada"})
    project = library.load(d)[0]
    before = R.resolve_look(project, None, None)
    library.set_proportions(d, "a", {"preset": "elongated"}, WORDS)
    project = library.load(d)[0]
    assert R.resolve_look(project, None, None) == before
    project["look"] = {"style": "claymation"}
    assert R.resolve_look(project, None, None) != before and library.shape_words(project, "Ada") == WORDS


def test_a_camera_change_does_not_move_furniture_or_swap_places(tmp_path):
    d = str(tmp_path)
    shot = {"id": "S01-01", "scene": 1, "start": 0.0, "end": 4.0, "performers": ["Ada", "Ben"], "framing": "wide", "camera_movement": "static"}
    with open(os.path.join(d, "production.json"), "w", encoding="utf-8") as f:
        json.dump({"scenes": [{"number": 1, "shots": [shot]}], "characters": []}, f)
    continuity.set_scene(d, "1", {"blocking": {"Ada": {"side": "left", "facing": "right"}, "Ben": {"side": "right", "facing": "left"}}})
    turned = {**shot, "framing": "close-up", "camera_movement": "orbit", "camera": "low angle from behind"}
    assert continuity.direction(d, turned) == continuity.direction(d, shot) != ""
    places = lambda s: next(x["value"] for x in shot_direction.resolve(d, s)["fields"] if x["key"] == "staging")
    assert places(turned) == places(shot)


def test_a_saved_project_reopens_elsewhere_without_the_package_it_came_from(tmp_path):
    (tmp_path / "made").mkdir()
    (tmp_path / "source").mkdir()
    d = _project(tmp_path / "made")
    package = one(tmp_path / "source")
    PI.apply(d, package)
    moved = str(tmp_path / "other computer")
    shutil.copytree(d, moved)
    shutil.rmtree(tmp_path / "made")
    shutil.rmtree(tmp_path / "source")
    [item] = items(moved).values()
    assert item["files"] and all(not os.path.isabs(f) and os.path.isfile(os.path.join(moved, f)) for f in item["files"])
    sent = library.reference_files(moved, library.load(moved)[0], {"id": "S01-01", "performers": ["Ada"]}, 1)
    assert sent and all(os.path.abspath(r["path"]).startswith(os.path.abspath(moved)) and os.path.isfile(r["path"]) for r in sent)
    with open(os.path.join(moved, "project.json"), encoding="utf-8") as f:
        assert str(tmp_path / "made") not in f.read().replace("\\\\", "\\")
