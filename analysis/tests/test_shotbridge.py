"""The .shotbridge format: the documented example opens, and a hostile or damaged package does not."""
import copy
import hashlib
import json
import os
import stat
import zipfile

import pytest

from pulseframe_analysis import shotbridge as SB

DOCS = os.path.join(os.path.dirname(__file__), "..", "..", "docs")
VIDEO = b"\x00\x00\x00\x18ftypisom" + b"v" * 200
PNG = b"\x89PNG\r\n\x1a\n" + b"p" * 100


def example():
    with open(os.path.join(DOCS, "shotbridge", "example.manifest.json"), encoding="utf-8") as f:
        m = json.load(f)
    files = {"preview.mp4": VIDEO, "stills/first.png": PNG}
    for entry in [m["video"], *m["stills"]]:
        data = files[entry["file"]]
        entry.update(size=len(data), sha256=hashlib.sha256(data).hexdigest())
    return m, files


def pack(tmp_path, m, files, extra=()):
    path = tmp_path / "shot.shotbridge"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("manifest.json", json.dumps(m) if isinstance(m, dict) else m)
        for name, data in list(files.items()) + list(extra):
            z.writestr(name, data)
    return str(path)


def test_the_documented_example_opens_and_matches_its_schema(tmp_path):
    jsonschema = pytest.importorskip("jsonschema")
    m, files = example()
    with open(os.path.join(DOCS, "pulseframe_shotbridge.schema.json"), encoding="utf-8") as f:
        schema = json.load(f)
    jsonschema.Draft202012Validator.check_schema(schema)
    jsonschema.Draft202012Validator(schema).validate(m)
    res = SB.check(pack(tmp_path, m, files))
    assert res["seconds"] == 0.125 and res["warnings"] == [] and res["manifest"]["shot"]["id"] == "S01-04"


def test_a_plain_video_and_an_untested_blender_open_with_a_warning(tmp_path):
    m, files = example()
    del m["camera"]
    m["createdBy"]["blenderVersion"] = "3.6.1"
    warnings = SB.check(pack(tmp_path, m, files))["warnings"]
    assert any("No camera data" in w for w in warnings) and any("3.6.1" in w for w in warnings)


@pytest.mark.parametrize("name", ["../evil.png", "/abs.png", "C:/x.png", "a\\b.png", "extra.blend", "notes.txt", ".hidden", "STILLS/FIRST.png"])
def test_anything_the_manifest_does_not_list_is_refused(tmp_path, name):
    m, files = example()
    with pytest.raises(SB.Refused):
        SB.check(pack(tmp_path, m, files, [(name, b"x")]))


def test_a_link_is_refused(tmp_path):
    m, files = example()
    del files["stills/first.png"]
    link = zipfile.ZipInfo("stills/first.png")
    link.external_attr = (stat.S_IFLNK | 0o777) << 16
    path = pack(tmp_path, m, files)
    with zipfile.ZipFile(path, "a") as z:
        z.writestr(link, "target")
    with pytest.raises(SB.Refused, match="link"):
        SB.check(path)


CHANGES = {
    "wrong checksum": lambda m: m["video"].update(sha256="0" * 64),
    "wrong size": lambda m: m["video"].update(size=3),
    "a missing file": lambda m: m["video"].update(file="other.mp4"),
    "a blend file": lambda m: m["video"].update(file="scene.blend"),
    "a newer version": lambda m: m.update(schemaVersion=2),
    "an unknown field": lambda m: m.update(script="import os"),
    "a climbing shot id": lambda m: m["shot"].update(id="../x"),
    "a camera frame missing": lambda m: m["camera"]["frames"].pop(),
    "camera frames out of order": lambda m: m["camera"]["frames"].reverse(),
    "a number that is not finite": lambda m: m["camera"]["frames"][0].update(focalLengthMm=float("nan")),
    "true for a number": lambda m: m["frameRate"].update(num=True),
    "a huge frame range": lambda m: m["frames"].update(end=10**6),
    "a cue outside the shot": lambda m: m["cues"][0].update(frame=99),
    "a place before the song": lambda m: m["song"].update(startSeconds=-1),
}


@pytest.mark.parametrize("what", CHANGES)
def test_a_manifest_that_is_wrong_is_refused(tmp_path, what):
    m, files = example()
    CHANGES[what](m := copy.deepcopy(m))
    with pytest.raises(SB.Refused):
        SB.check(pack(tmp_path, m, files))


def test_a_file_that_is_not_what_its_name_says_is_refused(tmp_path):
    m, files = example()
    files["preview.mp4"] = b"MZ" + b"x" * 100
    m["video"].update(size=len(files["preview.mp4"]), sha256=hashlib.sha256(files["preview.mp4"]).hexdigest())
    with pytest.raises(SB.Refused, match="not what its name says"):
        SB.check(pack(tmp_path, m, files))


@pytest.mark.parametrize("content", [b"not a zip", b"", None])
def test_damage_gives_a_plain_refusal(tmp_path, content):
    path = tmp_path / "bad.shotbridge"
    if content is not None:
        path.write_bytes(content)
    with pytest.raises(SB.Refused, match="not opened"):
        SB.check(str(path))
    m, files = example()
    with pytest.raises(SB.Refused):
        SB.check(pack(tmp_path, "[" * 100000, files))
