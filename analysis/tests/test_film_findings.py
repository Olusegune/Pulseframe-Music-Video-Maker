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


@pytest.mark.parametrize("lines,expected", [([(100.0, 104.0)], "-silent.mp3"), ([], "_mix.mp3")])
def test_a_shot_with_no_lyric_line_is_silent_only_when_the_song_has_timed_lines(tmp_path, lines, expected):
    import subprocess

    from pulseframe_analysis.export import ffmpeg
    subprocess.run([ffmpeg(), "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=20", str(tmp_path / "song.wav")], check=True)
    (tmp_path / "project.json").write_text(json.dumps({"song": "song.wav"}), encoding="utf-8")
    songmap(tmp_path, *lines)
    out = render.song_slice(str(tmp_path), {"id": "S01", "start": 2.0}, 5.0, vocals_only=True)
    assert out.endswith(expected)
    heard = subprocess.run([ffmpeg(), "-hide_banner", "-i", out, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    level = float(heard.split("mean_volume:")[1].split()[0])
    assert level < -80 if lines else level > -40


def test_the_price_sheet_says_which_shots_get_silence_and_that_there_is_no_voice_track(tmp_path):
    songmap(tmp_path, (1.0, 3.0))
    shots = [{"start": 0.0, "end": 5.0}, {"start": 50.0, "end": 55.0}]
    silent, stem = render.lipsync_notes(str(tmp_path), shots, ["S01", "S02"])
    assert "S02" in silent and "S01" not in silent
    assert "no separate voice track" in stem
    vocals = tmp_path / "cache" / "stems" / "htdemucs" / "song"
    vocals.mkdir(parents=True)
    (vocals / "vocals.wav").write_bytes(b"x")
    assert len(render.lipsync_notes(str(tmp_path), shots, ["S01", "S02"])) == 1
    songmap(tmp_path)                                   # no timed lines at all: nothing is silenced, so nothing to say about silence
    assert render.lipsync_notes(str(tmp_path), shots, ["S01", "S02"]) == []
