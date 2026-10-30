"""Performance review: the acting findings the Supervisor lists, each labelled technical or artistic, with a reason and a fix. Free and local. Nothing here claims to measure authenticity or faces."""
import json
import os

import pytest

from pulseframe_analysis import onboarding, performance_craft as C, performance_director as PD, performance_review as PR, supervisor as SV
from tests.test_performance_director import PLAN, SONG, WATCHES_THE_DOOR, d  # noqa: F401  (the same Exit Plan project)

pytestmark = pytest.mark.unit


def beat(**kw):
    return {**WATCHES_THE_DOOR, "cue": "instrumental", "lyric": None, **kw}


def adjacent(d):
    """Two shots that touch (0-10 and 10-20) with the same two people, then a shot without Tunde (20-30)."""
    plan = json.loads(json.dumps(PLAN))
    shots = [{"id": "A", "scene": 1, "number": 1, "start": 0.0, "end": 10.0, "performers": ["Tunde", "Ada"], "description": "a"},
             {"id": "B", "scene": 1, "number": 2, "start": 10.0, "end": 20.0, "performers": ["Tunde", "Ada"], "description": "b"},
             {"id": "C", "scene": 2, "number": 1, "start": 20.0, "end": 30.0, "performers": ["Ada"], "description": "c"}]
    plan["scenes"] = [{"number": 1, "heading": "INT.", "start": 0, "end": 20, "shots": shots[:2]}, {"number": 2, "heading": "INT.", "start": 20, "end": 30, "shots": shots[2:]}]
    json.dump(plan, open(os.path.join(d, "production.json"), "w"))


def titles(d, nature=None):
    return [f["title"] for f in PR.findings(d) if nature is None or f["nature"] == nature]


# ---------------------------------------------------------------- a project that never used it hears nothing from here

def test_a_project_that_never_used_the_director_has_no_findings(d):
    assert PR.used(d) is False and PR.findings(d) == []


def test_choosing_a_moment_is_using_it(d):
    C.set_mode(d, "S01-01", "acting")
    assert PR.used(d) is True


# ---------------------------------------------------------------- technical findings

def test_a_beat_that_continues_into_a_shot_with_the_same_person_is_not_cut_off(d):
    adjacent(d)
    PD.beats_add(d, beat(t=8.0, duration=5.0, character="Tunde", id="carries"))
    assert "Acting beat runs past the cut" not in titles(d)                                       # shot B has Tunde, so it carries on
    PD.beats_remove(d, "carries")
    PD.beats_add(d, beat(t=18.0, duration=5.0, character="Tunde", id="cut"))                       # shot C has no Tunde
    f = [x for x in PR.findings(d) if x["title"] == "Acting beat runs past the cut"]
    assert len(f) == 1 and f[0]["shot"] == "B" and "after the cut" in f[0]["detail"] and "Shorten the beat" in f[0]["fix"]


def test_a_shot_marked_singing_with_no_vocal_under_it(d):
    C.set_mode(d, "S04-01", "sing_world")
    f = [x for x in PR.findings(d) if x["title"].startswith("Marked as singing")]
    assert f and f[0]["nature"] == "technical" and f[0]["shot"] == "S04-01" and "over nothing" in f[0]["detail"]
    C.set_mode(d, "S04-01", "instrumental")
    assert not [x for x in PR.findings(d) if x["title"].startswith("Marked as singing")]


def test_a_vocal_under_a_shot_you_marked_instrumental_when_someone_would_sing_it(d):
    p = json.load(open(os.path.join(d, "project.json")))
    json.dump({**p, "sing_shots": {"S01-01": "on"}}, open(os.path.join(d, "project.json"), "w"))
    C.set_mode(d, "S01-01", "instrumental")
    assert "A vocal is heard and someone on screen would sing it" in titles(d, "technical")


def test_dance_direction_on_a_shot_played_as_stillness_is_the_most_serious(d, monkeypatch):
    C.set_mode(d, "S02-01", "still")
    monkeypatch.setattr(onboarding, "movement_for", lambda d_, shot, kind="video": "Dance: big moves" if shot["id"] == "S02-01" else None)
    f = [x for x in PR.findings(d) if x["title"].startswith("Dance direction")]
    assert len(f) == 1 and f[0]["severity"] == "major" and f[0]["shot"] == "S02-01" and "asked to dance" in f[0]["detail"]
    assert "never dance" in f[0]["fix"]
    monkeypatch.setattr(onboarding, "movement_for", lambda d_, shot, kind="video": None)
    assert not [x for x in PR.findings(d) if x["title"].startswith("Dance direction")]


# ---------------------------------------------------------------- artistic findings

def segment(**kw):
    return {"start": 80, "end": 100, "section": "Bridge", "felt": "dawning trust", "meaning": "m", "intensity": 5, "tension": 3, "turning_point": True, **kw}


def test_no_acting_where_the_song_turns_is_an_artistic_note_that_allows_stillness(d):
    PD.emotion_set(d, [segment()])
    f = [x for x in PR.findings(d) if x["title"] == "No acting beat where the song turns"]
    assert len(f) == 1 and f[0]["nature"] == "artistic" and f[0]["shot"] == "S03-01" and "valid choice" in f[0]["detail"]
    PD.beats_add(d, beat(t=88.0, hold=True, character="Tunde", id="held"))
    assert "No acting beat where the song turns" not in titles(d)


def test_high_tension_with_no_beat_is_noticed_but_a_short_moment_is_not(d):
    PD.emotion_set(d, [segment(turning_point=False, tension=9)])
    assert "No acting beat at a moment of high tension" in titles(d, "artistic")
    PD.emotion_set(d, [segment(turning_point=False, tension=9, start=84, end=86)])
    assert "No acting beat at a moment of high tension" not in titles(d)


