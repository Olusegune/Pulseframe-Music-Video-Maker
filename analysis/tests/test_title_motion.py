"""Title motion, checked on real video: the pictures are drawn into a generated clip and measured frame by frame."""
import json
import os
import subprocess

import pytest
from PIL import Image

from pulseframe_analysis import overlays as O
from pulseframe_analysis.export import NO_WINDOW, ffmpeg

W, H, FPS = 320, 180, 12


def clip(path, color="0x303030", seconds=4):
    subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"color=c={color}:s={W}x{H}:r={FPS}:d={seconds}", "-pix_fmt", "yuv420p", str(path)],
                   check=True, creationflags=NO_WINDOW)


def frame(video, t, out):
    subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{t}", "-i", video, "-frames:v", "1", out], check=True, creationflags=NO_WINDOW)
    return Image.open(out).convert("L")


def bbox(im, lo=170):
    """Box around the bright pixels (the white title on the dark clip), or None."""
    mask = im.point(lambda v: 255 if v > lo else 0)
    return mask.getbbox()


def center(b):
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


@pytest.fixture
def made(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "song": "song.wav"}, open(d / "project.json", "w"))
    json.dump({"duration": 4.0, "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))

    def run(anim, start=1.0, end=3.5, **extra):
        for f in ("overlays.json",):
            if (d / f).exists():
                (d / f).unlink()
        O.add(str(d), {"kind": "text", "text": "TITLE", "start": start, "end": end, "x": 0.5, "y": 0.5, "size": 0.2, "fade": 0.3, "anim": anim, **extra})
        v = tmp_path / f"{anim}.mp4"
        clip(v)
        r = O.burn(str(d), str(v), W, H, fps=FPS, duration=4.0)
        assert not r.get("error"), r
        return str(v)
    return run, tmp_path


def at(video, tmp, t):
    return bbox(frame(video, t, str(tmp / f"f{t}.png")))


def test_a_plain_fade_appears_holds_still_and_goes(made):
    run, tmp = made
    v = run("fade")
    assert at(v, tmp, 0.5) is None and at(v, tmp, 3.9) is None                               # not before it starts, gone after it ends
    a, b = at(v, tmp, 1.6), at(v, tmp, 3.0)
    assert a and b and a == b                                                               # settled: it does not move


def test_rise_starts_lower_and_settles_into_place(made):
    run, tmp = made
    v = run("rise")
    early, late = at(v, tmp, 1.2), at(v, tmp, 2.6)
    assert early and late and center(early)[1] > center(late)[1] + 3 and abs(center(early)[0] - center(late)[0]) < 2


def test_drop_starts_higher_and_settles_into_place(made):
    run, tmp = made
    v = run("drop")
    early, late = at(v, tmp, 1.2), at(v, tmp, 2.6)
    assert early and late and center(early)[1] < center(late)[1] - 3


@pytest.mark.parametrize("anim,sign", [("slide_left", 1), ("slide_right", -1)])
def test_slides_come_in_from_the_side_and_settle(made, anim, sign):
    run, tmp = made
    v = run(anim)
    early, late = at(v, tmp, 1.2), at(v, tmp, 2.6)
    assert early and late and sign * (center(early)[0] - center(late)[0]) > 5 and abs(center(early)[1] - center(late)[1]) < 2


def test_zoom_in_grows_to_full_size_around_the_same_centre(made):
    run, tmp = made
    v = run("zoom_in")
    early, late = at(v, tmp, 1.2), at(v, tmp, 2.6)
    assert early and late and (early[2] - early[0]) < (late[2] - late[0]) - 4
    assert abs(center(early)[0] - center(late)[0]) < 3 and abs(center(early)[1] - center(late)[1]) < 3


def test_zoom_out_starts_big_and_settles(made):
    run, tmp = made
    v = run("zoom_out")
    early, late = at(v, tmp, 1.2), at(v, tmp, 2.6)
    assert early and late and (early[2] - early[0]) > (late[2] - late[0]) + 4


def test_a_slow_push_in_keeps_growing_all_the_way(made):
    run, tmp = made
    v = run("pushin")
    a, b, c = at(v, tmp, 1.5), at(v, tmp, 2.4), at(v, tmp, 3.1)
    wa, wb, wc = (x[2] - x[0] for x in (a, b, c))
    assert wa < wb < wc


def test_an_unknown_movement_is_refused_when_set_and_a_plain_fade_when_stored(made, tmp_path):
    run, _ = made
    d = str(tmp_path / "p")
    run("fade")
    with pytest.raises(SystemExit, match="movements in the list"):
        O.add(d, {"kind": "text", "text": "x", "start": 0, "end": 2, "anim": "spin"})
    assert O.motion("spin", 0, 2, 0.3, 10, 10, (50, 20), W, H) == ("", "x=10:y=10")              # a stored value nobody can set still draws safely


def test_a_colour_backdrop_and_a_cover_picture_fill_the_frame(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "song": "s.wav"}, open(d / "project.json", "w"))
    json.dump({"duration": 4.0, "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))
    fill = O.add(str(d), {"kind": "fill", "color": "#202060", "color2": "#aa3300", "start": 0, "end": 3, "cover": True})[0]
    png, size = O.render_png(str(d), fill, W, H)
    im = Image.open(png).convert("RGB")
    assert size == (W, H) and im.getpixel((10, 2))[2] > im.getpixel((10, H - 3))[2] and im.getpixel((10, H - 3))[0] > im.getpixel((10, 2))[0]    # a gradient from top to bottom
    pic = tmp_path / "wide.png"
    Image.new("RGB", (1000, 300), (200, 50, 50)).save(pic)
    cover = O.add(str(d), {"image": str(pic), "kind": "image", "cover": True, "start": 0, "end": 3, "anim": "pushin"})[-1]
    png, size = O.render_png(str(d), cover, W, H)
    assert size == (W, H)                                                                             # cropped to fill, never letterboxed
    assert O._position(cover, size, W, H) == (0, 0)
