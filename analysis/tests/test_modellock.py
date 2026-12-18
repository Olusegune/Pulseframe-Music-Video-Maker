"""The picture-model lock and the generation history: policy, baseline, overrides, refusal before anything is queued, and who asked. Nothing is sent or paid (the manifest is faked)."""
import json
import os

import pytest

from pulseframe_analysis import modelhistory as MH, modellock as ML, render as R, routing as RT

KEEP = ("kie", "nano/banana")
OTHER = ("kie", "gpt/image")


def job(i, model=KEEP, kind="image", state="ready", created=100, **kw):
    return {"id": f"j{i}", "shot_id": kw.pop("shot_id", "S01-01"), "plan": "production", "provider": model[0], "model": model[1], "kind": kind, "state": state, "created": created,
            "updated": created, "overrides": {}, "fix_notes": [], "cost": kw.pop("cost", None), **kw}


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    shots = [{"id": f"S01-0{n}", "scene": 1, "number": n, "start": n, "end": n + 1.0, "beats": ["A man waits."], "performers": [], "framing": "wide", "camera_moves": [], "source_shots": [f"S01-0{n}"]} for n in (1, 2)]
    shots += [{"id": "S02-01", "scene": 2, "number": 1, "start": 3.0, "end": 4.0, "beats": ["He leaves."], "performers": [], "framing": "wide", "camera_moves": [], "source_shots": ["S02-01"]}]
    plan = {"meta": {}, "characters": [], "scenes": [{"number": 1, "heading": "A", "start": 0, "end": 3, "notes": {}, "shots": shots[:2]}, {"number": 2, "heading": "B", "start": 3, "end": 4, "notes": {}, "shots": shots[2:]}]}
    json.dump(plan, open(d / "production.json", "w"))
    json.dump({"title": "T", "song": "song.wav", "aspect_ratio": "16:9", "routing": {"mode": "balanced"}}, open(d / "project.json", "w"))
    json.dump({"duration": 4.0, "lyrics": [], "sections": [], "beats": []}, open(d / "songmap.json", "w"))
    return d


def put_jobs(d, *jobs):
    json.dump({"jobs": list(jobs)}, open(d / "jobs.json", "w"))


def routing(d, **r):
    p = json.load(open(d / "project.json"))
    p["routing"] = {**p.get("routing", {}), **r}
    json.dump(p, open(d / "project.json", "w"))
    return p


def proj_json(d):
    return json.load(open(d / "project.json"))


# ------------------------------------------------------------------ the rule

def test_locked_is_the_default_and_a_new_project_is_free_until_its_first_picture(proj):
    p = proj_json(proj)
    assert ML.policy(p) == "locked"
    assert ML.baseline(str(proj), p) is None
    assert ML.decide(str(proj), p, *OTHER)["why"] == "first"


def test_the_baseline_is_the_pin_else_the_model_that_made_most_pictures(proj):
    put_jobs(proj, job(1), job(2), job(3, model=OTHER), job(4, state="failed", model=OTHER), job(5, model=OTHER, rejected=True), job(6, kind="video", model=OTHER))
    p = proj_json(proj)
    assert ML.baseline(str(proj), p) == {"provider": KEEP[0], "model": KEEP[1], "source": "history"}
    p = routing(proj, pins={"image": {"provider": OTHER[0], "model": OTHER[1]}})
    assert ML.baseline(str(proj), p)["source"] == "pin" and ML.baseline(str(proj), p)["model"] == OTHER[1]


def test_a_picture_from_another_model_is_refused_in_plain_words(proj):
    put_jobs(proj, job(1))
    p = proj_json(proj)
    r = ML.decide(str(proj), p, *OTHER, shot="S01-01")
    assert not r["ok"] and r["why"] == "refused"
    with pytest.raises(SystemExit) as e:
        ML.check(str(proj), p, None, ["S01-01"], *OTHER)
    said = str(e.value)
    assert "Nothing was sent or charged" in said and "Picture look lock" in said and "shot S01-01" in said


def test_a_model_and_its_edit_twin_are_one_model(proj):
    put_jobs(proj, job(1, model=("kie", "nano/banana-edit")))
    p = proj_json(proj)
    assert ML.decide(str(proj), p, "kie", "nano/banana")["ok"]
    assert ML.decide(str(proj), p, "kie", "nano/image-to-image")["ok"] is False
    assert not ML.decide(str(proj), p, "fal", "nano/banana")["ok"]                 # the same name on another provider is not the same model here


