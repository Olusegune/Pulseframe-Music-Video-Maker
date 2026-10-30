"""A shot (or scene) the filmmaker gave its own look must really be drawn in it, even though the film's reference pictures were made in the film's look."""
import json
import os

import pytest

from pulseframe_analysis import styleguard as SG
from tests.test_acting import prompt, still_model, video_model
from tests.test_performance_director import SHOTS, d  # noqa: F401  (the Exit Plan project)

pytestmark = pytest.mark.unit
LOWPOLY = {"id": "low-poly", "prompt": "Low-poly 3D style: faceted geometric characters and environments, flat shading.", "avoid": "photographic skin"}


def project(base="live-action", strength=None, **own):
    look = {"style": base, **own}
    if strength:
        look["strength"] = strength
    return {"look": look}


def test_a_look_chosen_for_one_shot_is_held_even_when_the_films_lock_is_subtle():
    p = project(strength="subtle", shots={"S01-01": "low-poly"})
    assert SG.is_own(p, "low-poly") and SG.on(p, "low-poly")
    assert not SG.on(project("low-poly", strength="subtle"), "low-poly")            # the film's own look keeps its subtle setting
    assert not SG.on(project(strength="subtle"), "live-action")                       # and a real-looking look never needs the lock


def test_the_guard_can_still_be_turned_off():
    p = project(shots={"S01-01": "low-poly"})
    p["look"]["guard"] = False
    assert not SG.on(p, "low-poly")


def test_the_lock_says_the_reference_pictures_decide_who_not_how_it_is_drawn():
    own = SG.lock(project(shots={"S01-01": "low-poly"}), LOWPOLY)
    assert "Style lock: Low-poly 3D style" in own and "decide only who is shown, never how it is drawn" in own and "photographic or live-action rendering" in own
    assert "never how it is drawn" not in SG.lock(project("low-poly"), LOWPOLY)       # the film's own look: references already match it
    assert "identity only" in SG.lock(project(shots={"S01-01": "low-poly"}), LOWPOLY, short=True)


def test_a_free_text_film_look_is_not_mistaken_for_a_shot_look():
    assert SG.base_id({"look": "dreamy watercolour"}) == "custom" and not SG.is_own({"look": "dreamy watercolour"}, "custom")


def test_the_keyframe_prompt_of_a_shot_in_its_own_look_carries_the_instruction(d):
    p = json.load(open(os.path.join(d, "project.json")))
    json.dump({**p, "look": {"style": "live-action", "strength": "subtle", "shots": {"S01-01": "low-poly"}}}, open(os.path.join(d, "project.json"), "w"))
    text = prompt(d, SHOTS[0], still_model())
    assert "Style lock: Low-poly 3D" in text and "never how it is drawn" in text
    other = prompt(d, SHOTS[1], still_model())                                          # a shot without its own look is unchanged
    assert "Style lock" not in other
