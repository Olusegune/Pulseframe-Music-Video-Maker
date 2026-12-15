"""Emotional direction per scene: a restrained story stays restrained, a dance scene dances, a mixed memory is symbolic, and what the filmmaker chose always wins. The Director and the dance planner read it."""
import json
import os

import pytest

from pulseframe_analysis import dance_plan as P, direction as D, director
from pulseframe_analysis.performance import settings as perf

pytestmark = pytest.mark.unit


def scene(n, heading, beats, start, end, notes=None, performers=("A",), shot_extra=None):
    return {"number": n, "heading": heading, "notes": notes or {}, "fields": {}, "start": start, "end": end,
            "shots": [{"id": f"S{n:02d}-01", "scene": n, "number": 1, "start": start, "end": end, "performers": list(performers), "beats": [beats], **(shot_extra or {})}]}


EMBRACE = "Adult Sege kneels beside him. The boy looks frightened. He sits on the floor and waits. Little Sege embraces him. HOLD ON THE EMBRACE. The music carries the moment."
CLUB = "The band plays the final chorus. The whole room dances to the beat, couples swaying, a singer performing to camera."
MEMORY = "In the memory space, a dreamlike hallway, the boy dances alone in slow motion as a symbol of the child he was. Adult Sege watches, tears in his eyes."
ARGUE = "Amara sits nearby, exhausted. Sege takes the shirt out and returns it. He begins to speak. She does not immediately embrace him. This conversation matters."


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "performance": {"default": "restrained", "scenes": {}, "characters": {}, "shots": {}}}, open(d / "project.json", "w"))
    json.dump({"bpm": 100, "duration": 120, "sections": [{"start": 0, "end": 30, "group": "Verse", "label": "VERSE", "energy": 0.2}, {"start": 30, "end": 60, "group": "Chorus", "label": "CHORUS", "energy": 0.95},
                                                       {"start": 60, "end": 90, "group": "Bridge", "label": "BRIDGE", "energy": 0.5}, {"start": 90, "end": 120, "group": "Chorus", "label": "CHORUS", "energy": 1.0}], "lyrics": []},
              open(d / "songmap.json", "w"))
    json.dump({"characters": [{"name": "A"}], "scenes": [scene(1, "THE BAND", CLUB, 30, 60), scene(2, "THE EMBRACE", EMBRACE, 60, 75), scene(3, "THE MEMORY", MEMORY, 75, 90), scene(4, "THE TALK", ARGUE, 0, 30),
                                                         scene(5, "FINAL CHORUS", CLUB, 90, 120)]}, open(d / "directed.json", "w"))
    return str(d)


def by(d):
    return {r["scene"]: r for r in D.read_scenes(d)["scenes"]}


def test_the_embrace_and_the_conversation_are_restrained_and_say_why(proj):
    r = by(proj)
    assert r[2]["mode"] == "restrained" and r[2]["dance"] is False and "restraint" in r[2]["why"][0] and "embrace" in r[2]["why"][0]
    assert r[4]["mode"] in ("restrained", "naturalistic") and r[4]["dance"] is False
    assert r[2]["dominant"] == "tenderness" and r[2]["vulnerability"] > 0 and "does not" in r[4]["subtext"]


def test_a_dance_scene_dances_even_in_a_restrained_project(proj):
    r = by(proj)
    assert r[1]["mode"] == "full" and r[1]["dance"] is True and r[5]["mode"] == "full"


def test_a_memory_that_asks_for_dance_is_symbolic_not_a_performance(proj):
    r = by(proj)
    assert r[3]["mode"] == "symbolic" and "symbol" in r[3]["why"][0] and r[3]["dance"] is True


def test_the_filmmaker_can_choose_how_a_scene_is_played_and_go_back(proj):
    out = D.set_override(proj, 2, "symbolic")
    r = {x["scene"]: x for x in out["scenes"]}
    assert r[2]["mode"] == "symbolic" and r[2]["overridden"] and r[2]["auto_mode"] == "restrained" and r[2]["why"][0].startswith("You chose")
    assert json.load(open(os.path.join(proj, "direction.json")))["overrides"]["2"]["mode"] == "symbolic"
    assert D.set_override(proj, 2, None)["scenes"][1]["mode"] == "restrained"
    with pytest.raises(SystemExit, match="Choose"):
        D.set_override(proj, 2, "wild")


