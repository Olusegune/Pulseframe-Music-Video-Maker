"""The .shotbridge package: a shot's rough animation from Blender (or any rough video), format version 1.

Step 1 of docs/BLENDER_SHOT_BRIDGE_PLAN.md: reading and checking only. Nothing is unpacked to disk, nothing is changed, run or sent.

A package comes from someone else. Only manifest.json and the files it lists may be in it; names are plain relative paths; entry count, each size and the
total are capped; every listed file must match its size and SHA-256 and look like what its name says. A .blend file is refused.

  python -m pulseframe_analysis.shotbridge check <file.shotbridge>
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import stat
import sys
import zipfile

FORMAT = "pulseframe-shotbridge"
VERSION = 1
MANIFEST = "manifest.json"
BLENDER = ("4.4", "5.2")
MAX_ARCHIVE = 600 * 1024 * 1024
MAX_MANIFEST = 5 * 1024 * 1024
MAX_VIDEO = 500 * 1024 * 1024
MAX_STILL = 40 * 1024 * 1024
MAX_STILLS = 64
MAX_TOTAL = 800 * 1024 * 1024
MAX_FRAMES = 7200                                   # five minutes at 24 frames a second: one shot, not a film
MAX_ASSIGNMENTS = 200
MAX_CUES = 500
ROLES = ("character", "wardrobe", "prop", "set")
NAME = re.compile(r"(?:[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}/){0,2}[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}")
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
SHA = re.compile(r"[0-9a-f]{64}")


class Refused(SystemExit):
    pass


def _need(ok: bool, why: str) -> None:
    if not ok:
        raise Refused(f"This shot package was not opened: {why}.")


def _int(v, low: int, high: int, what: str) -> int:
    _need(type(v) is int and low <= v <= high, f"{what} must be a whole number from {low} to {high}")
    return v


def _num(v, low: float, high: float, what: str) -> float:
    _need(type(v) in (int, float) and math.isfinite(v) and low <= v <= high, f"{what} must be a number from {low} to {high}")
    return v


def _text(v, limit: int, what: str) -> str:
    _need(isinstance(v, str) and 0 < len(v.strip()) <= limit, f"{what} must be 1 to {limit} characters of text")
    return v.strip()


def _obj(v, required: tuple, optional: tuple, what: str) -> dict:
    _need(isinstance(v, dict), f"{what} must be an object")
    _need(set(required) <= set(v), f"{what} is missing {', '.join(sorted(set(required) - set(v)))}")
    _need(set(v) <= set(required) | set(optional), f"{what} has fields this version does not know")
    return v


def _list(v, limit: int, what: str) -> list:
    _need(isinstance(v, list) and len(v) <= limit, f"{what} must be a list of at most {limit}")
    return v


def _ratio(v, what: str, low: float, high: float) -> float:
    _obj(v, ("num", "den"), (), what)
    r = _int(v["num"], 1, 1_000_000, what) / _int(v["den"], 1, 1_000_000, what)
    _need(low <= r <= high, f"{what} must be from {low} to {high}")
    return r


def _file(v, ext: tuple, limit: int, what: str, extra: tuple = ()) -> dict:
    _obj(v, ("file", "sha256", "size") + extra, (), what)
    _need(isinstance(v["file"], str) and NAME.fullmatch(v["file"]) is not None and v["file"].lower().endswith(ext), f"{what} must be a plain {' or '.join(ext)} file name")
    _need(v["file"] != MANIFEST, f"{what} cannot be the manifest")
    _need(isinstance(v["sha256"], str) and SHA.fullmatch(v["sha256"]) is not None, f"{what} needs a SHA-256 in lower-case hex")
    _int(v["size"], 1, limit, f"{what}'s size")
    return v


def validate(m) -> tuple[list[dict], list[str]]:
    """Check a manifest. -> (the files it lists, warnings). Raises Refused."""
    _obj(m, ("format", "schemaVersion", "packageId", "shot", "createdBy", "video", "resolution", "frameRate", "frames", "song"),
         ("camera", "assignments", "cues", "stills"), "the manifest")
    _need(m["format"] == FORMAT, "it is not a PULSEFRAME shot package")
    _need(type(m["schemaVersion"]) is int and m["schemaVersion"] == VERSION, f"it is not format version {VERSION}; update PULSEFRAME or export it again")
    _need(isinstance(m["packageId"], str) and ID.fullmatch(m["packageId"]) is not None, "its package id is not usable")
    shot = _obj(m["shot"], ("id",), ("name",), "shot")
    _need(isinstance(shot["id"], str) and ID.fullmatch(shot["id"]) is not None and ".." not in shot["id"], "its shot id is not usable")
    if "name" in shot:
        _text(shot["name"], 120, "the shot name")
    warnings = []
    made = _obj(m["createdBy"], ("tool",), ("blenderVersion",), "createdBy")
    _text(made["tool"], 60, "the tool name")
    if made.get("blenderVersion") is not None:
        version = _text(made["blenderVersion"], 20, "the Blender version")
        if not any(version == b or version.startswith(b + ".") for b in BLENDER):
            warnings.append(f"Made with Blender {version}; the supported versions are {' and '.join(BLENDER)}.")
    res = _obj(m["resolution"], ("width", "height", "pixelAspect"), (), "resolution")
    _int(res["width"], 64, 8192, "the width")
    _int(res["height"], 64, 8192, "the height")
    _ratio(res["pixelAspect"], "the pixel aspect", 0.1, 10)
    _ratio(m["frameRate"], "the frame rate", 1, 120)
    span = _obj(m["frames"], ("start", "end"), (), "frames")
    start = _int(span["start"], -1_000_000, 1_000_000, "the first frame")
    end = _int(span["end"], start, start + MAX_FRAMES - 1, "the last frame")
    song = _obj(m["song"], ("startSeconds",), ("title",), "song")
    _num(song["startSeconds"], 0, 4 * 3600, "the place in the song")
    if "title" in song:
        _text(song["title"], 200, "the song title")

    files = [_file(m["video"], (".mp4",), MAX_VIDEO, "the video")]
    for s in _list(m.get("stills", []), MAX_STILLS, "stills"):
        files.append(_file(s, (".png", ".jpg", ".jpeg"), MAX_STILL, "a still", ("frame",)))
        _int(s["frame"], start, end, "a still's frame")
    _need(len({f["file"].lower() for f in files}) == len(files), "it lists a file twice")

    camera = m.get("camera")
    if camera is None:
        warnings.append("No camera data: only the picture can be used as a reference.")
    else:
        _obj(camera, ("name", "sensorWidthMm", "frames"), (), "camera")
        _text(camera["name"], 80, "the camera name")
        _num(camera["sensorWidthMm"], 1, 200, "the sensor width")
        rows = _list(camera["frames"], MAX_FRAMES, "camera frames")
        _need(len(rows) == end - start + 1, "the camera data does not cover every frame of the range exactly once")
        for expected, row in zip(range(start, end + 1), rows):
            _obj(row, ("frame", "matrix", "focalLengthMm"), (), "a camera frame")
            _need(type(row["frame"]) is int and row["frame"] == expected, "the camera frames must be in order with none missing")
            _need(len(_list(row["matrix"], 16, "a camera matrix")) == 16, "a camera matrix needs 16 numbers")
            for value in row["matrix"]:
                _num(value, -1e7, 1e7, "a camera matrix value")
            _num(row["focalLengthMm"], 1, 5000, "the focal length")

    for a in _list(m.get("assignments", []), MAX_ASSIGNMENTS, "assignments"):
        _obj(a, ("objectName", "assetId", "role"), (), "an assignment")
        _text(a["objectName"], 120, "an object name")
        _need(isinstance(a["assetId"], str) and ID.fullmatch(a["assetId"]) is not None, "an asset id is not usable")
        _need(a["role"] in ROLES, f"a role must be one of {', '.join(ROLES)}")
    for c in _list(m.get("cues", []), MAX_CUES, "cues"):
        _obj(c, ("frame", "text"), (), "a cue")
        _int(c["frame"], start, end, "a cue's frame")
        _text(c["text"], 200, "a cue")
    return files, warnings


def _looks_right(name: str, head: bytes) -> bool:
    name = name.lower()
    if name.endswith(".mp4"):
        return head[4:8] == b"ftyp"
    if name.endswith(".png"):
        return head.startswith(b"\x89PNG\r\n\x1a\n")
    return head.startswith(b"\xff\xd8\xff")


def _entries(z: zipfile.ZipFile) -> dict[str, zipfile.ZipInfo]:
    infos = z.infolist()
    _need(len(infos) <= MAX_STILLS + 2, "it holds too many files")
    out, seen = {}, set()
    for i in infos:
        raw = i.orig_filename                                   # before the library tidies separators and cuts at a null byte
        _need(raw == i.filename and NAME.fullmatch(raw) is not None, "a file in it has a name that is not a plain relative path")
        _need(raw.lower() not in seen, "it holds two files with the same name")
        _need(not stat.S_ISLNK(i.external_attr >> 16), "it holds a link")
        _need(not i.flag_bits & 0x1, "it is password protected")
        seen.add(raw.lower())
        out[raw] = i
    _need(sum(i.file_size for i in infos) <= MAX_TOTAL, "it unpacks to too much")
    return out


def check(path: str) -> dict:
    """Open and verify a package. -> {"manifest", "warnings", "seconds"}. Raises Refused; changes nothing."""
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            _need(f.tell() <= MAX_ARCHIVE, "the file is too large")
        with zipfile.ZipFile(path) as z:
            entries = _entries(z)
            _need(MANIFEST in entries, "it has no manifest.json")
            _need(entries[MANIFEST].file_size <= MAX_MANIFEST, "its manifest is too large")
            with z.open(MANIFEST) as f:
                raw = f.read(MAX_MANIFEST + 1)
            _need(len(raw) <= MAX_MANIFEST, "its manifest is too large")
            m = json.loads(raw.decode("utf-8-sig"))
            files, warnings = validate(m)
            listed = {f["file"] for f in files} | {MANIFEST}
            _need(set(entries) == listed, "its files are not exactly the ones the manifest lists")
            for f in files:
                _need(entries[f["file"]].file_size == f["size"], f"{f['file']} is not the size the manifest says")
                digest, read, head = hashlib.sha256(), 0, b""
                with z.open(f["file"]) as fh:
                    while block := fh.read(1 << 20):
                        head = head or block[:16]
                        read += len(block)
                        _need(read <= f["size"], f"{f['file']} unpacks to more than it says")
                        digest.update(block)
                _need(read == f["size"] and digest.hexdigest() == f["sha256"], f"{f['file']} does not match its checksum")
                _need(_looks_right(f["file"], head), f"{f['file']} is not what its name says")
    except Refused:
        raise
    except (OSError, ValueError, zipfile.BadZipFile, NotImplementedError, RuntimeError, EOFError, RecursionError):
        raise Refused("This shot package was not opened: it is damaged or not a shot package.")
    rate = m["frameRate"]["num"] / m["frameRate"]["den"]
    return {"manifest": m, "warnings": warnings, "seconds": round((m["frames"]["end"] - m["frames"]["start"] + 1) / rate, 3)}


def main(argv: list[str]) -> int:
    if len(argv) != 2 or argv[0] != "check":
        print("usage: python -m pulseframe_analysis.shotbridge check <file.shotbridge>")
        return 2
    try:
        res = check(argv[1])
    except Refused as e:
        print(json.dumps({"event": "error", "message": str(e)}))
        return 1
    m = res["manifest"]
    print(json.dumps({"event": "result", "data": {"shot": m["shot"], "seconds": res["seconds"], "camera": bool(m.get("camera")), "warnings": res["warnings"]}}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
