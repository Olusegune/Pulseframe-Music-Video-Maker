"""The default take window (1.39): which part of a longer take a shot shows when nobody chose, and the length asked of the video model."""
import pytest

from pulseframe_analysis import fit, render

pytestmark = pytest.mark.unit


@pytest.mark.parametrize("beats", [["He turns.", "Adult Sege kneels and embraces him as the child dissolves into particles."], ["She walks away from the house."],
                                   ["The suitcase lid falls shut."], ["The child vanishes."], ["Two figures hug."]])
def test_a_shot_whose_last_beat_resolves_defaults_to_the_end_of_the_take(beats):
    assert fit.auto_fit({"id": "S", "beats": beats}) == {"mode": "tail"}


@pytest.mark.parametrize("shot", [{"beats": ["An EXIT sign glows green above her shoulder."]}, {"beats": ["Overhead wide shot revealing two people in bed."]},
                                  {"beats": ["She hugs him.", "They sit and talk quietly."]}, {"beats": []}, {}, None])
def test_everything_else_keeps_the_start_of_the_take(shot):
    assert fit.auto_fit(shot) is None


def test_a_project_can_keep_the_start_for_every_shot():
    assert fit.auto_fit({"beats": ["The child vanishes."]}, {"take_default": "start"}) is None


def test_a_window_you_chose_always_wins_and_says_so():
    shot = {"beats": ["The child vanishes."]}
    assert fit.effective_fit({"mode": "head"}, shot) == ({"mode": "head"}, "chosen")
    assert fit.effective_fit(None, shot) == ({"mode": "tail"}, "auto_end")
    assert fit.effective_fit(None, {"beats": ["He sits."]}) == (None, None)


def test_the_default_shows_the_last_seconds_of_the_take():
    eff, _ = fit.effective_fit(None, {"beats": ["The child vanishes."]})
    p = fit.plan(2.5, 4.46, eff)
    assert p["in_s"] == pytest.approx(1.96, abs=0.01) and p["used_s"] == pytest.approx(2.5) and p["frozen_s"] == 0


def test_a_model_is_asked_for_the_shot_plus_about_one_frame_not_half_a_second():
    assert render._duration_value({"exact": True, "minimum": 1, "maximum": 10, "type": "number"}, 2.5) == pytest.approx(2.55)
    assert render._duration_value({"type": "integer", "minimum": 2, "maximum": 10}, 2.7) == 3            # was 4: 2.7 + 0.5 rounded up
    assert render._duration_value({"type": "integer", "minimum": 4, "maximum": 10}, 1.5) == 4             # a model's own shortest clip still rules


@pytest.mark.parametrize("beats,keep", [
    (["Match cut between Young Sege closing the inner door and adult Sege closing the kitchen cabinet.", "She notices his expression and places his tea nearby."], 0),
    (["Match cut from Sege's bare foot to a leather shoe on the wet platform.", "Rear tracking shot of Sege carrying the suitcase toward the train."], 0),
    (["Wide rooftop silhouette of Sege and Amara against the sunset.", "Close-up of Amara adjusting Sege's sleeve."], 0),
    (["Medium shot as Sege pulls away and Amara absorbs the hurt.", "Close-up of Amara laughing gently toward the street."], 1),
    (["Close-up of Amara's open hand.", "Wide shot of the gate.", "Medium shot of Sege embracing Young Sege as the child dissolves into light."], 2),
    (["Extreme close-up of Sege's fingers becoming rigid.", "Intimate profile shot of their kiss."], 1),
])
def test_the_suggested_beat_keeps_the_picture_that_opens_a_shot(beats, keep):
    from pulseframe_analysis import pacing
    assert pacing._which(beats) == keep
