"""Delivery: quality presets, platform profiles, the sound that is never touched, and the reframe filter. Real ffmpeg on tiny synthetic films; no provider, nothing paid."""
import itertools
import os
import subprocess

import numpy as np
import pytest
import soundfile as sf

from pulseframe_analysis import deliver, export

FF = export.ffmpeg()


def run(*args):
    p = subprocess.run([FF, "-hide_banner", "-loglevel", "error", "-y", *args], capture_output=True, text=True)
    assert p.returncode == 0, p.stderr


@pytest.fixture(scope="module")
def made(tmp_path_factory):
    d = tmp_path_factory.mktemp("deliver")
    t = np.arange(48000 * 2) / 48000
    tone = np.stack([0.5 * np.sin(2 * np.pi * 440 * t), 0.3 * np.sin(2 * np.pi * 660 * t)], axis=1)
    wav = str(d / "mix.wav")
    sf.write(wav, tone, 48000, subtype="PCM_24")
    film = str(d / "film.mp4")      # built the way the engine builds one: H.264 at 24 fps, AAC 320
    run("-f", "lavfi", "-i", "testsrc=size=640x360:rate=24:duration=2", "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k", "-t", "2", film)
    return {"dir": d, "film": film, "wav": wav, "tone": tone}


def test_every_platform_and_quality_points_at_something_real():
    p = deliver.profiles()
    for q in p["qualities"].values():
        assert q["audio"] in p["audio"]
        assert q["container"] in ("mp4", "mov")
    for pid, plat in p["platforms"].items():
        assert plat["quality"] in p["qualities"], pid
        assert plat["preset"] in set(export.PRESETS) | {"natural", "natural16"}, pid
        assert plat["note"], pid
    assert {"youtube", "youtube_shorts", "tiktok", "reels", "instagram_feed", "facebook", "cinematic", "presentation", "post"} <= set(p["platforms"])


def test_platform_shapes_follow_the_project():
    assert deliver.platform("post", "ultrawide")["preset"] == "ultrawide"
    assert deliver.platform("youtube", "vertical")["preset"] == "youtube"      # a vertical project is not YouTube's 16:9: the YouTube shape is used
    assert deliver.platform("youtube", "cinema")["preset"] == "cinema"
    assert deliver.platform("tiktok", "ultrawide")["preset"] == "vertical"


def test_unknown_names_are_refused_not_guessed():
    for bad in (lambda: deliver.resolve("huge"), lambda: deliver.resolve("small", "mp3"), lambda: deliver.platform("myspace", "youtube")):
        with pytest.raises(SystemExit):
            bad()


def test_nothing_levels_compresses_or_limits_the_music():
    for q, a in itertools.product(deliver.profiles()["qualities"], deliver.profiles()["audio"]):
        args = " ".join(deliver.plan("f.mp4", __file__, "o.mov", q, a, 10))
        for banned in ("-af", "-filter:a", "loudnorm", "acompressor", "alimiter", "dynaudnorm", "volume=", "-ar "):
            assert banned not in args, (q, a, banned)


def test_the_sound_does_not_depend_on_the_picture():
    for a in deliver.profiles()["audio"]:
        sound = set()
        for q in deliver.profiles()["qualities"]:
            args = deliver.plan("f.mp4", __file__, "o.mov", q, a, 10)
            sound.add(tuple(args[args.index("-c:a"):args.index("-c:a") + 4 if args[args.index("-c:a") + 1] == "aac" else args.index("-c:a") + 2]))
        assert len(sound) == 1, (a, sound)


def test_a_compressed_copy_is_encoded_from_the_soundtrack_not_from_the_films_aac():
    args = deliver.plan("f.mp4", __file__, "o.mp4", "medium", None, 10)
    assert args.count("-i") == 2 and __file__ in args and "1:a:0" in args
    assert "0:a:0" in deliver.plan("f.mp4", None, "o.mp4", "medium", None, 10)       # no soundtrack file: the film's own sound, said in the result


def test_estimates_grow_with_quality_and_say_a_range():
    sizes = [deliver.estimate(1920, 1080, 180, q) for q in ("small", "medium", "large", "master")]
    assert [s["high_mb"] for s in sizes] == sorted(s["high_mb"] for s in sizes)
    assert all(s["low_mb"] < s["high_mb"] for s in sizes)
    assert sizes[3]["container"] == "mov" and sizes[3]["video_codec"] == "ProRes 422 HQ" and sizes[0]["container"] == "mp4"
    assert deliver.estimate(3840, 2160, 180, "medium")["high_mb"] > sizes[1]["high_mb"]
    assert deliver.estimate(1920, 1080, 180, "small", "pcm24")["container"] == "mov"          # lossless sound goes in a .mov