def test_adaptive_allows_everything_and_controlled_allows_only_the_list(proj):
    put_jobs(proj, job(1))
    p = routing(proj, image_policy="adaptive")
    assert ML.decide(str(proj), p, *OTHER)["why"] == "adaptive"
    p = routing(proj, image_policy="controlled")
    assert not ML.decide(str(proj), p, *OTHER)["ok"]
    p = routing(proj, image_allowed=[{"provider": OTHER[0], "model": OTHER[1]}])
    assert ML.decide(str(proj), p, *OTHER)["why"] == "allowed"
    p = routing(proj, image_policy="locked")
    assert not ML.decide(str(proj), p, *OTHER)["ok"]                               # the list is only for Controlled


def test_an_override_is_for_that_shot_scene_or_asset_and_no_other(proj):
    put_jobs(proj, job(1))
    p = routing(proj, image_overrides={"shots": {"S01-02": {"provider": OTHER[0], "model": OTHER[1]}}, "scenes": {"2": {"provider": OTHER[0], "model": OTHER[1]}},
                                        "assets": {"hero": {"provider": OTHER[0], "model": OTHER[1]}}})
    d = str(proj)
    assert ML.decide(d, p, *OTHER, shot="S01-02")["why"] == "override:shots"
    assert not ML.decide(d, p, *OTHER, shot="S01-01", scene=1)["ok"]
    assert ML.decide(d, p, *OTHER, shot="S02-01", scene=2)["why"] == "override:scenes"
    assert ML.decide(d, p, *OTHER, asset="hero")["why"] == "override:assets"
    assert not ML.decide(d, p, *OTHER, asset="villain")["ok"]


def test_settings_are_checked_and_never_made_up(proj):
    known = lambda kind, p, m: (p, m) in (KEEP, OTHER)
    r = {}
    ML.apply(r, {"image_policy": "controlled", "image_allow": {"provider": OTHER[0], "model": OTHER[1]},
                 "image_override": {"level": "shot", "id": "S01-01", "provider": KEEP[0], "model": KEEP[1]}}, known)
    assert r == {"image_policy": "controlled", "image_allowed": [{"provider": "kie", "model": "gpt/image"}], "image_overrides": {"shots": {"S01-01": {"provider": "kie", "model": "nano/banana"}}}}
    ML.apply(r, {"image_allow": {"provider": OTHER[0], "model": OTHER[1], "clear": True}, "image_override": {"level": "shot", "id": "S01-01", "clear": True}}, known)
    assert "image_allowed" not in r and "image_overrides" not in r
    for bad in ({"image_policy": "wild"}, {"image_allow": {"provider": "kie", "model": "made/up"}}, {"image_override": {"level": "page", "id": "x"}},
                {"image_override": {"level": "shot", "id": "", "provider": "kie", "model": KEEP[1]}}, {"image_override": {"level": "shot", "id": "S1", "provider": "x", "model": "y"}}):
        with pytest.raises(SystemExit):
            ML.apply({}, bad, known)


def test_a_background_pick_is_held_to_the_baseline_before_it_asks(proj, monkeypatch):
    put_jobs(proj, job(1))
    import pulseframe_analysis.router as router
    monkeypatch.setattr(router, "available", lambda p: True)
    monkeypatch.setattr(RT, "shot_price", lambda p, m: 0.04)
    p = proj_json(proj)
    got = ML.honour(str(proj), p, {"provider": OTHER[0], "model": OTHER[1], "mode": "balanced", "free": False})
    assert (got["provider"], got["model"], got["locked"]) == (KEEP[0], KEEP[1], True)
    same = {"provider": KEEP[0], "model": KEEP[1], "mode": "balanced"}
    assert ML.honour(str(proj), p, same) is same
    p = routing(proj, image_policy="adaptive")
    other = {"provider": OTHER[0], "model": OTHER[1]}
    assert ML.honour(str(proj), p, other) is other
    monkeypatch.setattr(router, "available", lambda p: False)                       # no key for the baseline: not swapped for something else
    p = routing(proj, image_policy="locked")
    assert ML.honour(str(proj), p, other) is other


# ------------------------------------------------------- where pictures are queued

@pytest.fixture
def fake(monkeypatch):
    from pulseframe_analysis import render
    m = R._finish("kie", "x", "X", "", [{"name": "prompt", "type": "string", "description": "", "required": True, "enum": None, "default": None, "items": None, "minimum": None, "maximum": None, "max_items": None, "max_length": None}])
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: {**m, "model": model})
    monkeypatch.setattr(R, "emit", lambda **k: None)
    monkeypatch.setattr("pulseframe_analysis.library.record_refs", lambda *a, **k: [])


