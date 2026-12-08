"""Stabilization: a damaged project file is never written over, never pushes good backups out, and can still be restored."""
import json
import os

import pytest

from pulseframe_analysis import library, packer
from tests.test_render import project  # noqa: F401  (fixture)

pytestmark = [pytest.mark.integration, pytest.mark.regression]


def _damage(d, name):
    with open(os.path.join(d, name), "wb") as f:
        f.write(b'{"S01-01": {"approved": "abc"')


def _bytes(d, name):
    with open(os.path.join(d, name), "rb") as f:
        return f.read()


@pytest.mark.parametrize("name", ["shots.json", "keyframes.json", "project.json", "jobs.json"])
def test_a_change_is_refused_while_a_project_file_is_damaged(project, name):
    _damage(project, name)
    before = _bytes(project, name)
    with pytest.raises(SystemExit, match=name.replace(".", r"\.")):
        library.lock(project, "S01-01", True)
    assert _bytes(project, name) == before


def test_damaged_state_is_not_backed_up_over_the_good_copies_and_restore_still_works(project):
    library.lock(project, "S01-01", True)
    good = packer.backup(project)["latest"]
    _damage(project, "shots.json")
    with pytest.raises(SystemExit, match="shots"):
        packer.backup(project)
    assert [b["name"] for b in packer.backups(project)] == [good]
    packer.restore(project, good)
    with open(os.path.join(project, "shots.json"), encoding="utf-8") as f:
        assert json.load(f)["S01-01"]["locked"]
