"""Every set of pictures a library item has had is kept (docs/ASSET_REVISIONS_PLAN.md), including in projects made before this."""
import json
import os

from PIL import Image

from pulseframe_analysis import library, refgen, revisions


def picture(d, rel, colour):
    os.makedirs(os.path.dirname(os.path.join(d, rel)), exist_ok=True)
    Image.new("RGB", (64, 64), colour).save(os.path.join(d, rel))
    return rel


def project(d, data):
    with open(os.path.join(d, "project.json"), "w", encoding="utf-8") as f:
        json.dump(data, f)


def ada(d):
    return next(i for i in library.load(d)[1]["items"] if i["name"] == "Ada")


def old_project(tmp_path):
    """As 1.62.0 left it: a library with files and no revisions, plus fields this version does not know."""
    d = str(tmp_path)
    rel = picture(d, "assets/refs/ada.png", "red")
    project(d, {"title": "Old", "mystery": 7, "library": {"items": [{"id": "c1", "kind": "character", "name": "Ada", "files": [rel], "later": True}],
                                                         "assign": {"project": [], "scenes": {}, "shots": {}}}})
    return d, rel


def stored(d, rev):
    with open(os.path.join(d, rev["files"][0]["path"]), "rb") as f:
        return f.read()


def test_an_old_project_gets_one_revision_and_keeps_everything(tmp_path):
    d, rel = old_project(tmp_path)
    it = ada(d)
    assert it["files"] == [rel] and it["current"] == "r_01" and it["later"] is True
    assert it["revisions"][0]["state"] == "approved" and stored(d, it["revisions"][0]) == open(os.path.join(d, rel), "rb").read()
    with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
        assert json.load(f)["mystery"] == 7
    before = os.stat(os.path.join(d, "project.json")).st_mtime_ns
    assert ada(d)["revisions"] == it["revisions"] and os.stat(os.path.join(d, "project.json")).st_mtime_ns == before     # nothing new, nothing written


def test_a_new_picture_is_a_new_revision_and_the_old_one_survives_even_if_overwritten(tmp_path):
    d, rel = old_project(tmp_path)
    first = stored(d, ada(d)["revisions"][0])
    picture(d, rel, "blue")                                  # an older app writes over the same file
    os.utime(os.path.join(d, rel), ns=(1, 1))
    it = ada(d)
    assert it["current"] == "r_02" and [r["state"] for r in it["revisions"]] == ["archived", "approved"]
    assert stored(d, it["revisions"][0]) == first != stored(d, it["revisions"][1])


def test_going_back_to_an_earlier_picture_is_that_revision_again(tmp_path):
    d, rel = old_project(tmp_path)
    ada(d)
    other = picture(d, "assets/refs/ada_2.png", "blue")
    library.replace(d, "c1", other)
    library.replace(d, "c1", rel)
    it = ada(d)
    assert it["current"] == "r_01" and len(it["revisions"]) == 2


def test_your_own_picture_records_how_it_came(tmp_path):
    d, _ = old_project(tmp_path)
    ada(d)
    refgen.own(d, "c1", picture(d, "assets/refs/mine.png", "green"))
    it = ada(d)
    assert revisions.current(it)["source"] == {"how": "chosen"}


def test_a_missing_picture_makes_no_revision(tmp_path):
    d, rel = old_project(tmp_path)
    ada(d)
    os.remove(os.path.join(d, rel))
    it = ada(d)
    assert it["current"] == "r_01" and len(it["revisions"]) == 1


def test_removing_and_restoring_keeps_the_history(tmp_path):
    d, _ = old_project(tmp_path)
    ada(d)
    library.delete(d, "c1")
    library.restore(d, "c1")
    assert ada(d)["current"] == "r_01"


def test_a_picture_outside_the_project_is_never_copied_in_and_bad_records_are_not_trusted(tmp_path):
    d = str(tmp_path / "project")
    os.makedirs(d)
    outside = picture(str(tmp_path), "secret.png", "red")
    project(d, {"library": {"items": [{"id": "c1", "kind": "character", "name": "Ada", "files": ["../" + outside], "current": "../x",
                                       "revisions": [{"id": "../x", "files": [{"sha256": "../../y"}]}]}],
                            "assign": {"project": [], "scenes": {}, "shots": {}}}})
    it = ada(d)
    assert revisions.current(it) is None and not os.path.exists(os.path.join(d, "assets", "revisions"))
