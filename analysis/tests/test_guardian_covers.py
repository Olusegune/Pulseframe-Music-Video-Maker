"""The picture check does not judge a shot by the moments where a cutaway or card is on top of it."""
import json

from pulseframe_analysis import guardian


def test_covering_cards_and_pictures_are_left_out_of_the_comparison(tmp_path):
    (tmp_path / "overlays.json").write_text(json.dumps({"overlays": [
        {"kind": "fill", "start": 0, "end": 4, "cover": True},
        {"kind": "image", "start": 5, "end": 6, "cover": True, "enabled": False},     # switched off: not on screen
        {"kind": "text", "start": 7, "end": 8, "cover": True},                        # words do not hide the picture
        {"kind": "image", "start": 9, "end": 10},                                     # a logo in a corner
    ]}), encoding="utf-8")
    assert guardian.hidden_spans(str(tmp_path)) == [(0.0, 4.0)]


def test_a_damaged_record_skips_nothing(tmp_path):
    (tmp_path / "overlays.json").write_text("broken", encoding="utf-8")
    (tmp_path / "timeline.json").write_text("broken", encoding="utf-8")
    assert guardian.hidden_spans(str(tmp_path)) == []
