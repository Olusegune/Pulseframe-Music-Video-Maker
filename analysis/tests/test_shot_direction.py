"""One resolved direction per shot: read from what is already stored, each value saying who decided it."""
import json
import os

import pytest

from pulseframe_analysis import acting as A, performance_director as PD, rehearsal, review as RV, shot_direction as SD
from tests.test_acting import PLAN, SHOTS, SONG

SHOT = {**SHOTS[1], "id": "S01-02", "start": 4.0, "end": 8.0, "scene": 1}


@pytest.fixture
def d(tmp_path):
    d = str(tmp_path)
    json.dump(PLAN, open(os.path.join(d, "production.json"), "w"))
    json.dump(SONG, open(os.path.join(d, "songmap.json"), "w"))
    json.dump({"title": "T"}, open(os.path.join(d, "project.json"), "w"))
    return d


def by_key(r):
    return {f["key"]: f for f in r["fields"]}


def test_your_profile_beats_the_plan_and_each_value_says_who_decided(d):
    f = by_key(SD.resolve(d, SHOT))
    assert f["inner"]["source"] == "plan" and f["inner"]["value"] == SHOT["emotion"]
    who = SHOT["performers"][0]
    PD.profile_set(d, who, {"name": who, "inner": "ashamed", "outer": "composed"})
    A.beats_set(d, "S01-02", [{"t0": 0, "t1": 2, "what": "She lifts her glasses", "eyes": "down"}, {"t0": 2, "t1": 4, "what": "A tight smile"}])
    r = SD.resolve(d, SHOT)
    f = by_key(r)
    assert f["inner"]["value"] == f"{who}: ashamed" and f["inner"]["source"] == "you" and f["outer"]["from"] == "your choice"
    assert f["response"]["value"] == "She lifts her glasses" and f["ending"]["value"] == "A tight smile" and f["gaze"]["value"] == "down"
    assert len(r["beats"]) == 2 and "timed action" not in r["missing"]


def test_a_gap_is_named_not_filled_and_the_app_writes_nothing(d):
    before = sorted(os.listdir(d))
    r = SD.resolve(d, {"id": "x", "start": 0, "end": 2, "performers": ["Nobody"]})
    assert "what is shown" in r["missing"] and "outer" not in by_key(r)
    assert SD.resolve(d, {"id": "y", "performers": []})["missing"] == []
    assert sorted(os.listdir(d)) == before


def test_the_reviewer_is_not_asked_to_judge_the_apps_guesses():
    fields = [{"key": "inner", "value": "grief", "source": "inferred"}, {"key": "outer", "value": "still", "source": "you"}, {"key": "camera", "value": "wide", "source": "plan"}]
    assert SD.settled({"fields": fields}) == {"outer": "still"}


def test_review_and_rehearsal_read_the_same_answer(d):
    who = SHOT["performers"][0]
    PD.profile_set(d, who, {"name": who, "inner": "ashamed", "outer": "composed"})
    assert RV.performance_brief(d, SHOT)["outer"] == f"{who}: composed"
    card = next(c for c in rehearsal.plan(d)["cards"] if c["shot"] == "S01-02")
    assert any(f["key"] == "outer" and f["value"] == f"{who}: composed" for f in card["direction"]["fields"])
