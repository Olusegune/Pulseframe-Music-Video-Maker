"""A copied, packaged or restored project must not start paying by itself, and going back to a backup must not make the budget forget money already committed."""
import json
import os
import shutil

import pytest

from pulseframe_analysis import autonomy, ledger, packer
from tests.test_autonomy import Q, _on, _person_first_batch, _setup, price
from tests.test_timeline import proj  # noqa: F401

pytestmark = pytest.mark.integration


def test_a_copied_project_folder_does_not_run_by_itself(proj, tmp_path_factory):
    _on(proj)
    copy = str(tmp_path_factory.mktemp("copied") / "project")
    shutil.copytree(proj, copy)
    q = Q(copy)
    out = autonomy.step(copy, q, price(2.0), now=1001.0)
    assert out["did"] == "nothing" and q.calls == 0, out
    assert "copied or moved" in out["why"]
    assert autonomy.step(proj, Q(proj), price(2.0), now=1001.0)["did"] == "queued"      # the original still works


def test_a_packaged_project_opens_with_it_off(proj, tmp_path_factory):
    _on(proj)
    out = tmp_path_factory.mktemp("pack")
    package = str(out / "p.pulse")
    packer.pack(proj, package)
    opened = packer.unpack(package, str(out / "opened"))["dir"]
    assert autonomy.load(opened)["enabled"] is False


def test_restoring_a_backup_does_not_switch_it_back_on(proj):
    _on(proj)
    name = packer.backup(proj, "while it was on")["latest"]
    autonomy.halt(proj, now=1002.0)
    packer.restore(proj, name)
    assert autonomy.load(proj)["enabled"] is False


def test_restoring_a_backup_keeps_the_money_already_committed(proj):
    _setup(proj)
    name = packer.backup(proj, "before anything was spent")["latest"]
    before = ledger.status(proj)["room_usd"]
    _person_first_batch(proj)
    after = ledger.status(proj)["room_usd"]
    assert after < before
    packer.restore(proj, name)
    assert ledger.status(proj)["room_usd"] == pytest.approx(after), "the restored ledger forgot money that is committed"
