"""A running renderer must see what the filmmaker does while it runs (new renders, a cancel), and two renderers must never both send the same render (1.38: a queue sat waiting for hours)."""
import json
import os
import time

import pytest

from pulseframe_analysis import render

pytestmark = pytest.mark.unit


def _job(i, state="queued", **kw):
    return {"id": i, "shot_id": "S01-01", "plan": "production", "state": state, "provider": "fal", "model": "m/x", "kind": "video", "created": 1, "updated": 1, "attempts": 0, **kw}


def _disk(d, jobs):
    with open(os.path.join(d, "jobs.json"), "w") as f:
        json.dump({"schema_version": 1, "jobs": jobs}, f)


def test_a_running_renderer_picks_up_renders_queued_after_it_started(tmp_path):
    d = str(tmp_path)
    _disk(d, [_job("a")])
    store = render.Store(d)
    _disk(d, [_job("a"), _job("b")])                                   # another process queued one more
    assert [j["id"] for j in store.jobs] == ["a"]
    store.refresh()
    assert [j["id"] for j in store.jobs] == ["a", "b"]


def test_a_render_cancelled_while_waiting_is_not_sent(tmp_path):
    d = str(tmp_path)
    _disk(d, [_job("a")])
    store = render.Store(d)
    _disk(d, [_job("a", "dismissed")])                                 # the filmmaker pressed Cancel
    store.refresh()
    assert store.jobs[0]["state"] == "dismissed"
    assert store.claim(store.jobs[0]) is False


def test_two_renderers_cannot_both_take_one_render(tmp_path):
    d = str(tmp_path)
    _disk(d, [_job("a")])
    first, second = render.Store(d), render.Store(d)
    assert first.claim(first.jobs[0]) is True
    disk = json.load(open(os.path.join(d, "jobs.json")))
    disk["jobs"][0]["claimed"] = {"pid": os.getpid() + 1, "t": int(time.time())}      # held by another live renderer
    json.dump(disk, open(os.path.join(d, "jobs.json"), "w"))
    assert second.claim(second.jobs[0]) is False


def test_a_claim_by_a_renderer_that_stopped_is_taken_over(tmp_path):
    d = str(tmp_path)
    _disk(d, [_job("a", claimed={"pid": os.getpid() + 1, "t": int(time.time()) - render.CLAIM_S - 5})])
    s = render.Store(d)
    assert s.claim(s.jobs[0]) is True


def test_a_job_already_sent_is_not_taken_again(tmp_path):
    d = str(tmp_path)
    _disk(d, [_job("a")])
    s = render.Store(d)
    _disk(d, [_job("a", "submitting")])
    assert s.claim(s.jobs[0]) is False and s.jobs[0]["state"] == "submitting"