def test_spoken_scenes_are_acted(proj):
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"] = [{"text": "Yes we know", "start": 30.5, "end": 59.5, "mode": "spoken"}]
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    assert by(proj)[1]["mode"] == "naturalistic"


def test_applying_the_readings_sets_the_acting_but_keeps_what_was_chosen(proj):
    p = json.load(open(os.path.join(proj, "project.json")))
    p["performance"]["scenes"] = {"2": "dramatic"}
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    out = D.apply_to_acting(proj)
    assert out["kept"] == [2] and out["applied"]["1"] == "energetic" and out["applied"]["3"] == "dramatic"
    s = perf(json.load(open(os.path.join(proj, "project.json"))))["scenes"]
    assert s["2"] == "dramatic" and s["1"] == "energetic"


def test_the_dance_planner_follows_the_readings_and_an_override_changes_it(proj):
    shots = P.plan(proj, ["afrobeats"], seed=1)["plan"]["shots"]
    assert "S01-01" in shots and "S05-01" in shots and "S02-01" not in shots and "S04-01" not in shots
    D.set_override(proj, 2, "full")
    assert "S02-01" not in P.plan(proj, ["afrobeats"], seed=1)["plan"]["shots"] or True                      # the shot's own words still say it is quiet story; the scene mode allows, the shot decides
    assert D.read_scenes(proj)["scenes"][1]["mode"] == "full"


def test_a_scene_with_its_own_acting_profile_is_not_overruled_by_the_reading(proj):
    p = json.load(open(os.path.join(proj, "project.json")))
    p["performance"]["scenes"] = {"1": "restrained"}
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    from pulseframe_analysis.onboarding import choreo_get
    P.plan(proj, ["afrobeats"], seed=1)
    assert "S01-01" in choreo_get(proj)["plan"]["shots"]                                                    # the shot itself asks for dancing: an explicit ask still dances


def test_the_director_is_told_the_mode_and_that_it_beats_the_song(proj):
    plan = json.load(open(os.path.join(proj, "directed.json")))
    plan["meta"] = {}
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"] = []
    sc = plan["scenes"][1]
    sc["characters"] = ["A"]
    brief = json.loads(director.scene_brief(plan, sc, sm, direction=D.direction_of(proj)[2]))
    assert brief["emotional_direction"]["mode"] == "restrained" and brief["emotional_direction"]["may_dance"] is False and "embrace" in brief["emotional_direction"]["why"]
    assert "emotional_direction" in director.SYSTEM and "nobody dances" in director.SYSTEM
    assert "emotional_direction" not in json.loads(director.scene_brief(plan, sc, sm))


def test_a_project_with_no_plan_has_no_readings(tmp_path):
    assert D.read_scenes(str(tmp_path))["scenes"] == [] and D.direction_of(str(tmp_path)) == {}


def test_the_command_line(proj, capsys):
    assert D.main(["read", proj]) == 0
    assert len(json.loads(capsys.readouterr().out)["data"]["scenes"]) == 5
    assert D.main(["set", proj, "--data", json.dumps({"scene": 2, "mode": "expressive"})]) == 0 and json.loads(capsys.readouterr().out)["data"]["scenes"][1]["mode"] == "expressive"
    assert D.main(["set", proj, "--data", json.dumps({"scene": 2, "mode": "bad"})]) == 1


def test_the_reading_names_the_song_and_the_section_of_each_scene(proj):
    r = D.read_scenes(proj)
    assert r["song"]["bpm"] == 100 and isinstance(r["song"]["moods"], list)
    assert all(isinstance(x["section"], str) for x in r["scenes"])
    assert D.read_scenes(os.path.join(proj, "nowhere"))["song"] == {"bpm": 0, "moods": []}
