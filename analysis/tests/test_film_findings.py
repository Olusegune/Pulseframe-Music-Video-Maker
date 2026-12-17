"""Faults found while finishing a real music video: lips following a choir, a take window left on new footage, fal's per-minute price, long Kling prompts and too-big upscales."""
import json

import pytest

from pulseframe_analysis import library, render, upscale


def songmap(d, *lines):
    (d / "songmap.json").write_text(json.dumps({"lyrics": [{"start": a, "end": b, "text": "x"} for a, b in lines]}), encoding="utf-8")


def test_sung_spans_are_padded_clipped_and_joined(tmp_path):
    songmap(tmp_path, (19.73, 22.0), (22.2, 26.04))
    spans = render.sung_spans(str(tmp_path), 14.57, 11.0)
    assert len(spans) == 1
    assert spans[0] == pytest.approx((4.86, 11.0), abs=0.001)


def test_no_known_line_means_nothing_is_silenced(tmp_path):
    songmap(tmp_path, (100.0, 104.0))
    assert render.sung_spans(str(tmp_path), 14.57, 11.0) == []
    assert render.sung_spans(str(tmp_path / "missing"), 0.0, 5.0) == []


def test_kling_prompts_have_a_limit_even_when_the_model_states_none():
    assert render.known_prompt_limit("kling-3.0/video") == 2500


@pytest.mark.parametrize("w,h,factor,ok", [(2048, 876, 2, True), (2206, 946, 2, False), (1470, 630, 2, True), (1470, 630, 4, False)])
def test_an_upscale_too_big_for_topaz_is_refused_before_anything_is_sent(w, h, factor, ok):
    if ok:
        upscale._check_size({"w": w, "h": h}, factor)
    else:
        with pytest.raises(SystemExit, match="Topaz stops at 4096"):
            upscale._check_size({"w": w, "h": h}, factor)


@pytest.mark.parametrize("unit,price,expected", [("second", 0.1, 3.0), ("minute", 8, 4.0), ("minutes", 8, 4.0)])
def test_fal_lip_sync_is_priced_by_the_second_or_the_minute(monkeypatch, tmp_path, unit, price, expected):
    monkeypatch.setattr(render, "_load_plan", lambda d: ("production", {}))
    monkeypatch.setattr(render, "_shot", lambda plan, sid: ({"start": 0.0, "end": 30.0}, {}))
    monkeypatch.setattr(render, "_fal_price", lambda model: {"unit": unit, "unit_price": price})
    assert render.lipsync_estimate(str(tmp_path), ["S01"], "fal", None)["usd"] == expected


@pytest.mark.parametrize("job,cleared", [({"kind": "lipsync", "provider": "fal"}, True), ({"kind": "video", "provider": "own"}, True), ({"kind": "video", "provider": "kie"}, False)])
def test_a_take_window_does_not_follow_onto_new_footage(monkeypatch, tmp_path, job, cleared):
    d = str(tmp_path)
    (tmp_path / "jobs.json").write_text(json.dumps({"jobs": [{"id": "new", "shot_id": "S01", "state": "ready", **job}]}), encoding="utf-8")
    (tmp_path / "shots.json").write_text(json.dumps({"S01": {"approved": "old", "fit": {"mode": "window", "in_s": 0.4}}}), encoding="utf-8")
    monkeypatch.setattr(library, "pin_from_job", lambda *a, **k: None)
    library.approve(d, "S01", "new")
    assert (library.shot_state(d)["S01"].get("fit") is None) is cleared
