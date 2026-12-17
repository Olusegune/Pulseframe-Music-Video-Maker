"""The smaller .pulse keeps what the film uses and leaves out spare takes and finished films."""
import json
import os
import zipfile

from pulseframe_analysis import packer


def project(tmp_path):
    d = tmp_path / "p"
    (d / "generations").mkdir(parents=True)
    (d / "exports").mkdir()
    jobs = []
    for i, (name, created) in enumerate([("old", 1), ("chosen", 2), ("newest", 3), ("in_broll", 4), ("only_in_history", 5), ("s2", 1)]):
        (d / "generations" / f"{name}.mp4").write_bytes(b"x" * 1000)
        jobs.append({"id": f"j{i}", "shot_id": "S2" if name == "s2" else "S1", "plan": "production", "state": "ready", "kind": "video", "created": created,
                     "output": f"generations/{name}.mp4"})
    (d / "generations" / "still.png").write_bytes(b"p" * 500)
    (d / "exports" / "film.mp4").write_bytes(b"f" * 5000)
    for name, data in {"project.json": {"title": "T"}, "jobs.json": {"jobs": jobs}, "shots.json": {"S1": {"approved": "j1"}},
                       "broll.json": {"clips": ["generations/in_broll.mp4"]}, "shots.before-v2.json": {"S1": {"approved": "j4"}}, "upscales.json": [{"source": "j4"}]}.items():
        (d / name).write_text(json.dumps(data), encoding="utf-8")
    return str(d)


def test_only_takes_nothing_needs_are_spare(tmp_path):
    assert sorted(packer.spare_takes(project(tmp_path))) == ["generations/newest.mp4", "generations/old.mp4", "generations/only_in_history.mp4"]


def test_the_smaller_copy_opens_with_the_films_takes_and_no_missing_ones(tmp_path):
    d = project(tmp_path)
    sizes = packer.measure(d)
    assert sizes["slim"] < sizes["full"] - 7000 and sizes["spare_takes"] == 3
    out = packer.pack(d, str(tmp_path / "small.pulse"), slim=True)
    with zipfile.ZipFile(out["path"]) as z:
        names = z.namelist()
        jobs = json.loads(z.read("project/jobs.json"))["jobs"]
    assert "project/generations/chosen.mp4" in names and "project/generations/still.png" in names and "project/generations/s2.mp4" in names
    assert not [n for n in names if "newest" in n or "exports" in n]
    assert {j["output"].split("/")[1] for j in jobs if j["state"] == "dismissed"} == {"old.mp4", "newest.mp4", "only_in_history.mp4"}
    assert os.path.exists(os.path.join(d, "generations", "newest.mp4"))       # the project itself is untouched
    assert json.loads(open(os.path.join(d, "jobs.json"), encoding="utf-8").read())["jobs"][0]["state"] == "ready"


def test_the_whole_copy_still_holds_everything(tmp_path):
    out = packer.pack(project(tmp_path), str(tmp_path / "all.pulse"))
    with zipfile.ZipFile(out["path"]) as z:
        assert "project/exports/film.mp4" in z.namelist() and "project/generations/old.mp4" in z.namelist()


def test_nothing_is_left_out_when_the_records_cannot_be_read(tmp_path):
    d = project(tmp_path)
    with open(os.path.join(d, "jobs.json"), "w", encoding="utf-8") as f:
        f.write("broken")
    assert packer.spare_takes(d) == {}
