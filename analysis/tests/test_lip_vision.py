"""Reading the mouth by eye: open/closed frames lined up against the vocal give the same nudge the free measure would, and say so plainly when they cannot."""
import numpy as np

from pulseframe_analysis.videomotion import MOTION_FPS, lag_from_mouths


def voice(seconds=4.0, period=0.8):
    t = np.arange(int(seconds * MOTION_FPS)) / MOTION_FPS
    return (np.sin(2 * np.pi * t / period) > 0).astype(float) + 0.05


def mouths_for(v, times, lag):
    return ["open" if v[min(max(int(round((t - lag) * MOTION_FPS)), 0), len(v) - 1)] > 0.5 else "closed" for t in times]


def test_a_late_mouth_is_found_late():
    v = voice()
    times = [0.2 + 0.3 * i for i in range(12)]
    r = lag_from_mouths(mouths_for(v, times, 0.3), times, v)
    assert r["verdict"] == "ok" and abs(r["lag_s"] - 0.3) <= 0.1


def test_an_in_time_mouth_needs_no_nudge():
    v = voice()
    times = [0.2 + 0.3 * i for i in range(12)]
    r = lag_from_mouths(mouths_for(v, times, 0.0), times, v)
    assert r["verdict"] == "ok" and abs(r["lag_s"]) <= 0.1


def test_a_hidden_mouth_is_not_guessed():
    v = voice()
    r = lag_from_mouths(["hidden"] * 10 + ["open", "closed"], [0.3 * i for i in range(12)], v)
    assert r["verdict"] == "unclear"
