"""Upscaling straight from Topaz with your own key: what is sent, how it is followed, and what a refusal says. No network."""
import pytest

from pulseframe_analysis import render, topaz, upscale


class Reply:
    def __init__(self, body, status=200):
        self.status_code, self._body = status, body

    def json(self):
        return self._body


class Session:
    def __init__(self, post=None, gets=()):
        self.post_reply, self.gets, self.sent = post, list(gets), []

    def post(self, url, headers=None, files=None, data=None, timeout=None):
        self.sent.append(("POST", url, headers, data))
        return self.post_reply

    def get(self, url, headers=None, timeout=None):
        self.sent.append(("GET", url, headers, None))
        return self.gets.pop(0)


@pytest.fixture(autouse=True)
def key(monkeypatch):
    monkeypatch.setenv("TOPAZ_KEY", "test-key")


def test_the_picture_goes_with_the_key_and_the_size_asked_for(tmp_path):
    pic = tmp_path / "a.png"
    pic.write_bytes(b"x")
    s = Session(post=Reply({"process_id": "p1", "source_id": "s", "eta": 1}))
    assert topaz.Topaz(s).submit_file(str(pic), 4000, 1700) == {"id": "p1"}
    _, url, headers, data = s.sent[0]
    assert url.endswith("/image/v1/enhance-gen/async") and headers["X-API-Key"] == "test-key"
    assert data == {"model": "Standard MAX", "output_width": "4000", "output_height": "1700", "output_format": "png"}


def test_it_is_followed_until_there_is_a_download_link():
    s = Session(gets=[Reply({"status": "Processing", "progress": 40}), Reply({"status": "Completed", "credits": 1}), Reply({"download_url": "https://x/y.png"})])
    t = topaz.Topaz(s)
    assert t.poll("m", "p1")["state"] == "running"
    assert t.poll("m", "p1") == {"state": "done", "url": "https://x/y.png", "cost": 1, "cost_unit": "topaz credits"}


def test_a_failed_upscale_and_an_empty_account_say_so(tmp_path):
    assert topaz.Topaz(Session(gets=[Reply({"status": "Failed"})])).poll("m", "p1")["state"] == "failed"
    pic = tmp_path / "a.png"
    pic.write_bytes(b"x")
    with pytest.raises(render.RequestProblem, match="no credits"):
        topaz.Topaz(Session(post=Reply({}, 402))).submit_file(str(pic), 2, 2)


def test_without_a_key_nothing_is_sent_and_the_tool_shows_as_not_ready(monkeypatch):
    monkeypatch.delenv("TOPAZ_KEY")
    with pytest.raises(SystemExit, match="Topaz Labs API key"):
        topaz.Topaz(Session())
    assert next(t for t in upscale.tools("image") if t["id"] == "topaz-image")["ready"] is False
