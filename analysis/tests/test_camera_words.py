"""A rough animation's camera move said in words, for models that cannot take the video. Nothing here calls a provider."""
import math

import pytest

from pulseframe_analysis import previs as PV, render as R
from pulseframe_analysis.cameramove import describe
from tests.test_previs import package, project  # noqa: F401  (fixtures)
from tests.test_previs_routes import NEITHER, REAL


def row(x=0.0, y=0.0, z=1.6, yaw=0.0, pitch=0.0, lens=35.0):
    """A Blender camera standing at (x, y, z), turned `yaw` degrees to its left and `pitch` degrees up from looking along +Y."""
    a, b = math.radians(yaw), math.radians(pitch)
    right = (math.cos(a), math.sin(a), 0.0)
    ahead = (-math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b))
    up = (math.sin(a) * math.sin(b), -math.cos(a) * math.sin(b), math.cos(b))
    m = [right[0], up[0], -ahead[0], x, right[1], up[1], -ahead[1], y, right[2], up[2], -ahead[2], z, 0, 0, 0, 1]
    return {"matrix": m, "focalLengthMm": lens}


def move(f, frames=97):
    return {"frameRate": {"num": 24, "den": 1}, "camera": {"frames": [row(**f(i / (frames - 1))) for i in range(frames)]}}


@pytest.mark.parametrize("path, words", [
    (lambda t: {}, "The camera holds still."),
    (lambda t: {"y": 2 * t}, "The camera pushes in."),
    (lambda t: {"y": -0.6 * t}, "The camera slowly pulls back."),
    (lambda t: {"x": 2 * t}, "The camera tracks to the right."),
    (lambda t: {"z": 1.6 + 2 * t}, "The camera rises."),
    (lambda t: {"yaw": 60 * t}, "The camera pans left."),
    (lambda t: {"yaw": -60 * t}, "The camera pans right."),
    (lambda t: {"pitch": 50 * t}, "The camera tilts up."),
    (lambda t: {"lens": 35 + 35 * t}, "The camera zooms in."),
    (lambda t: {"x": 5 * math.sin(t), "y": 5 - 5 * math.cos(t), "yaw": math.degrees(t)}, "The camera arcs to the right around the subject."),
    (lambda t: {"y": 3 * min(t, 0.5), "yaw": 80 * max(0, t - 0.67)}, "The camera pushes in, then holds still, then pans left."),
])
def test_each_move_is_named(path, words):
    got = describe(move(path))
    if "then" in words:
        assert got.index("pushes in") < got.index("then") < got.index("pans left"), got
    else:
        assert got == words


def test_unusable_camera_data_says_nothing():
    for bad in (None, {}, {"camera": {"frames": []}}, move(lambda t: {"lens": 0}), {**move(lambda t: {}), "frameRate": {"num": 24, "den": 0}},
                {"frameRate": {"num": 24, "den": 1}, "camera": {"frames": [{"matrix": [1], "focalLengthMm": 35}] * 3}}):
        assert describe(bad) == ""


def pushing(m):
    m["camera"] = {"name": "Camera", "sensorWidthMm": 36, "frames": [{**row(y=i), "frame": i + 1} for i in range(3)]}


@pytest.fixture
def shot(project, tmp_path, monkeypatch):  # noqa: F811
    import json
    monkeypatch.setattr(R, "enqueue", REAL[0])
    plan = json.loads(open(project + "/production.json", encoding="utf-8").read())
    plan["scenes"][0]["shots"][0].update(visual_prompt="A door opens.", camera_movement="whip pan")
    open(project + "/production.json", "w", encoding="utf-8").write(json.dumps(plan))
    open(project + "/jobs.json", "w", encoding="utf-8").write('{"jobs": []}')
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: NEITHER)
    return project


def test_a_model_without_video_is_told_the_move_instead_of_the_plans(shot, tmp_path):
    PV.attach(shot, "S01-01", package(tmp_path, change=pushing))
    words = PV.status(shot, "S01-01")["versions"][0]["cameraWords"]
    assert "pushes in" in words
    assert "whip pan" in R.preview(shot, "S01-01", "kie", "m/video", {})["payload"]["prompt"]       # planning only: nothing changes
    PV.set_route(shot, "S01-01", "words")
    seen = R.preview(shot, "S01-01", "kie", "m/video", {})
    assert words in seen["payload"]["prompt"] and "whip pan" not in seen["payload"]["prompt"] and seen["problems"] == []
    assert seen["rough"] == {"route": "words", "version": 1, "keyframe_as_reference": False, "words": words} and not [r for r in seen["references"] if r.get("media") == "video"]
    assert R.enqueue(shot, ["S01-01"], "kie", "m/video", {})[0]["previs"] == {"route": "words", "version": 1}


def test_a_rough_animation_without_camera_data_is_refused_before_anything_is_queued(shot, tmp_path):
    PV.attach(shot, "S01-01", package(tmp_path))
    PV.set_route(shot, "S01-01", "words")
    with pytest.raises(SystemExit, match="no camera data"):
        R.enqueue(shot, ["S01-01"], "kie", "m/video", {})