def test_enqueue_refuses_before_anything_is_queued_and_records_why_when_it_allows(proj, fake):
    put_jobs(proj, job(1))
    d = str(proj)
    with pytest.raises(SystemExit) as e:
        R.enqueue(d, ["S01-01", "S01-02"], *OTHER, {}, kind="image")
    assert "lock" in str(e.value)
    assert len(R.Store(d).jobs) == 1                                               # nothing was added, not even for the shots that would have been fine
    made = R.enqueue(d, ["S01-02"], *KEEP, {}, kind="image")
    assert made[0]["lock"] == {"policy": "locked", "why": "baseline"} and made[0]["origin"] == "test_modellock"


def test_an_override_lets_one_shot_through_and_the_next_shot_is_still_refused(proj, fake):
    put_jobs(proj, job(1))
    routing(proj, image_overrides={"shots": {"S01-02": {"provider": OTHER[0], "model": OTHER[1]}}})
    d = str(proj)
    made = R.enqueue(d, ["S01-02"], *OTHER, {}, kind="image")
    assert made[0]["lock"]["why"] == "override:shots" and "model_change" not in made[0]
    with pytest.raises(SystemExit):
        R.enqueue(d, ["S02-01"], *OTHER, {}, kind="image")


def test_video_is_not_held_by_the_picture_lock(proj, fake):
    put_jobs(proj, job(1))
    made = R.enqueue(str(proj), ["S01-02"], "kie", "some/video", {}, kind="video")
    assert made and "lock" not in made[0]


def test_a_changed_model_for_the_same_shot_is_written_on_the_job(proj, fake):
    put_jobs(proj, job(1, kind="video", model=("kie", "video/a")))
    made = R.enqueue(str(proj), ["S01-01"], "kie", "video/b", {}, kind="video")
    assert made[0]["model_change"] == {"from": {"provider": "kie", "model": "video/a"}}


def test_assets_are_held_to_the_same_lock(proj, monkeypatch):
    from pulseframe_analysis import refgen
    put_jobs(proj, job(1))
    p = proj_json(proj)
    with pytest.raises(SystemExit):
        ML.check(str(proj), p, None, ["hero"], *OTHER, kind="asset")
    assert ML.check(str(proj), p, None, ["hero"], *KEEP, kind="asset")[0]["why"] == "baseline"


# ------------------------------------------------------------------ the history

def test_the_history_says_who_asked_and_what_changed(proj):
    put_jobs(proj, job(1, created=100, origin="render"), job(2, created=900, model=OTHER, origin="overnight", model_change={"from": {"provider": KEEP[0], "model": KEEP[1]}}),
             job(3, created=1900, kind="video", model=("kie", "v/a")), job(4, shot_id="S01-02", created=2000, origin="retrycheap"))
    h = MH.history(str(proj))
    assert h["total"] == 4 and h["changes"] == 1
    by = {r["id"]: r for r in h["rows"]}
    assert by["j2"]["origin"] == "an overnight run" and by["j2"]["changed_model"] and by["j2"]["changed_from"]
    assert by["j3"]["origin"] == "an earlier version (not recorded)"
    assert by["j4"]["origin"] == "a cheaper retry"
    assert [r["id"] for r in h["rows"]] == ["j4", "j3", "j2", "j1"]                    # newest first
    assert MH.history(str(proj), shot="S01-02")["total"] == 1 and MH.history(str(proj), kind="video")["total"] == 1


def test_two_finished_jobs_for_the_same_shot_and_model_close_together_are_listed_as_a_possible_double_charge(proj):
    put_jobs(proj, job(1, created=100, cost=0.04), job(2, created=130, cost=0.04), job(3, created=5000, cost=0.04), job(4, shot_id="S01-02", created=140, cost=0.04),
             job(5, created=150, state="failed"))
    h = MH.history(str(proj))
    assert len(h["duplicates"]) == 1 and h["duplicates"][0]["jobs"] == ["j1", "j2"] and h["duplicates"][0]["cost"] == 0.08


def test_the_routing_command_returns_history_and_status_carries_the_lock(proj):
    put_jobs(proj, job(1))
    st = RT.status(str(proj))
    assert st["lock"]["policy"] == "locked" and st["lock"]["baseline_label"]
    r = RT.set_(str(proj), {"image_policy": "adaptive"})
    assert r["lock"]["policy"] == "adaptive"
