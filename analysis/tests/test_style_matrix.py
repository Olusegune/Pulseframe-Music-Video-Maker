"""One shot, four looks (photoreal, stylised 3D, comic book, clay): the prompt names the right look, a stylised look is not pulled toward photography, and references give identity only."""
import pytest

from tests.test_lipsync_mode import preview

LOOKS = ["live-action", "stylized-3d", "western-tv", "claymation"]


def prompt_of(tmp_path, monkeypatch, look, **extra):
    out = preview(tmp_path, monkeypatch, look={"style": look, **extra})
    return out["payload"][out["manifest"]["roles"].get("prompt", "prompt")]


@pytest.mark.parametrize("look", LOOKS)
def test_every_look_names_itself_in_the_prompt(tmp_path, monkeypatch, look):
    from pulseframe_analysis import render
    text = prompt_of(tmp_path, monkeypatch, look)
    assert "Look: " + render.styles()[look]["prompt"] in text


def test_a_photoreal_look_is_left_alone(tmp_path, monkeypatch):
    from pulseframe_analysis import stylebible
    assert stylebible.identity_only("live-action") == ""
    assert "do not copy their rendering style" not in prompt_of(tmp_path, monkeypatch, "live-action")


@pytest.mark.parametrize("look", ["stylized-3d", "western-tv", "claymation"])
def test_references_are_identity_only_when_stylised(tmp_path, monkeypatch, look):
    from pulseframe_analysis import stylebible
    assert "identity" in stylebible.identity_only(look)
