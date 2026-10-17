"""A frame you ask to be generated shows YOUR people and place unless you say otherwise: the cause of a made-up family in a music video was an inserted frame with nobody assigned."""
import json
import os

import pytest

from pulseframe_analysis import checkup, customframe as CF, library

pytestmark = pytest.mark.unit


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "song": "s.wav"}, open(d / "project.json", "w"))
    json.dump({"duration": 30.0, "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))
    shots = [{"id": "S01-01", "scene": 1, "number": 1, "start": 3.0, "end": 8.0, "beats": ["x"], "performers": ["Amara", "Sege"], "environment": "Living room", "wardrobe": "maroon", "lighting": "warm"},
             {"id": "S01-02", "scene": 1, "number": 2, "start": 8.0, "end": 14.0, "beats": ["y"], "performers": []}]
    json.dump({"characters": [{"name": "Amara"}, {"name": "Sege"}, {"name": "Ife"}], "scenes": [{"number": 1, "start": 3.0, "end": 14.0, "shots": shots}]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    return str(d)


def shot(d, sid):
    return {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}[sid]


def test_by_default_a_generated_frame_takes_its_neighbours_people_and_place(proj):
    r = CF.insert(proj, {"where": "after", "shot": "S01-01", "length": 2, "mode": "generate", "prompt": "Everyone turns to the stairs"})
    s = shot(proj, r["shot"])
    assert s["performers"] == ["Amara", "Sege"] and s["environment"] == "Living room" and s["wardrobe"] == "maroon" and r["performers"] == ["Amara", "Sege"]


def test_the_neighbours_references_come_with_it(proj):
    library.upsert(proj, {"id": "set1", "kind": "set", "name": "Living room", "files": []})
    library.assign(proj, "shot", "S01-01", "set1", True)
    r = CF.insert(proj, {"where": "after", "shot": "S01-01", "length": 2, "mode": "generate", "prompt": "A turn"})
    _, lib = library.load(proj)
    assert "set1" in lib["assign"]["shots"][r["shot"]]["add"]


def test_the_filmmaker_can_choose_the_people_or_nobody(proj):
    a = CF.insert(proj, {"where": "after", "shot": "S01-01", "length": 1, "mode": "generate", "prompt": "Ife alone", "cast": ["ife", "Nobody Known"]})
    assert shot(proj, a["shot"])["performers"] == ["Ife"]
    b = CF.insert(proj, {"where": "before", "shot": "S01-02", "length": 1, "mode": "generate", "prompt": "An empty chair", "cast": "none"})
    assert shot(proj, b["shot"])["performers"] == [] and not shot(proj, b["shot"]).get("environment")


def test_a_frame_that_was_added_bare_is_reported_and_can_be_given_its_neighbours_people(proj):
    r = CF.insert(proj, {"where": "after", "shot": "S01-01", "length": 2, "mode": "generate", "prompt": "Come downstairs", "cast": "none"})
    items = [i for i in checkup.run(proj)["items"] if i["id"] == "bare_frames"]
    assert items and items[0]["shots"] == [r["shot"]] and items[0]["open"] == "frames"
    out = CF.give_cast(proj, r["shot"])
    assert out["from"] == "S01-01" and out["performers"] == ["Amara", "Sege"]
    assert not [i for i in checkup.run(proj)["items"] if i["id"] == "bare_frames"]


def test_only_an_added_frame_can_be_given_a_cast(proj):
    with pytest.raises(SystemExit, match="you added"):
        CF.give_cast(proj, "S01-02")


def test_a_colour_card_is_not_reported(proj):
    CF.insert(proj, {"where": "after", "shot": "S01-01", "length": 1, "mode": "colour", "color": "#000000"})
    assert not [i for i in checkup.run(proj)["items"] if i["id"] == "bare_frames"]
