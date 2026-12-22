"""Picture models that have traps of their own: a very short prompt limit, a docs page named differently from the model, and an id that ends in 'edit'."""
import pytest

from pulseframe_analysis import modellock, modelinfo
from pulseframe_analysis import render as R
from tests.test_styleguard import IMG, PLAN, SHOT


@pytest.mark.parametrize("limit", [500, 800, 1200])
def test_a_short_prompt_limit_still_sends_the_shot_not_only_the_look(limit):
    project = {"look": {"style": "feature-3d"}}
    out = R.compile_request(SHOT, None, PLAN, project, IMG(limit=limit), [])["prompt"]
    assert len(out.encode("utf-8")) <= limit
    assert "Sege" in out and "close-up" in out and "Style lock" in out


def test_a_refused_model_is_never_called_just_edit():
    assert modellock._label("fal", "openai/gpt-image-1.5/edit") == "openai gpt-image-1.5 on fal"
    assert modellock._label("fal", "openai/gpt-image-2.5/sunburst/edit") == "GPT Image 2.5 Sunburst on fal"


def test_the_default_kling_model_finds_its_docs_page(monkeypatch):
    seen = []

    class Head:
        status_code = 200

    def fake_get(url, **kw):
        seen.append(url)
        raise SystemExit("stop here")

    monkeypatch.setattr(R.requests, "head", lambda url, **kw: Head())
    monkeypatch.setattr(R, "http_get", fake_get)
    with pytest.raises(SystemExit):
        R.kie_manifest("kling-2.6/image-to-video")
    assert seen == ["https://docs.kie.ai/market/kling/image-to-video.md"]


def test_a_model_that_needs_a_mask_is_not_recommended_for_keyframes():
    assert "ideogram/v3-edit" not in modelinfo.RECOMMENDED_IMAGE


def test_meta_muse_models_are_offered_and_never_picked_by_a_plan():
    from pulseframe_analysis import router, routing
    assert router.FAMILIES["muse-image"]["fal"] == "meta/muse-image-2/edit"
    assert router.FAMILIES["muse-video"]["kie"] == "muse/video-2-0" and router.FAMILIES["muse-video"]["preview"]
    assert not any(fam.startswith("muse") for order in routing.PREFS.values() for fam, _ in order)


def test_muse_video_on_kie_is_priced_by_the_second_and_unpriced_with_a_reference_clip():
    man = {"inputs": [], "roles": {}}
    assert R._estimate_payload("kie", "muse/video-2-0", man, {"duration": 10, "resolution": "720p"})["usd"] == 0.3
    assert R._estimate_payload("kie", "muse/video-2-0", man, {"duration": 10, "resolution": "720p", "reference_videos": ["x"]})["usd"] is None


def test_a_model_that_takes_any_shape_is_asked_for_the_films_own():
    man = IMG()
    man["inputs"].append({"name": "aspect_ratio", "type": "string", "enum": None, "default": None, "description": 'Any custom ratio as "width:height"', "required": False})
    man["roles"]["aspect_ratio"] = "aspect_ratio"
    assert R.compile_request(SHOT, None, PLAN, {"look": {"style": "auto"}, "aspect_ratio": "21:9"}, man, [])["aspect_ratio"] == "21:9"
