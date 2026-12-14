"""Uploading before a render is sent. Found 2026-12: a lip-sync of a 99 MB take sat "waiting" for 24 minutes, because a timed-out upload was
retried for ever while the job stayed queued. No real provider is contacted here: uploads go to a server on this machine or are faked."""
import hashlib
import json
import os
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
import requests

from pulseframe_analysis import render as R
from pulseframe_analysis import upload as U
from tests.test_render import fake, field, man, project  # noqa: F401  (fixtures)


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    monkeypatch.setattr(U, "WAITS", (0, 0))


@pytest.fixture
def server():
    """A stand-in for Kie's file service."""
    got = {"requests": [], "reply": {"code": 200, "success": True, "data": {"downloadUrl": "https://files/x.mp4"}}}

    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            got["requests"].append((self.path, dict(self.headers), body))
            out = json.dumps(got["reply"]).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def log_message(self, *a):
            pass

    s = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    got["url"] = f"http://127.0.0.1:{s.server_address[1]}/api"
    yield got
    s.shutdown()


@pytest.fixture
def kie(monkeypatch, server):
    monkeypatch.setenv("KIE_KEY", "test-key")
    monkeypatch.setattr(R.Kie, "FILES", server["url"])
    monkeypatch.setattr(U, "STREAM_FROM", 1000)
    return R.Kie()


def _file(tmp_path, n, name="my take.mp4"):
    f = tmp_path / name
    f.write_bytes(os.urandom(n))
    return str(f)


def test_a_large_file_is_streamed_as_multipart_and_reports_progress(tmp_path, kie, server):
    path = _file(tmp_path, 300_000)
    seen = []
    with U.Preparing(lambda info: seen.append(info) or True, str(tmp_path / "lock"), every=0.01) as w:
        assert kie.upload(path) == "https://files/x.mp4"
    assert w.info["stage"] == "uploading" and w.info["pct"] == 100
    url, headers, body = server["requests"][0]
    assert url == "/api/file-stream-upload" and headers["Authorization"] == "Bearer test-key" and "multipart/form-data" in headers["Content-Type"]
    with open(path, "rb") as f:
        raw = f.read()
    assert raw in body and f"my_take_{hashlib.sha256(raw).hexdigest()[:12]}.mp4".encode() in body and b'name="uploadPath"' in body


def test_a_small_file_still_goes_as_base64(tmp_path, kie, server):
    kie.upload(_file(tmp_path, 500, "a.png"))
    assert server["requests"][0][0] == "/api/file-base64-upload"


def test_a_refusal_in_the_body_is_not_read_as_success(tmp_path, kie, server):
    server["reply"] = {"code": 401, "success": False, "msg": "Invalid key"}
    with pytest.raises(R.ProviderError) as e:
        U.with_retries(kie.upload, _file(tmp_path, 5000))
    assert e.value.status == 401 and len(server["requests"]) == 1       # an account problem is not tried again


def test_a_timeout_is_tried_a_few_times_and_then_said_plainly(tmp_path):
    calls = []

    def send(path):
        calls.append(path)
        raise requests.exceptions.ReadTimeout("Read timed out. (read timeout=120)")

    with pytest.raises(U.UploadFailed) as e:
        U.with_retries(send, _file(tmp_path, 100))
    assert len(calls) == U.TRIES and "nothing was charged" in str(e.value).lower() and "timed out" in str(e.value)


def test_cancelling_stops_an_upload_in_the_middle(tmp_path, kie, server):
    alive = {"ok": True}
    with pytest.raises(U.Stopped):
        with U.Preparing(lambda info: alive["ok"], str(tmp_path / "lock"), every=99) as w:
            alive["ok"] = False
            w._safely(dict(w.info))
            U.with_retries(kie.upload, _file(tmp_path, 300_000))


def test_the_heartbeat_keeps_the_lock_fresh(tmp_path):
    lock = tmp_path / "render.lock"
    lock.write_text("1")
    os.utime(lock, (time.time() - 500, time.time() - 500))
    beats = []
    with U.Preparing(lambda info: beats.append(info) or True, str(lock), every=0.02):
        time.sleep(0.2)
    assert time.time() - os.path.getmtime(lock) < 5
    assert beats[0]["stage"] == "preparing" and beats[-1] is None      # cleared when done


# ------------------------------------------------------------------ in the renderer

