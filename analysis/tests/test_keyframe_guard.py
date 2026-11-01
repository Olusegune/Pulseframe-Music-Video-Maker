"""A paid video must never start from a character sheet. A model whose one picture field is the START FRAME needs the shot's approved keyframe; without one the request used to go out with the first
reference picture (a character sheet) and the clip began with the sheet. Found when a real clip's first two seconds showed the sheet. The engine now refuses before anything is queued or charged."""
import json
import os

import pytest

from pulseframe_analysis import render as R
from tests.test_render import FakeProvider, field, man, project  # noqa: F401  (fixtures and helpers)


@pytest.fixture
def frame_model(monkeypatch):
    FakeProvider.submits, FakeProvider.submit_error = 0, None
    monkeypatch.setitem(R.PROVIDERS, "fal", FakeProvider)
    m = man(field("prompt", required=True), field("duration", enum=["5", "10"]), field("image_urls", "array", items="string", max_items=1, required=True,
                                                                                    description="URL of the image to be used for the video"), title="Kling Image to Video")
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: m)
    return m


def test_a_start_frame_model_without_an_approved_keyframe_is_refused_before_anything_is_queued(project, frame_model):
    assert R.frames_only(frame_model)
    with pytest.raises(SystemExit, match="no approved keyframe yet"):
        R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    assert R.Store(project).jobs == []                                                    # nothing queued, so nothing charged


def test_with_an_approved_keyframe_the_same_request_is_queued(project, frame_model):
    os.makedirs(os.path.join(project, "generations"), exist_ok=True)
    open(os.path.join(project, "generations", "kf.png"), "wb").write(b"\x89PNG\r\n\x1a\n")
    json.dump({"production": {"S01-01": "project:generations/kf.png"}}, open(os.path.join(project, "keyframes.json"), "w"))
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    assert len(R.Store(project).jobs) == 1


def test_a_model_that_takes_text_alone_is_not_affected(project, monkeypatch):
    m = man(field("prompt", required=True), field("duration", enum=["5", "10"]))
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: m)
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    assert len(R.Store(project).jobs) == 1
