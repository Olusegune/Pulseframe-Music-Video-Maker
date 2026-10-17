"""Dance direction only where a shot is about dancing. Notes written for a song section used to reach every shot of it where those people appear, so a shot of a woman unrolling a
runner was also told to 'enter in color order' and 'carry no object'. Now: a shot whose own text is not about dancing is told the action wins and gets no dance pose in its keyframe;
a person can say 'always' or 'never' for a shot; and a designed choreography plan is untouched."""
import json
import os

import pytest

from pulseframe_analysis import onboarding as OB, performance as PF, render as R

NOTES = ("[Producer] Auntie Mercy (group dance choreography): Assembly Step: Enter in color order and form rear line, Mercy left Patience center Blessing right.; "
         "Short forward walking steps; Carry no object during final formation; Upright; Queen; West doorway to north platform")
RUNNER = {"id": "S01-03", "scene": 1, "number": 3, "start": 8.5, "end": 10.2, "section": "Verse 1", "performers": ["Auntie Mercy", "Beatrice"],
          "description": "Auntie Mercy unrolls a red runner across the floor toward the foreground while Beatrice watches.",
          "beats": ["Auntie Mercy unrolls a red runner across the floor."], "performance": "Mercy focuses on the runner with practical determination.",
          "movement": "Mercy unrolls the red runner forward across the floor; Beatrice remains watchful and composed."}
DANCE = {**RUNNER, "id": "S01-04", "description": "Auntie Mercy and the aunties dance the assembly step in formation to the beat.", "beats": ["The aunties dance in formation."],
         "performance": "Joyful, rehearsed.", "movement": "Short forward steps in a line."}


@pytest.fixture
def d(tmp_path):
    d = str(tmp_path)
    json.dump({"title": "T", "song": "song.wav"}, open(os.path.join(d, "project.json"), "w"))
    OB.choreo_set(d, {"mode": "written", "sections": [{"section": "Verse 1", "performers": ["Auntie Mercy"], "notes": NOTES}]})
    return d


def set_dance(d, mapping):
    PF.set_(d, {"dance": mapping})


# ---------------------------------------------------------------- which shots are about dancing

@pytest.mark.parametrize("text,yes", [("They dance in formation", True), ("a choreographed entrance", True), ("grooving to the beat", True), ("swaying with the music", True),
                                      ("she moves on the beat", True), ("the routine begins", True), ("unrolls a red runner", False), ("steps toward the door", False),
                                      ("carries a tray of food", False), ("a wide shot of the room", False), ("", False)])
def test_a_shot_is_about_dancing_when_its_own_text_says_so(text, yes):
    assert OB.is_dance_shot({"description": text}) is yes


def test_the_song_section_a_shot_sits_in_says_nothing_about_that_shot():
    assert OB.is_dance_shot({"section": "Dance break", "description": "She unrolls a runner."}) is False


# ---------------------------------------------------------------- what the prompt is told

def test_a_shot_that_is_not_dancing_is_told_the_action_wins(d):
    v = OB.movement_for(d, RUNNER, "video")
    assert v.startswith("Dance direction for this song section applies only if this shot's action is dancing") and "always wins" in v
    assert not v.startswith("Choreography:") and len(v) < 160                          # one sentence: a hint, not a second script
    assert "Assembly" not in v and "color order" not in v and "Carry no object" not in v   # and none of the steps, which in a shot about something else only confuse


def test_a_shot_with_no_text_at_all_keeps_the_full_direction(d):
    """Nothing says it is not about dancing, so it is treated as before (shots made by hand, or planned before anyone described them)."""
    bare = {"id": "S01-09", "scene": 1, "start": 0.0, "end": 2.0, "section": "Verse 1", "performers": ["Auntie Mercy"]}
    assert OB.movement_for(d, bare, "video").startswith("Choreography: ") and OB.movement_for(d, bare, "image").startswith("Movement direction: ")


def test_a_keyframe_of_a_shot_that_is_not_dancing_gets_no_dance_pose(d):
    assert OB.movement_for(d, RUNNER, "image") is None


def test_a_dance_shot_gets_the_full_direction(d):
    assert OB.movement_for(d, DANCE, "video").startswith("Choreography: ") and "Assembly Step" in OB.movement_for(d, DANCE, "video")
    assert OB.movement_for(d, DANCE, "image").startswith("Movement direction: ")


