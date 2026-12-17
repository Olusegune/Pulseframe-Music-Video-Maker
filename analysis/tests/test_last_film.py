"""The finished film is remembered wherever it was saved, so it can be handed to an editor later."""
import json
import os
import subprocess

from pulseframe_analysis import editor_export as E
from pulseframe_analysis.export import ffmpeg


def film(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run([ffmpeg(), "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=320x180:d=1:r=24", "-pix_fmt", "yuv420p", str(path)], check=True)
    return str(path)


def project(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"title": "Song"}), encoding="utf-8")
    return str(d)


def test_a_film_saved_to_a_chosen_folder_can_still_be_sent_to_an_editor(tmp_path):
    d = project(tmp_path)
    out = film(tmp_path / "My Videos" / "final.mp4")
    E.record_film(d, out)
    assert E.last_film(d)["path"] == out and E.last_film(d)["name"] == "final.mp4"
    for target in ("premiere", "aftereffects"):
        assert os.path.exists(E.package(d, target)["path"])


def test_only_films_this_project_made_are_accepted(tmp_path):
    d = project(tmp_path)
    stranger = film(tmp_path / "elsewhere" / "other.mp4")
    assert E.last_film(d) is None
    try:
        E.package(d, "premiere", stranger)
    except SystemExit as e:
        assert "this project" in str(e)
    else:
        raise AssertionError("a file the project never made was accepted")


def test_a_film_that_was_moved_or_deleted_is_not_offered(tmp_path):
    d = project(tmp_path)
    old = film(os.path.join(d, "exports", "old.mp4"))
    new = film(tmp_path / "out" / "new.mp4")
    E.record_film(d, new)
    os.utime(old, (1, 1))
    os.remove(new)
    assert E.last_film(d)["path"] == old
    (tmp_path / "p" / "exports" / "films.json").write_text("not json", encoding="utf-8")
    assert E.last_film(d)["path"] == old
