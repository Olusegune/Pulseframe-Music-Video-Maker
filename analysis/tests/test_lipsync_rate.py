"""A lip-sync is billed by the length of the take it re-syncs, so that is what the price sheet quotes (a 10 s take of a 6 s shot costs for 10 s)."""
from pulseframe_analysis import render as R

LIPS = "volcengine/video-to-video-lip-sync"


def _setup(monkeypatch, jobs):
    monkeypatch.delenv("KIE_KEY", raising=False)
    monkeypatch.setattr(R, "_load_plan", lambda d: ("p", {}))
    monkeypatch.setattr(R, "_shot", lambda plan, sid: ({"start": 0.0, "end": 5.8}, None))
    monkeypatch.setattr(R, "Store", lambda d: type("S", (), {"jobs": jobs})())


def test_the_newest_video_take_sets_the_price(monkeypatch):
    _setup(monkeypatch, [
        {"shot_id": "S1", "state": "ready", "kind": "video", "created": 1, "payload": {"duration": "5"}},
        {"shot_id": "S1", "state": "ready", "kind": "video", "created": 2, "payload": {"duration": "10"}},
        {"shot_id": "S1", "state": "failed", "kind": "video", "created": 3, "payload": {"duration": "15"}},
    ])
    out = R.lipsync_estimate("d", ["S1"], "kie", LIPS)
    assert out["kie_credits_est"] == 80 and out["kie_usd_est"] == 0.4 and "(10 s)" in out["basis"]


def test_without_a_recorded_length_the_shots_own_length_is_used(monkeypatch):
    _setup(monkeypatch, [])
    assert R.lipsync_estimate("d", ["S1"], "kie", LIPS)["kie_credits_est"] == 48
