"""Pictures are made at the size the project asks for, and the price shown follows it."""
import pytest

from pulseframe_analysis import render as R


def man(model, sizes, name="image_size", category="image"):
    return {"model": model, "category": category, "inputs": [{"name": name, "enum": sizes}]}


@pytest.mark.parametrize("model,sizes,chosen,expected", [
    ("gemini-3-pro-image", ["1K", "2K", "4K"], None, "2K"),
    ("fal-ai/nano-banana-pro", ["1K", "2K", "4K"], "auto", "2K"),
    ("gemini-3.1-flash-image", ["1K", "2K", "4K"], None, "1K"),
    ("gemini-3-pro-image", ["1K", "2K", "4K"], "4K", "4K"),
    ("gemini-3-pro-image", ["1K", "2K", "4K"], "1K", "1K"),
    ("some/model", ["1K", "2K"], "4K", "2K"),
])
def test_the_size_asked_for(model, sizes, chosen, expected):
    assert R.picture_size({"picture_size": chosen}, man(model, sizes)) == expected


def test_video_models_and_models_without_a_size_are_left_alone():
    assert R.picture_size_field(man("v", ["720p", "1080p", "4k"], "resolution", "image-to-video")) is None
    assert R.picture_size_field(man("m", ["auto_2K", "square"])) is None


def test_googles_price_follows_the_size():
    m = R.google_manifest("gemini-3-pro-image")
    assert R.picture_size({}, m) == "2K"
    assert R.estimate_payload("google", "gemini-3-pro-image", m, {"image_size": "2K"})["usd"] == 0.134
    assert R.estimate_payload("google", "gemini-3-pro-image", m, {"image_size": "4K"})["usd"] == 0.24


def test_fal_charges_4k_nano_banana_pro_twice(monkeypatch):
    monkeypatch.setattr(R, "_fal_price", lambda model: {"unit": "images", "unit_price": 0.15})
    m = {"model": "fal-ai/nano-banana-pro", "category": "text-to-image", "inputs": [], "roles": {}}
    assert R.estimate_payload("fal", m["model"], m, {"resolution": "2K"})["usd"] == 0.15
    assert R.estimate_payload("fal", m["model"], m, {"resolution": "4K"})["usd"] == 0.3
