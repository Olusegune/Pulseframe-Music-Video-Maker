"""New models appear without an update: from the providers' lists, and the saved list stands in when a provider is down."""
import json
import os

import pytest
import requests

from pulseframe_analysis import discover, modelinfo, render as R, voices as V


class Reply:
    def __init__(self, data):
        self.data = data

    def json(self):
        return self.data


@pytest.fixture
def cache(tmp_path, monkeypatch):
    monkeypatch.setattr(R, "CACHE_DIR", str(tmp_path))
    return tmp_path


def test_happy_wan_is_recommended_on_both_services_and_found_as_its_own_family(cache):
    for provider, slug in (("kie", "happywan/video"), ("fal", "alibaba/happy-wan/image-to-video")):
        row = modelinfo.decorate([{"model": slug, "title": slug}], provider, "video", str(cache))[0]
        assert row["rec"] == 0
        assert discover.family_of(slug)[0] == "happywan"
    assert discover.family_of("wan/3-0-video")[0] == "wan"


def test_a_model_added_by_openai_or_google_appears_with_your_key(cache, monkeypatch):
    monkeypatch.setenv("PULSEFRAME_OPENAI_KEY", "k")
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setattr(R, "http_get", lambda url, **k: Reply({"data": [{"id": "gpt-image-3"}, {"id": "gpt-image-3-2027-01-01"}, {"id": "gpt-5"}]} if "openai" in url
                                                              else {"models": [{"name": "models/veo-4.0-generate-preview"}, {"name": "models/gemini-4-pro-image"}, {"name": "models/gemini-4-pro"}]}))
    ids = [m["model"] for m in R.catalog("openai", "image")]
    assert "gpt-image-3" in ids and "gpt-image-3-2027-01-01" not in ids and "gpt-5" not in ids
    assert "veo-4.0-generate-preview" in [m["model"] for m in R.catalog("google", "video")]
    images = [m["model"] for m in R.catalog("google", "image")]
    assert "gemini-4-pro-image" in images and "gemini-4-pro" not in images


def test_without_a_key_nothing_is_asked(cache, monkeypatch):
    monkeypatch.delenv("PULSEFRAME_OPENAI_KEY", raising=False)
    monkeypatch.setattr(R, "http_get", lambda *a, **k: pytest.fail("asked without a key"))
    assert sorted(m["model"] for m in R.catalog("openai", "image")) == sorted(R.OPENAI_IMAGE_MODELS)


def test_an_old_list_is_asked_for_again_and_stands_in_when_the_service_is_down(cache, monkeypatch):
    path = cache / "catalog__kie__video.json"
    path.write_text(json.dumps([{"provider": "kie", "model": "wan/3-0-video", "title": "Wan"}]), encoding="utf-8")
    old = os.path.getmtime(path) - R.CATALOG_TTL - 5
    os.utime(path, (old, old))
    monkeypatch.setattr(R, "_catalog", lambda *a: [{"provider": "kie", "model": "happywan/video", "title": "Happy Wan"}])
    assert [m["model"] for m in R.catalog("kie", "video")] == ["happywan/video"]
    os.utime(path, (old, old))

    def down(*a):
        raise SystemExit("unreachable")

    monkeypatch.setattr(R, "_catalog", down)
    assert [m["model"] for m in R.catalog("kie", "video")] == ["happywan/video"]
    with pytest.raises(SystemExit):
        R.catalog("kie", "video", refresh=True)


def test_a_new_elevenlabs_voice_model_is_offered(cache, monkeypatch):
    assert V.eleven_models() == V.ELEVEN_MODELS
    monkeypatch.setattr(V, "_eleven_headers", lambda: {})
    monkeypatch.setattr(requests, "get", lambda *a, **k: Reply([{"model_id": "eleven_v4", "name": "v4", "can_do_text_to_speech": True}, {"model_id": "scribe", "can_do_text_to_speech": False}]))
    V.refresh_eleven_models()
    assert ("eleven_v4", "v4") in V.eleven_models() and len(V.eleven_models()) == len(V.ELEVEN_MODELS) + 1


def test_a_key_fal_refuses_does_not_empty_the_public_list(cache, monkeypatch):
    class Http(Reply):
        def __init__(self, code, data):
            super().__init__(data)
            self.status_code = code

    monkeypatch.setenv("FAL_KEY", "refused")
    monkeypatch.setattr(R, "http_get", lambda url, headers=None, **k: Http(401, {}) if "Authorization" in headers
                        else Http(200, {"models": [{"endpoint_id": f"alibaba/happy-wan/{n}-to-video", "metadata": {"display_name": "Happy Wan"}} for n in ("image", "reference")]}))
    rows = R.catalog("fal", "video", refresh=True)
    assert sorted(m["title"] for m in rows) == ["Happy Wan (image to video)", "Happy Wan (reference to video)"]
    monkeypatch.setattr(R, "http_get", lambda url, **k: Http(500, {}))
    with pytest.raises(SystemExit, match="HTTP 500"):
        R.catalog("fal", "video", refresh=True)


def test_happy_wan_on_kie_shows_its_list_price_by_resolution_and_length(cache):
    price = lambda **p: R.estimate_payload("kie", "happywan/video", {"roles": {}}, p)
    assert price(duration="5", resolution="720P")["usd"] == 0.5
    assert price(duration=12)["usd"] == 2.4          # no resolution chosen: Kie makes 1080P
    assert price(duration=5, reference_video_urls=["x"])["usd"] is None
    assert price(duration=-1)["usd"] is None


def test_a_video_sent_to_happy_wan_is_priced_with_its_seconds(cache):
    payload = {"duration": "5", "resolution": "720P", "reference_video_urls": ["x"]}
    assert R.with_input_video({"usd": None}, "happywan/video", payload, 3.0)["usd"] == 0.8
    assert R.with_input_video({"usd": None}, "happywan/video-prime", payload, 3.0)["usd"] == 0.952
    assert R.with_input_video({"usd": 1}, "other/model", payload, 3.0) == {"usd": 1}
