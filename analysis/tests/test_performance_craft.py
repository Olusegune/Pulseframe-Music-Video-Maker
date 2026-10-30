"""Performance craft: the kind of moment a shot is, the creative controls, and the acting rules of the look. Nothing here sends anything or costs anything."""
import json
import os

import pytest

from pulseframe_analysis import direction, performance as PF, performance_craft as C, performance_director as PD
from tests.test_acting import prompt
from tests.test_performance_director import PLAN, SHOTS, SONG, WATCHES_THE_DOOR, d  # noqa: F401  (the same Exit Plan project)

pytestmark = pytest.mark.unit
S0, S1, S2, S3 = SHOTS                      # S01-01 sung and quiet, S02-01 the chorus, S03-01 the bridge, S04-01 no vocal


def project(d):
    return json.load(open(os.path.join(d, "project.json")))


def set_project(d, **kw):
    json.dump({**project(d), **kw}, open(os.path.join(d, "project.json"), "w"))


# ---------------------------------------------------------------- the settings are bounded

def test_only_known_settings_inside_their_range_are_kept():
    k = C.clean_knobs({"intensity": 99, "vulnerability": -9, "hesitation": 99, "movement": "wild", "eye_contact": "stronger", "dance": "off", "framing": "auto", "bogus": 1, "tension": True})
    assert k == {"intensity": 3, "vulnerability": -2, "hesitation": 3.0, "eye_contact": "stronger", "dance": "off"}      # neutral values are not kept, wrong types are dropped
    assert C.clean_knobs("x") == {} and C.clean_knobs(None) == {}


def test_overrides_and_modes_are_cleaned_when_read(d):
    json.dump({"overrides": {"project": {"intensity": 1}, "shots": {"S01-01": {"movement": "reduce"}, "": {"intensity": 1}, "S9": {"intensity": 0}}, "scenes": "x"},
               "modes": {"S01-01": "still", "S02-01": "moonwalk", "": "acting"}}, open(os.path.join(d, PD.FILE), "w"))
    s = PD.load(d)
    assert s["overrides"] == {"project": {"intensity": 1}, "scenes": {}, "characters": {}, "shots": {"S01-01": {"movement": "reduce"}}} and s["modes"] == {"S01-01": "still"}


# ---------------------------------------------------------------- the controls change settings, and the settings change the beats

def test_a_control_adds_to_numbers_sets_words_and_stays_inside_the_range(d):
    C.apply_preset(d, "more_restrained")
    C.apply_preset(d, "more_restrained")
    now = PD.load(d)["overrides"]["project"]
    assert now["intensity"] == -3 and now["exaggeration"] == -2 and now["movement"] == "reduce"          # -2 and -2 stop at -3; -1 and -1 add
    assert C.reset(d)["overrides"]["project"] == {}


def test_every_control_names_real_settings():
    for pid, p in C.PRESETS.items():
        assert p["label"] and p["changes"] and set(p["changes"]) <= set(C.KNOBS), pid
        assert C.clean_knobs(p["changes"]), pid                                                          # none is a no-op


def test_the_narrowest_scope_wins_setting_by_setting(d):
    C.apply_preset(d, "more_restrained")                                  # project: intensity -2, movement reduce, exaggeration -1
    C.apply_preset(d, "stronger_eye_contact", "characters", "Tunde")
    C.apply_preset(d, "more_expressive", "scenes", "1")                   # movement more beats the project's reduce in scene 1
    C.apply_preset(d, "longer_hesitation", "shots", "S01-01")
    k = C.effective(d, S0)
    assert k["movement"] == "more" and k["eye_contact"] == "stronger" and k["hesitation"] == 1.0
    assert C.effective(d, S1)["movement"] == "reduce" and C.effective(d, S1)["eye_contact"] == "stronger"      # scene 2: only the project and the character
    assert "eye_contact" not in C.effective(d, S3)                                                             # Ada's shot: no Tunde, so not his setting


def test_a_longer_hesitation_really_lengthens_the_beat_and_adds_a_pause(d):
    PD.beats_add(d, {**WATCHES_THE_DOOR, "duration": 2.0})
    base = PD.shot_beats(d, S0)[0]["duration"]
    C.apply_preset(d, "longer_hesitation", "shots", "S01-01")
    assert PD.shot_beats(d, S0)[0]["duration"] == base + 1.0
    assert "a visible pause of about 1 s" in PD.shot_text(d, S0)
    assert PD.load(d)["beats"][0]["duration"] == base                      # the beat you see on screen is untouched: the control plays it, it does not rewrite it


