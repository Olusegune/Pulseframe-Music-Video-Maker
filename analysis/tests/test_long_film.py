"""A long film (found by stress testing 600 shots): per-shot questions must not parse the song map and project file once per shot, and must still see a change."""
import builtins
import json
import os

from pulseframe_analysis import jsoncache, onboarding, render, singers


def _write(path, data):
    path.write_text(json.dumps(data), encoding="utf-8")


def test_a_file_is_parsed_once_however_many_shots_ask(tmp_path, monkeypatch):
    _write(tmp_path / "songmap.json", {"lyrics": [{"text": "hello", "start": 0, "end": 2, "mode": "spoken"}]})
    _write(tmp_path / "project.json", {"sing_shots": {"S1": "off"}, "dance_shots": {"S1": "on"}})
    opened = []
    real = builtins.open
    monkeypatch.setattr(builtins, "open", lambda p, *a, **k: opened.append(os.path.basename(str(p))) or real(p, *a, **k))
    d = str(tmp_path)
    for _ in range(200):
        assert singers.spoken_share(d, {"start": 0, "end": 4}) == 1.0
        assert render.sing_setting(d, "S1") == "off" and onboarding.dance_override(d, "S1") == "on"
    assert opened.count("songmap.json") == 1 and opened.count("project.json") == 1


def test_a_change_is_seen_at_once_and_a_missing_or_damaged_file_gives_the_default(tmp_path):
    p = tmp_path / "project.json"
    d = str(tmp_path)
    assert jsoncache.read_only(str(p), {}) == {} and render.sing_setting(d, "S1") == "auto"
    _write(p, {"sing_shots": {"S1": "off"}})
    assert render.sing_setting(d, "S1") == "off"
    other = tmp_path / "new.json"                       # the app saves by replacing the file
    _write(other, {"sing_shots": {"S1": "on"}})
    os.replace(other, p)
    assert render.sing_setting(d, "S1") == "on"
    p.write_text("{half", encoding="utf-8")
    assert render.sing_setting(d, "S1") == "auto" and onboarding.dance_override(d, "S1") == "auto"
