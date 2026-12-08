"""Nano Banana 3 on Google: listed, its options reach the request, and its price is the listed one."""
import base64

from pulseframe_analysis import render


def test_it_is_listed_with_its_sizes_and_options():
    assert "gemini-nano-banana-3" in [m for m, k in render.GOOGLE_MODELS if k == "image"]
    f = {x["name"]: x for x in render.manifest("google", "gemini-nano-banana-3")["inputs"]}
    assert f["image_size"]["enum"] == ["1K", "2K", "4K", "8K"] and "transparent" in f["background"]["enum"]
    assert f["image_urls"]["max_items"] == 14 and "8:1" in f["aspect_ratio"]["enum"]


def test_later_nano_banana_ids_from_the_service_are_picked_up():
    assert render.GOOGLE_ID["image"].fullmatch("gemini-nano-banana-2.1")
    assert not render.GOOGLE_ID["image"].fullmatch("gemini-3-pro")


def test_background_and_thinking_are_sent(monkeypatch, tmp_path):
    sent = {}

    class Reply:
        status_code, ok = 200, True

        def json(self):
            return {"output_image": {"data": base64.b64encode(b"png").decode()}}

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    monkeypatch.setattr(render.requests, "post", lambda url, json, **k: sent.update(json) or Reply())
    monkeypatch.setattr(render, "_raise", lambda r: None)
    render.Google().submit("gemini-nano-banana-3", {"prompt": "a", "image_size": "8K", "background": "transparent", "thinking_level": "high"})
    assert sent["response_format"]["background"] == "transparent" and sent["response_format"]["image_size"] == "8K"
    assert sent["generation_config"] == {"thinking_level": "high"}


def test_the_price_shown_follows_the_size():
    man = render.manifest("google", "gemini-nano-banana-3")
    assert render.estimate_payload("google", man["model"], man, {"image_size": "4K"})["usd"] == 0.113
    assert render.estimate_payload("google", man["model"], man, {})["usd"] == 0.0336
