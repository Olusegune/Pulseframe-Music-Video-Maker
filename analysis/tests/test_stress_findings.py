"""Found by the stress pass: saves made at the same moment were lost, and large projects re-read the direction file for every shot."""
import json
import subprocess
import sys
from pathlib import Path

import pytest

from pulseframe_analysis import library, performance_director as pd
from tests.test_producer_import import _project


def test_assets_saved_at_the_same_moment_are_all_kept(tmp_path):
    d = _project(tmp_path)
    ps = [subprocess.Popen([sys.executable, "-m", "pulseframe_analysis.library", "upsert", d, "--data", json.dumps({"id": f"x{i}", "kind": "prop", "name": f"P{i}"})],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) for i in range(12)]
    assert [p.wait(timeout=120) for p in ps] == [0] * 12
    assert {f"x{i}" for i in range(12)} <= {i["id"] for i in library.load(d)[0]["library"]["items"]}


def test_direction_is_cleaned_once_until_it_changes_and_callers_get_copies(tmp_path, monkeypatch):
    d = _project(tmp_path)
    pd.beats_set(d, [{"id": "a", "t": 1, "action": "turns"}])
    calls = []
    real = pd._load
    monkeypatch.setattr(pd, "_load", lambda x: calls.append(x) or real(x))
    first = pd.load(d)
    first["beats"][0]["action"] = "changed by a caller"
    assert pd.load(d)["beats"][0]["action"] == "turns" and len(calls) <= 1
    pd.beats_add(d, {"id": "b", "t": 2, "action": "waits"})
    assert [b["id"] for b in pd.load(d)["beats"]] == ["a", "b"]


def test_a_damaged_file_is_kept_aside_and_a_damaged_project_is_not_replaced(tmp_path):
    d = _project(tmp_path)
    folder = Path(d)
    (folder / "performance_director.json").write_bytes(b'{"beats": [half')
    pd.beats_add(d, {"id": "a", "t": 1, "action": "turns"})
    assert [p.read_bytes() for p in folder.glob("performance_director.json.damaged-*")] == [b'{"beats": [half']
    pd.beats_add(d, {"id": "b", "t": 2, "action": "waits"})
    assert len(list(folder.glob("*.damaged-*"))) == 1          # a healthy file is not copied
    (folder / "project.json").write_bytes(b'{"title": "half')
    with pytest.raises(SystemExit, match="damaged"):
        library.upsert(d, {"id": "n", "kind": "prop", "name": "N"})
    assert (folder / "project.json").read_bytes() == b'{"title": "half'
