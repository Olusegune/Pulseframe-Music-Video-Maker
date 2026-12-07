"""Merging two entries for one thing keeps pictures and uses, can be undone, and never moves what an approved shot is made from."""
import json

import pytest

from pulseframe_analysis import library


def _project(d, performers=()):
    (d / "assets").mkdir()
    for n in ("a.png", "b.png"):
        (d / "assets" / n).write_bytes(n.encode())
    items = [{"id": "a", "kind": "prop", "name": "Lamp", "files": ["assets/a.png"]}, {"id": "b", "kind": "prop", "name": "Lamp 2", "files": ["assets/b.png"]}]
    (d / "project.json").write_text(json.dumps({"library": {"items": items, "assign": {"project": [], "scenes": {"1": {"add": ["b"], "remove": []}}, "shots": {}}}}), encoding="utf-8")


def test_pictures_and_uses_move_over_and_undo_brings_the_other_back(tmp_path):
    _project(tmp_path)
    lib = library.merge(str(tmp_path), "a", "b")
    assert [i["id"] for i in lib["items"]] == ["a"]
    assert lib["items"][0]["files"] == ["assets/a.png", "assets/b.png"]
    assert lib["assign"]["scenes"]["1"]["add"] == ["a"]
    assert [i["id"] for i in library.restore(str(tmp_path), "b")["items"]] == ["a", "b"]


def test_a_pinned_duplicate_is_not_merged_away(tmp_path, monkeypatch):
    _project(tmp_path)
    monkeypatch.setattr(library, "shot_state", lambda d: {"S1": {"pins": {"b": "r_01"}}})
    with pytest.raises(SystemExit, match="Approved shots"):
        library.merge(str(tmp_path), "a", "b")


def test_a_thing_cannot_be_merged_into_itself(tmp_path):
    _project(tmp_path)
    with pytest.raises(SystemExit):
        library.merge(str(tmp_path), "a", "a")


def test_taking_the_duplicate_out_of_a_shot_does_not_take_the_kept_one_out(tmp_path):
    _project(tmp_path)
    f = tmp_path / "project.json"
    p = json.loads(f.read_text(encoding="utf-8"))
    p["library"]["assign"] = {"project": ["a"], "scenes": {}, "shots": {"S1": {"add": [], "remove": ["b"]}}}
    f.write_text(json.dumps(p), encoding="utf-8")
    assert library.merge(str(tmp_path), "a", "b")["assign"]["shots"]["S1"]["remove"] == []
