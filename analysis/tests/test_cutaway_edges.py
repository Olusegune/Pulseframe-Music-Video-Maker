"""Cutaways must not show a frame of the picture underneath at their edges."""
import subprocess

from pulseframe_analysis import export, timeline


def _ff(args):
    subprocess.run([export.ffmpeg(), "-nostdin", "-v", "error", "-y", *args], check=True)


def _clip(at, length, **kw):
    return {"at": at, "len": length, "src_in": 0, "scale": 1.0, "opacity": 1.0, "x": 0.0, "y": 0.0, "fade_in": 0, "fade_out": 0, **kw}


def test_a_cutaway_shows_every_one_of_its_frames(tmp_path):
    main = str(tmp_path / "main.mp4")
    _ff(["-f", "lavfi", "-i", "color=red:s=64x64:r=24", "-frames:v", "640", "-c:v", "libx264", "-pix_fmt", "yuv420p", main])
    for at, n in ((599, 30), (1, 10), (100, 48)):        # 599 / 24 s was written a tick early and lost its last frame
        piece, out = str(tmp_path / "piece.mp4"), str(tmp_path / "out.mp4")
        _ff(["-f", "lavfi", "-i", "color=blue:s=64x64:r=24", "-frames:v", str(n), "-c:v", "libx264", "-pix_fmt", "yuv420p", piece])
        parts, _ = timeline._look(_clip(at, n), 1, 64, 64, 0)
        _ff(["-i", main, "-i", piece, "-filter_complex", parts[0] + ";" + parts[1].replace("{last}", "0:v"), "-map", "[o1]", "-c:v", "libx264", "-pix_fmt", "yuv420p", out])
        raw = subprocess.run([export.ffmpeg(), "-v", "error", "-i", out, "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        assert [i for i in range(len(raw) // 3) if raw[3 * i + 2] > 128] == list(range(at, at + n))


def test_a_gap_of_a_frame_or_two_is_closed():
    a, b = _clip(100, 30), _clip(132, 30, src_in=10)
    one, two = timeline.close_slivers([a, b], {163})
    assert (one["at"], one["len"]) == (100, 32)          # up to the next cutaway
    assert (two["at"], two["len"]) == (132, 31)          # up to the cut of the film
    late = timeline.close_slivers([_clip(101, 30, src_in=10)], {100})[0]
    assert (late["at"], late["len"], late["src_in"]) == (100, 31, 9)


def test_longer_gaps_fades_and_small_clips_are_left_alone():
    for c in (_clip(103, 30), _clip(101, 30, fade_in=6), _clip(101, 30, scale=0.5), _clip(101, 30, opacity=0.5)):
        assert timeline.close_slivers([c], {100})[0] == c
