"""A project packed on one computer and opened on another keeps its versions, pinned pictures and views."""
import json
import os
import shutil
import zipfile

from PIL import Image

from pulseframe_analysis import library, packer, revisions
from tests.test_shot_pins import picture, write

SHOT = {"id": "S01-01", "performers": ["Ada"]}
OTHER = {"id": "S01-02", "performers": ["Ada"]}
RED, BLUE, GREEN = (255, 0, 0), (0, 0, 255), (0, 128, 0)


def colour(path):
    return Image.open(path).convert("RGB").getpixel((0, 0))


def sent(d, shot, job_refs=None):
    project = json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))
    return [colour(r["path"]) for r in library.reference_files(d, project, shot, 1, job_refs)]


def build(tmp_path, **project):
    d = str(tmp_path / "here" / "Night Ride")
    os.makedirs(d)
    write(d, "directed.json", {"scenes": [{"number": 1, "shots": [SHOT, OTHER]}]})
    write(d, "jobs.json", {"jobs": []})
    files = [picture(d, "assets/refs/ada.png", "red"), picture(d, "assets/refs/ada_side.png", "green")]
    write(d, "project.json", {"title": "Night Ride", **project, "library": {"items": [{"id": "c1", "kind": "character", "name": "Ada", "files": files,
          "views": {"side": files[1]}}], "assign": {"project": [], "scenes": {}, "shots": {}}}})
    first = revisions.current(library.load(d)[1]["items"][0])["id"]
    queued = library.record_refs(d, library.load(d)[1], SHOT, 1)
    write(d, "shots.json", {SHOT["id"]: {"approved": "j1", "pins": {"c1": first}}})
    picture(d, "assets/refs/ada.png", "blue")                       # the main picture changes after the shot was approved
    library.load(d)
    return d, first, queued


def moved(tmp_path, d):
    packed = packer.pack(d, str(tmp_path / "film"))
    shutil.rmtree(os.path.dirname(d))                              # nothing may lean on the original folder
    root = tmp_path / "other computer"
    root.mkdir()
    return packer.unpack(packed["path"], str(root))["dir"], packed


def test_pins_versions_views_and_queued_pictures_survive_the_move(tmp_path):
    d, first, queued = build(tmp_path)
    before = json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))["library"]["items"][0]
    there, _ = moved(tmp_path, d)
    item = library.load(there)[1]["items"][0]
    assert [r["id"] for r in item["revisions"]] == [r["id"] for r in before["revisions"]] and item["current"] == before["current"] != first
    assert sent(there, SHOT) == [RED, GREEN] and sent(there, OTHER) == [BLUE, GREEN]
    assert sent(there, OTHER, queued) == [RED, GREEN]
    assert all(os.path.isfile(os.path.join(there, f)) for f in item["views"].values())
    for rev in item["revisions"]:
        assert revisions.files_of(there, item, rev["id"])


def test_computer_folders_are_not_carried_along(tmp_path):
    d, _, _ = build(tmp_path, source_song=r"C:\Users\someone\Music\ride.wav", producer_package="/home/someone/pack.zip")
    there, packed = moved(tmp_path, d)
    project = json.load(open(os.path.join(there, "project.json"), encoding="utf-8"))
    assert project["source_song"] == "ride.wav" and project["producer_package"] == "pack.zip"
    with zipfile.ZipFile(packed["path"]) as z:
        assert not any(b"someone" in z.read(n) for n in z.namelist())


def test_packing_leaves_the_original_project_as_it_was(tmp_path):
    d, _, _ = build(tmp_path, source_song=r"C:\Users\someone\ride.wav")
    before = open(os.path.join(d, "project.json"), "rb").read()
    packer.pack(d, str(tmp_path / "film"))
    assert open(os.path.join(d, "project.json"), "rb").read() == before


def test_what_will_not_travel_is_listed(tmp_path):
    d, _, _ = build(tmp_path)
    assert packer.pack(d, str(tmp_path / "clean"))["outside"] == []
    outside = picture(str(tmp_path), "elsewhere/ben.png", "red")
    project = json.load(open(os.path.join(d, "project.json"), encoding="utf-8"))
    project["library"]["items"].append({"id": "c2", "kind": "character", "name": "Ben", "files": [str(tmp_path / outside), "../up.png"]})
    write(d, "project.json", project)
    write(d, "overlays.json", {"overlays": [{"font": "system:Fancy.ttf"}, {"font": "project:Mine.ttf"}]})
    assert packer.pack(d, str(tmp_path / "film"))["outside"] == [
        {"what": "picture of Ben", "name": "ben.png"}, {"what": "picture of Ben", "name": "up.png"}, {"what": "installed font", "name": "Fancy.ttf"}]
