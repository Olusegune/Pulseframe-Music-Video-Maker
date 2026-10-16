"""The export validator and the footage-loss regression, with real ffmpeg.

The take is 4 s: green until 2.8 s, then red. Its shot lasts 2 s. Shown from its first picture (what every export did before take windows) the red never appears, no frame count
fails, and nothing says a thing: that silence is the bug (Exit Plan: a hug and a child vanishing at the end of a take). These tests keep it from coming back: the end of such a take is
shown by default when the shot's action resolves at the end, and a shot that loses footage with no decision recorded is named by the validator."""
import json
import os
import subprocess
import time

import pytest
from PIL import Image

from pulseframe_analysis import export, export_validate, fit, media

pytestmark = [pytest.mark.regression, pytest.mark.integration]


def _green_then_red(path, seconds=4.0, switch=2.8):
    """Green until `switch`, then red. The picture also carries a pattern that changes every 1/8 s, so the Guardian can tell which part of the take a frame comes from."""
    lum = "mod(floor(X/40)*83+floor(Y/45)*57+floor(T*8)*131,200)+30"
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"nullsrc=s=320x180:r=24:d={seconds},format=yuv420p,"
                    f"geq=lum='{lum}':cb='if(lt(T,{switch}),60,110)':cr='if(lt(T,{switch}),60,240)'", "-c:v", "libx264", "-crf", "12", str(path)], check=True)


def _project(tmp_path, beats=None, take=True):
    d = tmp_path / "Song"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"title": "Song", "song": "song.wav"}))
    (d / "songmap.json").write_text(json.dumps({"duration": 8.0, "bpm": 120, "downbeats": [0, 2, 4, 6],
                                                "sections": [{"start": 0, "end": 4, "label": "INTRO"}, {"start": 4, "end": 8, "label": "CHORUS"}]}))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    media.plan_from_song(str(d), bars=1)
    if beats:
        plan = json.loads((d / "production.json").read_text())
        for sc in plan["scenes"]:
            for sh in sc["shots"]:
                sh["beats"], sh["visual_prompt"] = [beats], beats
        (d / "production.json").write_text(json.dumps(plan))
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=8", str(d / "song.wav")], check=True)
    os.makedirs(d / "generations")
    if take:
        _green_then_red(d / "generations" / "S01-01__a.mp4")
        now = int(time.time())
        job = {"id": "a", "shot_id": "S01-01", "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "model": "test/model",
               "output": "generations/S01-01__a.mp4", "created": now, "updated": now, "shot_start": 0.0, "shot_end": 2.0}
        (d / "jobs.json").write_text(json.dumps({"jobs": [job]}))
    return str(d)


def _colour_at(film, t, tmp_path):
    png = str(tmp_path / f"c{t}.png")
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", film, "-frames:v", "1", png], check=True)
    r, g, b = Image.open(png).convert("RGB").getpixel((160, 90))
    return "red" if r - g > 50 else "green" if g - r > 20 else "other"


def _check(result, cid):
    return next(c for c in result["validation"]["checks"] if c["id"] == cid)


def test_the_old_filter_loses_the_red_and_nothing_notices(tmp_path):
    """The reproduction: the same filter the export used before take windows, for a 2 s slot at 24 fps (48 frames) with the clip held at its end."""
    clip, out = tmp_path / "t.mp4", tmp_path / "o.mp4"
    _green_then_red(clip)
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-i", str(clip), "-vf", "tpad=stop_mode=clone:stop=-1", "-frames:v", "48", str(out)], check=True)
    n = subprocess.run([export.ffmpeg(), "-i", str(out), "-map", "0:v:0", "-c", "copy", "-f", "null", "-"], capture_output=True, text=True).stderr
    assert "frame=   48" in n or "frame=48" in n.replace(" ", "")                # the frame count is exactly right ...
    assert all(_colour_at(str(out), t, tmp_path) == "green" for t in (0.1, 1.0, 1.9))      # ... and the red, the last 1.2 s of the take, never appears


def test_a_shot_that_loses_footage_with_no_decision_is_named(tmp_path):
    d = _project(tmp_path)
    r = export.build(d, "preview")
    lost = _check(r, "lost")
    assert lost["status"] == "warn" and "no decision" in lost["summary"]
    assert [s["shot"] for s in lost["details"] if not s["decision"]] == ["S01-01"]
    assert r["validation"]["undecided_shots"] == ["S01-01"] and r["validation"]["lost_s"] == pytest.approx(2.0, abs=0.1)
    assert _colour_at(r["path"], 1.5, tmp_path) == "green"                            # the start of the take, as before


def test_an_action_that_resolves_at_the_end_shows_the_end_of_the_take_by_default(tmp_path):
    d = _project(tmp_path, beats="Young Sege hugs older Sege and vanishes into light.")
    r = export.build(d, "preview")
    assert _colour_at(r["path"], 1.9, tmp_path) == "red"                              # the payoff is on screen
    lost = _check(r, "lost")
    assert lost["status"] == "pass" and lost["details"][0]["decision"] == "auto_end"   # the footage before the window is left out, and the decision is recorded
    assert [_check(r, c)["status"] for c in ("duration", "ledger", "picture", "frozen", "sync")] == ["pass"] * 5      # (the other shots of the song have no take: the media check says so)


