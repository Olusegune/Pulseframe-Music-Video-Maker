"""The model list says which video models can be sent a video."""
from pulseframe_analysis import render as R


def test_only_models_known_to_take_a_video_are_marked(tmp_path, monkeypatch):
    monkeypatch.setattr(R, "CACHE_DIR", str(tmp_path))
    (tmp_path / "kie__x_ref.json").write_text('{"inputs": [{"name": "reference_video_urls", "type": "array", "description": "", "required": false}]}', encoding="utf-8")
    (tmp_path / "kie__x_plain.json").write_text('{"inputs": []}', encoding="utf-8")
    got = R._mark_video([{"model": "x/ref"}, {"model": "x/plain"}, {"model": "x/unread"}, {"model": "happywan/video"}], "kie")
    assert [bool(m.get("video")) for m in got] == [True, False, False, True]
