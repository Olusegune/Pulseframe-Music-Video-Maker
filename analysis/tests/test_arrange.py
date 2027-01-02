"""One way to change a set (setkit/arrange.py): steps from the plan, a typed sentence or an agent. Nothing here reaches a provider."""
import json
import math
import os

import pytest

from pulseframe_analysis import sethost
from pulseframe_analysis.setkit import arrange as A, boxroom, worldlock as WL

from .test_real_sets import ROOM, SHOTS, d  # noqa: F401


@pytest.fixture
def s(d, monkeypatch):      # noqa: F811
    monkeypatch.setattr(sethost, "cast", lambda _: ["Ada", "Ben"])
    return boxroom.build(d, ROOM)


def do(d, s, *steps, **more):      # noqa: F811
    return A.arrange(d, s["id"], {"steps": list(steps), **more})


def get(s, name):
    return next(x for k in ("characters", "models", "cameras") for x in s[k] if x["name"] == name)


def test_by_the_door_is_in_front_of_it_and_inside_the_room(d, s):      # noqa: F811
    r = do(d, s, {"do": "add_person", "what": "ada", "by": "Door", "side": "in_front"})
    ada, door = get(r, "Ada"), get(r, "Door")
    assert ada["x"] == pytest.approx(door["x"]) and 0.3 < door["z"] - ada["z"] < 1.0
    assert r["changes"] == [{"did": "added", "kind": "person", "id": ada["id"], "name": "Ada"}] and r["inside"] == []


def test_left_and_right_are_as_seen_from_the_front_and_beside_a_door_is_not_in_the_wall(d, s):      # noqa: F811
    r = do(d, s, {"do": "add_person", "what": "Ada", "by": "Table", "side": "left"}, {"do": "add_person", "what": "Ben", "by": "Door", "side": "left"})
    assert get(r, "Ada")["x"] < get(r, "Table")["x"] - 0.7 and get(r, "Ada")["z"] == pytest.approx(3)
    assert get(r, "Ben")["x"] < get(r, "Door")["x"] and get(r, "Ben")["z"] < 5.85


def test_on_the_table_is_on_its_top(d, s):      # noqa: F811
    r = do(d, s, {"do": "put", "what": "Red basket", "x": 2, "z": 1, "y": 0})
    assert get(r, "Red basket")["y"] == 0
    r = do(d, s, {"do": "put", "what": "Red basket", "by": "Table", "side": "on"})
    assert (get(r, "Red basket")["x"], get(r, "Red basket")["y"], get(r, "Red basket")["z"]) == (0, pytest.approx(0.8), 3)
    with pytest.raises(SystemExit, match="only stand on the floor"):
        do(d, s, {"do": "add_person", "what": "Ada", "by": "Table", "side": "on"})


def test_facing_turns_a_person_and_aims_a_camera(d, s):      # noqa: F811
    r = do(d, s, {"do": "add_person", "what": "Ada", "x": -2, "z": 3, "face": "Table"}, {"do": "put", "what": "Front", "y": 0.3, "face": "Ada"})
    ada, cam = get(r, "Ada"), get(r, "Front")
    a = math.radians(ada["facing"])
    assert (-math.sin(a), -math.cos(a)) == (pytest.approx(1, abs=0.01), pytest.approx(0, abs=0.01))
    y = math.radians(cam["yaw"])
    want = (ada["x"] - cam["x"], ada["z"] - cam["z"])
    assert (math.sin(y), math.cos(y)) == (pytest.approx(want[0] / math.hypot(*want), abs=0.01), pytest.approx(want[1] / math.hypot(*want), abs=0.01)) and cam["pitch"] > 0
    assert cam["fov"] == pytest.approx(70, abs=0.1)


def test_many_steps_are_one_undo_and_one_bad_step_stops_them_all(d, s):      # noqa: F811
    with pytest.raises(SystemExit, match="There is no 'Piano'"):
        do(d, s, {"do": "add_person", "what": "Ada"}, {"do": "put", "what": "Piano", "x": 1})
    assert WL.get(d, s["id"])["version"] == s["version"]
    do(d, s, {"do": "add_person", "what": "Ada"}, {"do": "add_thing", "kind": "chair", "by": "Table", "side": "right"}, {"do": "remove", "what": "Window"})
    back = WL.undo(d, s["id"])
    assert back["characters"] == [] and [m["name"] for m in back["models"]] == [m["name"] for m in s["models"]]


def test_nothing_goes_through_a_wall(d, s):      # noqa: F811
    r = do(d, s, {"do": "add_person", "what": "Ada", "x": 50, "z": -50}, {"do": "put", "what": "Table", "x": -40})
    assert -3.5 < get(r, "Ada")["x"] < 3.5 and 0 < get(r, "Ada")["z"] and get(r, "Table")["x"] == pytest.approx(-2.8)


def test_standing_inside_something_is_said(d, s):      # noqa: F811
    assert do(d, s, {"do": "add_person", "what": "Ada", "x": 0, "z": 3})["inside"][0]["other"] in ("Table", "Ada")


def test_a_preview_changes_nothing_and_shows_what_would_be(d, s):      # noqa: F811
    p = A.preview(d, s["id"], {"steps": [{"do": "add_thing", "kind": "chair", "name": "Stool", "x": 2, "z": 2}], "camera": s["cameras"][0]["id"], "size": [160, 90]})
    assert any(m["name"] == "Stool" for m in p["models"]) and os.path.isfile(os.path.join(d, p["view"]["file"]))
    now = WL.get(d, s["id"])
    assert now["version"] == s["version"] and not any(m["name"] == "Stool" for m in now["models"])
    assert any(m["name"] == "Stool" for m in do(d, s, *p["steps"], version=p["version"])["models"])
    with pytest.raises(SystemExit, match="has changed since"):
        do(d, s, {"do": "put", "what": "Stool", "x": 1}, version=p["version"])


