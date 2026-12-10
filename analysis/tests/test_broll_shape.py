"""A cutaway can be made in its own frame shape; the project keeps its own."""
from pulseframe_analysis import render as R
from tests.test_video_models import SHEETY, SHOT, f, kie

MODEL = lambda: kie("x/video", f("prompt", required=True), f("image_url", required=True), f("aspect_ratio", enum=["21:9", "16:9", "9:16"]))


def sent(overrides):
    project = {"aspect_ratio": "21:9"}
    payload = R.compile_request(SHOT, {"number": 1, "heading": "INT."}, {"meta": {}}, project, MODEL(), SHEETY, overrides)
    assert project == {"aspect_ratio": "21:9"}
    return payload


def test_the_shape_asked_for_is_the_shape_sent():
    assert sent({})["aspect_ratio"] == "21:9"
    assert sent({"_aspect": "9:16"})["aspect_ratio"] == "9:16"
    assert "_aspect" not in sent({"_aspect": "9:16"})


def test_a_shape_that_is_not_on_the_list_is_ignored():
    assert sent({"_aspect": "7:1"})["aspect_ratio"] == "21:9"
