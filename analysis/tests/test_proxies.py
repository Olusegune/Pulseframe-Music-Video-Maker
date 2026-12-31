"""Preview copies of big clips: only big clips get one, it is small, clearing touches nothing else, and the export never reads it."""
import os
import subprocess

import pytest

from pulseframe_analysis import export as E
from pulseframe_analysis import proxies as P

pytestmark = pytest.mark.integration


def clip(path, size):
    subprocess.run([E.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"testsrc2=s={size}:r=24:d=1", "-pix_fmt", "yuv420p", str(path)], check=True)


def test_a_big_clip_gets_a_small_copy_and_a_small_one_does_not(tmp_path, monkeypatch):
    clip(tmp_path / "big.mp4", "1280x960")
    clip(tmp_path / "small.mp4", "640x360")
    monkeypatch.setattr(P, "takes", lambda d: [{"shot": "A", "take": "1", "output": "big.mp4"}, {"shot": "B", "take": "2", "output": "small.mp4"}])
    d = str(tmp_path)
    assert P.status(d)["big"] == 1 and not os.path.exists(P.folder(d))
    out = P.build(d)
    assert out["made"] == 1 and P.build(d)["made"] == 0
    assert P.lines_of(os.path.join(d, out["rows"][0]["proxy"])) == 540
    P.clear(d)
    assert (tmp_path / "big.mp4").exists() and P.status(d)["ready"] == 0


def test_the_export_never_reads_a_copy():
    assert "proxies" not in open(E.__file__, encoding="utf-8").read()
