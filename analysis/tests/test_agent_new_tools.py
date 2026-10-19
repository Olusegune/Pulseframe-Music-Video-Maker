"""The services added in 1.52 are reachable by an agent, as read-only tools that change nothing."""
import pytest

from pulseframe_analysis import agentapi
from tests.test_lipsync_mode import SEEDANCE, preview

NEW = ["scene_direction", "render_integrity", "model_plans", "keyframe_status", "instruments_plan", "art_style", "shot_prompt"]


def test_they_are_read_tools():
    for n in NEW:
        assert agentapi.TOOLS[n]["tier"] == "read", n


@pytest.mark.parametrize("name", [n for n in NEW if n != "shot_prompt"])
def test_each_answers_and_changes_nothing(tmp_path, monkeypatch, name):
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    before = {f: open(f"{d}/{f}", "rb").read() for f in ("project.json", "production.json", "keyframes.json")}
    out = agentapi.call(d, name, {})
    assert isinstance(out, dict) and out
    assert {f: open(f"{d}/{f}", "rb").read() for f in before} == before


def test_the_exact_prompt_can_be_read(tmp_path, monkeypatch):
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    out = agentapi.call(d, "shot_prompt", {"shot": "S01-01", "kind": "video", "provider": "kie", "model": SEEDANCE})
    assert out["sent"] and out["auto"] == out["sent"]
