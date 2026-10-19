"""Director Mode, no black box: the whole prompt of a keyframe image or a video can be read and rewritten, and the rewrite is what is sent."""
import pytest

from pulseframe_analysis import compose, render as R
from tests.test_lipsync_mode import SEEDANCE, preview


def test_a_rewrite_is_sent_exactly_and_can_be_taken_back(tmp_path, monkeypatch):
    out = preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    key = out["manifest"]["roles"].get("prompt", "prompt")
    auto = out["payload"][key]
    compose.final_set(d, "S01-01", "video", "Beatrice calls down, once, and waits.")
    again = R.preview(d, "S01-01", "kie", SEEDANCE, None)
    assert again["payload"][key] == "Beatrice calls down, once, and waits."
    assert again["prompt_blocks"][0]["edited"] is True
    got = compose.final_get(d, "S01-01", "video", "kie", SEEDANCE)
    assert got["edited"] and got["sent"] == "Beatrice calls down, once, and waits." and got["auto"] == auto     # PULSEFRAME's own words stay visible
    compose.final_set(d, "S01-01", "video", "")
    assert R.preview(d, "S01-01", "kie", SEEDANCE, None)["payload"][key] == auto


def test_the_image_and_the_video_keep_separate_rewrites(tmp_path, monkeypatch):
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    compose.final_set(d, "S01-01", "image", "A still of Beatrice.")
    assert compose.final_get(d, "S01-01", "video", "kie", SEEDANCE)["edited"] == ""
    with pytest.raises(SystemExit):
        compose.final_set(d, "S01-01", "sound", "x")
