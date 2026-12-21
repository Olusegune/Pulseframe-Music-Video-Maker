"""Restyle a finished take: priced from Kie's list, gated like every paid follow-up, a new take beside the original, nothing else changed."""
import json
import os
import subprocess
import sys

import pytest

from pulseframe_analysis import render as R, restyle as RS, spendplan as SP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _clip(path, seconds):
    from pulseframe_analysis.export import ffmpeg
    subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"testsrc=size=320x180:rate=12:duration={seconds}", "-f", "lavfi", "-i", "sine=frequency=440",
                    "-t", str(seconds), "-pix_fmt", "yuv420p", str(path)], check=True)


def _project(tmp_path, seconds=6.0, state="ready", settings=None):
    d = tmp_path / "p"
    (d / "generations").mkdir(parents=True)
    _clip(d / "generations" / "S01-01__t1.mp4", seconds)
    json.dump({"title": "T", "look": {"style": "anime"}, **({"routing": settings} if settings else {})}, open(d / "project.json", "w"))
    take = {"id": "t1", "shot_id": "S01-01", "plan": "production", "provider": "kie", "model": "kling-4.5-preview/image-to-video", "kind": "video", "state": state,
            "output": "generations/S01-01__t1.mp4", "shot_start": 0, "shot_end": 6, "attempts": 1, "created": 1, "updated": 2, "provider_job_id": "x", "overrides": {}, "fix_notes": []}
    json.dump({"jobs": [take]}, open(d / "jobs.json", "w"))
    return str(d)


def test_the_prices_are_kies_list_and_say_what_is_billed():
    assert RS.quote("happywan/video", "720P", 5)["usd"] == pytest.approx(1.0)               # 5 s made plus 5 s sent, both billed
    assert RS.quote("happywan/video", "480P", 5)["usd"] == pytest.approx(0.5)
    k = RS.quote("kling-3.0-omni/transformation", "720p", 5)
    assert k["usd"] == pytest.approx(0.5675, abs=0.001) and k["max_usd"] == pytest.approx(1.135, abs=0.001)    # the page does not say whether the seconds sent are billed: the top end is shown
    assert "up to double" in k["basis"]


def test_options_are_free_and_say_which_model_fits(tmp_path):
    d = _project(tmp_path, seconds=2.5)
    o = RS.options(d, "t1")
    by = {m["model"]: m for m in o["models"]}
    assert o["seconds"] == 2.5 and o["take_seconds"] == pytest.approx(2.5, abs=0.2)
    assert by["kling-3.0-omni/transformation"]["why_not"] and not by["happywan/video"]["why_not"]      # Kling needs 3 s
    assert o["prompt"].startswith("Redraw this footage") and "Keep the same people" in o["prompt"]
    assert json.load(open(os.path.join(d, "jobs.json")))["jobs"][0]["state"] == "ready"              # nothing was queued


def test_only_a_finished_video_take_can_be_restyled(tmp_path):
    d = _project(tmp_path, state="failed")
    with pytest.raises(SystemExit):
        RS.options(d, "t1")
    with pytest.raises(SystemExit):
        RS.options(_project(tmp_path / "b"), "nope")