def test_always_gives_a_shot_the_full_direction_and_never_removes_it(d):
    set_dance(d, {"S01-03": "on", "S01-04": "off"})
    assert OB.movement_for(d, RUNNER, "video").startswith("Choreography: ")
    assert OB.movement_for(d, RUNNER, "image").startswith("Movement direction: ")
    assert OB.movement_for(d, DANCE, "video") is None and OB.movement_for(d, DANCE, "image") is None


def test_automatic_puts_a_shot_back_to_deciding_for_itself(d):
    set_dance(d, {"S01-03": "on"})
    set_dance(d, {"S01-03": "auto"})
    assert OB.movement_for(d, RUNNER, "video").startswith("Dance direction for this song section applies only")
    assert OB.dance_override(d, "S01-03") == "auto"


def test_other_people_are_not_affected(d):
    other = {**RUNNER, "performers": ["Solomon"]}
    assert OB.movement_for(d, other, "video") is None                                  # the notes were written for Mercy only (unchanged behaviour)


def test_a_designed_choreography_plan_is_untouched(d):
    c = OB.choreo_get(d)
    c["plan"] = {"bpm": 120, "shots": {"S01-03": {"dancing": True, "pose": "arms up", "motion": "the aunties pulse in a line", "energy": 5}}}
    json.dump(c, open(os.path.join(d, "choreography.json"), "w"))
    assert OB.movement_for(d, RUNNER, "video").startswith("Choreography (dance, on the beat at 120 BPM): the aunties pulse")      # the plan said this shot dances
    assert OB.movement_for(d, {**RUNNER, "id": "S01-09"}, "video") is None                                                   # a plan exists and this shot is acting-led


def test_the_style_that_means_no_dance_still_means_no_dance(d):
    OB.choreo_set(d, {"mode": "written", "style": "Minimal performance (no dance)", "sections": [{"section": "Verse 1", "performers": ["Auntie Mercy"], "notes": NOTES}]})
    set_dance(d, {"S01-03": "on"})
    assert OB.movement_for(d, RUNNER, "video") is None


# ---------------------------------------------------------------- the choice is stored safely

def test_choosing_dance_direction_does_not_switch_acting_on_for_the_project(d):
    before = json.load(open(os.path.join(d, "project.json")))
    got = PF.set_(d, {"dance": {"S01-03": "off"}})
    after = json.load(open(os.path.join(d, "project.json")))
    assert "performance" not in after and after["dance_shots"] == {"S01-03": "off"}       # no acting profile appeared, so no prompt text changed elsewhere
    assert got["dance"] == {"S01-03": "off"} and "performance" not in before


def test_a_bad_choice_is_refused_and_changes_nothing(d):
    with pytest.raises(SystemExit, match="automatic, always or never"):
        PF.set_(d, {"dance": {"S01-03": "maybe"}})
    assert "dance_shots" not in json.load(open(os.path.join(d, "project.json")))


def test_a_damaged_project_file_means_automatic(d):
    open(os.path.join(d, "project.json"), "w").write("{not json")
    assert OB.dance_override(d, "S01-03") == "auto"
    json.dump({"dance_shots": ["x"]}, open(os.path.join(d, "project.json"), "w"))
    assert OB.dance_override(d, "S01-03") == "auto"


# ---------------------------------------------------------------- the whole prompt, as the render builds it

def test_the_runner_shots_prompt_no_longer_contradicts_its_action(d, monkeypatch):
    from tests.test_native_dialogue import _talking
    shot = R._with_movement(d, dict(RUNNER))
    req = R.compile_request(shot, None, {"meta": {}, "characters": [], "scenes": []}, {"look": {"style": "auto"}}, _talking(), [])
    prompt = req["prompt"]
    assert "Dance direction for this song section applies only if this shot's action is dancing" in prompt
    assert "Choreography: " not in prompt and "Carry no object" not in prompt and "color order" not in prompt
    assert "unrolls a red runner" in prompt                                                # the action is still there, first


# ---------------------------------------------------------------- 1.39: a chorus is performed

CHORUS_NOTES = {
    "q": "[Producer] Beatrice (featured dance): Mother Stamp: Accent title with right foot press; Right foot accent; Toward lens, In place, then Approval Gate: Open arms, then right palm halt; hold for the audience.",
    "a": "[Producer] {n} (group dance choreography): Mama Salute: Right hand brow salute, release into open palm, smile; Right heel lifts; Upright; Front",
}
STANDING = {"id": "S04-01", "scene": 4, "number": 1, "start": 54.0, "end": 58.6, "section": "Chorus 1", "performers": ["Beatrice", "Auntie Mercy", "Auntie Patience", "Auntie Blessing"],
            "description": "Beatrice stands full-body with her feet planted while the aunties watch her with approval.", "beats": ["Queen Bee plants her feet and delivers one emphatic accent."],
            "performance": "Matriarch holding court.", "movement": "Beatrice plants both feet firmly; the aunties remain poised."}


