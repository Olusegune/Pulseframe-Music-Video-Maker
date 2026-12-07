"""Lyrics of which nothing was heard used to crash the analysis, and with it the free sample project."""
import json

from pulseframe_analysis import lyrics as L, sample


def test_no_heard_line_gives_no_lyric_sections_instead_of_crashing():
    secs = L.parse_lyrics("[Verse]\nhello there\n")
    assert L.sections_from_lyrics(secs, 24.0, [0.0, 2.4]) == []


def test_the_sample_is_marked_as_listened_to(tmp_path):
    sample.make_song(str(tmp_path / "song.wav"))
    (tmp_path / "project.json").write_text(json.dumps({"song": "song.wav", "state": "new"}), encoding="utf-8")
    sample.finish(str(tmp_path))
    assert json.loads((tmp_path / "project.json").read_text(encoding="utf-8"))["state"] == "analyzed"
