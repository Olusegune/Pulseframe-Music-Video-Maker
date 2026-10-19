"""Instruments: a shot where the piano plays shows the piano, in the right way for its framing, and never in a quiet story scene."""
import json

import pytest

from pulseframe_analysis import anatomy, instruments as IN, render as R
from tests.test_lipsync_mode import preview


def test_words_mean_the_catalogue_instrument():
    assert IN.canonical("pianist") == "piano" and IN.canonical("Saxophone") == "saxophone" and IN.canonical("kazoo") is None


def test_an_instrument_that_plays_only_for_part_of_the_song():
    e = {"name": "piano", "from": 30, "to": 60}
    assert IN.playing(e, 40, 45) and not IN.playing(e, 0, 20) and not IN.playing(e, 61, 70) and IN.playing({"name": "piano"}, 0, 5)


def test_the_cue_follows_the_framing():
    assert "hands" in IN.cue_for({"framing": "Close-up"}, "piano")
    assert "seated at the piano" in IN.cue_for({"framing": "Medium shot"}, "piano")
    assert "clearly visible" in IN.cue_for({"framing": "Wide establishing"}, "piano")


def test_unknown_instruments_are_refused(tmp_path, monkeypatch):
    preview(tmp_path, monkeypatch)
    with pytest.raises(SystemExit):
        IN.set_declared(str(tmp_path / "pv"), ["kazoo"])


def test_recommend_apply_and_the_prompt_carries_it(tmp_path, monkeypatch):
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    monkeypatch.setattr("pulseframe_analysis.direction.quiet_story_scene", lambda d, s: False)
    monkeypatch.setattr(IN, "heard", lambda d: [])
    r = IN.set_declared(d, [{"name": "piano", "from": 0, "to": 30}])
    assert [x["shot"] for x in r["shots"]] == ["S01-01"] and not r["shots"][0]["applied"]
    r = IN.apply(d)
    assert r["applied_now"] == 1 and r["shots"][0]["applied"]
    out = R.preview(d, "S01-01", "kie", "bytedance/seedance-2", None)
    assert "the piano the song is playing here is played on screen" in out["payload"][out["manifest"]["roles"].get("prompt", "prompt")]
    shot = json.load(open(d + "/production.json"))["scenes"][0]["shots"][0]
    assert not anatomy.hands_guard({**shot, "instrument_cue": r["shots"][0]["cue"]}, False)          # an instrument is expected, so no "empty hands" rule
    IN.clear(d, ["S01-01"])
    assert not IN.suggest(d)["shots"][0]["applied"]


def test_a_quiet_story_scene_is_left_alone(tmp_path, monkeypatch):
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    monkeypatch.setattr("pulseframe_analysis.direction.quiet_story_scene", lambda d, s: True)
    r = IN.set_declared(d, ["piano"])
    assert r["shots"] == [] and r["skipped"][0]["shot"] == "S01-01"