def test_each_quality_makes_the_file_it_says_and_the_film_is_untouched(made):
    film = made["film"]
    before = (os.path.getsize(film), os.path.getmtime(film))
    want = deliver.probe(film)["seconds"]
    got = {}
    for q in ("small", "medium", "large", "master"):
        r = deliver.make(film, made["wav"], q, None, 2.0)
        got[q] = (r, deliver.probe(r["path"]))
    assert got["large"][0]["same_as_film"] and got["large"][0]["path"] == film
    assert got["small"][1]["video"] == "h264" and got["small"][1]["audio"] == "aac" and got["small"][0]["path"].endswith("film - Small.mp4")
    assert got["medium"][1]["video"] == "h264" and got["medium"][1]["audio"] == "aac"
    assert got["master"][1]["video"] == "prores" and got["master"][1]["audio"] == "pcm_s24le" and got["master"][0]["path"].endswith("film - Master.mov")
    assert got["master"][0]["audio_from"] == "the soundtrack file"
    for q, (r, info) in got.items():
        assert abs(info["seconds"] - want) <= 2 / 24, q                    # the length and so the sync are kept
        assert (info["w"], info["h"]) == (640, 360), q
    assert (os.path.getsize(film), os.path.getmtime(film)) == before
    again = deliver.make(film, made["wav"], "master", None, 2.0)               # a name already there is never replaced
    assert again["path"].endswith("film - Master (2).mov") and os.path.exists(got["master"][0]["path"])


def test_the_master_keeps_the_soundtrack_sample_for_sample(made):
    r = deliver.make(made["film"], made["wav"], "master", "pcm24", 2.0)
    out = str(made["dir"] / "decoded.wav")
    run("-i", r["path"], "-vn", "-c:a", "pcm_s24le", out)
    back, rate = sf.read(out, dtype="float64")
    assert rate == 48000
    n = min(len(back), len(made["tone"]))
    assert n >= 48000 * 2 - 1024
    assert np.max(np.abs(back[:n] - made["tone"][:n])) < 1e-5                # 24-bit: the same samples, not a re-encode


def test_pcm_in_a_small_copy_goes_in_a_mov(made):
    r = deliver.make(made["film"], made["wav"], "small", "pcm24", 2.0)
    assert r["path"].endswith(".mov") and deliver.probe(r["path"])["audio"] == "pcm_s24le"


def _halves(tmp):
    left = str(tmp / "halves.mp4")
    run("-f", "lavfi", "-i", "color=c=red:size=320x360:rate=24:duration=1", "-f", "lavfi", "-i", "color=c=blue:size=320x360:rate=24:duration=1", "-filter_complex", "[0][1]hstack", "-pix_fmt", "yuv420p", left)
    return left


def _frame(path, tmp, name):
    out = str(tmp / f"{name}.png")
    run("-i", path, "-frames:v", "1", out)
    from PIL import Image
    return Image.open(out).convert("RGB")


def test_reframe_places_the_crop_and_blur_keeps_the_whole_picture(made):
    src = _halves(made["dir"])
    frames = {}
    for name, (fit, focus) in {"left": ("fill", 0.0), "right": ("fill", 1.0), "blur": ("blur", 0.5)}.items():
        out = str(made["dir"] / f"{name}.mp4")
        run("-i", src, "-vf", deliver.reframe_filter(360, 640, fit, focus) + ",format=yuv420p", "-frames:v", "1", out)
        frames[name] = _frame(out, made["dir"], name)
    assert all(f.size == (360, 640) for f in frames.values())
    mid = lambda f: f.getpixel((180, 320))
    assert mid(frames["left"])[0] > 200 and mid(frames["left"])[2] < 60           # the left of the picture is red
    assert mid(frames["right"])[2] > 200 and mid(frames["right"])[0] < 60         # the right is blue
    # blur: the whole picture is in the frame, the red half left of centre and the blue half right of it
    row = [frames["blur"].getpixel((x, 320)) for x in (20, 340)]
    assert row[0][0] > 150 and row[1][2] > 150
    assert frames["blur"].getpixel((180, 20)) != (0, 0, 0)                         # the bars are filled, not black
    with pytest.raises(SystemExit):
        deliver.reframe_filter(360, 640, "stretch")


def test_the_export_command_knows_the_delivery_choices():
    assert export.deliver_qualities() == ["small", "medium", "large", "master"]


@pytest.mark.integration
def test_a_real_export_through_the_command_line_makes_the_master_and_a_reframed_vertical(tmp_path, capsys):
    """The sample project exported with real ffmpeg: the Master file holds ProRes and 24-bit PCM, keeps the film's length, and the vertical blur reframe has the asked-for size."""
    import json
    from pulseframe_analysis import sample
    d = tmp_path / "s"
    d.mkdir()
    sample.make_song(str(d / "song.wav"))
    json.dump({"title": "Try", "song": "song.wav"}, open(d / "project.json", "w"))
    sample.finish(str(d))
    r = export.build(str(d), "youtube", size=(320, 180))
    m = deliver.make(r["path"], r["audio_source"], "master", None, r["duration"])
    info = deliver.probe(m["path"])
    assert info["video"] == "prores" and info["audio"] == "pcm_s24le" and (info["w"], info["h"]) == (320, 180)
    assert abs(info["seconds"] - deliver.probe(r["path"])["seconds"]) <= 2 / 24
    assert os.path.exists(r["audio_source"]) and r["audio_source"].endswith(".wav")      # the master's sound comes from the soundtrack file
    v = export.build(str(d), "vertical", size=(180, 320), fit="blur", focus=0.5)
    assert (deliver.probe(v["path"])["w"], deliver.probe(v["path"])["h"]) == (180, 320)