def test_a_move_in_the_story_leaves_the_set_as_built(d, s):      # noqa: F811
    r = do(d, s, {"do": "put", "what": "Red basket", "after": SHOTS[0], "x": 2, "z": 1, "y": 0, "state": "open"})
    assert get(r, "Red basket")["x"] == 0 and r["events"][0]["to"] == {"x": 2, "z": 1, "facing": 0, "y": 0} and r["changes"][0]["did"] == "story_move"


def test_a_shot_has_one_set(d, s):      # noqa: F811
    other = boxroom.build(d, {**ROOM, "name": "Kitchen"})
    do(d, other, {"do": "shot_camera", "what": "Front", "shot": SHOTS[0]})
    do(d, s, {"do": "shot_camera", "what": "Opposite side", "shot": SHOTS[0]})
    assert WL.get(d, other["id"])["shots"] == [] and len(WL.get(d, s["id"])["shots"]) == 1


@pytest.mark.parametrize("bad", [None, [], [{}], [{"do": "delete"}], [{"do": "put"}], [{"do": "put", "what": "Table", "x": "1"}], [{"do": "put", "what": "Table", "x": float("nan")}], [{"do": "put", "what": "Table", "x": True}],
                                 [{"do": "put", "what": "Table", "path": "C:/x"}], [{"do": "put", "what": "Table", "by": "Door", "side": "under"}], [{"do": "add_thing", "kind": "../x"}], [{"do": "put", "what": "Table", "x": 1}] * 21])
def test_what_is_not_understood_is_refused(d, s, bad):      # noqa: F811
    with pytest.raises(SystemExit):
        A.arrange(d, s["id"], {"steps": bad})
    assert WL.get(d, s["id"])["version"] == s["version"]


def test_a_locked_set_stays_as_it_is(d, s):      # noqa: F811
    WL.lock(d, s["id"], True)
    for f in (A.arrange, A.preview):
        with pytest.raises(SystemExit, match="locked"):
            f(d, s["id"], {"steps": [{"do": "remove", "what": "Table"}]})


def brain(monkeypatch, *answers):
    asked = []

    def reply(system, message, schema, name):
        asked.append(message)
        return answers[min(len(asked), len(answers)) - 1]
    monkeypatch.setattr(sethost, "ask_brain", reply)
    return asked


def test_a_sentence_becomes_a_preview_and_nothing_is_changed(d, s, monkeypatch):      # noqa: F811
    blank = dict.fromkeys(A.STEP)
    asked = brain(monkeypatch, {"steps": [{**blank, "do": "add_person", "what": "Ada", "by": "Door", "side": "in_front"}], "not_done": ""})
    r = A.ask(d, s["id"], {"words": "put Ada by the door"})
    assert [c["name"] for c in r["changes"]] == ["Ada"] and r["steps"] == [{"do": "add_person", "what": "Ada", "by": "Door", "side": "in_front"}]
    assert WL.get(d, s["id"])["version"] == s["version"] and json.loads(asked[0])["set"]["not_placed"] == ["Ada", "Ben"]


def test_an_answer_that_names_something_missing_is_asked_about_once_more(d, s, monkeypatch):      # noqa: F811
    asked = brain(monkeypatch, {"steps": [{"do": "put", "what": "Piano", "x": 1}], "not_done": ""}, {"steps": [], "not_done": "There is no piano."})
    r = A.ask(d, s["id"], {"words": "move the piano"})
    assert r["steps"] == [] and r["not_done"] == "There is no piano." and len(asked) == 2 and "There is no 'Piano'" in asked[1]
    brain(monkeypatch, {"steps": [{"do": "put", "what": "Piano", "x": 1}], "not_done": ""})
    with pytest.raises(SystemExit, match="didn't work out"):
        A.ask(d, s["id"], {"words": "move the piano"})


def test_the_set_in_words_has_sizes_shots_and_who_is_missing(d, s):      # noqa: F811
    t = A.describe(d, s["id"])
    assert t["room"] == {"left": -3.5, "right": 3.5, "front": 0, "back": 6} and t["not_placed"] == ["Ada", "Ben"] and [x["shot"] for x in t["shots"]] == SHOTS
    table = next(x for x in t["things"] if x["name"] == "Table")
    assert (table["width"], table["depth"], table["top"]) == (1.4, 0.8, 0.8) and "Back wall" not in json.dumps(t)


def test_standing_beside_a_turned_chair_is_not_being_in_it():
    """A chair turned 55 degrees was measured as a bigger, square-on box, so someone with 25 cm to spare was said to be in it."""
    chair = {"id": "m", "name": "Chair", "x": 2.1, "z": 3.0, "y": 0.0, "yaw": 55.0, "summary": {"bbox": [[-0.55, 0, -0.45], [0.55, 1.1, 0.45]]}}
    who = {"id": "c", "name": "Ada", "x": 1.265, "z": 2.415, "facing": 40.0, "height": 1.8}
    s = {"models": [chair], "characters": [who], "cameras": [], "assets": []}
    assert A._crowded(s, {"c"}) == []
    who.update(x=1.7, z=2.7)
    assert A._crowded(s, {"c"}) == [{"name": "Ada", "other": "Chair"}]


def test_looking_at_the_same_change_twice_is_one_file(d, s):      # noqa: F811
    steps = [{"do": "put", "what": "Table", "x": 1}]
    a, b = (A.preview(d, s["id"], {"steps": steps, "camera": "first"})["view"]["file"] for _ in range(2))
    assert a == b and A.preview(d, s["id"], {"steps": [{"do": "put", "what": "Table", "x": 2}], "camera": "first"})["view"]["file"] != a
