"""Export Guardian before the film (guardian.check), the export formats, and the take-window command line."""
import json
import os
import subprocess
import sys
import time

import pytest

from pulseframe_analysis import export, fit, guardian, media

from .test_export_window import _project

pytestmark = pytest.mark.integration


def _codes(rep):
    return [f["code"] for f in rep["findings"]]


def test_check_reports_unused_footage_and_unapproved_takes_without_touching_the_project(tmp_path):
    d = _project(tmp_path)
    before = {n: os.path.getmtime(os.path.join(d, n)) for n in os.listdir(d) if os.path.isfile(os.path.join(d, n))}
    rep = guardian.check(d)
    assert rep["level"] == "warn"
    assert {"footage_unused", "not_approved", "no_take"} <= set(_codes(rep))
    assert rep["summary"]["unused_s"] == pytest.approx(2.0, abs=0.1) and rep["summary"]["unused_shots"] == 1
    assert before == {n: os.path.getmtime(os.path.join(d, n)) for n in before}            # free and read-only


def test_an_approved_take_is_not_nagged_about(tmp_path):
    d = _project(tmp_path)
    json.dump({"S01-01": {"approved": "a"}}, open(os.path.join(d, "shots.json"), "w"))
    assert "not_approved" not in _codes(guardian.check(d))


def test_choosing_a_window_ends_the_warning(tmp_path):
    d = _project(tmp_path)
    assert "footage_unused" in _codes(guardian.check(d))
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    rep = guardian.check(d)
    assert "footage_unused" not in _codes(rep) and rep["summary"]["unused_s"] == 0


def test_a_missing_song_or_unreadable_take_is_an_error(tmp_path):
    d = _project(tmp_path)
    os.remove(os.path.join(d, "song.wav"))
    assert "no_song" in _codes(guardian.check(d))
    (tmp_path / "b").mkdir()
    d2 = _project(tmp_path / "b")
    open(os.path.join(d2, "generations", "S01-01__a.mp4"), "wb").write(b"not a video")
    assert "take_unreadable" in _codes(guardian.check(d2)) and guardian.check(d2)["level"] == "error"


def test_a_project_without_a_plan_is_an_error(tmp_path):
    d = tmp_path / "empty"
    d.mkdir()
    (d / "project.json").write_text("{}")
    assert guardian.check(str(d))["level"] == "error"


def test_every_preset_has_even_sides_and_the_project_shapes_map_to_one():
    for key, p in export.PRESETS.items():
        assert p["w"] % 2 == 0 and p["h"] % 2 == 0, key
    for aspect, key in export.PRESET_FOR_ASPECT.items():
        assert key in export.PRESETS, aspect
    assert export.preset_for("21:9") == "ultrawide" and export.preset_for("2.39:1") == "cinema" and export.preset_for(None) == "youtube"
    assert export.PRESETS["ultrawide"]["w"] / export.PRESETS["ultrawide"]["h"] != export.PRESETS["cinema"]["w"] / export.PRESETS["cinema"]["h"]


@pytest.mark.security
@pytest.mark.parametrize("bad", ["", "abc", "1920", "1920x", "100x100", "9000x9000", "1920x1080;calc", "-1920x1080", "1920x1080x3", "0x0"])
def test_a_custom_size_must_be_a_size(bad):
    with pytest.raises(SystemExit):
        export.parse_size(bad)


def test_a_custom_size_is_made_even_and_accepted():
    assert export.parse_size("1921x1081") == (1920, 1080)
    assert export.parse_size("2560 X 1080") == (2560, 1080)


def test_a_film_can_be_made_at_a_custom_size_and_gets_its_own_cache(tmp_path):
    d = _project(tmp_path)
    r = export.build(d, "preview", size=(800, 340))
    assert (r["width"], r["height"]) == (800, 340) and "Custom 800x340" in r["preset"]
    assert os.path.isdir(os.path.join(d, "cache", "export", "custom_800x340"))


def test_the_command_line_lists_sets_and_clears(tmp_path):
    d = _project(tmp_path)
    run = lambda *a: json.loads([l for l in subprocess.run([sys.executable, "-m", "pulseframe_analysis.fit", *a], capture_output=True, text=True,
                                                          cwd=os.path.dirname(os.path.dirname(__file__))).stdout.splitlines() if l.startswith("{")][-1])
    r = run("list", d)
    assert r["event"] == "result" and r["data"]["summary"]["unused_shots"] == 1
    assert run("set", d, "--data", json.dumps({"shots": ["S01-01"], "fit": {"mode": "tail"}}))["data"]["set"] == ["S01-01"]
    assert run("list", d)["data"]["summary"]["unused_shots"] == 0
    assert run("clear", d, "--data", json.dumps({"shots": ["S01-01"]}))["data"]["cleared"] == ["S01-01"]
    assert run("set", d, "--data", json.dumps({"shots": "S01-01", "fit": {"mode": "tail"}}))["event"] == "error"        # a bad request is refused, not run
