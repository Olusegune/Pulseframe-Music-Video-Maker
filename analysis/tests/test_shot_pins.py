"""An approved shot keeps the pictures it was made with, and a queued job sends the ones it recorded."""
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import library, revisions, shothistory

SHOT = {"id": "S01-01", "performers": ["Ada"]}


def picture(d, rel, colour):
    os.makedirs(os.path.dirname(os.path.join(d, rel)), exist_ok=True)
    Image.new("RGB", (64, 64), colour).save(os.path.join(d, rel))
    return rel


def write(d, name, data):
    with open(os.path.join(d, name), "w", encoding="utf-8") as f:
        json.dump(data, f)


@pytest.fixture
def d(tmp_path):
    d = str(tmp_path)
    write(d, "directed.json", {"scenes": [{"number": 1, "shots": [SHOT, {"id": "S01-02", "performers": ["Ada"]}]}]})
    write(d, "project.json", {"library": {"items": [{"id": "c1", "kind": "character", "name": "Ada", "files": [picture(d, "assets/refs/ada.png", "red")]}],
                                          "assign": {"project": [], "scenes": {}, "shots": {}}}})
    write(d, "jobs.json", {"jobs": []})
    return d


def sent(d, shot=SHOT, job_refs=None):
    project = json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))
    return [Image.open(r["path"]).convert("RGB").getpixel((0, 0)) for r in library.reference_files(d, project, shot, 1, job_refs)]


def queue(d, shot=SHOT):
    return library.record_refs(d, library.load(d)[1], shot, 1)


def finish(d, refs, jid="j1"):
    write(d, "jobs.json", {"jobs": [{"id": jid, "shot_id": "S01-01", "state": "ready", "kind": "video", "plan": "directed", "refs_used": refs}]})


def swap(d):
    library.replace(d, "c1", picture(d, "assets/refs/ada_2.png", "blue"))


RED, BLUE = (255, 0, 0), (0, 0, 255)


def test_an_approved_shot_keeps_its_picture_and_an_unapproved_one_follows(d):
    finish(d, queue(d))
    library.approve(d, "S01-01", "j1")
    swap(d)
    assert sent(d) == [RED]
    assert sent(d, {"id": "S01-02", "performers": ["Ada"]}) == [BLUE]


def test_a_queued_job_sends_what_it_recorded_even_if_the_file_is_written_over(d):
    refs = queue(d)
    picture(d, "assets/refs/ada.png", "blue")
    os.utime(os.path.join(d, "assets/refs/ada.png"), ns=(1, 1))
    assert sent(d, job_refs=refs) == [RED]


def test_undo_takes_the_pin_back(d):
    finish(d, queue(d))
    library.approve(d, "S01-01", "j1")
    shothistory.undo(d)
    swap(d)
    assert sent(d) == [BLUE]


def test_a_removed_reference_still_serves_the_shots_pinned_to_it(d):
    finish(d, queue(d))
    library.approve(d, "S01-01", "j1")
    library.delete(d, "c1")
    assert sent(d) == [RED]
    assert sent(d, {"id": "S01-02", "performers": ["Ada"]}) == []


def test_a_damaged_stored_picture_is_reported_and_not_replaced(d):
    finish(d, queue(d))
    library.approve(d, "S01-01", "j1")
    swap(d)
    os.remove(os.path.join(d, "assets", "refs", "ada.png"))
    stored = library.load(d)[1]["items"][0]["revisions"][0]["files"][0]["path"]
    with open(os.path.join(d, stored), "wb") as f:
        f.write(b"changed")
    with pytest.raises(revisions.MissingPicture):
        sent(d)


def test_shots_approved_before_this_are_pinned_to_todays_pictures_and_say_so(d):
    write(d, "shots.json", {"S01-01": {"approved": "old"}})
    library.load(d)
    st = library.shot_state(d)
    assert st["S01-01"]["pins"] == {"c1": "r_01"} and st["S01-01"]["pins_assumed"] == ["c1"] and "S01-02" not in st
    swap(d)
    assert sent(d) == [RED]


# ---- the shots still on an earlier picture are listed, and move only when asked


def approved(d):
    finish(d, queue(d))
    library.approve(d, "S01-01", "j1")
    swap(d)


def test_affected_shots_are_listed_with_both_pictures_and_nothing_moves_by_looking(d):
    approved(d)
    a = library.affected(d, "c1")
    assert [s["id"] for s in a["shots"]] == ["S01-01"] and a["shots"][0]["approved"] and a["shots"][0]["picture"] != a["current"]
    assert sent(d) == [RED]


def test_adopting_moves_only_that_pin_keeps_the_approval_and_can_be_undone(d):
    approved(d)
    assert library.adopt(d, "c1", ["S01-01", "S01-02"]) == {"changed": ["S01-01"]}
    assert sent(d) == [BLUE] and library.shot_state(d)["S01-01"]["approved"] == "j1"
    assert library.pin_report(d, library.load(d)[1])["behind"] == {}
    shothistory.undo(d)
    assert sent(d) == [RED]


def test_a_locked_shot_is_left_alone(d):
    approved(d)
    library.lock(d, "S01-01")
    assert library.adopt(d, "c1", ["S01-01"]) == {"changed": []} == library.follow_latest(d, ["S01-01"])
    assert sent(d) == [RED]


def test_following_the_latest_removes_the_pins(d):
    approved(d)
    library.follow_latest(d, ["S01-01"])
    assert sent(d) == [BLUE] and library.pin_report(d, library.load(d)[1])["pinned"] == {}


# ---- what a picture is for


def labels(d, job_refs=None):
    project = json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))
    return [r["label"] for r in library.reference_files(d, project, SHOT, 1, job_refs)]


def test_a_role_changes_the_wording_and_the_order_and_a_queued_job_keeps_its_own(d):
    other = picture(d, "assets/refs/ada_pose.png", "blue")
    library.replace(d, "c1", other, None)
    before = queue(d)
    library.set_role(d, "c1", "assets/refs/ada.png", "pose")
    assert sent(d) == [BLUE, RED] and labels(d)[1].startswith("pose reference: use only the pose, not the face")
    assert not any(x.startswith("pose reference") for x in labels(d, before))
    assert [r["role"] for r in queue(d)] == ["pose", ""]


def test_a_role_must_be_one_from_the_list_on_a_picture_of_that_reference(d):
    for file, role in (("assets/refs/ada.png", "anything"), ("../elsewhere.png", "pose")):
        with pytest.raises(SystemExit):
            library.set_role(d, "c1", file, role)
