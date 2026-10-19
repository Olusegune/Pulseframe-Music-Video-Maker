"""Opening a .pulse file must not be able to fill the drive: the size it will expand to is compared with the free space before anything is written."""
import json
import os
import shutil
from collections import namedtuple

import pytest

from pulseframe_analysis import packer

pytestmark = [pytest.mark.unit, pytest.mark.security]
Usage = namedtuple("Usage", "total used free")


def _pulse(tmp_path):
    d = tmp_path / "Song"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"title": "Song"}))
    (d / "a.bin").write_bytes(b"\x01" * 4000)
    return packer.pack(str(d), str(tmp_path / "out"))["path"]


def test_a_project_bigger_than_the_free_space_is_refused_before_anything_is_written(tmp_path, monkeypatch):
    pulse = _pulse(tmp_path)
    root = tmp_path / "projects"
    root.mkdir()
    monkeypatch.setattr(shutil, "disk_usage", lambda p: Usage(10**9, 10**9 - 1000, 1000))     # 1 KB free
    with pytest.raises(SystemExit, match="enough free space"):
        packer.unpack(pulse, str(root))
    assert os.listdir(root) == []


def test_a_project_that_fits_opens_as_before(tmp_path, monkeypatch):
    pulse = _pulse(tmp_path)
    root = tmp_path / "projects"
    root.mkdir()
    monkeypatch.setattr(shutil, "disk_usage", lambda p: Usage(10**12, 0, 10**12))
    out = packer.unpack(pulse, str(root))
    assert os.path.isfile(os.path.join(out["dir"], "a.bin"))


def test_an_unreadable_disk_report_does_not_stop_the_project_from_opening(tmp_path, monkeypatch):
    pulse = _pulse(tmp_path)
    root = tmp_path / "projects"
    root.mkdir()
    def boom(p): raise OSError("no such drive")
    monkeypatch.setattr(shutil, "disk_usage", boom)
    assert packer.unpack(pulse, str(root))["title"] == "Song"
