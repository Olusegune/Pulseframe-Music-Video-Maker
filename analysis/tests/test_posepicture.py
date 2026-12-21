"""Pose pictures: one picture of a body position for one shot, checked by content, re-saved from its pixels, sent with that shot only, never charged."""
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import library as L, posepicture as P

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _project(tmp_path):
    plan = {"scenes": [{"number": 1, "heading": "S", "shots": [{"id": "S01-01", "description": "a", "performers": []}, {"id": "S01-02", "description": "b", "performers": []}]}]}
    (tmp_path / "directed.json").write_text(json.dumps(plan), encoding="utf-8")
    (tmp_path / "project.json").write_text(json.dumps({"name": "t", "look": {"style": "auto"}}), encoding="utf-8")
    return str(tmp_path)


def _pic(tmp_path, name="guard.png", size=(40, 60), exif=False):
    p = tmp_path / name
    im = Image.new("RGB", size, (200, 30, 30))
    if exif:
        e = Image.Exif(); e[270] = "SECRET-PLACE"; im.save(p, exif=e)
    else:
        im.save(p)
    return str(p)


def test_attaching_gives_that_one_shot_a_pose_reference(tmp_path):
    d = _project(tmp_path)
    r = P.attach(d, "S01-02", _pic(tmp_path))
    assert r["attached"] and r["file"].startswith("assets/refs/pose-") and os.path.exists(os.path.join(d, r["file"]))
    lib = L.load(d)[1]
    item = next(i for i in lib["items"] if i["id"] == "pose-S01-02")
    assert item["roles"][item["files"][0]] == "pose"
    assert "pose-S01-02" not in lib["assign"]["project"]
    assert "pose-S01-02" in lib["assign"]["shots"]["S01-02"]["add"]
    assert "S01-01" not in lib["assign"]["shots"]


def test_it_is_sent_with_its_shot_only_and_says_pose_only(tmp_path):
    d = _project(tmp_path)
    P.attach(d, "S01-02", _pic(tmp_path))
    project = json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))
    mine = L.reference_files(d, project, {"id": "S01-02", "performers": []}, 1)
    other = L.reference_files(d, project, {"id": "S01-01", "performers": []}, 1)
    assert any(r["role"] == "pose" and "use only the pose, not the face, clothes or drawing style" in r["label"] for r in mine)
    assert not any(r["role"] == "pose" for r in other)


def test_the_saved_copy_carries_pixels_and_nothing_else(tmp_path):
    d = _project(tmp_path)
    r = P.attach(d, "S01-02", _pic(tmp_path, exif=True))
    raw = open(os.path.join(d, r["file"]), "rb").read()
    assert b"SECRET-PLACE" not in raw and Image.open(os.path.join(d, r["file"])).size == (40, 60)


def test_attaching_again_replaces_the_picture_and_removing_takes_it_away(tmp_path):
    d = _project(tmp_path)
    P.attach(d, "S01-02", _pic(tmp_path))
    P.attach(d, "S01-02", _pic(tmp_path, "lunge.png", (50, 50)))
    assert [i["id"] for i in L.load(d)[1]["items"]].count("pose-S01-02") == 1
    assert P.status(d, "S01-02")["attached"] is True
    P.remove(d, "S01-02")
    assert P.status(d, "S01-02")["attached"] is False and not any(i["id"] == "pose-S01-02" for i in L.load(d)[1]["items"])


@pytest.mark.parametrize("shot", ["S09-09", "../x", "", None, 5])
def test_only_a_shot_of_the_project_can_be_chosen(tmp_path, shot):
    d = _project(tmp_path)
    with pytest.raises(SystemExit):
        P.attach(d, shot, _pic(tmp_path))
    assert not os.path.exists(os.path.join(d, "assets"))


def test_files_that_are_not_pictures_are_refused(tmp_path):
    d = _project(tmp_path)
    fake = tmp_path / "x.png"; fake.write_bytes(b"MZ not a picture")
    txt = tmp_path / "notes.txt"; txt.write_text("hi")
    for f in (str(fake), str(txt), str(tmp_path / "missing.png"), "", None):
        with pytest.raises(SystemExit):
            P.attach(d, "S01-02", f)
    assert not any(i["id"].startswith("pose-") for i in L.load(d)[1]["items"])


def test_the_rust_door_allows_the_pose_actions():
    import re
    lib = open(os.path.join(ROOT, "src-tauri", "src", "lib.rs"), encoding="utf-8").read()
    m = re.search(r'async fn library.*?const ACTIONS: \[&str; (\d+)\] = \[(.*?)\];', lib, re.S)
    actions = re.findall(r'"(\w+)"', m.group(2))
    assert int(m.group(1)) == len(actions) and {"pose_attach", "pose_remove", "pose_status"} <= set(actions)
