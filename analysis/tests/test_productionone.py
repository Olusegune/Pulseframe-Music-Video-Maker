"""A ProducerOne package brings in approved, current pictures only, matched by project and asset id, and nothing else."""
import hashlib
import io
import json
import os
import tempfile
import zipfile

import pytest
from PIL import Image

from pulseframe_analysis import library, producer_import as PI, productionone as P1, revisions
from tests.test_producer_import import _project

HERE = os.path.dirname(__file__)
REAL = os.path.join(HERE, "fixtures", "production-one-package-v2.zip")          # written by ProducerOne's own exporter
PROJECT = "0f8b2c1e-1111-4222-8333-944445555666"


def png(colour):
    b = io.BytesIO()
    Image.new("RGB", (32, 32), colour).save(b, "PNG")
    return b.getvalue()


def entry(asset_id, data, name="Ada", kind="character", **more):
    return {"id": asset_id, "assetId": asset_id, "name": name, "type": kind, "relativePath": f"Approved References/{asset_id}.png",
            "sha256": hashlib.sha256(data).hexdigest(), "size": len(data), "approved": True, "stale": False, "required": True, **more}


def package(tmp_path, entries, files, name="pkg.zip", assets=(), **top):
    manifest = {"format": "production-one-package", "schemaVersion": 2, "mode": "verified", "projectId": PROJECT, "project": "Night Ride",
                "entries": entries, "analysis": {"assets": list(assets), "scenes": []}, "somethingNew": {"kept": True}, **top}
    path = str(tmp_path / name)
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("Manifests/asset_manifest.json", json.dumps(manifest))
        for rel, data in files.items():
            z.writestr(rel, data)
    return path


def one(tmp_path, colour="red", name="pkg.zip", **more):
    data = png(colour)
    return package(tmp_path, [entry("CHAR-001", data, **more)], {"Approved References/CHAR-001.png": data}, name,
                   assets=[{"id": "CHAR-001", "name": "Ada", "description": "Red bob haircut", "never": "pale skin"}])


def items(d):
    return library.load(d)[1]["items"]


def colour(d, rel):
    return Image.open(os.path.join(d, rel)).convert("RGB").getpixel((0, 0))


def test_approved_pictures_arrive_with_their_details(tmp_path):
    d = _project(tmp_path)
    report = PI.apply(d, one(tmp_path))
    [item] = items(d)
    assert report["added"] == ["Ada"] and report["skipped"] == []
    assert item["kind"] == "character" and item["name"] == "Ada" and "Red bob haircut" in item["notes"] and item["locked_rules"] == ["never pale skin"]
    assert colour(d, item["files"][0]) == (255, 0, 0) and revisions.current(item)
    assert item["producerone"] == {"project_id": PROJECT, "asset_id": "CHAR-001"}
    kept = [f for f in os.listdir(os.path.join(d, "assets", "producer")) if f.startswith("productionone_")]
    assert json.load(open(os.path.join(d, "assets", "producer", kept[0]), encoding="utf-8"))["somethingNew"] == {"kept": True}


def test_importing_again_makes_a_new_version_not_a_second_item(tmp_path):
    d = _project(tmp_path)
    PI.apply(d, one(tmp_path, "red"))
    first = revisions.current(items(d)[0])["id"]
    assert PI.apply(d, one(tmp_path, "red", "again.zip"))["unchanged"] == ["Ada"]
    assert revisions.current(items(d)[0])["id"] == first

    mine = os.path.join(d, "assets", "refs", "side.png")
    os.makedirs(os.path.dirname(mine), exist_ok=True)
    Image.new("RGB", (32, 32), "green").save(mine)
    p, lib = library.load(d)
    lib["items"][0]["files"].append("assets/refs/side.png")
    library.save_library(d, p, lib)

    assert PI.apply(d, one(tmp_path, "blue", "new.zip"))["updated"] == ["Ada"]
    [item] = items(d)
    assert [colour(d, f) for f in item["files"]] == [(0, 0, 255), (0, 128, 0)]          # theirs swapped, mine kept
    assert revisions.current(item)["id"] != first and revisions.find(item, first)           # the earlier version is still there


@pytest.mark.parametrize("more, why", [({"approved": False}, "not approved"), ({"stale": True}, "out of date"), ({"required": False}, "no longer part"),
                                       ({"sha256": "0" * 64}, "checksum"), ({"size": 3}, "size"), ({"sha256": None}, "already missing"),
                                       ({"relativePath": "../outside.png"}, "not in the package"), ({"type": "vehicle"}, "kind of asset"),
                                       ({"assetId": "../x"}, "asset ID")])