def test_more_restrained_lowers_the_beat_and_moves_the_acting_profile_one_step_quieter(d):
    PD.beats_add(d, WATCHES_THE_DOOR)                                       # intensity 3
    C.apply_preset(d, "more_restrained", "shots", "S01-01")
    assert PD.shot_beats(d, S0)[0]["intensity"] == 0                        # 3 - 2 (intensity) - 1 (understated)
    t = PD.shot_text(d, S0)
    assert "(barely visible)" in t and "keep body movement minimal" in t
    assert project(d)["performance"]["shots"]["S01-01"] == "restrained"      # natural -> restrained: the profile every prompt already reads


def test_less_dancing_marks_the_shots_in_reach_as_never_dancing(d):
    C.apply_preset(d, "less_dancing", "scenes", "2")
    assert project(d)["dance_shots"] == {"S02-01": "off"}
    r = C.apply_preset(d, "less_dancing")
    assert r["dance_marked"] == 4 and set(project(d)["dance_shots"]) == {s["id"] for s in SHOTS}


def test_the_energetic_end_is_a_floor_and_the_quiet_end_a_ceiling(d):
    for _ in range(8):
        C.apply_preset(d, "more_restrained", "shots", "S01-01")
    assert project(d)["performance"]["shots"]["S01-01"] == "restrained"
    for _ in range(8):
        C.apply_preset(d, "more_expressive", "shots", "S01-01")
    assert project(d)["performance"]["shots"]["S01-01"] == "energetic"


def test_a_control_must_be_known_and_have_somewhere_to_apply(d):
    with pytest.raises(SystemExit, match="Unknown creative control"):
        C.apply_preset(d, "make_it_pop")
    with pytest.raises(SystemExit, match="what it applies to"):
        C.apply_preset(d, "more_restrained", "scenes")
    with pytest.raises(SystemExit):
        C.apply_preset(d, "more_restrained", "moon", "1")


# ---------------------------------------------------------------- what kind of moment is it?

def test_your_choice_always_wins(d):
    C.set_mode(d, "S01-01", "still")
    m = C.mode_for_shot(d, S0)
    assert m["mode"] == "still" and m["source"] == "you"
    C.set_mode(d, "S01-01", None)
    assert C.mode_for_shot(d, S0)["source"] == "auto"
    with pytest.raises(SystemExit):
        C.set_mode(d, "S01-01", "moonwalk")


def test_a_shot_with_no_vocal_is_instrumental_and_a_sung_line_is_sung_in_the_story(d):
    assert C.mode_for_shot(d, S3)["mode"] == "instrumental"
    m = C.mode_for_shot(d, S0)
    assert m["mode"] == "sing_world" and "look into the lens" in m["why"]


def test_spoken_words_make_dialogue(d):
    sm = json.load(open(os.path.join(d, "songmap.json")))
    sm["lyrics"][0]["mode"], sm["lyrics"][1]["mode"] = "spoken", "spoken"
    json.dump(sm, open(os.path.join(d, "songmap.json"), "w"))
    assert C.mode_for_shot(d, S0)["mode"] == "dialogue"


def test_a_held_back_scene_with_no_vocal_is_stillness(d):
    direction.set_override(d, 4, "restrained")
    assert C.mode_for_shot(d, S3)["mode"] == "still" and "stillness" in C.mode_for_shot(d, S3)["why"]


def test_a_shot_dances_only_when_it_was_asked_for(d):
    for scene in (1, 2, 3, 4):
        direction.set_override(d, scene, "naturalistic")
    assert all(C.mode_for_shot(d, s)["mode"] != "dance" for s in SHOTS)                      # a danceable song is not a dance video
    set_project(d, dance_shots={"S02-01": "on"})
    assert C.mode_for_shot(d, S1)["mode"] == "dance" and C.mode_for_shot(d, S0)["mode"] != "dance"
    direction.set_override(d, 1, "full")
    assert C.mode_for_shot(d, S0)["mode"] == "dance"                                         # the scene's own reading may ask for it
    C.apply_preset(d, "less_dancing", "shots", "S01-01")
    assert C.mode_for_shot(d, S0)["mode"] != "dance"                                         # and 'less dancing' takes it back


def test_the_sentence_for_a_still_moment_is_positive_and_never_names_dancing(d):
    for m in C.MODES:
        t = C.mode_text({"mode": m, "source": "auto"}) or ""
        assert "danc" not in t.lower(), m
    assert "natural and grounded" in C.mode_text({"mode": "still", "source": "auto"})
    assert "eyes on the lens" in C.mode_text({"mode": "sing_camera", "source": "auto"})


