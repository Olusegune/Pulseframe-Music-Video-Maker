"""Small gaps between shots are held, not turned into flashes of black. A real film's shot plan (laid on the beats) left 0.17 s and 0.2 s between some shots, and the export filled each with black."""
import json
import subprocess
import wave

import pytest
from PIL import Image

from pulseframe_analysis import export as E, media

pytestmark = pytest.mark.integration


def ff(*args):
    subprocess.run([E.ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", *args], check=True, creationflags=E.NO_WINDOW)


def shots_of(*spans):
    return [({"id": f"S{i}", "start": a, "end": b}, {"number": 1}) for i, (a, b) in enumerate(spans, 1)]


def spans(rows):
    return [(round(sh["start"], 3), round(sh["end"], 3)) for sh, _ in rows]


def test_a_small_gap_between_two_shots_goes_to_the_shot_before_it():
    assert spans(E.hold_small_gaps(shots_of((0, 4.0), (4.165, 8.0)), 8.0)) == [(0, 4.165), (4.165, 8.0)]


def test_the_start_and_the_end_of_the_song_are_covered_when_the_gap_is_small():
    assert spans(E.hold_small_gaps(shots_of((0.075, 4.0), (4.0, 7.8)), 8.0)) == [(0.0, 4.0), (4.0, 8.0)]


def test_a_gap_of_half_a_second_or_more_stays_black_because_someone_meant_it():
    assert spans(E.hold_small_gaps(shots_of((0, 4.0), (4.5, 6.0)), 10.0)) == [(0, 4.0), (4.5, 6.0)]
    r = E.hold_small_gaps(shots_of((0, 4.0), (4.5, 6.0), (7.0, 9.0)), 10.0)
    assert spans(r) == [(0, 4.0), (4.5, 6.0), (7.0, 9.0)]
    assert spans(E.hold_small_gaps(shots_of((1.0, 4.0)), 10.0)) == [(1.0, 4.0)]            # a long start gap is an intro: black


def test_overlaps_and_exact_neighbours_are_left_alone():
    assert spans(E.hold_small_gaps(shots_of((0, 4.0), (4.0, 8.0)), 8.0)) == [(0, 4.0), (4.0, 8.0)]
    assert spans(E.hold_small_gaps(shots_of((0, 4.2), (4.0, 8.0)), 8.0)) == [(0, 4.2), (4.0, 8.0)]


def test_the_shots_themselves_are_not_changed_and_the_total_length_is_the_songs():
    rows = shots_of((0.075, 4.0), (4.165, 8.0))
    out = E.hold_small_gaps(rows, 8.0)
    assert rows[0][0]["start"] == 0.075 and out[0][0]["start"] == 0.0 and out[-1][0]["end"] == 8.0


@pytest.fixture
def film(tmp_path):
    d = tmp_path / "film"
    d.mkdir()
    with wave.open(str(d / "song.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(22050)
        w.writeframes(b"\0\0" * int(22050 * 6))
    json.dump({"title": "T", "song": "song.wav", "aspect_ratio": "16:9"}, open(d / "project.json", "w"))
    json.dump({"duration": 6.0, "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))
    sc = {"number": 1, "heading": "S", "start": 0, "end": 6, "shots": [{"id": "S01-01", "scene": 1, "number": 1, "start": 0.08, "end": 2.0, "beats": ["x"], "performers": []},
                                                                      {"id": "S01-02", "scene": 1, "number": 2, "start": 2.2, "end": 5.8, "beats": ["x"], "performers": []}]}
    json.dump({"scenes": [sc]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    for sid, col in (("S01-01", "0x808080"), ("S01-02", "0xc0c0c0")):
        clip = tmp_path / f"{sid}.mp4"
        ff("-f", "lavfi", "-i", f"color=c={col}:s=320x180:r=24:d=4", "-pix_fmt", "yuv420p", str(clip))
        media.import_media(str(d), sid, str(clip))
    return str(d)


def test_the_exported_film_has_no_black_where_the_plan_had_a_small_gap(film, tmp_path):
    out = E.build(film, "preview")["path"]
    for name, t in (("start", 0.02), ("gap", 2.1), ("end", 5.9)):
        f = str(tmp_path / f"{name}.png")
        ff("-ss", str(t), "-i", out, "-frames:v", "1", f)
        r, g, b = Image.open(f).convert("RGB").getpixel((160, 90))
        assert r > 80, f"{name}: black at {t} s"