def test_the_default_can_be_switched_off_for_a_project(tmp_path):
    d = _project(tmp_path, beats="She walks away and vanishes.")
    p = json.load(open(os.path.join(d, "project.json")))
    json.dump({**p, "take_default": "start"}, open(os.path.join(d, "project.json"), "w"))
    assert _colour_at(export.build(d, "preview")["path"], 1.9, tmp_path) == "green"


def test_a_window_you_chose_is_a_recorded_decision(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "head"})
    r = export.build(d, "preview")
    lost = _check(r, "lost")
    assert lost["status"] == "pass" and lost["details"][0]["decision"] == "chosen"


def test_the_report_is_written_and_every_check_runs(tmp_path):
    d = _project(tmp_path, beats="He exits.")
    r = export.build(d, "preview")
    v = r["validation"]
    assert [c["id"] for c in v["checks"]] == ["duration", "ledger", "lost", "picture", "black", "frozen", "media", "sync"]
    assert _check(r, "duration")["status"] == "pass" and _check(r, "ledger")["status"] == "pass" and _check(r, "sync")["status"] == "pass"
    assert _check(r, "picture")["status"] == "pass"
    saved = json.load(open(os.path.join(os.path.dirname(r["path"]), "export_report.json")))
    assert saved["film"] == os.path.basename(r["path"]) and len(saved["checks"]) == 8 and saved["shots"][0]["shot"] == "S01-01"


def test_a_shot_without_a_take_is_listed_as_a_card(tmp_path):
    d = _project(tmp_path, take=False)
    m = _check(export.build(d, "preview"), "media")
    assert m["status"] == "warn" and "S01-01" in [x["shot"] for x in m["details"]]


def test_a_piece_with_the_wrong_number_of_frames_fails_the_ledger(tmp_path):
    part = tmp_path / "p.mp4"
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=64x64:r=24:d=1", str(part)], check=True)
    c = export_validate.check_ledger([{"shot": "S01-01", "planned": 48, "part": str(part)}], 2.0, 24)
    assert c["status"] == "fail" and c["details"] == [{"shot": "S01-01", "planned": 48, "found": 24}]


def test_sound_that_starts_late_fails_the_sync_check(tmp_path):
    d = _project(tmp_path)
    late = tmp_path / "late.mp4"
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=64x64:r=24:d=8", "-i", os.path.join(d, "song.wav"),
                    "-af", "adelay=500|500", "-shortest", str(late)], check=True)
    assert export_validate.check_sync(d, str(late), 24, False)["status"] == "fail"
    assert export_validate.check_sync(d, str(late), 24, True)["status"] == "skip"


def test_the_command_line_validates_a_film_that_exists(tmp_path, capsys):
    d = _project(tmp_path, beats="He exits.")
    film = export.build(d, "preview")["path"]
    assert export_validate.main([d, film]) == 0
    out = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert out["event"] == "result" and out["data"]["status"] in ("pass", "warn")


def test_a_transition_covers_the_start_of_the_incoming_shot_but_never_shortens_it(tmp_path):
    """Suspected in the review, now measured: the dissolve is laid over the first frames of the incoming shot (at most half a second, or half the shot), so the film is exactly as long as
    the plan and nothing is shifted, but the first moments of the incoming window show the previous picture fading out. That is why the default window for a shot that resolves at the end
    matters: the covered part is the start of the window, not the payoff."""
    d = _project(tmp_path)
    plan = json.loads(open(os.path.join(d, "production.json")).read())
    second = sorted((sh for sc in plan["scenes"] for sh in sc["shots"]), key=lambda s: s["start"])[1]
    _green_then_red(os.path.join(d, "generations", "second.mp4"), 4.0, 0.0001)               # red from its first picture
    now = int(time.time())
    jobs = json.load(open(os.path.join(d, "jobs.json")))
    jobs["jobs"].append({"id": "b", "shot_id": second["id"], "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "model": "test/model",
                         "output": "generations/second.mp4", "created": now, "updated": now, "shot_start": second["start"], "shot_end": second["end"]})
    json.dump(jobs, open(os.path.join(d, "jobs.json"), "w"))
    fit.set_fit(d, ["S01-01", second["id"]], {"mode": "head"})
    from pulseframe_analysis import library
    library.set_shot(d, second["id"], transition="dissolve")
    r = export.build(d, "preview")
    s = second["start"]
    assert _colour_at(r["path"], s + 0.02, tmp_path) in ("green", "other")                 # the first frames still show the previous shot's last picture
    assert _colour_at(r["path"], s + 0.9, tmp_path) == "red"                               # and its own picture is there once the dissolve has finished
    assert _check(r, "ledger")["status"] == "pass" and _check(r, "duration")["status"] == "pass"       # nothing was shifted or shortened
