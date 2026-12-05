from pulseframe_analysis import library
from pulseframe_analysis.mentions import named, places_named
from pulseframe_analysis.script_flex import parse_flexible


def test_a_name_inside_another_word_or_used_as_a_common_word_is_not_that_character():
    assert not named("Light", "Starlight fills the room")
    assert not named("Matter", "the matter that survived")
    assert named("Light", "Light moves between the points")
    assert named("Schrö", "SCHRÖ looks up")


def test_a_script_gives_each_shot_only_the_cast_it_names():
    raw = ("CHARACTERS\n### Light\nA dancer.\n### Neo\nThe captain.\n"
           "## SCENE 1: SKY\nSHOT 1: Neo watches the starlight outside.\nSHOT 2: Light crosses the deck.\n")
    _, _, scenes = parse_flexible(raw)
    assert [s.performers for s in scenes[0].shots] == [["Neo"], ["Light"]]


def test_the_longer_place_name_wins():
    assert places_named(["The Tesseract", "Tesseract Bridge"], "On the Tesseract Bridge") == {"Tesseract Bridge"}


def test_a_shot_that_names_a_set_is_sent_that_set_only():
    items = [{"id": i, "kind": "set", "name": n, "files": []} for i, n in (("a", "Quantum Garden"), ("b", "Memory Archive"))]
    lib = {"items": items, "assign": {"project": ["a", "b"], "scenes": {}, "shots": {}}}
    ids = lambda text: [i["id"] for i in library.shot_items(lib, {"id": "S1", "performers": [], "description": text}, 1)]
    assert ids("Wide in the Memory Archive.") == ["b"]
    assert ids("A quiet close-up.") == ["a", "b"]
    lib["assign"]["shots"] = {"S1": {"add": ["a"]}}                       # what the user attached to the shot stays
    assert ids("Wide in the Memory Archive.") == ["a", "b"]


def test_a_shot_that_names_no_set_is_sent_the_sets_its_scene_names():
    items = [{"id": i, "kind": "set", "name": n, "files": []} for i, n in (("a", "Quantum Garden"), ("b", "Memory Archive"))]
    lib = {"items": items, "assign": {"project": ["a", "b"], "scenes": {}, "shots": {}}}
    close = {"id": "S2", "performers": [], "description": "A close-up of a hand."}
    assert [i["id"] for i in library.shot_items(lib, close, 1, "Wide in the Memory Archive. A close-up of a hand.")] == ["b"]
