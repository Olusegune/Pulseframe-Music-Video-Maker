"""A danceable song is not a dance video: the dance follows the story. Regression scenarios from The Exit Plan: a quiet embrace in a memory, an argument, a club performance, and mixed ones."""
import json
import os

import pytest

from pulseframe_analysis import checkup, dance_plan as P, emotion as E
from pulseframe_analysis.onboarding import choreo_get

pytestmark = pytest.mark.unit

EMBRACE = {"id": "S06-02", "scene": 6, "start": 130.0, "end": 143.0, "performers": ["Adult Sege", "Little Sege"], "framing": "extreme close-up",
           "beats": ["Adult Sege kneels beside him. The boy looks frightened. Sege does not force contact. He sits on the floor and waits. Little Sege embraces him. HOLD ON THE EMBRACE. The camera slowly pushes in. The music carries the moment."]}
ARGUMENT = {"id": "S06-01", "scene": 6, "start": 117.0, "end": 130.0, "performers": ["Sege", "Amara"], "beats": ["The travel bag lies open on the bed. Amara sits nearby, exhausted. Sege takes the shirt out. This conversation matters."]}
CLUB = {"id": "S08-01", "scene": 8, "start": 171.0, "end": 179.0, "performers": ["Band"], "beats": ["The band plays the final chorus, the room swaying and dancing slowly together."]}
HOOK_PLAIN = {"id": "S03-01", "scene": 3, "start": 35.0, "end": 42.0, "performers": ["Singer"], "beats": ["The singer performs to the camera under the spotlight."]}


def test_a_quiet_embrace_is_acted_not_danced_whatever_the_song_is_doing():
    c = E.dance_call(EMBRACE, profile="restrained", energy=9.0, section="Final Chorus 1")
    assert not c["dance"] and c["story"] and "embrac" in " ".join(c["restrained_by"] + c["story"]) and ("restraint" in c["why"] or "quiet story" in c["why"])
    assert not E.dance_call(EMBRACE, profile="energetic", energy=9.0, section="Chorus 1")["dance"]               # even an energetic project: the embrace is a story moment


def test_the_screenplays_own_words_about_restraint_win_over_the_music():
    c = E.dance_call({"id": "x", "beats": ["Wide on the stage."]}, profile="energetic", energy=9.0, section="Chorus 1", scene_text="No flashy transitions. The music carries the moment.")
    assert not c["dance"] and c["restrained_by"]


def test_an_explicit_dance_in_the_shot_is_danced_even_in_a_restrained_project():
    c = E.dance_call(CLUB, profile="restrained", energy=3.0, section="Verse 2")
    assert c["dance"] and "asks for dancing" in c["why"]


def test_what_the_filmmaker_marked_overrides_everything():
    assert E.dance_call(EMBRACE, profile="restrained", override="on")["dance"]
    assert not E.dance_call(CLUB, profile="energetic", override="off", energy=9.0, section="Chorus")["dance"]


def test_a_restrained_project_dances_only_in_a_loud_hook_with_nothing_quiet_in_the_shot():
    assert E.dance_call(HOOK_PLAIN, profile="restrained", energy=9.0, section="Chorus 2")["dance"]
    assert not E.dance_call(HOOK_PLAIN, profile="restrained", energy=5.0, section="Chorus 2")["dance"]
    assert not E.dance_call(HOOK_PLAIN, profile="restrained", energy=9.0, section="Verse 1")["dance"]


def test_spoken_words_are_acted():
    c = E.dance_call({"id": "x", "beats": ["Dance across the room."]}, profile="energetic", spoken=0.9, energy=9.0, section="Chorus")
    assert not c["dance"] and "spoken" in c["why"]


# ---------------------------------------------------------------- in a whole project

@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "Exit Plan", "performance": {"default": "restrained", "scenes": {}, "characters": {}, "shots": {}}}, open(d / "project.json", "w"))
    json.dump({"bpm": 100, "duration": 200, "sections": [
        {"start": 0, "end": 30, "group": "Verse", "label": "VERSE", "energy": 0.2}, {"start": 30, "end": 60, "group": "Chorus", "label": "CHORUS", "energy": 0.9},
        {"start": 110, "end": 150, "group": "Bridge", "label": "BRIDGE", "energy": 0.5}, {"start": 150, "end": 200, "group": "Chorus", "label": "CHORUS", "energy": 1.0}], "lyrics": []}, open(d / "songmap.json", "w"))
    shots = [HOOK_PLAIN, ARGUMENT, EMBRACE, CLUB]
    json.dump({"characters": [{"name": n} for n in ("Sege", "Amara", "Singer", "Band", "Adult Sege", "Little Sege")],
               "scenes": [{"number": sc, "heading": "x", "notes": {}, "shots": [s for s in shots if s["scene"] == sc]} for sc in (3, 6, 8)]}, open(d / "directed.json", "w"))
    return str(d)


def test_the_plan_for_a_restrained_story_dances_the_chorus_and_the_club_but_not_the_embrace(proj):
    r = P.plan(proj, ["afrobeats"], seed=1)
    shots = r["plan"]["shots"]
    assert "S06-02" not in shots and "S06-01" not in shots and "S08-01" in shots
    assert r["skipped"] >= 2 and "embrac" in r["plan"]["skipped"]["S06-02"] and shots["S08-01"]["why"]
    assert all(v["why"] for v in shots.values())


def test_asking_for_every_shot_still_works_but_never_dances_spoken_words(proj):
    r = P.plan(proj, ["afrobeats"], seed=1, scope="all")
    assert {"S06-02", "S06-01", "S08-01"} <= set(r["plan"]["shots"]) and r["skipped"] == 0


def test_a_plan_that_danced_the_embrace_is_caught_and_the_dance_can_be_taken_off(proj):
    P.plan(proj, ["afrobeats"], seed=1, scope="all")
    assert set(P.unfit(proj)) == {"S06-01", "S06-02"}
    item = [i for i in checkup.run(proj)["items"] if i["id"] == "dance:unfit"]
    assert item and item[0]["level"] == "fix" and item[0]["shots"] == ["S06-01", "S06-02"]
    out = P.clear_unfit(proj)
    assert out["cleared"] == 2 and set(choreo_get(proj)["plan"]["shots"]) == {"S03-01", "S08-01"}
    assert P.unfit(proj) == {} and not [i for i in checkup.run(proj)["items"] if i["id"] == "dance:unfit"]
    assert P.clear_unfit(proj) == {"cleared": 0, "shots": []}


def test_a_shot_marked_to_dance_in_the_acting_panel_stays_in_the_plan(proj):
    p = json.load(open(os.path.join(proj, "project.json")))
    p["dance_shots"] = {"S06-02": "on"}
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    assert "S06-02" in P.plan(proj, ["afrobeats"], seed=1)["plan"]["shots"]
    assert "S06-02" not in P.unfit(proj)


def test_a_dance_project_that_asks_for_energy_dances_more(proj):
    p = json.load(open(os.path.join(proj, "project.json")))
    p["performance"]["default"] = "energetic"
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    shots = P.plan(proj, ["afrobeats"], seed=1)["plan"]["shots"]
    assert "S03-01" in shots and "S08-01" in shots and "S06-02" not in shots
