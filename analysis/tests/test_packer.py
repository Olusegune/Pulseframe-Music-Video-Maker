import json
import os
import zipfile

import pytest

from pulseframe_analysis import packer


def _proj(tmp_path):
    d = tmp_path / "Song"
    (d / "generations").mkdir(parents=True)
    (d / "cache").mkdir()
    (d / "project.json").write_text(json.dumps({"title": "My Song"}))
    (d / "generations" / "a.mp4").write_bytes(b"\x00" * 5000)
    (d / "cache" / "big.bin").write_bytes(b"x" * 100)
    (d / "jobs.json.lock").write_text("")
    return str(d)


def test_pack_and_unpack_round_trip_without_caches(tmp_path):
    d = _proj(tmp_path)
    r = packer.pack(d, str(tmp_path / "out"))
    assert r["path"].endswith("out.pulse") and r["files"] == 2
    root = tmp_path / "projects"
    root.mkdir()
    u = packer.unpack(r["path"], str(root))
    assert os.path.basename(u["dir"]) == "My Song"
    assert open(os.path.join(u["dir"], "generations", "a.mp4"), "rb").read() == b"\x00" * 5000
    assert not os.path.exists(os.path.join(u["dir"], "cache"))
    second = packer.unpack(r["path"], str(root))
    assert os.path.basename(second["dir"]) == "My Song (2)" and second["title"] == "My Song (2)"   # never overwrites
    assert json.load(open(os.path.join(second["dir"], "project.json")))["title"] == "My Song (2)"


def test_rejects_unsafe_and_foreign_files(tmp_path):
    bad = tmp_path / "bad.pulse"
    with zipfile.ZipFile(bad, "w") as z:
        z.writestr("pulse.json", json.dumps({"format": 1, "title": "X"}))
        z.writestr("project/project.json", "{}")
        z.writestr("project/../../evil.txt", "x")
    with pytest.raises(SystemExit, match="unsafe"):
        packer.unpack(str(bad), str(tmp_path))
    (tmp_path / "notzip.pulse").write_text("hello")
    with pytest.raises(SystemExit):
        packer.unpack(str(tmp_path / "notzip.pulse"), str(tmp_path))
    newer = tmp_path / "new.pulse"
    with zipfile.ZipFile(newer, "w") as z:
        z.writestr("pulse.json", json.dumps({"format": 99}))
    with pytest.raises(SystemExit, match="newer"):
        packer.unpack(str(newer), str(tmp_path))
