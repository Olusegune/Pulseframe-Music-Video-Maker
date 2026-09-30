import json
import os

import pytest

from pulseframe_analysis import export, overnight as O, render, routing


def _proj(tmp_path):
    d = tmp_path / "P"
    d.mkdir()
    shots = [{"id": f"S01-0{i}", "scene": 1, "start": i - 1, "end": i, "beats": ["x"], "performers": []} for i in (1, 2)]
    (d / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": shots}]}))
    (d / "project.json").write_text(json.dumps({"title": "P"}))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    return str(d)


@pytest.fixture
def comfy(monkeypatch):
    monkeypatch.setattr(routing, "_comfy_flow", lambda k: {"model": f"pulseframe-{k}", "title": k})
    monkeypatch.setattr(render, "manifest", lambda p, m: {"model": m, "roles": {}, "inputs": []})


def test_start_needs_both_workflows(tmp_path, monkeypatch):
    monkeypatch.setattr(routing, "_comfy_flow", lambda k: None)
    with pytest.raises(SystemExit, match="ComfyUI"):
        O.start(_proj(tmp_path))


def test_full_overnight_flow_is_free_and_ends_in_export(tmp_path, comfy, monkeypatch):
    d = _proj(tmp_path)
    r = O.start(d)
    jobs = json.load(open(os.path.join(d, "jobs.json")))["jobs"]
    assert r["keyframes_queued"] == 2 and all(j["provider"] == "comfyui" and j["kind"] == "image" for j in jobs)
    # keyframes finish
    for j in jobs:
        j.update(state="ready", output=f"g/{j['id']}.png")
        os.makedirs(os.path.join(d, "g"), exist_ok=True)
        open(os.path.join(d, j["output"]), "wb").write(b"x")
    json.dump({"jobs": jobs}, open(os.path.join(d, "jobs.json"), "w"))
    assert O.advance(d) is True   # approved + videos queued
    jobs = json.load(open(os.path.join(d, "jobs.json")))["jobs"]
    vids = [j for j in jobs if j["kind"] == "video"]
    assert len(vids) == 2 and all(j["provider"] == "comfyui" for j in vids)
    # videos fail: no second attempt, it exports what there is and stops
    for j in vids:
        j["state"] = "failed"
    json.dump({"jobs": jobs}, open(os.path.join(d, "jobs.json"), "w"))
    monkeypatch.setattr(export, "build", lambda d_, preset: {"path": "out.mp4"})
    assert O.advance(d) is False
    st = O.status(d)
    assert st["active"] is False and st["export"] == "out.mp4"


def test_advance_does_nothing_when_not_active(tmp_path):
    assert O.advance(_proj(tmp_path)) is False