def _keyframe_job(project, fake, upload):
    """A video job whose payload needs one upload."""
    with open(os.path.join(project, "clip.mp4"), "wb") as f:
        f.write(b"\0" * 2048)
    R.enqueue(project, ["S01-01"], "fal", "test/model", {"image_url": "project:clip.mp4"})
    fake.upload = lambda self, path: upload(path)


@pytest.fixture
def restore_upload():
    from tests.test_render import FakeProvider
    before = FakeProvider.upload
    yield
    FakeProvider.upload = before


@pytest.fixture
def picture_model(monkeypatch, fake):
    m = man(field("prompt", required=True), field("image_url"), field("duration", enum=["5", "10"]))
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: m)


def test_an_upload_that_keeps_timing_out_fails_the_job_instead_of_waiting_for_ever(project, fake, picture_model, restore_upload):
    calls = []

    def upload(path):
        calls.append(path)
        if len(calls) > 20:
            raise KeyboardInterrupt("still retrying: the old endless loop")
        raise requests.exceptions.ConnectionError("Connection aborted. The write operation timed out")

    _keyframe_job(project, fake, upload)
    R.run(project, poll_every=0)
    j = R.Store(project).jobs[0]
    assert j["state"] == "failed" and j["error_kind"] == "upload" and len(calls) == U.TRIES and fake.submits == 0
    assert "couldn't be uploaded" in j["error"] and not j.get("sending")
    R.resolve(project, j["id"], "retry")
    j = R.Store(project).jobs[0]
    assert j["state"] == "queued" and not j.get("claimed")              # the next renderer takes it at once


def test_the_queue_is_told_while_a_file_goes_up(project, fake, picture_model, restore_upload):
    during = []

    def upload(path):
        during.append(R.Store(project).jobs[0])
        return "https://cdn/clip.mp4"

    _keyframe_job(project, fake, upload)
    R.run(project, poll_every=0)
    assert during[0]["state"] == "queued" and during[0]["sending"]["stage"] == "uploading" and during[0]["sending"]["name"] == "clip.mp4"
    j = R.Store(project).jobs[0]
    assert j["state"] == "ready" and not j.get("sending") and fake.submits == 1


def test_a_render_cancelled_during_its_upload_is_never_sent(project, fake, picture_model, restore_upload):
    def upload(path):
        R.resolve(project, R.Store(project).jobs[0]["id"], "cancel")
        return "https://cdn/clip.mp4"

    _keyframe_job(project, fake, upload)
    R.run(project, poll_every=0)
    assert fake.submits == 0 and R.Store(project).jobs[0]["state"] == "dismissed"


def test_a_claim_whose_heartbeat_stopped_is_taken_over_sooner(tmp_path):
    job = {"id": "a", "state": "queued", "claimed": {"pid": os.getpid() + 1, "t": int(time.time()) - R.SILENT_S - 5}, "sending": {"stage": "uploading"}}
    (tmp_path / "jobs.json").write_text(json.dumps({"schema_version": 1, "jobs": [job]}))
    s = R.Store(str(tmp_path))
    assert s.claim(s.jobs[0]) is True


# ------------------------------------------------------------------ the smaller copy for lip-sync

def _video(path, size):
    from pulseframe_analysis.export import ffmpeg
    subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=size={size}:rate=25:duration=1",
                    "-pix_fmt", "yuv420p", str(path)], check=True)


def test_a_take_over_1080p_is_sent_to_lip_sync_as_a_smaller_copy(tmp_path):
    (tmp_path / "media").mkdir()
    _video(tmp_path / "media" / "big.mp4", "4096x1756")
    _video(tmp_path / "media" / "ok.mp4", "1280x720")
    model = R.AUTO_LIPSYNC["kie"]
    out = U.lipsync_video(str(tmp_path), model, "media/big.mp4")
    assert out.startswith("cache/lipsync-proxy/")
    w, h = U.video_size(str(tmp_path / out))
    assert h <= 1080 and w <= 2560 and abs(w / h - 4096 / 1756) < 0.01
    assert U.lipsync_video(str(tmp_path), model, "media/ok.mp4") == "media/ok.mp4"
    assert U.lipsync_video(str(tmp_path), "fal-ai/sync-lipsync/v3", "media/big.mp4") == "media/big.mp4"     # that one keeps the size it is given
