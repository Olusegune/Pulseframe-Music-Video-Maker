"""Two things found while making a long film: a replaced title picture kept showing the old one, and a title sequence that opens on black was reported as a fault."""
import json
import os

from PIL import Image

from pulseframe_analysis import export_validate as ev
from pulseframe_analysis import overlays as O


def _picture(path, colour):
    Image.new("RGBA", (200, 100), colour).save(path)


def test_replacing_a_title_picture_under_the_same_name_renders_the_new_one(tmp_path):
    d = str(tmp_path)
    os.makedirs(os.path.join(d, "media"))
    f = os.path.join(d, "media", "card.png")
    o = {"kind": "image", "file": "media/card.png", "text": "card", "start": 0, "end": 4}
    _picture(f, (255, 0, 0, 255))
    first, _ = O.render_png(d, o, 960, 540)
    _picture(f, (0, 0, 255, 255))
    os.utime(f, (os.path.getmtime(f) + 5, os.path.getmtime(f) + 5))
    second, _ = O.render_png(d, o, 960, 540)
    assert first != second


def _doc(tmp_path, fills):
    (tmp_path / "overlays.json").write_text(json.dumps({"overlays": fills}))
    return str(tmp_path)


def test_planned_cover_spans_merge_the_opening_black_layers(tmp_path):
    d = _doc(tmp_path, [{"kind": "fill", "id": "a", "start": 0.0, "end": 8.5, "cover": True, "opacity": 1.0},
                        {"kind": "fill", "id": "b", "start": 5.4, "end": 12.9, "cover": True, "opacity": 1.0},
                        {"kind": "text", "id": "t", "start": 20, "end": 25}])
    assert ev.planned_cover_spans(d) == [(0.0, 12.9)]


def test_black_and_still_inside_a_planned_cover_are_not_faults(tmp_path):
    covers = ev.planned_cover_spans(_doc(tmp_path, [{"kind": "fill", "start": 0.0, "end": 12.9, "cover": True}]))
    guard = {"findings": [{"code": "black_frames", "start": 0.0, "end": 2.0}, {"code": "black_frames", "start": 40.0, "end": 41.0},
                          {"code": "frozen_picture", "start": 2.5, "end": 4.7}]}
    black = ev.check_black(guard, covers)
    assert black["status"] == "warn" and len(black["details"]) == 1 and black["details"][0]["from_s"] == 40.0   # the black at 40 s is still a fault
    assert ev.check_frozen(guard, [], 24, covers)["status"] == "pass"


def test_without_a_cover_the_same_black_is_still_reported(tmp_path):
    guard = {"findings": [{"code": "black_frames", "start": 0.0, "end": 2.0}]}
    assert ev.check_black(guard)["status"] == "warn"
    assert ev.planned_cover_spans(str(tmp_path)) == []


def test_a_shot_that_is_not_treated_as_singing_says_why(tmp_path):
    from pulseframe_analysis import lipsync_check as L
    d = tmp_path
    (d / "project.json").write_text(json.dumps({"sing_shots": {"S1": "off"}}))
    (d / "songmap.json").write_text(json.dumps({"lyrics": [{"start": 1.0, "end": 2.0, "text": "la"}]}))
    d = str(d)
    assert "marked as not singing" in L.why_not_singing(d, {"id": "S1", "start": 0, "end": 3, "performers": ["Vocalist"]})
    assert "no performer" in L.why_not_singing(d, {"id": "S2", "start": 0, "end": 3, "performers": []})
    assert "no lyric line" in L.why_not_singing(d, {"id": "S3", "start": 10, "end": 13, "performers": ["Vocalist"]})