def test_a_project_that_never_used_it_has_no_new_words_in_its_prompts(d):
    assert PD.shot_text(d, S0) is None and PD.shot_text(d, S3) is None                       # modes exist, but they are only written once there is direction
    C.set_mode(d, "S04-01", "still")
    assert "Stays physically still" in PD.shot_text(d, S3)                                   # your own choice is direction


# ---------------------------------------------------------------- how a look is acted

@pytest.mark.parametrize("look,needle", [("anime", "Anime acting"), ("claymation", "Stop-motion acting"), ("stylized-3d", "stylised 3D"), ("hand-drawn-2d", "drawn style")])
def test_a_stylised_look_keeps_its_design_when_it_feels(d, look, needle):
    set_project(d, look={"style": look})
    rule = C.style_rule(d, S1)
    assert needle in rule and "photo" in rule.lower()                                            # and each one says it must not become photographic
    PD.beats_add(d, {**WATCHES_THE_DOOR, "t": 32.0, "id": "x"})
    assert needle in PD.shot_text(d, S1)


@pytest.mark.parametrize("look", ["live-action", "photoreal-cgi", "auto"])
def test_a_photoreal_or_reference_led_look_adds_no_rule(d, look):
    set_project(d, look={"style": look})
    assert C.style_rule(d, S1) is None


def test_a_robot_or_an_animal_keeps_its_own_design_in_any_look(d):
    plan = json.load(open(os.path.join(d, "production.json")))
    plan["characters"][0]["appearance"] = "A rusted service robot with one lamp eye."
    plan["characters"][1]["appearance"] = "A tall fox in a red scarf."
    json.dump(plan, open(os.path.join(d, "production.json"), "w"))
    set_project(d, look={"style": "live-action"})
    assert "machine" in C.style_rule(d, S1) and "no human skin" in C.style_rule(d, S1)
    assert "animal's own design" in C.style_rule(d, {**S1, "performers": ["Ada"]})


# ---------------------------------------------------------------- one short, relevant paragraph

def test_the_text_never_exceeds_its_limit_and_drops_the_least_important_first(d):
    set_project(d, look={"style": "anime"})
    PD.profile_set(d, "Tunde", {"inner": "terrified", "outer": "confident"})
    C.apply_preset(d, "more_restrained", "shots", "S01-01")
    full = PD.shot_text(d, S0)
    assert "Anime acting" in full and "Play it:" in full
    PD.beats_set(d, [{**WATCHES_THE_DOOR, "id": f"b{i}", "t": 3.2 + i * 0.6, "duration": 0.6, "action": "a fairly long description of a particular small movement here"} for i in range(8)])
    t = PD.shot_text(d, S0)
    assert len(t) <= PD.SHOT_TEXT_LIMIT and "Performance beats, in order" in t and "Anime acting" not in t      # style went first, the beats stayed
    assert t.count(" s: ") <= 5


def test_the_video_prompt_carries_the_controls_and_the_look(d):
    set_project(d, look={"style": "anime"})
    PD.beats_add(d, WATCHES_THE_DOOR)
    C.apply_preset(d, "stronger_eye_contact", "shots", "S01-01")
    p = prompt(d, S0)
    assert "Tunde glances toward the door" in p and "hold eye contact" in p and "Anime acting" in p
    assert "danc" not in PD.shot_text(d, S0).lower()


@pytest.mark.security
@pytest.mark.parametrize("scope,key,word", [("shots", "S99-99", "shot"), ("scenes", "42", "scene"), ("characters", "Nobody", "character")])
def test_a_control_cannot_be_aimed_at_something_that_is_not_in_the_project(d, scope, key, word):
    with pytest.raises(SystemExit, match=f"That {word} is not in this project"):
        C.apply_preset(d, "more_restrained", scope, key)
    assert PD.load(d)["overrides"][scope] == {} and "dance_shots" not in project(d) and "performance" not in project(d)


def test_a_restrained_performance_shows_its_peaks_in_the_body_not_the_face(d):
    PD.beats_add(d, WATCHES_THE_DOOR)
    C.apply_preset(d, "more_restrained", "shots", "S01-01")                                       # intensity -2, understated
    text = PD.shot_text(d, S0)
    assert "a peak shows in the body (a tightened grip, a held breath), not the face" in text
    C.reset(d, "shots", "S01-01")
    C.apply_preset(d, "less_exaggerated", "shots", "S01-01")                                      # understated only, intensity -1
    assert "small, understated expressions" in PD.shot_text(d, S0) and "a peak shows in the body" not in PD.shot_text(d, S0)
