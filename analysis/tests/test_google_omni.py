"""Gemini Omni, Google's replacement for Veo. Everything here is faked: nothing is sent."""
import base64

import pytest

from pulseframe_analysis import render, routing

M = "gemini-omni-1.2-flash"


class R:
    status_code, ok = 200, True

    def __init__(self, body):
        self.body = body

    def json(self):
        return self.body


@pytest.fixture
def google(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(render, "_raise", lambda r: None)
    return render.Google()


def test_it_is_offered_priced_and_can_be_set_for_a_film(tmp_path):
    assert (M, "video") in render.GOOGLE_MODELS
    man = render.manifest("google", M)
    assert render._estimate_payload("google", M, man, {"resolution": "1080p", "duration": "10"})["usd"] == 1.04
    assert render._estimate_payload("google", M, man, {"duration": "5"})["usd"] == 0.35
    (tmp_path / "project.json").write_text("{}", encoding="utf-8")
    routing.set_(str(tmp_path), {"pin": {"kind": "video", "provider": "google", "model": M}})


def test_the_keyframe_is_sent_as_the_first_frame(google, monkeypatch, tmp_path):
    seen = {}
    pic = tmp_path / "kf.png"
    pic.write_bytes(b"png")

    def post(url, json=None, **k):
        seen.update(url=url, body=json)
        return R({"steps": [{"type": "model_output", "content": [{"type": "video", "uri": "https://x/v1beta/files/abc-123:download?alt=media"}]}]})

    monkeypatch.setattr(render.requests, "post", post)
    out = google.submit(M, {"prompt": "a slow push", "image_url": "file:" + str(pic), "resolution": "1080p", "duration": "7", "aspect_ratio": "16:9"})
    assert out == {"id": "omni-abc-123"} and seen["url"].endswith("/interactions")
    body = seen["body"]
    assert [p["type"] for p in body["input"]] == ["image", "text"] and body["input"][0]["data"] == base64.b64encode(b"png").decode()
    assert body["response_format"] == {"type": "video", "delivery": "uri", "aspect_ratio": "16:9", "resolution": "1080p", "duration": "7s"}
    assert body["generation_config"]["video_config"]["task"] == "image_to_video"


def test_no_video_in_the_answer_is_an_error(google, monkeypatch):
    monkeypatch.setattr(render.requests, "post", lambda *a, **k: R({"steps": []}))
    with pytest.raises(render.ProviderError):
        google.submit(M, {"prompt": "x"})


@pytest.mark.parametrize("state,expected", [("PROCESSING", "running"), ("ACTIVE", "done"), ("FAILED", "failed")])
def test_the_file_is_waited_for(google, monkeypatch, state, expected):
    monkeypatch.setattr(render, "http_get", lambda *a, **k: R({"state": state}))
    out = google.poll(M, "omni-abc", {})
    assert out["state"] == expected
    if expected == "done":
        assert out["auth"] and out["url"].endswith("/files/abc:download?alt=media")