def test_acting_much_bigger_or_quieter_than_the_feeling(d):
    PD.emotion_set(d, [segment(turning_point=False, intensity=3, tension=2)])
    PD.beats_add(d, beat(t=85.0, intensity=9, character="Tunde", id="loud"))
    big = [x for x in PR.findings(d) if x["title"] == "Acting bigger than the feeling"]
    assert len(big) == 1 and "9/10" in big[0]["detail"] and "3/10" in big[0]["detail"] and "Less exaggerated" in big[0]["fix"]
    PD.emotion_set(d, [segment(turning_point=False, intensity=9, tension=9)])
    PD.beats_remove(d, "loud")
    PD.beats_add(d, beat(t=85.0, intensity=2, character="Tunde", id="quiet"))
    q = [x for x in PR.findings(d) if x["title"] == "Acting much quieter than a tense moment"]
    assert len(q) == 1 and q[0]["severity"] == "info" and "can be deliberate" in q[0]["detail"]


def test_a_jump_in_how_big_a_person_plays_across_the_cut(d):
    adjacent(d)
    PD.beats_add(d, beat(t=7.0, duration=2.5, intensity=2, character="Tunde", id="a"))
    PD.beats_add(d, beat(t=10.5, duration=2.0, intensity=9, character="Tunde", id="b"))
    f = [x for x in PR.findings(d) if x["title"] == "Emotional jump across the cut"]
    assert len(f) == 1 and f[0]["shot"] == "B" and f[0]["nature"] == "artistic" and "2/10" in f[0]["detail"] and "9/10" in f[0]["detail"]


def test_the_same_jump_inside_one_shot_is_named_differently_and_a_turning_point_excuses_it(d):
    adjacent(d)
    PD.beats_add(d, beat(t=1.0, duration=2.0, intensity=1, character="Tunde", id="a"))
    PD.beats_add(d, beat(t=3.5, duration=2.0, intensity=8, character="Tunde", id="b"))
    assert "Sudden change in how big the acting is" in titles(d)
    PD.emotion_set(d, [segment(start=0, end=6, turning_point=True)])
    assert "Sudden change in how big the acting is" not in titles(d)


def test_a_small_change_or_a_long_gap_is_not_a_jump(d):
    adjacent(d)
    PD.beats_add(d, beat(t=1.0, duration=1.0, intensity=3, character="Tunde", id="a"))
    PD.beats_add(d, beat(t=2.5, duration=1.0, intensity=7, character="Tunde", id="b"))
    PD.beats_add(d, beat(t=15.0, duration=1.0, intensity=0, character="Tunde", id="far"))
    assert not [t for t in titles(d) if "jump" in t.lower() or "Sudden" in t]


# ---------------------------------------------------------------- honesty

def test_it_says_faces_are_not_compared_and_never_claims_authenticity(d):
    PD.beats_add(d, beat(t=4.0, id="x", character="Tunde"))
    nm = [f for f in PR.findings(d) if f["nature"] == "not measured"]
    assert len(nm) == 1 and nm[0]["severity"] == "info" and "not measured" in nm[0]["detail"]
    text = json.dumps(PR.findings(d)).lower()
    assert "authentic" not in text and "convinc" not in text and "believab" not in text


def test_every_finding_has_a_reason_a_fix_and_a_kind(d):
    adjacent(d)
    PD.emotion_set(d, [segment()])
    PD.beats_add(d, beat(t=18.0, duration=5.0, character="Tunde", id="cut"))
    C.set_mode(d, "C", "sing_camera")
    fs = PR.findings(d)
    assert len(fs) >= 3
    for f in fs:
        assert f["nature"] in ("technical", "artistic", "not measured") and f["detail"] and f["fix"] and f["basis"] and f["severity"] in ("major", "minor", "info")
    assert [f["severity"] for f in fs] == sorted((f["severity"] for f in fs), key={"major": 0, "minor": 1, "info": 2}.get)


# ---------------------------------------------------------------- in the Supervisor

def supervisor_items(d):
    json.dump({"jobs": []}, open(os.path.join(d, "jobs.json"), "w"))
    return [i for i in SV.collect(d) if i["source"].startswith("performance")]


def test_a_project_that_never_used_it_has_no_new_supervisor_items(d):
    assert supervisor_items(d) == []


def test_findings_appear_in_the_supervisor_with_their_kind_and_can_be_accepted_or_ignored_but_not_re_rendered(d):
    C.set_mode(d, "S04-01", "sing_world")
    items = supervisor_items(d)
    mine = [i for i in items if i["title"].startswith("Marked as singing")]
    assert mine and mine[0]["source"] == "performance (technical)" and mine[0]["actions"] == ["accept", "ignore"]
    assert not any(i["source"] == "performance (technical)" and "fix" in i["actions"] for i in items)
    out = SV.decide(d, mine[0]["id"], "ignore")
    assert next(i for i in out["items"] if i["id"] == mine[0]["id"])["status"] == "ignore"
    with pytest.raises(SystemExit, match="isn't available"):
        SV.decide(d, mine[0]["id"], "regenerate", provider="fal")


def test_the_command_line_action(d, capsys):
    C.set_mode(d, "S04-01", "sing_world")
    assert PD.main(["review", d]) == 0
    out = json.loads(capsys.readouterr().out.splitlines()[-1])["data"]
    assert out["used"] is True and any(f["title"].startswith("Marked as singing") for f in out["findings"])
