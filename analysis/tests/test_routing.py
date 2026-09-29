import json

import pytest

from pulseframe_analysis import budget, localmodels, render, routing


def _proj(tmp_path, routing_cfg=None):
    d = tmp_path / "P"
    d.mkdir()
    p = {"title": "P"}
    if routing_cfg:
        p["routing"] = routing_cfg
    (d / "project.json").write_text(json.dumps(p))
    (d / "jobs.json").write_text(json.dumps({"jobs": [{"provider": "fal", "state": "ready", "estimate_usd": 4.0, "shot_id": "x"}]}))
    return str(d)


def test_default_mode_is_premium_and_unchanged():
    s = routing.settings({})
    assert s["mode"] == "premium" and s["budget_usd"] is None and not s["chosen"]


def test_pick_follows_mode(monkeypatch):
    monkeypatch.setenv("KIE_KEY", "k")
    monkeypatch.setenv("FAL_KEY", "k")
    monkeypatch.setenv("PULSEFRAME_OPENAI_KEY", "k")
    assert routing.pick({"routing": {"mode": "balanced"}}, "video")["model"] == "wan/3-0-video"
    assert routing.pick({"routing": {"mode": "balanced"}}, "image")["model"] == "google/nano-banana-edit"
    assert routing.pick({"routing": {"mode": "premium"}}, "video")["model"] == "bytedance/seedance-2.0/reference-to-video"
    assert routing.pick({"routing": {"mode": "premium"}}, "image")["provider"] == "openai"


def test_local_mode_without_comfy_offers_free_path(monkeypatch):
    monkeypatch.setattr(routing, "_comfy_flow", lambda kind: None)
    r = routing.pick({"routing": {"mode": "local"}}, "video")
    assert r["provider"] is None and "moving stills" in r["reason"]


def test_local_mode_refuses_cloud_but_allows_comfy(tmp_path):
    d = _proj(tmp_path, {"mode": "local"})
    with pytest.raises(SystemExit, match="Local First"):
        routing.guard(d, ["S01-01"], "fal", "m", "video")
    routing.guard(d, ["S01-01"], "comfyui", "wf", "video")


def test_budget_refuses_batch_that_does_not_fit(tmp_path, monkeypatch):
    d = _proj(tmp_path, {"mode": "balanced", "budget_usd": 5})
    monkeypatch.setattr(routing, "batch_usd", lambda *a: 2.0)
    with pytest.raises(SystemExit, match=r"spent \$4.00 of its \$5.00"):
        routing.guard(d, ["a", "b"], "fal", "m", "video")
    monkeypatch.setattr(routing, "batch_usd", lambda *a: 0.5)
    routing.guard(d, ["a"], "fal", "m", "video")


def test_unknown_price_counts_high(tmp_path, monkeypatch):
    d = _proj(tmp_path)
    monkeypatch.setattr(render, "estimate", lambda *a, **k: {"usd": None, "usd_known": 0, "unknown": 3})
    assert routing.batch_usd(d, ["a", "b", "c"], "openai", "m", "image") == pytest.approx(0.30)


def test_enqueue_is_guarded(tmp_path, monkeypatch):
    d = _proj(tmp_path, {"mode": "local"})
    (tmp_path / "P" / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": [
        {"id": "S01-01", "start": 0, "end": 2, "beats": ["x"]}]}]}))
    monkeypatch.setattr(render, "manifest", lambda p, m: {"model": m or "x", "roles": {}, "inputs": []})
    with pytest.raises(SystemExit, match="Local First"):
        render.enqueue(d, ["S01-01"], "fal", "x", {})
    assert json.load(open(tmp_path / "P" / "jobs.json"))["jobs"][0]["shot_id"] == "x"   # nothing queued


def test_set_validates_budget(tmp_path, monkeypatch):
    d = _proj(tmp_path)
    monkeypatch.setattr(routing, "online", lambda timeout=2.0: False)
    s = routing.set_(d, {"mode": "balanced", "budget_usd": "25"})
    assert s["mode"] == "balanced" and s["budget_usd"] == 25 and s["remaining_usd"] == 21 and s["online"] is False
    assert routing.set_(d, {"budget_usd": ""})["budget_usd"] is None
    with pytest.raises(SystemExit):
        routing.set_(d, {"budget_usd": "lots"})


def test_local_models_status_when_nothing_runs(monkeypatch):
    import requests
    def boom(*a, **k):
        raise requests.ConnectionError()
    monkeypatch.setattr(requests, "get", boom)
    s = localmodels.status()
    assert s["ollama"]["running"] is False and s["recommended"][0]["installed"] is False
    with pytest.raises(SystemExit, match="e.g."):
        localmodels.pull("bad name; rm")
