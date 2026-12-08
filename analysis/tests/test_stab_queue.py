"""Stabilization: the render queue under damage and overlapping renderers. Fake provider only; nothing is sent or charged."""
import json
import os
import subprocess
import sys
import time

import pytest

from pulseframe_analysis import render as R
from tests.test_render import fake, man, field, project  # noqa: F401  (fixtures)

pytestmark = [pytest.mark.integration, pytest.mark.regression]


def _jobs_file(d):
    return os.path.join(d, "jobs.json")


@pytest.mark.parametrize("damage", [b'{"schema_version": 1, "jobs": [{"id": "paid", "provider_job_id": "r9"', b"\0" * 64, b"[1, 2]", b'{"jobs": "x"}'])
def test_a_damaged_job_record_is_refused_and_left_alone(project, fake, damage):
    with open(_jobs_file(project), "wb") as f:
        f.write(damage)
    with pytest.raises(SystemExit, match="jobs.json"):
        R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    with open(_jobs_file(project), "rb") as f:
        assert f.read() == damage                               # the record of paid renders is still there to recover
    assert fake.submits == 0


def test_damage_while_a_renderer_holds_the_jobs_does_not_get_written_over(project, fake):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    store = R.Store(project)
    with open(_jobs_file(project), "wb") as f:
        f.write(b"{ torn")
    with pytest.raises(SystemExit):
        store.update(store.jobs[0], state="failed")
    with open(_jobs_file(project), "rb") as f:
        assert f.read() == b"{ torn"


def _sending(project, pid, t):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    store = R.Store(project)
    store.jobs[0].update(state="submitting", claimed={"pid": pid, "t": t})
    store.save()


def test_a_second_renderer_leaves_a_live_renderers_send_alone(project, fake):
    other = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    try:
        _sending(project, other.pid, int(time.time()) - 300)    # a slow send: no heartbeat for minutes, but the process is alive
        R.run(project, poll_every=0)
        assert R.Store(project).jobs[0]["state"] == "submitting" and fake.submits == 0
    finally:
        other.kill()
        other.wait()


def test_a_send_whose_renderer_died_is_uncertain_and_never_resent(project, fake):
    other = subprocess.Popen([sys.executable, "-c", "pass"])
    other.wait()
    _sending(project, other.pid, int(time.time()))
    R.run(project, poll_every=0)
    assert R.Store(project).jobs[0]["state"] == "uncertain" and fake.submits == 0


def test_a_record_that_cannot_be_opened_is_not_treated_as_empty(project, fake, monkeypatch):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    store = R.Store(project)
    real = open

    def locked_file(path, *a, **k):
        if str(path) == _jobs_file(project):
            raise PermissionError(13, "Permission denied")
        return real(path, *a, **k)
    monkeypatch.setattr("builtins.open", locked_file)
    monkeypatch.setattr(R.time, "sleep", lambda s: None)
    with pytest.raises(SystemExit, match="could not be opened"):
        store.save()


def test_clean_up_will_not_run_against_a_damaged_record(project, fake):
    from pulseframe_analysis import cleanup
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    R.run(project, poll_every=0)
    take = os.path.join(project, R.Store(project).jobs[0]["output"])
    with open(_jobs_file(project), "wb") as f:
        f.write(b"{ torn")
    for action in (lambda: cleanup.scan(project), lambda: cleanup.discard(project, [os.path.relpath(take, project)]), lambda: cleanup.restore(project)):
        with pytest.raises(SystemExit, match="damaged"):
            action()
    assert os.path.exists(take)


def test_a_full_drive_just_after_the_provider_accepts_never_leads_to_a_second_send(project, fake, monkeypatch):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    real = R._write

    def full(path, data):
        if path == _jobs_file(project) and fake.submits:
            raise OSError(28, "No space left on device")
        real(path, data)
    monkeypatch.setattr(R, "_write", full)
    with pytest.raises((OSError, SystemExit)):
        R.run(project, poll_every=0)
    monkeypatch.setattr(R, "_write", real)
    R.run(project, poll_every=0)                                   # the drive has room again and the app is reopened
    j = R.Store(project).jobs[0]
    assert fake.submits == 1 and j["state"] == "uncertain" and "billed" in j["error"]