def test_what_cannot_be_trusted_is_left_out_and_said(tmp_path, more, why):
    d = _project(tmp_path)
    report = PI.apply(d, one(tmp_path, **more))
    assert items(d) == [] and why in report["skipped"][0]["why"]


def test_a_file_that_is_not_a_picture_is_refused(tmp_path):
    d = _project(tmp_path)
    data = b"not a picture"
    report = PI.apply(d, package(tmp_path, [entry("CHAR-001", data)], {"Approved References/CHAR-001.png": data}))
    assert items(d) == [] and "does not open" in report["skipped"][0]["why"]


def test_a_rejected_update_leaves_the_item_as_it_was(tmp_path):
    d = _project(tmp_path)
    PI.apply(d, one(tmp_path, "red"))
    before = items(d)[0]["files"]
    PI.apply(d, one(tmp_path, "blue", "new.zip", approved=False))
    assert items(d)[0]["files"] == before


@pytest.mark.parametrize("top, words", [({"schemaVersion": None}, "export the package again"), ({"schemaVersion": 3}, "version 3"), ({"projectId": ""}, "project ID")])
def test_packages_it_cannot_read_are_refused_plainly(tmp_path, top, words):
    with pytest.raises(SystemExit, match=words):
        PI.inspect(package(tmp_path, [], {}, **top))


def test_inspect_changes_nothing_and_leaves_no_temporary_folder(tmp_path):
    before = {n for n in os.listdir(tempfile.gettempdir()) if n.startswith("pf_producer_")}
    found = PI.inspect(one(tmp_path))
    assert found["source"] == "production-one" and found["counts"]["characters"] == 1 and found["title"] == "Night Ride"
    assert {n for n in os.listdir(tempfile.gettempdir()) if n.startswith("pf_producer_")} == before


def test_an_unpacked_folder_and_its_manifest_read_the_same(tmp_path):
    out = tmp_path / "unpacked"
    with zipfile.ZipFile(one(tmp_path)) as z:
        z.extractall(out)
    for path in (str(out), str(out / "Manifests" / "asset_manifest.json")):
        assert PI.inspect(path)["files"] == 1
    assert (out / "Approved References" / "CHAR-001.png").exists()          # a folder the person chose is never deleted


def test_it_does_not_touch_the_shot_plan_or_choreography(tmp_path):
    d = _project(tmp_path)
    os.makedirs(os.path.join(d, "assets", "producer"))
    plugin = os.path.join(d, "assets", "producer", "manifest.json")
    open(plugin, "w").write("plugin manifest")
    PI.apply(d, one(tmp_path))
    assert open(plugin).read() == "plugin manifest" and "producer_pending" not in json.load(open(os.path.join(d, "project.json")))


def test_the_exporters_own_package_is_read(tmp_path):
    d = _project(tmp_path)
    report = PI.apply(d, REAL)
    assert items(d) == []                                                # its one picture is three bytes of text, its other was missing
    assert [s["why"] for s in report["skipped"]] == ["its file does not open as a picture", "its picture was already missing when the package was made"]


def test_item_ids_stay_different_for_long_asset_ids():
    a, b = (P1.external_id(PROJECT, "CHAR-" + "A" * 80 + x) for x in "12")
    assert a != b and len(f"pf_{a}") <= 40


def test_only_what_was_ticked_is_brought_in(tmp_path):
    d = _project(tmp_path)
    a, b = png("red"), png("blue")
    path = package(tmp_path, [entry("CHAR-001", a), entry("PROP-001", b, "Lamp", "prop")],
                   {"Approved References/CHAR-001.png": a, "Approved References/PROP-001.png": b})
    shown = PI.inspect(path)["items"]
    assert [i["name"] for i in shown] == ["Ada", "Lamp"] and all(i["preview"].startswith("data:image/jpeg;base64,") for i in shown)
    ada, lamp = (i["id"] for i in shown)
    assert PI.apply(d, path, skip={ada})["added"] == ["Lamp"] and [i["name"] for i in items(d)] == ["Lamp"]
    assert PI.apply(d, path, only={ada})["added"] == ["Ada"] and len(items(d)) == 2
    assert PI.main(["apply", d, path, "--only", lamp]) == 0 and len(items(d)) == 2
