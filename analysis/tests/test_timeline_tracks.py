"""Multiple B-roll tracks and composition (PR 2): order, opacity, size and place, fades, hide / solo / mute, B-roll sound, one description shared by the film and the screen. Real ffmpeg, fake takes."""
import json
import os
import re
import subprocess
import time

import pytest
from PIL import Image

from pulseframe_analysis import export, timeline
from tests.test_timeline import _clip, _job, _with_source, proj  # noqa: F401  (the same disposable project)

pytestmark = pytest.mark.integration


def _src(d, name, colour, audio=False):
    sid = timeline.add_source(d, name, f"{name} shown", 4.0)["source"]
    f = os.path.join(d, "generations", f"{sid}.mp4")
    if audio:
        subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color=c={colour}:s=320x180:r=24:d=4", "-f", "lavfi", "-i", "sine=frequency=880:duration=4", "-shortest",
                        "-pix_fmt", "yuv420p", "-c:v", "libx264", "-c:a", "aac", f], check=True)
    else:
        _clip(f, colour, 4)
    _job(d, sid, f"t{sid}", shot_id=sid, output=f"generations/{sid}.mp4")
    return sid


def _px(film, t, fx, fy, tmp):
    png = os.path.join(tmp, f"p{t}_{fx}_{fy}.png")
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", film, "-frames:v", "1", png], check=True)
    im = Image.open(png).convert("L")
    return im.getpixel((int(fx * (im.width - 1)), int(fy * (im.height - 1))))


def _vol(film, t):
    p = subprocess.run([export.ffmpeg(), "-hide_banner", "-ss", str(t), "-t", "1", "-i", film, "-af", "volumedetect", "-vn", "-f", "null", "-"], capture_output=True, text=True)
    return float(re.search(r"mean_volume: (-?[\d.]+) dB", p.stderr).group(1))


_n = [0]


def _film(d):
    _n[0] += 1       # a file of its own each time: the default name only changes once a minute
    return export.build(d, "youtube", size=(320, 180), force=True, name=f"film{_n[0]}")["path"]


def test_tracks_are_added_renamed_ordered_and_only_empty_ones_removed(proj):
    sid = _with_source(proj)
    t3 = timeline.add_track(proj, "  Top   layer ")["track"]
    assert t3 == "T3" and [x["name"] for x in timeline.state(proj)["tracks"]][-1] == "Top layer"
    timeline.set_track(proj, t3, name="Overlay")
    timeline.reorder_tracks(proj, ["T3", "T2"])
    assert [x["id"] for x in sorted(timeline.state(proj)["tracks"], key=lambda x: x["order"])] == ["T1", "T3", "T2"]
    with pytest.raises(SystemExit, match="every B-roll track"):
        timeline.reorder_tracks(proj, ["T2"])
    c = timeline.place(proj, sid, 1.0, 2.0, "T3")["clip"]
    with pytest.raises(SystemExit, match="still has clips"):
        timeline.remove_track(proj, "T3")
    timeline.remove(proj, c)
    timeline.remove_track(proj, "T3")
    with pytest.raises(SystemExit, match="main track"):
        timeline.remove_track(proj, "T1")
    with pytest.raises(SystemExit, match="Clips go on a B-roll track"):
        timeline.place(proj, sid, 1.0, 2.0, "T1")
    for _ in range(timeline.MAX_TRACKS):
        try:
            timeline.add_track(proj)
        except SystemExit as e:
            assert "as many tracks" in str(e)
            break


def test_the_main_track_cannot_be_hidden_soloed_or_given_b_roll_sound_settings(proj):
    for kw in ({"visible": False}, {"solo": True}, {"mute": False}):
        with pytest.raises(SystemExit):
            timeline.set_track(proj, "T1", **kw)
    with pytest.raises(SystemExit, match="cannot be set"):
        timeline.set_track(proj, "T2", colour="red")


def test_a_higher_track_covers_a_lower_one_and_the_covered_clip_is_not_decoded(proj, tmp_path):
    white, grey = _src(proj, "A", "white"), _src(proj, "B", "0x808080")
    timeline.add_track(proj)
    timeline.place(proj, white, 3.0, 2.0, "T2")
    timeline.place(proj, grey, 2.5, 3.0, "T3")
    lay = {x["track"]: x for x in timeline.resolve(proj)}
    assert lay["T2"]["covered"] is True and lay["T3"]["covered"] is False
    f = _film(proj)
    assert 100 < _px(f, 4.0, 0.5, 0.5, str(tmp_path)) < 150          # grey on top, never the white below it


def test_opacity_size_place_and_fades_show_in_the_film(proj, tmp_path):
    white = _src(proj, "A", "white")
    c = timeline.place(proj, white, 3.0, 3.0)["clip"]
    t = str(tmp_path)
    timeline.set_clip(proj, c, opacity=0.5)
    f = _film(proj)
    assert 100 < _px(f, 4.0, 0.5, 0.5, t) < 190                          # half white over the dark main picture
    timeline.set_clip(proj, c, opacity=1.0, scale=0.5, x=0.0, y=0.0)
    f = _film(proj)
    assert _px(f, 4.0, 0.5, 0.5, t) > 200 and _px(f, 4.0, 0.05, 0.05, t) < 90      # a half-size window in the middle, main picture in the corner
    timeline.set_clip(proj, c, scale=1.0, fade_in=0.5, fade_out=0.5)
    f = _film(proj)
    assert _px(f, 3.0, 0.5, 0.5, t) < 100 and _px(f, 4.5, 0.5, 0.5, t) > 200 and _px(f, 5.97, 0.5, 0.5, t) < 120   # up from the main picture, full, and away again


