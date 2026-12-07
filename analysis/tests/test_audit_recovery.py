"""Recovery is a state replacement, packages never embed themselves, and locks isolate threads."""
import json
import os
import threading
import zipfile

import pytest

from pulseframe_analysis import packer, planio, projectlock

pytestmark = [pytest.mark.regression, pytest.mark.unit]


def project(tmp_path):
    d = tmp_path / "film"
    d.mkdir()
    (d / "project.json").write_text('{"title":"Film"}')
    (d / "production.json").write_text('{"scenes":[],"label":"original"}')
    return d


def test_restore_removes_later_managed_state_and_can_undo(tmp_path):
    d = project(tmp_path)
    first = packer.backup(str(d))
    (d / "directed.json").write_text('{"scenes":[],"label":"newer"}')
    (d / "take.mp4").write_bytes(b"media stays")
    restored = packer.restore(str(d), first["latest"])
    assert planio.load_plan(str(d))[0] == "production"
    assert not (d / "directed.json").exists()
    assert (d / "take.mp4").read_bytes() == b"media stays"
    packer.restore(str(d), restored["undo"])
    assert planio.load_plan(str(d))[1]["label"] == "newer"


def test_restore_validates_all_entries_before_touching_live_files(tmp_path):
    d = project(tmp_path)
    snap = packer.backup(str(d))
    path = d / "backups" / "broken.zip"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("backup.json", json.dumps({"files": ["project.json", "missing.json"]}))
        z.writestr("project.json", '{"title":"WRONG"}')
    with pytest.raises(KeyError):
        packer.restore(str(d), path.name)
    assert json.loads((d / "project.json").read_text())["title"] == "Film"
    assert {p.name for p in (d / "backups").iterdir()} == {snap["latest"], "broken.zip"}


def test_failed_restore_puts_all_previous_state_back(tmp_path, monkeypatch):
    d = project(tmp_path)
    snap = packer.backup(str(d))
    (d / "project.json").write_text('{"title":"Current"}')
    (d / "directed.json").write_text('{"scenes":[],"label":"current"}')
    original = {p.name: p.read_bytes() for p in d.glob("*.json")}
    replace = os.replace
    def fail_one(src, dst, *a, **kw):
        if "incoming" in str(src) and str(src).endswith("production.json"):
            raise OSError("simulated disk error")
        return replace(src, dst, *a, **kw)
    monkeypatch.setattr(packer.os, "replace", fail_one)
    with pytest.raises(SystemExit, match="previous state was put back"):
        packer.restore(str(d), snap["latest"])
    assert {p.name: p.read_bytes() for p in d.glob("*.json")} == original


@pytest.mark.parametrize("extra", ["../escape.json", "sub\\escape.json", "project.json:stream.json", "project.json"])
def test_restore_refuses_unsafe_or_duplicate_state_names(tmp_path, extra):
    d = project(tmp_path)
    packer.backup(str(d))
    path = d / "backups" / "unsafe.zip"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("backup.json", json.dumps({"files": ["project.json", extra]}))
        z.writestr("project.json", '{"title":"WRONG"}')
    with pytest.raises(SystemExit, match="invalid state-file list"):
        packer.restore(str(d), path.name)
    assert json.loads((d / "project.json").read_text())["title"] == "Film"


def test_package_in_project_never_contains_previous_destination_or_partial(tmp_path):
    d = project(tmp_path)
    dest = d / "film.pulse"
    (d / "take.mp4").write_bytes(os.urandom(2048))
    packer.pack(str(d), str(dest))
    first_size = dest.stat().st_size
    (d / "film.pulse.part").write_bytes(b"interrupted package")
    for _ in range(3):
        packer.pack(str(d), str(dest))
        with zipfile.ZipFile(dest) as z:
            assert "project/film.pulse" not in z.namelist()
            assert "project/film.pulse.part" not in z.namelist()
            assert z.testzip() is None
        assert abs(dest.stat().st_size - first_size) < 100


def test_other_thread_waits_and_can_time_out_but_same_thread_can_nest(tmp_path):
    d = project(tmp_path)
    result = []
    def attempt():
        try:
            with projectlock.locked(str(d), wait=0.05):
                result.append("entered")
        except SystemExit:
            result.append("timeout")
    with projectlock.locked(str(d)):
        with projectlock.locked(str(d)):
            thread = threading.Thread(target=attempt)
            thread.start()
            thread.join(timeout=2)
            assert not thread.is_alive()
            assert result == ["timeout"]
    with projectlock.locked(str(d), wait=0.2):
        pass


def test_thread_waiter_enters_only_after_owner_releases(tmp_path):
    d = project(tmp_path)
    started, entered = threading.Event(), threading.Event()
    def attempt():
        started.set()
        with projectlock.locked(str(d), wait=2):
            entered.set()
    with projectlock.locked(str(d)):
        thread = threading.Thread(target=attempt)
        thread.start()
        assert started.wait(1)
        assert not entered.wait(0.05)
    thread.join(timeout=2)
    assert entered.is_set() and not thread.is_alive()
