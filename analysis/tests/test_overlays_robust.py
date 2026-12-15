"""On-screen text and pictures must never take the export down: a layer that cannot be drawn is left out and named, and the others are still drawn."""
import json
import os
import subprocess

import pytest
from PIL import Image

from pulseframe_analysis import export, overlays as O


@pytest.fixture
def d(tmp_path):
    p = tmp_path / "p"
    (p / "generations").mkdir(parents=True)
    json.dump({"title": "t", "song": "song.wav"}, open(p / "project.json", "w"))
    json.dump({"duration": 3.0, "sections": []}, open(p / "songmap.json", "w"))
    return str(p)


def _film(d, secs=3):
    out = os.path.join(d, "film.mp4")
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color=c=gray:s=320x180:r=24:d={secs}", "-f", "lavfi", "-i", f"sine=frequency=440:duration={secs}",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out], check=True)
    return out


def test_a_damaged_picture_is_a_plain_sentence_not_a_crash(d):
    open(os.path.join(d, "generations", "bad.png"), "wb").write(b"not a png")
    with pytest.raises(SystemExit, match='The picture for "Logo" can.t be read'):
        O.render_image(d, {"kind": "image", "file": "generations/bad.png", "name": "Logo"}, 1280, 720)


def test_a_huge_picture_is_refused_before_it_fills_the_memory(d, monkeypatch):
    Image.new("RGBA", (30000, 30000)).save(os.path.join(d, "generations", "huge.png"))
    with pytest.raises(SystemExit, match="too big"):
        O.render_image(d, {"kind": "image", "file": "generations/huge.png", "name": "Big"}, 1280, 720)
    monkeypatch.setattr(O, "MAX_PICTURE_PIXELS", 100)
    Image.new("RGBA", (20, 20)).save(os.path.join(d, "generations", "small.png"))
    with pytest.raises(SystemExit, match="too big"):
        O.render_image(d, {"kind": "image", "file": "generations/small.png", "name": "Small"}, 1280, 720)


def test_a_missing_picture_names_the_layer(d):
    with pytest.raises(SystemExit, match='"Lower third" is missing'):
        O.render_image(d, {"kind": "image", "file": "generations/nope.png", "name": "Lower third"}, 1280, 720)
    with pytest.raises(SystemExit, match='"nope.png" is missing'):
        O.render_image(d, {"kind": "image", "file": "generations/nope.png"}, 1280, 720)


@pytest.mark.parametrize("text", ["Hello 😀🎉", "שלום עולם مرحبا", "你好，世界", "a\x00b\x07c\u202e d", "a\n\n\n\n\n\n\n\n\n\nz", "W" * 300, "e\u0301" * 50, "👨‍👩‍👧‍👦"])
def test_odd_text_always_draws(d, text):
    im = O.render_image(d, {"kind": "text", "text": text}, 1280, 720)
    assert im.size[0] > 0 and im.size[1] > 0 and im.size[0] <= 1280 * 2


def test_a_layer_that_cannot_be_drawn_is_skipped_and_the_rest_are_in_the_film(d):
    open(os.path.join(d, "generations", "bad.png"), "wb").write(b"junk")
    Image.new("RGBA", (40, 40), (255, 0, 0, 255)).save(os.path.join(d, "generations", "ok.png"))
    json.dump({"overlays": [
        {"id": "a1", "kind": "text", "text": "Good title", "start": 0.5, "end": 2.5, "x": 0.5, "y": 0.5, "size": 0.1, "color": "#ffffff", "fade": 0.2, "enabled": True, "source": "manual"},
        {"id": "b2", "kind": "image", "file": "generations/bad.png", "name": "Broken logo", "start": 0.5, "end": 2.5, "x": 0.5, "y": 0.2, "width": 0.2, "fade": 0.2, "enabled": True, "source": "manual"},
        {"id": "c3", "kind": "image", "file": "generations/gone.png", "start": 0.5, "end": 2.5, "x": 0.5, "y": 0.2, "width": 0.2, "fade": 0.2, "enabled": True, "source": "manual"},
        {"id": "d4", "kind": "image", "file": "generations/ok.png", "name": "Red square", "start": 0.5, "end": 2.5, "x": 0.2, "y": 0.5, "width": 0.2, "fade": 0.2, "enabled": True, "source": "manual"}]},
        open(os.path.join(d, "overlays.json"), "w"))
    film = _film(d)
    before = os.path.getsize(film)
    r = O.burn(d, film, 320, 180, 24, 3.0)
    assert r["count"] == 2 and not r.get("error")                                    # the text and the red square
    assert sorted(x["id"] for x in r["skipped"]) == ["b2", "c3"] and "can't be read" in r["skipped"][0]["why"] + r["skipped"][1]["why"]
    assert os.path.getsize(film) != before and os.path.getsize(film) > 0
    import av
    with av.open(film) as c:
        frames = [f.to_ndarray(format="rgb24") for i, f in enumerate(c.decode(video=0)) if i == 36]
    assert frames[0][90 - 8:90 + 8, 64 - 8:64 + 8, 0].mean() > 200 and frames[0][90 - 8:90 + 8, 64 - 8:64 + 8, 1].mean() < 60       # the red square really is on the picture at 1.5 s
