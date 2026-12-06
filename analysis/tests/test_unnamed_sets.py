"""A character shot that names no place is not buried under every place in the film."""
from pulseframe_analysis import library


def lib(*sets):
    items = [{"id": "ada", "kind": "character", "name": "Ada"}] + [{"id": s, "kind": "set", "name": s} for s in sets]
    return {"items": items, "assign": {"project": list(sets), "shots": {"S1": {"add": ["Lab"], "remove": []}}}}


def sent(library_, performers, text="", sid="S2", around=""):
    return [i["name"] for i in library.shot_items(library_, {"id": sid, "performers": performers, "description": text}, 1, around)]


def test_unnamed_places_are_left_out_only_when_someone_is_in_the_shot():
    many = lib("Garden", "Hangar", "Lab")
    assert sent(many, ["Ada"]) == ["Ada"]
    assert sent(many, ["Ada"], "Ada in the Garden") == ["Ada", "Garden"]
    assert sent(many, ["Ada"], around="They reach the Hangar.") == ["Ada", "Hangar"]
    assert sent(many, ["Ada"], sid="S1") == ["Ada", "Lab"]                      # chosen for the shot by hand
    assert sent(many, []) == ["Garden", "Hangar", "Lab"]
    assert sent(lib("Garden"), ["Ada"]) == ["Ada", "Garden"]
