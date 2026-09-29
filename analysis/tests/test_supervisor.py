import json
import os

import pytest

from pulseframe_analysis import render, supervisor as SV


def _project(tmp_path, jobs, keyframes=None):
    d = tmp_path / "P"
    d.mkdir()
    shots = [{"id": f"S01-0{i}", "scene": 1, "start": i, "end": i + 1, "beats": ["x"], "performers": []} for i in (1, 2, 3)]
    (d / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": shots}]}))
    (d / "project.json").write_text(json.dumps({"title": "P"}))
    (d / "jobs.json").write_text(json.dumps({"jobs": jobs}))
    for j in jobs:
        if j.get("output"):
            os.makedirs(os.path.dirname(os.path.join(d, j["output"])), exist_ok=True)
            open(os.path.join(d, j["output"]), "wb").write(b"x")
    if keyframes:
        (d / "keyframes.json").write_text(json.dumps({"production": keyframes}))
    return str(d)


def J(i, shot, **kw):
    return {"id": i, "shot_id": shot, "plan": "production", "provider": "kie", "model": "m", "state": "ready", "created": 1,
            "output": f"g/{i}.mp4", **kw}


REVIEW = {"reviewed": True, "status": "needs_attention", "issues": [{"kind": "framing", "severity": "major", "detail": "Too wide", "fix": "Go closer"}]}


def test_collects_all_sources(tmp_path):
    d = _project(tmp_path, [
        J("a", "S01-01", review=REVIEW),
        J("k", "S01-02", kind="image", output="g/k.png", still_check={"ok": False, "problems": [{"kind": "text", "detail": "Watermark"}], "fix": "No text"}),
        J("f", "S01-02", state="failed", output=None, error="Exhausted balance", error_kind="credits", created=5),
    ], keyframes={"S01-02": "project:g/k.png"})
    items = SV.listing(d)["items"]
    titles = {(i["shot"], i["title"]) for i in items}
    assert ("S01-01", "Framing in the take") in titles
    assert ("S01-02", "Keyframe: text") in titles
    assert ("S01-02", "Render failed") in titles
    cov = next(i for i in items if i["source"] == "coverage")
    assert "S01-02" in cov["detail"] and "S01-03" in cov["detail"]
    s = SV.listing(d)["summary"]
    assert s["major"] >= 3 and s["ready"] is False


def test_accept_marks_review_and_clears(tmp_path):
    d = _project(tmp_path, [J("a", "S01-01", review=REVIEW)])
    it = next(i for i in SV.listing(d)["items"] if i["source"] == "take review")
    SV.decide(d, it["id"], "accept")
    assert not any(i["source"] == "take review" for i in SV.listing(d)["items"])   # accepted reviews don't come back
    assert json.load(open(os.path.join(d, "jobs.json")))["jobs"][0]["review"]["accepted"] is True


def test_ignore_is_remembered(tmp_path):
    d = _project(tmp_path, [J("a", "S01-01", review=REVIEW)])
    it = SV.listing(d)["items"][0]
    r = SV.decide(d, it["id"], "ignore", note="intended")
    assert next(i for i in r["items"] if i["id"] == it["id"])["status"] == "ignore"
    with pytest.raises(SystemExit):
        SV.decide(d, "nope", "ignore")


def test_fix_queues_with_the_correction(tmp_path, monkeypatch):
    d = _project(tmp_path, [J("a", "S01-01", review=REVIEW)])
    monkeypatch.setattr(render, "manifest", lambda p, m: {"model": m or "x", "roles": {}, "inputs": []})
    it = next(i for i in SV.listing(d)["items"] if i["source"] == "take review")
    r = SV.decide(d, it["id"], "fix", "kie", "wan/3-0-video")
    new = [j for j in json.load(open(os.path.join(d, "jobs.json")))["jobs"] if j["state"] == "queued"]
    assert new and new[0]["fix_notes"] == ["Go closer"]
    assert next(i for i in r["items"] if i["id"] == it["id"])["status"] == "working"
    with pytest.raises(SystemExit):
        SV.decide(d, it["id"], "fix")   # no provider


def test_fix_respects_budget(tmp_path, monkeypatch):
    d = _project(tmp_path, [J("a", "S01-01", review=REVIEW)])
    p = json.load(open(os.path.join(d, "project.json")))
    p["routing"] = {"mode": "local"}
    json.dump(p, open(os.path.join(d, "project.json"), "w"))
    monkeypatch.setattr(render, "manifest", lambda pv, m: {"model": m or "x", "roles": {}, "inputs": []})
    it = next(i for i in SV.listing(d)["items"] if i["source"] == "take review")
    with pytest.raises(SystemExit, match="Local First"):
        SV.decide(d, it["id"], "regenerate", "kie", "wan/3-0-video")


def test_own_media_is_never_flagged(tmp_path):
    d = _project(tmp_path, [J("o", "S01-01", provider="own", review=REVIEW)])
    assert not any(i["source"] == "take review" for i in SV.listing(d)["items"])


def test_reopen_undoes_a_decision(tmp_path):
    d = _project(tmp_path, [J("a", "S01-01", review=REVIEW)])
    it = SV.listing(d)["items"][0]
    SV.decide(d, it["id"], "ignore")
    r = SV.decide(d, it["id"], "reopen")
    assert next(i for i in r["items"] if i["id"] == it["id"])["status"] == "open"
