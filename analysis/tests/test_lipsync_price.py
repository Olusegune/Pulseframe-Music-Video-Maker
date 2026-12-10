"""A lip-sync pass is priced as one (by the second of video), never as a render of the shot, and never left without words."""
from pulseframe_analysis import render

SHOT = {"id": "S1", "start": 10.0, "end": 15.0}


def _setup(monkeypatch, jobs):
    monkeypatch.setattr(render, "_load_plan", lambda d: ("production", {}))
    monkeypatch.setattr(render, "_shot", lambda plan, sid: (SHOT, {}))
    monkeypatch.setattr(render, "kie_cost_memory", lambda: {})
    monkeypatch.setattr(render, "Store", lambda d: type("S", (), {"jobs": jobs})())
    monkeypatch.delenv("KIE_KEY", raising=False)


def test_a_model_never_used_says_there_is_no_price(monkeypatch):
    _setup(monkeypatch, [])
    e = render.estimate("d", ["S1"], "kie", "someone/new-lip-sync", "lipsync")   # the usual model has a known rate (test_lipsync_rate.py)
    assert e["usd"] is None and e["model"] == "someone/new-lip-sync"
    assert "no price to show" in e["basis"] and "5.0 s" in e["basis"]


def test_kie_uses_what_the_model_cost_before(monkeypatch):
    _setup(monkeypatch, [{"provider": "kie", "model": render.AUTO_LIPSYNC["kie"], "cost": 40.0}])
    e = render.estimate("d", ["S1"], "kie", None, "lipsync")
    assert e["kie_credits_est"] == 40 and "40 credits" in e["basis"]


def test_fal_is_priced_by_the_second(monkeypatch):
    _setup(monkeypatch, [])
    monkeypatch.setattr(render, "_fal_price", lambda m: {"unit": "seconds", "unit_price": 0.13})
    assert render.estimate("d", ["S1"], "fal", None, "lipsync")["usd"] == 0.65


def test_singing_shot_on_a_model_with_no_audio_input_is_flagged(monkeypatch):
    monkeypatch.setattr(render, "native_for", lambda *a: None)
    monkeypatch.setattr(render, "singing", lambda d, shot, plan: {"performer": "Neo"} if shot["id"] == "S1" else None)
    deaf, hears = {"roles": {}}, {"roles": {"ref_audio": "audio_urls"}}
    flag = lambda shot, man, project={}: render.never_hears_the_song("d", project, {}, shot, man, None)
    assert flag(SHOT, deaf)
    assert not flag(SHOT, hears)
    assert not flag({"id": "S2"}, deaf)
    assert not flag(SHOT, deaf, {"lip_sync": "off"})
