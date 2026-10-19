"""Take window: which part of a take a shot uses (fit.py), and that choosing one is a single undoable step."""
import json
import os

import pytest

from pulseframe_analysis import fit, shothistory


def _plan(shots):
    return {"scenes": [{"number": 1, "heading": "A", "shots": shots}]}


def _project(tmp_path, approved=None, locked=False):
    d = tmp_path / "p"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"title": "T", "song": "song.wav"}))
    (d / "production.json").write_text(json.dumps(_plan([{"id": "S01-01", "start": 0.0, "end": 2.5}, {"id": "S01-02", "start": 2.5, "end": 5.0}])))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    st = {}
    if approved:
        st["S01-01"] = {"approved": approved}
    if locked:
        st["S01-02"] = {"locked": True}
    (d / "shots.json").write_text(json.dumps(st))
    return str(d)


def test_default_is_the_start_and_reports_what_is_left_over():
    p = fit.plan(2.5, 4.46)
    assert p["mode"] == "head" and p["in_s"] == 0 and p["speed"] == 1
    assert p["used_s"] == 2.5 and p["unused_s"] == pytest.approx(1.96) and p["frozen_s"] == 0


def test_tail_ends_on_the_last_frame():
    p = fit.plan(2.5, 4.5, {"mode": "tail"})
    assert p["in_s"] == pytest.approx(2.0) and p["unused_s"] == pytest.approx(2.0) and p["used_s"] == 2.5


def test_window_starts_where_asked_but_never_runs_past_the_take():
    assert fit.plan(2.5, 4.5, {"mode": "window", "in_s": 1.0})["in_s"] == 1.0
    assert fit.plan(2.5, 4.5, {"mode": "window", "in_s": 99})["in_s"] == pytest.approx(2.0)      # clamped so the shot is still full
    assert fit.plan(2.5, 2.0, {"mode": "window", "in_s": 1.0})["in_s"] == 0                       # a take shorter than its shot has nothing to skip


def test_speed_fits_the_whole_take_into_the_shot():
    p = fit.plan(2.5, 4.0, {"mode": "speed"})
    assert p["speed"] == pytest.approx(1.6) and p["unused_s"] == 0 and p["frozen_s"] == 0 and p["used_s"] == pytest.approx(4.0)


def test_speed_is_kept_within_sensible_limits():
    assert fit.plan(1.0, 10.0, {"mode": "speed"})["speed"] == fit.MAX_SPEED                       # 10x would be a blur: the rest is reported as left over
    assert fit.plan(1.0, 10.0, {"mode": "speed"})["unused_s"] > 0
    assert fit.plan(5.0, 2.0, {"mode": "speed"})["speed"] == fit.MIN_SPEED


def test_a_short_take_holds_its_last_picture_and_says_so():
    p = fit.plan(3.0, 2.0)
    assert p["frozen_s"] == pytest.approx(1.0) and p["unused_s"] == 0


def test_an_unreadable_take_is_all_held():
    p = fit.plan(2.0, 0.0)
    assert p["frozen_s"] == 2.0 and p["used_s"] == 0


@pytest.mark.security
@pytest.mark.parametrize("bad", [None, "head", 5, [], {"mode": "evil"}, {"mode": None}, {"mode": "window", "in_s": "NaN"}, {"mode": "window", "in_s": float("inf")},
                                 {"mode": "speed", "speed": -3}, {"mode": "window", "in_s": "1; rm -rf /"}])
def test_a_window_from_a_shared_project_is_never_trusted(bad):
    c = fit.clean(bad)
    assert c is None or (c["mode"] in fit.MODES and 0 <= c.get("in_s", 0) <= 3600 and fit.MIN_SPEED <= c.get("speed", 1) <= fit.MAX_SPEED)
    p = fit.plan(2.5, 4.0, bad)
    assert 0 <= p["in_s"] <= 4.0 and fit.MIN_SPEED <= p["speed"] <= fit.MAX_SPEED


def test_set_is_one_undoable_step_and_leaves_the_approved_take_alone(tmp_path):
    d = _project(tmp_path, approved="abc")
    r = fit.set_fit(d, ["S01-01", "S01-02"], {"mode": "tail"})
    assert r["set"] == ["S01-01", "S01-02"]
    st = json.load(open(os.path.join(d, "shots.json")))
    assert st["S01-01"]["fit"] == {"mode": "tail"} and st["S01-01"]["approved"] == "abc"
    assert shothistory.entries(d)["undo_count"] == 1
    shothistory.undo(d)
    st = json.load(open(os.path.join(d, "shots.json")))
    assert "fit" not in st["S01-01"] and st["S01-01"]["approved"] == "abc"
    shothistory.redo(d)
    assert json.load(open(os.path.join(d, "shots.json")))["S01-02"]["fit"] == {"mode": "tail"}


def test_a_locked_shot_keeps_its_window(tmp_path):
    d = _project(tmp_path, locked=True)
    r = fit.set_fit(d, ["S01-01", "S01-02"], {"mode": "tail"})
    assert r["set"] == ["S01-01"] and r["locked"] == ["S01-02"]


def test_bad_requests_are_refused(tmp_path):
    d = _project(tmp_path)
    with pytest.raises(SystemExit):
        fit.set_fit(d, ["S01-01"], {"mode": "wat"})
    with pytest.raises(SystemExit):
        fit.set_fit(d, ["S99-99"], {"mode": "tail"})


def test_clear_removes_the_window(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    assert fit.clear_fit(d, ["S01-01"])["cleared"] == ["S01-01"]
    assert "fit" not in json.load(open(os.path.join(d, "shots.json"))).get("S01-01", {})


def test_the_render_estimate_says_how_much_paid_footage_cannot_appear():
    from pulseframe_analysis import render
    w = render._waste(paid_s=40.0, used_s=20.0, over=[{"shot": "S01-01", "slot_s": 2.0, "paid_s": 4.0, "usd": 0.4}] * 10, total_usd=4.0, unknown=0)
    assert w["wasted_s"] == 20.0 and w["wasted_pct"] == 50 and w["wasted_usd"] == 2.0 and w["longer_than_shot_count"] == 10
    assert "Take window" in w["waste_note"] and len(w["longer_than_shot"]) == 10


def test_a_render_estimate_stays_quiet_when_clips_fit_their_shots():
    from pulseframe_analysis import render
    w = render._waste(paid_s=10.0, used_s=9.5, over=[], total_usd=1.0, unknown=0)
    assert "waste_note" not in w and w["wasted_pct"] == 5
    assert render._waste(0, 0, [], 0, 0) == {}
    assert "wasted_usd" not in render._waste(10.0, 5.0, [], 1.0, unknown=1)               # a price that is not fully known is not turned into a wasted-dollars claim


@pytest.mark.security
def test_a_take_that_names_a_file_outside_the_project_is_never_opened(tmp_path):
    import time
    from pulseframe_analysis import guardian
    d = _project(tmp_path)
    secret = tmp_path / "secret.mp4"
    secret.write_bytes(b"not for the film")
    now = int(time.time())
    for bad in (str(secret), "../secret.mp4", "..\\secret.mp4", "generations/../../secret.mp4"):
        job = {"id": "x", "shot_id": "S01-01", "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "model": "m", "output": bad, "created": now, "updated": now}
        (tmp_path / "p" / "jobs.json").write_text(json.dumps({"jobs": [job]}))
        row = fit.analyze(d)["rows"][0]
        assert row["take"] is None or "unreadable" in row["flags"] or row["take"]["seconds"] == 0, bad
    assert guardian.check(d)["level"] in ("warn", "error")
