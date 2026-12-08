"""Stabilization: restore, unpack and what they may bring back that spends money or loses work. Fake provider only."""
import json
import os
import zipfile

import pytest

from pulseframe_analysis import packer
from pulseframe_analysis import render as R
from tests.test_render import fake, project  # noqa: F401  (fixtures)

pytestmark = [pytest.mark.integration, pytest.mark.regression]


def _read(d, name):
    with open(os.path.join(d, name), encoding="utf-8") as f:
        return json.load(f)


def _set(d, name, **kw):
    data = _read(d, name)
    data.update(kw)
    with open(os.path.join(d, name), "w", encoding="utf-8") as f:
        json.dump(data, f)


def test_restoring_a_backup_never_sends_a_paid_render_again(project, fake):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    snap = packer.backup(project)["latest"]                        # taken while the render was still waiting
    R.run(project, poll_every=0)
    assert fake.submits == 1
    packer.restore(project, snap)
    R.run(project, poll_every=0)                                   # opening the project starts the renderer by itself
    assert fake.submits == 1
    jobs = R.Store(project).jobs
    assert [j["state"] for j in jobs] == ["ready"] and jobs[0]["provider_job_id"] == "r1"      # the record of what was paid for is kept


def test_restoring_over_a_lost_record_brings_it_back_without_sending(project, fake):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    snap = packer.backup(project)["latest"]
    with open(os.path.join(project, "jobs.json"), "wb") as f:
        f.write(b"{ torn")
    packer.restore(project, snap)
    R.run(project, poll_every=0)
    assert fake.submits == 0 and R.Store(project).jobs[0]["state"] == "dismissed"


def test_restoring_never_restarts_an_overnight_run(project, fake):
    _set(project, "project.json", overnight={"active": True, "cloud": True})
    snap = packer.backup(project)["latest"]
    _set(project, "project.json", overnight={"active": False})
    packer.restore(project, snap)
    assert not _read(project, "project.json")["overnight"]["active"]


def test_a_package_never_carries_waiting_renders_to_whoever_opens_it(project, fake, tmp_path):
    R.enqueue(project, ["S01-01"], "fal", "test/model", {})
    _set(project, "project.json", overnight={"active": True, "cloud": True})
    made = packer.pack(project, str(tmp_path / "share"))
    opened = packer.unpack(made["path"], str(tmp_path / "other"))["dir"]
    R.run(opened, poll_every=0)
    assert fake.submits == 0
    assert R.Store(opened).jobs[0]["state"] == "dismissed"
    assert not _read(opened, "project.json")["overnight"]["active"]
    assert R.Store(project).jobs[0]["state"] == "queued"           # the sender's own project is untouched


@pytest.mark.parametrize("bad", ["unsafe", "damaged", "meta"])
def test_a_package_that_cannot_be_opened_leaves_no_half_project(project, tmp_path, bad):
    path = str(tmp_path / "bad.pulse")
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("pulse.json", b"not json" if bad == "meta" else json.dumps({"format": 1, "title": "Film"}))
        z.writestr("project/project.json", "{}")
        z.writestr("project/assets/a.bin", b"A" * 4000)
        if bad == "unsafe":
            z.writestr("project/../../escape.txt", "x")
    if bad == "damaged":
        raw = bytearray(open(path, "rb").read())
        raw[raw.index(b"AAAA") + 5] ^= 0xFF
        open(path, "wb").write(bytes(raw))
    root = tmp_path / "projects"
    root.mkdir()
    with pytest.raises(SystemExit):
        packer.unpack(path, str(root))
    assert os.listdir(root) == [] and not (tmp_path / "escape.txt").exists()
