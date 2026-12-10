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
    assert topaz.Topaz(s).submit_image(str(pic), "upscale", None, (4000, 1700)) == {"id": "p1"}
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
        topaz.Topaz(Session(post=Reply({}, 402))).submit_image(str(pic), "upscale", None, (2, 2))


def test_without_a_key_nothing_is_sent_and_the_tool_shows_as_not_ready(monkeypatch):
    monkeypatch.delenv("TOPAZ_KEY")
    with pytest.raises(SystemExit, match="Topaz Labs API key"):
        topaz.Topaz(Session())
    assert next(t for t in upscale.tools("image") if t["id"] == "topaz-image")["ready"] is False


@pytest.mark.parametrize("job, model, endpoint", [("upscale", "CGI", "enhance"), ("upscale", "Wonder", "enhance-gen"), ("sharpen", "Portrait", "sharpen"), ("denoise", "Extreme", "denoise")])
def test_the_chosen_model_goes_to_the_address_that_has_it(tmp_path, job, model, endpoint):
    pic = tmp_path / "a.png"
    pic.write_bytes(b"x")
    s = Session(post=Reply({"process_id": "p1"}))
    topaz.Topaz(s).submit_image(str(pic), job, model, (100, 100))
    _, url, _, data = s.sent[0]
    assert url.endswith(f"/image/v1/{endpoint}/async") and data["model"] == model
    assert ("output_width" in data) == (job == "upscale")          # sharpening and denoising keep the size


INFO = {"duration": 5.0, "fps": 24.0, "w": 1280, "h": 548, "audio": True}


class VideoSession:
    def __init__(self, urls=("https://up/1", "https://up/2"), put_status=200):
        self.urls, self.put_status, self.calls = list(urls), put_status, []

    def post(self, url, headers=None, json=None, timeout=None):
        self.calls.append(("POST", url, headers, json))
        return Reply({"requestId": "r1", "estimates": {"cost": [7, 9], "time": [60, 90]}})

    def patch(self, url, headers=None, json=None, timeout=None):
        self.calls.append(("PATCH", url, headers, json))
        return Reply({"uploadId": "u", "urls": self.urls} if url.endswith("/accept") else {"message": "ok"}, 202)

    def put(self, url, data=None, timeout=None):
        self.calls.append(("PUT", url, None, data))
        r = Reply({}, self.put_status)
        r.headers = {"ETag": f'"{len(self.calls)}"'}
        return r


def take(tmp_path):
    f = tmp_path / "take.mp4"
    f.write_bytes(b"0123456789")
    return str(f)


def test_asking_the_price_of_a_video_sends_no_video_and_accepts_nothing(tmp_path):
    s = VideoSession()
    q = topaz.Topaz(s).quote_video(take(tmp_path), INFO, 2, "iris-3")
    assert q["credits"] == [7, 9] and [c[0] for c in s.calls] == ["POST"]
    body = s.calls[0][3]
    assert body["source"] == {"container": "mp4", "size": 10, "duration": 5.0, "frameCount": 120, "frameRate": 24.0, "resolution": {"width": 1280, "height": 548}}
    assert body["filters"] == [{"model": "iris-3"}]
    assert body["output"]["resolution"] == {"width": 2560, "height": 1096} and body["output"]["frameRate"] == 24.0 and body["output"]["audioCodec"] == "AAC"


def test_smoother_motion_adds_the_frame_maker(tmp_path):
    s = VideoSession()
    topaz.Topaz(s).quote_video(take(tmp_path), {**INFO, "audio": False}, 2, None, 60)
    body = s.calls[0][3]
    assert body["filters"] == [{"model": "prob-4"}, {"model": "apo-8", "fps": 60}]
    assert body["output"]["frameRate"] == 60 and body["output"]["audioTransfer"] == "None" and "audioCodec" not in body["output"]


def test_a_video_is_accepted_sent_in_parts_and_confirmed(tmp_path):
    s = VideoSession()
    assert topaz.Topaz(s).submit_video(take(tmp_path), INFO, 2) == {"id": "r1", "video": True}
    assert [c[0] for c in s.calls] == ["POST", "PATCH", "PUT", "PUT", "PATCH"]
    assert s.calls[2][3] + s.calls[3][3] == b"0123456789"
    assert s.calls[4][1].endswith("/video/r1/complete-upload/")
    assert [p["partNum"] for p in s.calls[4][3]["uploadResults"]] == [1, 2]


def test_a_failed_upload_says_so(tmp_path):
    with pytest.raises(render.RequestProblem, match="couldn't be uploaded"):
        topaz.Topaz(VideoSession(put_status=500)).submit_video(take(tmp_path), INFO, 2)


def test_a_video_is_followed_until_it_can_be_downloaded():
    s = Session(gets=[Reply({"status": "processing", "progress": 40.2}), Reply({"status": "complete", "download": {"url": "https://x/y.mp4"}, "estimates": {"cost": [7, 9]}})])
    t = topaz.Topaz(s)
    assert t.poll("prob-4", "r1", {"video": True}) == {"state": "running", "detail": "40%"}
    assert t.poll("prob-4", "r1", {"video": True}) == {"state": "done", "url": "https://x/y.mp4", "cost": 7, "cost_unit": "topaz credits"}


def test_the_topaz_tools_offer_their_models(monkeypatch):
    rows = {t["id"]: t for t in upscale.tools()}
    assert rows["topaz-video"]["media"] == "video" and rows["topaz-video"]["smooth"] == 60 and len(rows["topaz-video"]["models"]) > 5
    assert rows["topaz-sharpen"]["factors"] == [1] and rows["topaz-image"]["factors"] == [2, 4]
    assert "models" not in rows["kie-topaz-image"]


from tests.test_upscale import Fake, keyframe, proj  # noqa: E402,F401  (the same little project the other upscalers are tested on)


class FakeTopaz(Fake):
    def submit_video(self, path, info, factor, model=None, fps=None):
        self.submitted.append(("video", model, factor, fps))
        return {"id": "task1", "video": True}

    def submit_image(self, path, job, model=None, size=None):
        self.submitted.append((job, model, size))
        return {"id": "task1"}

    def quote_video(self, path, info, factor, model=None, fps=None):
        return {"id": "r1", "credits": [7, 9]}


def test_a_topaz_video_becomes_the_shots_new_take(proj, monkeypatch):
    d, _ = proj
    monkeypatch.setattr(upscale, "_video_info", lambda p: INFO)
    result = d + "/../result.mp4"
    open(result, "wb").write(b"bigger video")
    p = FakeTopaz(result)
    assert upscale.quote(d, "topaz-video", "v1", 2, "iris-3", provider=p) == {"credits": [7, 9]}
    run = upscale.run_one(d, "topaz-video", "take", None, "v1", 2, provider=p, poll_s=0, model="iris-3", smooth=True)
    assert run["state"] == "ready" and run["model"] == "iris-3" and run["meta"] == {"video": True}
    assert p.submitted == [("video", "iris-3", 2, 60)]
    takes = render.Store(d).jobs
    assert len(takes) == 2 and takes[1]["upscaled_from"] == "v1"


def test_sharpening_keeps_the_size_and_becomes_the_keyframe(proj):
    d, out = proj
    p = FakeTopaz(out)
    run = upscale.run_one(d, "topaz-sharpen", "keyframe", "S01-01", None, 4, provider=p, poll_s=0, model="Portrait")
    assert run["state"] == "ready" and run["factor"] == 1
    assert p.submitted == [("sharpen", "Portrait", (64, 36))]
    assert keyframe(d).startswith("project:generations/S01-01__up1x_")