def test_queue_makes_a_new_take_and_leaves_the_original_alone(tmp_path, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    out = RS.queue(d, "t1", "kling-3.0-omni/transformation", "720p", "Redraw as anime", 5)
    jobs = json.load(open(os.path.join(d, "jobs.json")))["jobs"]
    new = next(j for j in jobs if j["id"] == out["queued"][0])
    assert new["state"] == "queued" and new["provider"] == "kie" and new["model"] == "kling-3.0-omni/transformation" and new["source_job"] == "t1"
    assert new["restyle"] == {"source": "t1", "resolution": "720p", "prompt": "Redraw as anime", "seconds": 5.0, "max_usd": out["max_usd"]}
    assert new["estimate_usd"] == out["price_usd"]
    original = next(j for j in jobs if j["id"] == "t1")
    assert original["state"] == "ready" and original["output"] == "generations/S01-01__t1.mp4"
    with pytest.raises(SystemExit, match="already being made"):
        RS.queue(d, "t1", "happywan/video", "480P", "Again", 5)


@pytest.mark.parametrize("model,res,prompt,secs,why", [
    ("nope/model", "720p", "x", 5, "restyle models"), ("kling-3.0-omni/transformation", "4k", "x", 5, "sizes"), ("kling-3.0-omni/transformation", "720p", "  ", 5, "how it should look"),
    ("kling-3.0-omni/transformation", "720p", "x" * 3001, 5, "under 3000"), ("kling-3.0-omni/transformation", "720p", "x", 2, "at least 3"),
    ("kling-3.0-omni/transformation", "720p", "x", 99, "long"), ("happywan/video", "720P", "x", "five", "number")])
def test_a_bad_request_is_refused_before_anything_is_queued(tmp_path, monkeypatch, model, res, prompt, secs, why):
    d = _project(tmp_path)
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    with pytest.raises(SystemExit, match=why):
        RS.queue(d, "t1", model, res, prompt, secs)
    assert len(json.load(open(os.path.join(d, "jobs.json")))["jobs"]) == 1


def test_local_first_refuses_it(tmp_path):
    d = _project(tmp_path, settings={"mode": "local"})
    with pytest.raises(SystemExit, match="Local First"):
        RS.queue(d, "t1", "happywan/video", "480P", "x", 5)


def test_the_request_is_the_cut_of_the_take_in_this_models_fields(tmp_path, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    sent = {}
    monkeypatch.setattr(R, "_upload_cached", lambda dd, p, path: sent.setdefault("cut", path) and "https://files.example/cut.mp4")
    RS.queue(d, "t1", "kling-3.0-omni/transformation", "1080p", "Anime please", 4)
    j = next(x for x in json.load(open(os.path.join(d, "jobs.json")))["jobs"] if x.get("restyle"))
    body = RS.payload(d, object(), j)
    assert body == {"prompt": "Anime please", "video_urls": ["https://files.example/cut.mp4"], "resolution": "1080p", "aspect_ratio": "auto", "audio": False}
    from pulseframe_analysis.editor_export import probe
    p = probe(sent["cut"])
    assert 3.8 <= p["duration"] <= 4.3 and p["video"] and not p["audio"]                                   # 4 s, picture only


def test_happywan_is_asked_to_edit_and_to_name_the_video(tmp_path, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    monkeypatch.setattr(R, "_upload_cached", lambda dd, p, path: "https://files.example/cut.mp4")
    RS.queue(d, "t1", "happywan/video", "720P", "As a cartoon", 5)
    j = next(x for x in json.load(open(os.path.join(d, "jobs.json")))["jobs"] if x.get("restyle"))
    body = RS.payload(d, object(), j)
    assert body["reference_task_type"] == "edit" and body["reference_video_urls"] == ["https://files.example/cut.mp4"]
    assert body["aspect_ratio"] == "adaptive" and body["duration"] == -1 and body["resolution"] == "720P" and body["audio"] is False
    assert body["prompt"].startswith("Restyle Video1: As a cartoon")


def test_the_renderer_sends_it_and_the_finished_take_gets_no_review_or_lipsync_pass(tmp_path, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    monkeypatch.setattr(R, "_upload_cached", lambda dd, p, path: "https://files.example/cut.mp4")
    RS.queue(d, "t1", "happywan/video", "480P", "As a cartoon", 3)
    store = R.Store(d)
    j = next(x for x in store.jobs if x.get("restyle"))
    seen = {}

    class Fake:
        def submit(self, model, payload):
            seen.update(model=model, payload=payload)
            return {"id": "task-1"}
    R._submit(d, store, {}, Fake(), j)
    j = next(x for x in R.Store(d).jobs if x["id"] == j["id"])
    assert j["state"] == "submitted" and j["provider_job_id"] == "task-1" and seen["model"] == "happywan/video" and seen["payload"]["reference_task_type"] == "edit"
    src = open(os.path.join(ROOT, "pulseframe_analysis", "render.py"), encoding="utf-8").read()
    assert 'and not j.get("restyle")' in src and src.count('j.get("restyle")') >= 4                         # review, lip-sync and the price memory skip it


def test_the_spend_plan_names_kie_video_and_the_shot_and_options_are_free(tmp_path):
    d = _project(tmp_path)
    assert SP.plan(d, "restyle", "queue", {"job": "t1"}) == {"provider": "kie", "kind": "video", "shots": ["S01-01"], "free": False}
    assert SP.plan(d, "restyle", "options", {"job": "t1"})["free"] is True
    with pytest.raises(SystemExit):
        SP.plan(d, "restyle", "queue", {"job": "gone"})


def test_the_door_runs(tmp_path):
    d = _project(tmp_path)
    r = subprocess.run([sys.executable, "-m", "pulseframe_analysis.restyle", "options", d, "--data", json.dumps({"job": "t1", "seconds": 4})], cwd=ROOT, capture_output=True, text=True)
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out["event"] == "result" and out["data"]["seconds"] == 4.0 and len(out["data"]["models"]) == 2
    bad = subprocess.run([sys.executable, "-m", "pulseframe_analysis.restyle", "options", d, "--data", json.dumps({"job": "nope"})], cwd=ROOT, capture_output=True, text=True)
    assert json.loads(bad.stdout.strip().splitlines()[-1])["event"] == "error"