@pytest.fixture
def chorus(tmp_path):
    d = str(tmp_path)
    json.dump({"title": "T", "song": "song.wav"}, open(os.path.join(d, "project.json"), "w"))
    secs = [{"section": "Chorus", "performers": ["Beatrice"], "notes": CHORUS_NOTES["q"]}] + \
           [{"section": "Chorus", "performers": [n], "notes": CHORUS_NOTES["a"].format(n=n)} for n in ("Auntie Mercy", "Auntie Patience", "Auntie Blessing")]
    OB.choreo_set(d, {"mode": "written", "sections": secs})
    return d


def test_a_standing_shot_in_a_chorus_is_still_given_the_dance(chorus):
    v = OB.movement_for(chorus, STANDING, "video")
    assert v.startswith("Choreography (the song's chorus 1, performed to the beat): ")
    assert "Mother Stamp" in v and "Mama Salute" in v and "from the staging described above" in v


def test_the_same_steps_for_three_people_are_said_once(chorus):
    v = OB.movement_for(chorus, STANDING, "video")
    assert v.count("Mama Salute") == 1 and "Auntie Mercy, Auntie Patience and Auntie Blessing (group dance choreography)" in v
    assert len(v) < 1000 and "Approval Gate" not in v.split("Mama Salute")[0].split("Mother Stamp")[1][200:]    # a long note keeps its first move: a few seconds hold one


def test_the_start_picture_of_a_chorus_is_caught_mid_dance_and_a_never_removes_it(chorus):
    v = OB.movement_for(chorus, STANDING, "image")
    assert v.startswith("Caught mid-dance, on the beat") and "Mother Stamp" in v and len(v) < 520          # a still shows one moment: the first move, short
    set_dance(chorus, {"S04-01": "off"})
    assert OB.movement_for(chorus, STANDING, "video") is None and OB.movement_for(chorus, STANDING, "image") is None


def test_a_bridge_and_a_break_are_performed_too_but_a_verse_is_not(chorus):
    c = OB.choreo_get(chorus)
    c["sections"].append({"section": "Bridge", "performers": ["Beatrice"], "notes": "[Producer] Beatrice (featured dance): Emergency Hand: Lift right hand slowly to forehead."})
    json.dump(c, open(os.path.join(chorus, "choreography.json"), "w"))
    assert OB.movement_for(chorus, {**STANDING, "section": "Bridge 1"}, "video").startswith("Choreography (the song's bridge 1, performed to the beat)")
    assert OB.movement_for(chorus, {**STANDING, "section": "Verse 1"}, "video") is None


def test_a_verse_still_lets_the_action_win(d):
    assert OB.movement_for(d, RUNNER, "video").startswith("Dance direction for this song section applies only")      # unchanged: only the hook is performed


def test_the_director_is_asked_to_make_a_music_video():
    from pulseframe_analysis import director as DR
    assert "MUSIC VIDEO" in DR.SYSTEM and "Performance means acting, not dancing" not in DR.SYSTEM and "Not dance unless scripted" not in json.dumps(DR.SHOT_SCHEMA)


def test_the_director_is_given_the_choreography_for_the_sections_of_the_scene(chorus):
    from pulseframe_analysis import director as DR
    scene = {"number": 4, "heading": "H", "fields": {}, "notes": "", "characters": ["Beatrice"], "start": 50.0, "end": 60.0, "shots": [{"performers": ["Beatrice"]}], "sung_lines": []}
    plan = {"meta": {}, "characters": []}
    song = {"bpm": 107, "beats": [], "lyrics": [], "sections": [{"label": "Chorus 1", "start": 54, "end": 74}, {"label": "Verse 1", "start": 18, "end": 45}]}
    brief = json.loads(DR.scene_brief(plan, scene, song, None, DR.choreo_of(chorus)))
    assert [c["section"] for c in brief["choreography_by_song_section"]] == ["Chorus"] and "Mother Stamp" in brief["choreography_by_song_section"][0]["notes"]
    assert "choreography_by_song_section" not in json.loads(DR.scene_brief(plan, {**scene, "start": 18.0, "end": 40.0}, {**song, "sections": [{"label": "Verse 1", "start": 18, "end": 45}]}, None, DR.choreo_of(chorus)))
