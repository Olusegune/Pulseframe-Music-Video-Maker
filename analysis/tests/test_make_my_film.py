"""Make my film: keyframes and videos on the cloud within a spend cap the person sets once. The cap is checked against what the project has really spent before every batch (with a safety margin on
the estimate), a batch that does not fit is not sent, and the run stops, says so and keeps everything made. No provider is called: the routes and prices are stood in for."""
import json
import os

import pytest

from pulseframe_analysis import budget, export, overnight as O, render, routing, spendplan

KIE = "kie"
UNIT_KF, UNIT_VID = 0.05, 0.50            # dollars a keyframe and a video cost in these tests


def _proj(tmp_path, shots=6, mode=None):
    d = tmp_path / "P"
    d.mkdir()
    rows = [{"id": f"S01-{i:02d}", "scene": 1, "number": i, "start": i - 1, "end": i, "beats": ["x"], "performers": []} for i in range(1, shots + 1)]
    (d / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": rows}]}))
    (d / "project.json").write_text(json.dumps({"title": "P", **({"routing": {"mode": mode}} if mode else {})}))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    return str(d)


@pytest.fixture
def cloud(monkeypatch, tmp_path_factory):
    monkeypatch.setattr(O, "SECRET_PATH", str(tmp_path_factory.mktemp("home") / "overnight_secret"))
    monkeypatch.setattr(routing, "pick", lambda p, kind="video": {"provider": KIE, "model": f"test/{kind}", "label": f"Test {kind}", "free": False, "mode": "balanced"})
    monkeypatch.setattr(render, "manifest", lambda p, m: {"model": m, "roles": {}, "inputs": []})
    monkeypatch.setattr(routing, "batch_usd", lambda d, shots, provider, model, kind: round(len(shots) * (UNIT_KF if kind == "image" else UNIT_VID), 2))
    monkeypatch.setattr(O, "_flows", lambda: (None, None))


def jobs_of(d):
    return json.load(open(os.path.join(d, "jobs.json")))["jobs"]


def settle(d, state="ready", credits_each=None, kind=None):
    """The renderer finishing what is queued: each job becomes a file on disk and (Kie) a cost in credits."""
    js = jobs_of(d)
    os.makedirs(os.path.join(d, "g"), exist_ok=True)
    for j in js:
        if j["state"] in render.ACTIVE and (kind is None or j["kind"] == kind):
            per = credits_each if credits_each is not None else (UNIT_KF if j["kind"] == "image" else UNIT_VID) / budget.KIE_USD_PER_CREDIT
            j.update(state=state, output=f"g/{j['id']}.{'png' if j['kind'] == 'image' else 'mp4'}", cost=per, media_kind="image" if j["kind"] == "image" else "video")
            open(os.path.join(d, j["output"]), "wb").write(b"x")
    json.dump({"jobs": js}, open(os.path.join(d, "jobs.json"), "w"))


# ---------------------------------------------------------------- the plan and the confirmation

def test_the_plan_prices_the_keyframes_and_the_videos_and_suggests_a_cap_with_room(tmp_path, cloud):
    p = O.cloud_plan(_proj(tmp_path))
    assert p["keyframes"] == 6 and p["videos"] == 6 and p["keyframe_usd"] == 0.3 and p["video_usd"] == 3.0 and p["total_usd"] == 3.3
    assert p["suggested_cap"] >= 3.3 * 1.3 and p["suggested_cap"] < 3.3 * 1.3 + 1.0 and p["keyframe_provider"] == KIE and p["video_model"] == "Test video"


def test_asking_without_confirming_prices_it_and_sends_nothing(tmp_path, cloud):
    d = _proj(tmp_path)
    r = O.start(d, confirmed=False, cloud=True)
    assert r["needs_confirm"] is True and r["cloud"] is True and r["total_usd"] == 3.3
    assert jobs_of(d) == [] and "overnight" not in json.load(open(os.path.join(d, "project.json")))


def test_a_project_on_local_first_or_with_no_cloud_model_is_refused_plainly(tmp_path, monkeypatch):
    with pytest.raises(SystemExit, match="Local First"):
        O.cloud_plan(_proj(tmp_path, mode="local"))
    monkeypatch.setattr(routing, "pick", lambda p, kind="video": {"provider": None, "reason": "Add a fal.ai, Kie.ai or OpenAI key in Settings to render."})
    with pytest.raises(SystemExit, match="Add a fal.ai"):
        O.cloud_plan(_proj(tmp_path / "x", mode="balanced") if (tmp_path / "x").mkdir() is None else None)


def test_a_cap_must_be_a_sensible_number_and_big_enough_for_the_keyframes(tmp_path, cloud):
    d = _proj(tmp_path)
    for bad in (None, "lots", float("nan"), float("inf"), 0, -5, 0.01, 1e9, [3]):
        with pytest.raises(SystemExit, match="spend at most|must be between"):
            O.start(d, confirmed=True, cloud=True, cap_usd=bad)
    with pytest.raises(SystemExit, match="is not enough"):
        O.start(d, confirmed=True, cloud=True, cap_usd=0.30)                    # the keyframes alone (0.30) times the safety margin do not fit
    assert jobs_of(d) == []


def test_confirming_queues_the_keyframes_and_records_the_cap_and_what_was_already_spent(tmp_path, cloud):
    d = _proj(tmp_path)
    json.dump({"jobs": [{"id": "old", "shot_id": "S09", "plan": "production", "provider": KIE, "model": "m", "kind": "video", "state": "ready", "cost": 100.0, "output": None, "created": 1}]}, open(os.path.join(d, "jobs.json"), "w"))
    r = O.start(d, confirmed=True, cloud=True, cap_usd=4.0)
    kf = [j for j in jobs_of(d) if j["kind"] == "image"]
    assert r["keyframes_queued"] == 6 and len(kf) == 6 and all(j["provider"] == KIE for j in kf)
    rec = O.status(d)
    assert rec["active"] and rec["cloud"] and rec["cap_usd"] == 4.0 and rec["armed"] is True
    assert rec["spent_usd"] == 0.0 and rec["committed_usd"] > 0 and rec["room_usd"] == pytest.approx(4.0 - rec["committed_usd"])            # the old job is not this run's; the queued keyframes are counted


# ---------------------------------------------------------------- the run, and the cap

def test_a_run_inside_the_cap_makes_every_video_in_batches_and_then_exports(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)                                                                    # the keyframes finish
    exported = []
    monkeypatch.setattr(export, "build", lambda d_, preset: exported.append(preset) or {"path": "film.mp4"})
    batches = 0
    while O.advance(d):
        queued = [j for j in jobs_of(d) if j["kind"] == "video" and j["state"] in render.ACTIVE]
        assert 0 < len(queued) <= 4 and len(queued) * UNIT_VID <= 6.0 * 0.34 + UNIT_VID        # no batch is more than about a third of the cap
        batches += 1
        settle(d)
    st = O.status(d)
    assert batches >= 2 and len([j for j in jobs_of(d) if j["kind"] == "video"]) == 6
    assert st["active"] is False and st["export"] == "film.mp4" and st["stopped"] == "done" and exported
    assert st["spent_usd"] == pytest.approx(3.3, abs=0.05) and st["spent_usd"] <= 6.0


def test_the_run_stops_at_the_cap_keeps_what_it_made_and_does_not_export_a_half_film(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=1.5)                            # room for the keyframes and about two videos, not six
    settle(d)
    monkeypatch.setattr(export, "build", lambda *a, **k: pytest.fail("a half film must not be exported"))
    while O.advance(d):
        settle(d)
    st = O.status(d)
    made = [j for j in jobs_of(d) if j["kind"] == "video" and j["state"] == "ready"]
    assert st["active"] is False and st["stopped"] == "cap" and 0 < len(made) < 6 and st["export"] in (None, "")
    assert st["spent_usd"] <= 1.5 + 1e-9 and "Raise the limit" in st["message"] and "everything made is kept" in st["message"]


def test_the_cap_is_checked_against_what_was_really_spent_not_only_the_estimate(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=4.0)
    settle(d, credits_each=10.0)                                                  # the keyframes cost $0.05 each (10 credits), as estimated
    assert O.advance(d) is True
    settle(d, credits_each=400.0)                                                 # but the videos cost four times what was estimated: $2 each
    assert O.advance(d) is False
    st = O.status(d)
    assert st["stopped"] == "cap" and st["spent_usd"] > 2.0 and len([j for j in jobs_of(d) if j["kind"] == "video"]) <= 2


def test_stop_ends_the_run_and_nothing_more_is_queued(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    O.stop(d)
    assert O.advance(d) is False and not [j for j in jobs_of(d) if j["kind"] == "video"]


def test_a_damaged_record_cannot_raise_the_cap_or_crash_the_run(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    p = json.load(open(os.path.join(d, "project.json")))
    for bad in ("lots", None, float("nan"), -3, [1]):
        p["overnight"]["cap_usd"] = bad
        json.dump(p, open(os.path.join(d, "project.json"), "w"))
        p["overnight"]["active"] = True
        json.dump(p, open(os.path.join(d, "project.json"), "w"))
        assert O.advance(d) is False                                              # no cap that can be read: nothing is sent
        assert not [j for j in jobs_of(d) if j["kind"] == "video"]


def test_a_failed_keyframe_leaves_its_shot_waiting_and_the_rest_are_made(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path, shots=3)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    js = jobs_of(d)
    js[0]["state"] = "failed"
    json.dump({"jobs": js}, open(os.path.join(d, "jobs.json"), "w"))
    settle(d)
    monkeypatch.setattr(export, "build", lambda d_, preset: {"path": "film.mp4"})
    while O.advance(d):
        settle(d)
    vids = [j["shot_id"] for j in jobs_of(d) if j["kind"] == "video"]
    st = O.status(d)
    assert js[0]["shot_id"] not in vids and len(vids) == 2 and st["stopped"] == "partial" and js[0]["shot_id"] in st["message"]


# ---------------------------------------------------------------- the confirmation is bound to the keyframes

def test_the_spend_plan_for_make_my_film_is_the_keyframes_only(tmp_path, cloud):
    d = _proj(tmp_path)
    plan = spendplan.plan(d, "overnight", "start", {"cloud": True})
    assert plan["kind"] == "image" and plan["provider"] == KIE and plan["shots"] == [f"S01-{i:02d}" for i in range(1, 7)] and plan["free"] is False
    assert spendplan.plan(d, "overnight", "status", {"cloud": True})["free"] is True


def test_the_door_speaks_json_for_the_cloud_options(tmp_path, cloud, capsys):
    d = _proj(tmp_path)
    assert O.main(["start", d, "--cloud"]) == 0 and json.loads(capsys.readouterr().out.splitlines()[-1])["data"]["needs_confirm"] is True
    assert O.main(["start", d, "--cloud", "--confirmed", "--cap", "nonsense"]) == 1 and "spend at most" in capsys.readouterr().out
    assert O.main(["start", d, "--cloud", "--confirmed", "--cap", "5"]) == 0 and O.status(d)["cap_usd"] == 5.0


# ---------------------------------------------------------------- the review's findings: every way a cap could quietly stop counting

def _record(d):
    return json.load(open(os.path.join(d, "project.json")))["overnight"]


def _put(d, **kw):
    p = json.load(open(os.path.join(d, "project.json")))
    p["overnight"].update(kw)
    json.dump(p, open(os.path.join(d, "project.json"), "w"))


def _add_jobs(d, rows):
    js = jobs_of(d)
    import time
    for i, r in enumerate(rows):
        js.append({"id": f"x{i}", "shot_id": f"S01-0{i + 1}", "plan": "production", "provider": KIE, "model": "m", "kind": "video", "created": int(time.time()), "output": None, **r})
    json.dump({"jobs": js}, open(os.path.join(d, "jobs.json"), "w"))


def test_the_ledger_counts_what_the_old_total_missed(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=50.0)
    settle(d)
    base = O.status(d)["committed_usd"]
    _add_jobs(d, [{"state": "failed", "cost": 200.0},                     # billed, then failed: $1.00
                  {"state": "uncertain", "estimate_usd": 0.7},            # may have been billed: counted as committed
                  {"state": "ready", "provider": "fal", "estimate_usd": None},          # a price nobody knew: the high fallback, not nothing
                  {"state": "queued", "estimate_usd": 0.4},
                  {"state": "failed"}])                                   # refused before it was sent: nothing
    st = O.status(d)
    assert st["committed_usd"] == pytest.approx(base + 1.0 + 0.7 + 1.0 + 0.4, abs=0.02)
    assert st["spent_usd"] == pytest.approx(O.status(d)["spent_usd"]) and st["spent_usd"] >= 1.0 + 1.0


def test_numbers_that_are_not_numbers_count_as_the_high_fallback_never_as_zero(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=50.0)
    settle(d)
    base = O.status(d)["committed_usd"]
    _add_jobs(d, [{"state": "ready", "provider": "fal", "estimate_usd": float("nan")}, {"state": "ready", "provider": "fal", "estimate_usd": -5}, {"state": "queued", "estimate_usd": "free"},
                  {"state": "ready", "cost": float("nan")}, {"state": "ready", "cost": -300}])
    st = O.status(d)
    assert st["committed_usd"] >= base + 5 * 0.25                               # five damaged prices: each at least the lowest fallback, nothing negative and nothing NaN
    assert st["committed_usd"] == st["committed_usd"] and st["room_usd"] >= 0


def test_a_price_of_zero_does_not_let_everything_through_in_one_batch(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path, shots=10)
    O.start(d, confirmed=True, cloud=True, cap_usd=3.0)
    settle(d)
    monkeypatch.setattr(routing, "batch_usd", lambda d_, shots, provider, model, kind: 0.0)      # a provider that publishes a price of nothing
    assert O.advance(d) in (True, False)
    queued = [j for j in jobs_of(d) if j["kind"] == "video"]
    assert len(queued) * 1.0 * O.CLOUD_SAFETY <= 3.0 + 1.0                       # priced at the fallback ($1 a video), so at most two or three go out, not ten


def test_a_batch_is_priced_as_a_whole_so_one_cheap_first_shot_cannot_hide_expensive_ones(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path, shots=6)
    O.start(d, confirmed=True, cloud=True, cap_usd=3.0)
    settle(d)
    monkeypatch.setattr(routing, "batch_usd", lambda d_, shots, provider, model, kind: (0.1 if len(shots) == 1 else 0.1 + 0.9 * (len(shots) - 1)) if kind == "video" else 0.05 * len(shots))
    O.advance(d)
    assert len([j for j in jobs_of(d) if j["kind"] == "video"]) <= 2


def test_a_record_copied_from_another_computer_or_edited_by_hand_cannot_spend(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=2.0)
    settle(d)
    _put(d, cap_usd=10000.0)                                                   # the cap raised in the file
    assert O.advance(d) is False and not [j for j in jobs_of(d) if j["kind"] == "video"] and O.status(d)["stopped"] == "blocked"
    d2 = _proj(tmp_path / "other")  if (tmp_path / "other").mkdir() is None else None
    p = json.load(open(os.path.join(d2, "project.json")))
    p["overnight"] = {"active": True, "cloud": True, "cap_usd": 10000.0, "series": 1, "video_provider": KIE, "video": "test/video", "video_tried": []}      # a received project that arrives 'armed'
    json.dump(p, open(os.path.join(d2, "project.json"), "w"))
    json.dump({"jobs": [{"id": "k", "shot_id": "S01-01", "plan": "production", "provider": KIE, "model": "m", "kind": "image", "state": "ready", "output": "g/k.png", "cost": 1, "created": 5}]}, open(os.path.join(d2, "jobs.json"), "w"))
    assert O.advance(d2) is False and not [j for j in jobs_of(d2) if j["kind"] == "video"]


def test_a_project_moved_to_another_folder_must_be_started_again(tmp_path, cloud):
    import shutil
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=4.0)
    settle(d)
    moved = str(tmp_path / "moved")
    shutil.copytree(d, moved)
    assert O.advance(moved) is False and O.status(moved)["stopped"] == "blocked"


def test_starting_again_after_a_stop_keeps_what_was_spent_and_the_new_limit_is_the_new_total(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=1.5)
    settle(d)
    while O.advance(d):
        settle(d)
    first = O.status(d)
    assert first["stopped"] == "cap"
    series = _record(d)["series"]
    O.start(d, confirmed=True, cloud=True, cap_usd=1.5)                             # the same limit again: nothing is left
    again = O.status(d)
    assert _record(d)["series"] == series and again["committed_usd"] >= first["committed_usd"] - 1e-9
    assert again["stopped"] == "cap" or not O.advance(d)                           # no fresh allowance
    O.start(d, confirmed=True, cloud=True, cap_usd=3.0)                             # raising it to 3.0 means 3.0 in all
    settle(d)
    assert O.status(d)["committed_usd"] <= 3.0 + 1e-9


def test_two_runs_at_once_cannot_both_queue_a_batch(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    first = O.advance(d)
    second = O.advance(d)                                                           # the queue is not empty any more, and the batch is not made twice
    n = len([j for j in jobs_of(d) if j["kind"] == "video"])
    assert first is True and second is False and n <= 4


def test_a_stopped_run_stays_stopped_even_if_an_advance_was_already_on_its_way(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    O.stop(d)
    assert O._advance_cloud(d, _record(d), ["S01-01", "S01-02"], set()) is False and not [j for j in jobs_of(d) if j["kind"] == "video"]


# ---------------------------------------------------------------- the second review: what could still make the ledger read low

def test_a_dismissed_job_that_was_sent_still_counts_and_one_never_sent_does_not(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=50.0)
    settle(d)
    base = O.status(d)["committed_usd"]
    _add_jobs(d, [{"state": "dismissed", "cost": 200.0, "output": "g/x.mp4"}, {"state": "dismissed", "provider_job_id": "p1"}, {"state": "dismissed"}])
    assert O.status(d)["committed_usd"] == pytest.approx(base + 1.0 + 1.0, abs=0.02)            # the two that were sent; the one cancelled before sending is nothing


def test_a_failed_job_that_was_billed_without_a_cost_still_counts(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=50.0)
    settle(d)
    base = O.status(d)["committed_usd"]
    _add_jobs(d, [{"state": "failed", "output_url": "https://cdn/x.mp4"}, {"state": "failed", "error": "refused"}])
    assert O.status(d)["committed_usd"] == pytest.approx(base + 1.0, abs=0.02)


def test_a_job_that_is_still_billing_counts_whatever_its_date_and_an_undated_one_counts_too(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=50.0)
    settle(d)
    base = O.status(d)["committed_usd"]
    _add_jobs(d, [{"state": "queued", "created": 5, "estimate_usd": 0.6}, {"state": "uncertain", "created": 5, "estimate_usd": 0.4}, {"state": "ready", "created": 5, "cost": 400.0},   # old and finished: an earlier film
                  {"state": "ready", "created": None, "cost": 100.0}])                                                    # no date at all: unknown is never free
    assert O.status(d)["committed_usd"] == pytest.approx(base + 0.6 + 0.4 + 0.5, abs=0.02)


def test_a_cost_in_some_other_unit_is_not_read_as_credits(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=50.0)
    settle(d)
    base = O.status(d)["committed_usd"]
    _add_jobs(d, [{"state": "ready", "cost": 4000.0, "cost_unit": "usd", "estimate_usd": 0.3}])
    assert O.status(d)["committed_usd"] == pytest.approx(base + 0.3, abs=0.02)             # not 4000 credits = $20; the estimate stands in


def test_a_jobs_file_that_cannot_be_read_stops_the_run_it_does_not_read_as_nothing_spent(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    open(os.path.join(d, "jobs.json"), "w").write("{torn")
    assert O.advance(d) is False
    st = O.status(d)
    assert st["stopped"] == "blocked" and "not known" in st["message"] and st["committed_usd"] is None
    open(os.path.join(d, "jobs.json"), "w").write(json.dumps({"jobs": "damaged"}))
    with pytest.raises(SystemExit, match="Nothing was sent"):
        O.start(d, confirmed=True, cloud=True, cap_usd=6.0)


def test_carrying_on_after_a_stop_needs_room_for_the_keyframes_on_top_of_what_is_already_spent(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=1.5)
    settle(d)
    while O.advance(d):
        settle(d)
    # two shots lose everything they had (their keyframe and their video), as if they had to be made again from scratch
    gone = {"S01-05", "S01-06"}
    json.dump({"jobs": [j for j in jobs_of(d) if j["shot_id"] not in gone]}, open(os.path.join(d, "jobs.json"), "w"))
    kf = json.load(open(os.path.join(d, "keyframes.json")))
    for plan_name in kf:
        for sid in gone:
            kf[plan_name].pop(sid, None)
    json.dump(kf, open(os.path.join(d, "keyframes.json"), "w"))
    spent = O.status(d)["committed_usd"]
    with pytest.raises(SystemExit, match="is not enough"):
        O.start(d, confirmed=True, cloud=True, cap_usd=spent + 0.01)                                                        # a hair above what is spent: no room for the two keyframes with their margin
    assert not [j for j in jobs_of(d) if j["kind"] == "image" and j["state"] in render.ACTIVE]


def test_starting_again_after_you_stopped_it_yourself_carries_on_the_same_series(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    series = _record(d)["series"]
    O.stop(d)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    assert _record(d)["series"] == series


def test_a_finished_film_ends_its_series_so_the_next_film_starts_fresh(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path, shots=2)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    monkeypatch.setattr(export, "build", lambda d_, preset: {"path": "film.mp4"})
    while O.advance(d):
        settle(d)
    assert _record(d)["stopped"] == "done"
    old = _record(d)["series"]
    import time
    time.sleep(1.1)
    O._set(d, series=old)                                                          # (the same record, so the next start must choose)
    json.dump({"jobs": []}, open(os.path.join(d, "jobs.json"), "w"))
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    assert _record(d)["series"] > old


def test_changing_where_the_run_is_by_hand_breaks_the_signature(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=1.5)
    settle(d)
    while O.advance(d):
        settle(d)
    assert _record(d)["stopped"] == "cap" and O.status(d)["armed"] is True
    _put(d, active=True, stopped=None)                                              # resumed by hand
    assert O.status(d)["armed"] is False and O.advance(d) is False
    d2 = _proj(tmp_path / "second") if (tmp_path / "second").mkdir() is None else None
    O.start(d2, confirmed=True, cloud=True, cap_usd=4.0)
    settle(d2)
    assert O.advance(d2) is True and _record(d2)["video_tried"]
    _put(d2, video_tried=[])                                                       # the list of shots tried, cleared by hand
    assert O.status(d2)["armed"] is False


def test_if_the_safety_key_cannot_be_kept_nothing_starts(tmp_path, cloud, monkeypatch):
    monkeypatch.setattr(O, "SECRET_PATH", str(tmp_path / "no" / "such" / "place" / "x"))
    monkeypatch.setattr(os, "makedirs", lambda *a, **k: (_ for _ in ()).throw(OSError("read-only")))
    d = _proj(tmp_path / "p") if (tmp_path / "p").mkdir() is None else None
    with pytest.raises(SystemExit, match="safety key"):
        O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    assert jobs_of(d) == []


def test_an_unexpected_error_while_deciding_stops_the_run_instead_of_leaving_it_armed(tmp_path, cloud, monkeypatch):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    monkeypatch.setattr(routing, "batch_usd", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")))
    assert O.advance(d) is False
    st = O.status(d)
    assert st["active"] is False and st["stopped"] == "blocked" and "unexpected" in st["message"]


def test_the_videos_just_queued_carry_the_batch_price_until_they_are_sent(tmp_path, cloud):
    d = _proj(tmp_path)
    O.start(d, confirmed=True, cloud=True, cap_usd=6.0)
    settle(d)
    assert O.advance(d) is True
    vids = [j for j in jobs_of(d) if j["kind"] == "video"]
    assert vids and all(j.get("estimate_usd") == pytest.approx(UNIT_VID) for j in vids)
    assert O.status(d)["committed_usd"] == pytest.approx(O.status(d)["spent_usd"] + UNIT_VID * len(vids), abs=0.02)
