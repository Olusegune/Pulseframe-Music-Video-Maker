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


# ---------------------------------------------------------------- the checks judge a shot against ITS look (a real bug: the check failed a correct low-poly keyframe)

NOTE = "Render this shot as cinematic live-action footage with real actors, natural skin texture, filmic grain and colour grade, while keeping the same apartment composition and performers."


def own_look_project(d):
    p = json.load(open(os.path.join(d, "project.json")))
    json.dump({**p, "look": {"style": "live-action", "shots": {"S01-01": "low-poly"}}}, open(os.path.join(d, "project.json"), "w"))


def test_the_keyframe_check_is_told_the_shots_own_look(d, monkeypatch):
    from types import SimpleNamespace
    from PIL import Image
    from pulseframe_analysis import director, llm, stills
    own_look_project(d)
    os.makedirs(os.path.join(d, "media"), exist_ok=True)
    Image.new("RGB", (64, 36), (10, 20, 30)).save(os.path.join(d, "media", "kf.png"))
    asked = []

    class Brain:
        responses = SimpleNamespace(create=lambda **kw: (asked.append(kw), SimpleNamespace(output_text=json.dumps({"ok": True, "problems": [], "fix": ""})))[1])
    monkeypatch.setattr(llm, "client", lambda: Brain())
    monkeypatch.setattr(director, "resolve_model", lambda c, w, vision=False: "m")
    stills.check(d, {"shot_id": "S01-01", "plan": "production", "output": "media/kf.png"})
    said = json.dumps(asked[0]["input"][1]["content"])
    assert "Low-poly 3D" in said and "live-action" not in said.lower()                    # the film is live-action; this shot is not
    asked.clear()
    stills.check(d, {"shot_id": "S02-01", "plan": "production", "output": "media/kf.png"})  # a shot without its own look is still judged against the film's
    assert "Low-poly" not in json.dumps(asked[0]["input"][1]["content"])


def test_a_stale_live_action_correction_cannot_undo_a_shots_own_look(d):
    own_look_project(d)
    text = prompt(d, SHOTS[0], still_model(), fix_notes=[NOTE])
    assert "Style lock: Low-poly 3D" in text
    assert "Corrections from review" not in text                                            # the whole note asked for the opposite look: it is dropped
    assert "cinematic live-action footage" not in text and "real actors" not in text and "filmic grain" not in text    # (the style lock itself says "not live-action footage": that is the point)
    assert "The last take did not look like" not in text                                    # and so is the retry line it would have caused
    kept = prompt(d, SHOTS[0], still_model(), fix_notes=[NOTE, "Five fingers on each hand."])
    assert "Corrections from review: Five fingers on each hand." in kept                    # other corrections are kept


def test_the_same_correction_is_left_alone_on_a_live_action_shot(d):
    own_look_project(d)
    assert "live-action footage with real actors" in prompt(d, SHOTS[1], still_model(), fix_notes=[NOTE])


def test_only_notes_that_ask_for_the_opposite_are_dropped_and_only_on_a_locked_stylised_look():
    low = {"look": {"style": "live-action", "shots": {"S1": "low-poly"}}}
    notes = ["Render it as photorealistic footage", "Keep the exact outfit", "natural skin texture please", "No extra people"]
    assert SG.drop_realist_notes(low, "low-poly", notes) == ["Keep the exact outfit", "No extra people"]
    assert SG.drop_realist_notes(low, "live-action", notes) == notes                          # a real-looking look keeps them all
    off = {"look": {"style": "live-action", "guard": False}}
    assert SG.drop_realist_notes(off, "low-poly", notes) == notes                             # the guard switched off keeps them all
    assert SG.drop_realist_notes(low, "low-poly", None) == []