def test_bad_looks_and_too_long_fades_are_refused_with_a_reason(proj):
    c = timeline.place(proj, _src(proj, "A", "white"), 3.0, 2.0)["clip"]
    for kw, why in (({"opacity": 1.5}, "between 0 and 1"), ({"scale": 0}, "between"), ({"x": "left"}, "needs a number"), ({"fade_in": 1.5, "fade_out": 1.0}, "longer than the clip"), ({"zoom": 2}, "cannot be set")):
        with pytest.raises(SystemExit, match=why):
            timeline.set_clip(proj, c, **kw)
    assert timeline.state(proj)["clips"][0]["opacity"] == 1.0                 # nothing half-applied


def test_hiding_a_track_removes_its_picture_not_its_sound_and_solo_shows_only_that_track(proj, tmp_path):
    a, b = _src(proj, "A", "white", audio=True), _src(proj, "B", "0x808080")
    timeline.add_track(proj)
    timeline.place(proj, a, 3.0, 2.0, "T2")
    timeline.place(proj, b, 3.0, 2.0, "T3")
    timeline.set_track(proj, "T3", visible=False)
    assert [x["track"] for x in timeline.resolve(proj)] == ["T2"]
    timeline.set_track(proj, "T3", visible=True)
    timeline.set_track(proj, "T2", solo=True)
    assert [x["track"] for x in timeline.resolve(proj)] == ["T2"]
    timeline.set_track(proj, "T2", solo=False)
    muted = _film(proj)
    timeline.set_track(proj, "T2", mute=False, visible=False)
    loud = _film(proj)
    assert _px(loud, 4.0, 0.5, 0.5, str(tmp_path)) > 100 and _px(loud, 4.0, 0.5, 0.5, str(tmp_path)) < 150      # T2's picture is hidden: T3's grey shows
    assert _vol(loud, 3.5) > _vol(muted, 3.5) + 1                         # but T2's own sound is in the mix
    assert abs(_vol(loud, 1.0) - _vol(muted, 1.0)) < 0.5                  # and the song elsewhere is as it was
    from pulseframe_analysis import fit
    assert fit.media_seconds(loud, proj) == pytest.approx(8.0, abs=0.1)


def test_the_screen_reads_the_same_description_the_export_uses(proj, tmp_path):
    a = _src(proj, "A", "white")
    c = timeline.place(proj, a, 3.0, 2.0)["clip"]
    timeline.set_clip(proj, c, opacity=0.5, fade_in=0.25)
    comp = timeline.composition(proj)
    lay = comp["layers"][0]
    assert comp["timebase"] == {"num": 24, "den": 1} and lay["at"] == 72 and lay["len"] == 48 and lay["opacity"] == 0.5 and lay["fade_in"] == 6 and "file" not in lay
    assert [{k: v for k, v in r.items() if k != "file"} | {"has_file": True} for r in timeline.resolve(proj)] == comp["layers"]
    f = _film(proj)
    assert 100 < _px(f, 4.0, 0.5, 0.5, str(tmp_path)) < 190                # what the description says (half white) is what the film shows


def test_a_track_that_is_locked_refuses_every_clip_edit_and_moving_clips_to_it(proj):
    a = _src(proj, "A", "white")
    timeline.add_track(proj)
    c = timeline.place(proj, a, 1.0, 2.0, "T2")["clip"]
    timeline.set_locked(proj, "track", "T3", True)
    with pytest.raises(SystemExit, match="unlocked"):
        timeline.set_clip(proj, c, track="T3")
    timeline.set_locked(proj, "track", "T2", True)
    with pytest.raises(SystemExit, match="locked"):
        timeline.set_clip(proj, c, opacity=0.5)


def test_a_preview_window_keeps_looks_sound_and_the_fade_tail(proj, tmp_path):
    a = _src(proj, "A", "white", audio=True)
    c = timeline.place(proj, a, 2.0, 4.0)["clip"]
    timeline.set_clip(proj, c, fade_out=0.5)
    timeline.set_track(proj, "T2", mute=False)
    out = export.build(proj, "youtube", window=(3.0, 6.0), size=(320, 180), force=True)["path"]
    assert _px(out, 0.5, 0.5, 0.5, str(tmp_path)) > 200 and _vol(out, 1.0) > -40


def test_sixty_clips_on_three_tracks_export_and_report_the_time(proj, tmp_path):
    a = _src(proj, "A", "white")
    for _ in range(2):
        timeline.add_track(proj)
    t = timeline.load(proj)
    n = 0
    for tr in ("T2", "T3", "T4"):
        for i in range(20):
            n += 1
            t["clips"].append({"id": f"C{n:04d}", "track": tr, "source": a, "take": None, "at": 12 + i * 8, "src_in": 0, "src_out": 6, "rate": {"num": 1, "den": 1}, "opacity": 0.6, "scale": 0.4,
                               "x": (-0.3, 0.0, 0.3)[("T2", "T3", "T4").index(tr)], "y": 0.0, "fade_in": 0, "fade_out": 0, "name": "", "locked": False})
    timeline._write(os.path.join(proj, "timeline.json"), t)
    t0 = time.time()
    f = _film(proj)
    took = time.time() - t0
    print(f"60 clips, 3 tracks, 320x180, 8 s song: {took:.1f} s")
    assert os.path.exists(f) and took < 240
