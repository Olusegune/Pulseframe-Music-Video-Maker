"""A save that locks the project twice must recognise its own lock, however the system spells the path."""
import os

import pytest

from pulseframe_analysis import projectlock


def test_a_lock_already_held_is_recognised_under_another_spelling(tmp_path, monkeypatch):
    real, calls = os.path.realpath, []

    def spelled(path, **kw):
        calls.append(path)
        return ("\\\\?\\" if len(calls) % 2 else "") + real(path, **kw)
    monkeypatch.setattr(os.path, "realpath", spelled)
    with projectlock.locked(str(tmp_path)), projectlock.locked(str(tmp_path), wait=0.2):
        pass
    assert len(calls) >= 2 and not projectlock._held


@pytest.mark.parametrize("a, b", [("\\\\?\\C:\\films\\one", "C:\\films\\one"), ("\\\\?\\UNC\\pc\\films", "\\\\pc\\films")])
def test_both_spellings_are_one_project(monkeypatch, a, b):
    monkeypatch.setattr(os.path, "realpath", lambda p, **kw: p)
    assert projectlock._key(a) == projectlock._key(b)
