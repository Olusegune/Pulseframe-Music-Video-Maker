"""Where an export goes: the default place and name, a folder and a name the person chose, and that neither can reach outside what was asked for or replace a file."""
import os

import pytest

from pulseframe_analysis import export

pytestmark = pytest.mark.unit


def op(tmp_path, **kw):
    return export.output_path(str(tmp_path / "proj"), kw.pop("title", "Exit Plan"), kw.pop("label", "YouTube 16:9"), "2026-10-19 1130", kw.pop("status", ""), **kw)


def test_the_default_is_the_projects_exports_folder_and_the_engines_own_name(tmp_path):
    assert op(tmp_path) == os.path.join(str(tmp_path / "proj"), "exports", "Exit Plan - YouTube - 2026-10-19 1130.mp4")
    assert op(tmp_path, status=" (draft)", label="TikTok / Reels 9:16").endswith("Exit Plan - TikTok - 2026-10-19 1130 (draft).mp4")


def test_a_chosen_folder_and_name_are_used_as_given(tmp_path):
    out = str(tmp_path / "Videos" / "Final")
    assert op(tmp_path, folder=out, name="Exit Plan final cut") == os.path.join(out, "Exit Plan final cut.mp4")
    assert op(tmp_path, folder=out) == os.path.join(out, "Exit Plan - YouTube - 2026-10-19 1130.mp4")        # a folder alone keeps the default name


def test_a_name_that_is_taken_gets_a_number_and_nothing_is_replaced(tmp_path):
    out = tmp_path / "Videos"
    out.mkdir()
    (out / "Cut.mp4").write_bytes(b"x")
    (out / "Cut (2).mp4").write_bytes(b"x")
    assert op(tmp_path, folder=str(out), name="Cut") == str(out / "Cut (3).mp4")
    assert (out / "Cut.mp4").read_bytes() == b"x"


@pytest.mark.parametrize("typed,clean", [
    ("My film", "My film"), ("My film.mp4", "My film"), ("MY FILM.MP4", "MY FILM"), ("Été 2026 (v2)", "Été 2026 (v2)"), ("  spaced  ", "spaced"),
    ("a/b\\c", "abc"), ("..\\..\\evil", "evil"), ("../../etc/passwd", "etcpasswd"), ("film:?*<>|\"x", "filmx"), ("...", ""), ("???", ""), ("", ""),
    ("CON", "CON_"), ("nul", "nul_"), ("COM1.mp4", "COM1_"), ("trailing dot.", "trailing dot"),
])
def test_a_typed_name_is_made_safe(typed, clean):
    assert export.safe_name(typed) == clean


def test_a_name_cannot_be_longer_than_a_file_system_likes():
    assert len(export.safe_name("x" * 500)) == 120


@pytest.mark.security
def test_a_typed_name_never_leaves_the_chosen_folder(tmp_path):
    out = str(tmp_path / "Videos")
    for evil in ["..\\..\\evil", "../../evil", "C:\\Windows\\evil", "/etc/evil", "a\x00b"]:
        p = op(tmp_path, folder=out, name=evil)
        assert os.path.dirname(p) == os.path.normpath(out), evil
        assert ".." not in os.path.basename(p)


def test_a_name_with_nothing_usable_in_it_is_refused_not_guessed(tmp_path):
    with pytest.raises(SystemExit, match="nothing usable"):
        op(tmp_path, folder=str(tmp_path), name="???")


@pytest.mark.security
def test_a_folder_must_be_a_full_path_and_not_a_file(tmp_path):
    with pytest.raises(SystemExit, match="full path"):
        op(tmp_path, folder="relative\\place")
    with pytest.raises(SystemExit, match="full path"):
        op(tmp_path, folder=str(tmp_path) + "\0x")
    f = tmp_path / "afile"
    f.write_text("x")
    with pytest.raises(SystemExit, match="is a file"):
        op(tmp_path, folder=str(f))


def test_the_command_line_takes_a_folder_and_a_name():
    import inspect
    src = inspect.getsource(export.main)
    assert '"--folder"' in src and '"--name"' in src
    assert "folder=a.folder, name=a.name" in src


@pytest.mark.integration
def test_a_real_export_goes_where_it_was_told_under_the_name_it_was_given_and_never_over_a_file(tmp_path):
    """The sample project, exported small with real ffmpeg into another folder: the file, its name, and a second export beside the first one."""
    import json
    from pulseframe_analysis import sample
    d = tmp_path / "s"
    d.mkdir()
    sample.make_song(str(d / "song.wav"))
    json.dump({"title": "Try", "song": "song.wav"}, open(d / "project.json", "w"))
    sample.finish(str(d))
    out = tmp_path / "Videos" / "Final"
    first = export.build(str(d), "youtube", size=(320, 180), folder=str(out), name="My cut.mp4")
    assert first["path"] == str(out / "My cut.mp4") and os.path.getsize(first["path"]) > 5000
    assert not (d / "exports").exists() or not any((d / "exports").glob("*.mp4")), "nothing was written to the project's own folder"
    second = export.build(str(d), "youtube", size=(320, 180), folder=str(out), name="My cut")
    assert second["path"] == str(out / "My cut (2).mp4") and os.path.getsize(first["path"]) > 5000
    plain = export.build(str(d), "youtube", size=(320, 180))
    assert os.path.dirname(plain["path"]) == str(d / "exports") and os.path.basename(plain["path"]).startswith("Try - Custom - ")


def test_two_exports_with_the_default_name_never_replace_each_other(tmp_path):
    out = tmp_path / "Videos"
    out.mkdir()
    first = op(tmp_path, folder=str(out))
    open(first, "wb").write(b"first")
    second = op(tmp_path, folder=str(out))
    assert second != first and second.endswith(" (2).mp4") and open(first, "rb").read() == b"first"
