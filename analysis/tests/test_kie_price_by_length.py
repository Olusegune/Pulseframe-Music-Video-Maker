from pulseframe_analysis import render


def _job(seconds, cost):
    return {"provider": "kie", "model": "m", "cost": cost, "payload": {"duration": seconds}}


def test_a_longer_clip_is_never_priced_as_a_shorter_one(monkeypatch):
    monkeypatch.setattr(render, "kie_cost_memory", lambda: {})
    jobs = [_job("6", 30.0)]
    assert render.kie_credits_for(jobs, "m", 6) == 30
    assert render.kie_credits_for(jobs, "m", 10) == 50                    # nothing that long seen yet: by the second
    jobs.append(_job("10", 52.0))
    assert render.kie_credits_for(jobs, "m", 10) == 52
    assert render.kie_credits_for(jobs, "m", 8) == 52                     # rounded up to the clip that covers it


def test_a_price_remembered_without_a_length_is_scaled_up_for_long_clips(monkeypatch):
    monkeypatch.setattr(render, "kie_cost_memory", lambda: {"m": 30.0})
    assert render.kie_credits_for([], "m", 10) == 50
    assert render.kie_credits_for([], "m", 0) == 30
    assert render.kie_credits_for([], "other", 10) is None
