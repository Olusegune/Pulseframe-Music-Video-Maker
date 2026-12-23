"""Editing on the song's grid: rolling edits of the cut between two shots, snapping to the song's marks, reverse and freeze, undo, and that the film's length and the master audio never change.

Part of this is pure (numbers and files), part runs the bundled ffmpeg on small clips to prove that an edit really changes the exported picture where it should and nowhere else."""
import json
import os
import subprocess
import wave

import pytest
from PIL import Image

from pulseframe_analysis import editing as ED, export as E, media

pytestmark = pytest.mark.integration

COLOURS = {"S01-01": "0x202020", "S01-02": "0x808080", "S02-01": "0xe0e0e0"}


def ff(*args):
    subprocess.run([E.ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", *args], check=True, creationflags=E.NO_WINDOW)


def probe_seconds(path):
    r = subprocess.run([E.ffmpeg(), "-hide_banner", "-i", path], capture_output=True, text=True, creationflags=E.NO_WINDOW)
    h, m, s = next(l for l in r.stderr.splitlines() if "Duration" in l).split("Duration:")[1].split(",")[0].strip().split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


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
    json.dump({"duration": 6.0, "sections": [{"start": 0.0, "end": 3.0, "label": "A"}, {"start": 3.0, "end": 6.0, "label": "B"}], "beats": [round(0.5 * i, 3) for i in range(12)],
               "downbeats": [0.0, 2.0, 4.0], "lyrics": [{"text": "x", "start": 2.6, "end": 3.4}]}, open(d / "songmap.json", "w"))
    sc = lambda n, ids: {"number": n, "heading": f"SCENE {n}", "start": ids[0][1], "end": ids[-1][1] + 2.0,
                         "shots": [{"id": i, "scene": n, "number": k, "start": s, "end": s + 2.0, "beats": ["x"], "performers": []} for k, (i, s) in enumerate(ids, 1)]}
    json.dump({"scenes": [sc(1, [("S01-01", 0.0), ("S01-02", 2.0)]), sc(2, [("S02-01", 4.0)])]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    for sid, col in COLOURS.items():
        clip = tmp_path / f"{sid}.mp4"
        ff("-f", "lavfi", "-i", f"color=c={col}:s=320x180:r=24:d=3", "-pix_fmt", "yuv420p", str(clip))
        media.import_media(str(d), sid, str(clip))
    return str(d)


def plan(d):
    return json.load(open(os.path.join(d, "production.json")))


def times(d):
    return {sh["id"]: (sh["start"], sh["end"]) for sc in plan(d)["scenes"] for sh in sc["shots"]}


def pixel(video, t, tmp_path, name):
    out = str(tmp_path / f"{name}.png")
    ff("-ss", str(t), "-i", video, "-frames:v", "1", out)
    return Image.open(out).convert("RGB").getpixel((160, 90))


def fade_clip(d, tmp_path, sid="S01-01"):
    """A take that goes from black to white over three seconds, so what time it shows can be told from its brightness."""
    clip = tmp_path / f"fade_{sid}.mp4"
    ff("-f", "lavfi", "-i", "color=c=white:s=320x180:r=24:d=3,fade=t=in:st=0:d=3", "-pix_fmt", "yuv420p", str(clip))
    media.import_media(d, sid, str(clip))


# ---------------------------------------------------------------- rolling edits

def test_the_cuts_between_neighbours_are_listed_with_the_length_of_each_side(film):
    c = ED.cuts(film)
    assert [(x["left"], x["right"], x["at"]) for x in c] == [("S01-01", "S01-02", 2.0), ("S01-02", "S02-01", 4.0)]
    assert c[0]["left_s"] == 2.0 and c[0]["right_s"] == 2.0


def test_a_rolling_edit_moves_both_shots_together_and_the_length_between_them_is_unchanged(film):
    ED.move_cut(film, "S01-01", "S01-02", 2.5, snap=False)
    t = times(film)
    assert t["S01-01"] == (0.0, 2.5) and t["S01-02"] == (2.5, 4.0) and t["S02-01"] == (4.0, 6.0)
    assert t["S01-02"][1] - t["S01-01"][0] == 4.0                      # what the two shots held between them is the same
    assert plan(film)["scenes"][0]["end"] == 4.0 and plan(film)["scenes"][1]["start"] == 4.0          # same scene: its edges do not move


def test_a_cut_between_two_scenes_moves_the_scenes_edges_with_it(film):
    ED.move_cut(film, "S01-02", "S02-01", 3.5, snap=False)
    scenes = plan(film)["scenes"]
    assert scenes[0]["end"] == 3.5 and scenes[1]["start"] == 3.5 and times(film)["S01-02"] == (2.0, 3.5)


def test_a_cut_lands_on_a_whole_frame_and_never_leaves_a_shot_under_half_a_second(film):
    ED.move_cut(film, "S01-01", "S01-02", 2.3333, snap=False)
    assert abs(times(film)["S01-01"][1] * 24 - round(times(film)["S01-01"][1] * 24)) < 1e-3
    ED.move_cut(film, "S01-01", "S01-02", 0.0, snap=False)
    assert times(film)["S01-01"] == (0.0, 0.5)
    ED.move_cut(film, "S01-01", "S01-02", 99, snap=False)
    assert times(film)["S01-02"] == (3.5, 4.0)


def test_only_neighbours_can_have_their_cut_moved_and_bad_numbers_are_refused(film):
    with pytest.raises(SystemExit, match="neighbours"):
        ED.move_cut(film, "S01-01", "S02-01", 3.0)
    with pytest.raises(SystemExit, match="neighbours"):
        ED.move_cut(film, "S01-02", "S01-01", 3.0)
    with pytest.raises(SystemExit, match="not in the film"):
        ED.move_cut(film, "S01-01", "S09-09", 3.0)
    for bad in ("soon", None, float("nan"), float("inf")):
        with pytest.raises(SystemExit, match="in seconds"):
            ED.move_cut(film, "S01-01", "S01-02", bad)


def test_snapping_takes_a_cut_to_the_nearest_mark_of_the_song_within_a_quarter_second(film):
    ED.move_cut(film, "S01-01", "S01-02", 2.58, snap=True)             # the lyric line starts at 2.6 and a beat falls at 2.5; the nearer one wins
    assert times(film)["S01-01"][1] == pytest.approx(2.6, abs=0.02)
    ED.move_cut(film, "S01-01", "S01-02", 2.9, snap=True)              # 0.1 from the section start at 3.0
    assert times(film)["S01-01"][1] == 3.0
    kinds = {p["kind"] for p in ED.grid_points(film)}
    assert kinds == {"beat", "downbeat", "section", "line"}
    assert ED.snap_to(1.1, [{"t": 3.0, "kind": "beat"}]) == (1.1, None)    # nothing near: left where it is


def test_stepping_goes_to_the_next_mark_before_or_after_and_says_when_there_is_none(film):
    ED.step_cut(film, "S01-01", "S01-02", +1, "beat")
    assert times(film)["S01-01"][1] == 2.5
    ED.step_cut(film, "S01-01", "S01-02", -1, "downbeat")
    assert times(film)["S01-01"][1] == 2.0
    ED.step_cut(film, "S01-01", "S01-02", +1, "frame")
    assert times(film)["S01-01"][1] == pytest.approx(2 + 1 / 24, abs=1e-3)
    ED.move_cut(film, "S01-01", "S01-02", 3.5, snap=False)
    with pytest.raises(SystemExit, match="no further mark"):
        ED.step_cut(film, "S01-01", "S01-02", +1, "phrase")
    with pytest.raises(SystemExit, match="beat, a bar"):
        ED.step_cut(film, "S01-01", "S01-02", +1, "century")


# ---------------------------------------------------------------- undo

def test_undo_and_redo_put_a_cut_back_and_forward_and_a_new_edit_ends_the_redo(film):
    with pytest.raises(SystemExit, match="nothing to undo"):
        ED.undo(film)
    ED.move_cut(film, "S01-01", "S01-02", 2.5, snap=False)
    ED.move_cut(film, "S01-01", "S01-02", 3.0, snap=False)
    assert ED.undo(film)["can_redo"] is True and times(film)["S01-01"][1] == 2.5
    ED.undo(film)
    assert times(film)["S01-01"] == (0.0, 2.0) and times(film)["S01-02"] == (2.0, 4.0)
    assert ED.redo(film)["cuts"][0]["at"] == 2.5
    ED.move_cut(film, "S01-01", "S01-02", 1.5, snap=False)
    assert ED.state(film)["can_redo"] is False
    with pytest.raises(SystemExit, match="nothing to do again"):
        ED.redo(film)


def test_undo_does_not_overwrite_a_cut_that_has_been_moved_again_by_something_else(film):
    ED.move_cut(film, "S01-01", "S01-02", 2.5, snap=False)
    p = plan(film)                                                    # something else (the Director, a custom frame) moves the cut
    p["scenes"][0]["shots"][0]["end"] = 3.0
    p["scenes"][0]["shots"][1]["start"] = 3.0
    json.dump(p, open(os.path.join(film, "production.json"), "w"))
    with pytest.raises(SystemExit, match="moved again"):
        ED.undo(film)
    assert times(film)["S01-01"][1] == 3.0
    assert ED.state(film)["can_undo"] is True                         # nothing was lost from the record


# ---------------------------------------------------------------- the recipe

def test_a_recipe_keeps_only_reverse_and_freeze_inside_their_limits():
    assert ED.clean_recipe({"reverse": True, "freeze": {"where": "end", "seconds": 99}, "bogus": 1, "speed": 9}, 2.0) == {"reverse": True, "freeze": {"where": "end", "seconds": 1.75}}
    assert ED.clean_recipe({"reverse": "yes", "freeze": {"where": "middle", "seconds": 1}}) == {}
    assert ED.clean_recipe({"freeze": {"where": "start", "seconds": float("nan")}}) == {} and ED.clean_recipe("junk") == {}
    assert ED.clean_recipe({"freeze": {"where": "end", "seconds": 0.01}}) == {}


def test_a_recipe_is_set_changed_and_cleared_one_undoable_step_each(film):
    ED.set_recipe(film, "S01-01", reverse=True)
    s = ED.set_recipe(film, "S01-01", freeze={"where": "end", "seconds": 0.8})
    assert s["recipes"]["S01-01"] == {"reverse": True, "freeze": {"where": "end", "seconds": 0.8}}
    assert ED.set_recipe(film, "S01-01", reverse=False)["recipes"]["S01-01"] == {"freeze": {"where": "end", "seconds": 0.8}}
    assert ED.undo(film)["recipes"]["S01-01"]["reverse"] is True
    assert ED.clear_recipe(film, "S01-01")["recipes"] == {}
    assert ED.set_recipe(film, "S01-01")["revision"] == ED.state(film)["revision"]              # nothing asked, nothing changed
    with pytest.raises(SystemExit, match="not in the film"):
        ED.set_recipe(film, "S09-09", reverse=True)


def test_a_project_that_was_never_edited_has_no_record_and_no_recipe(film):
    assert not os.path.exists(ED._path(film)) and ED.recipe_for(film, "S01-01") == {} and ED.state(film)["recipes"] == {}
    assert not os.path.exists(ED._path(film))


def test_a_record_from_a_newer_version_is_refused_and_a_damaged_one_reads_as_empty(film):
    os.makedirs(ED.root(film))
    json.dump({"schema": 9}, open(ED._path(film), "w"))
    with pytest.raises(SystemExit, match="newer Pulseframe"):
        ED.state(film)
    open(ED._path(film), "w").write("[" * 100000)
    assert ED.state(film)["recipes"] == {}


# ---------------------------------------------------------------- the film

def test_the_exported_film_keeps_its_length_and_the_cut_really_moves(film, tmp_path):
    plain = E.build(film, "preview")
    before = probe_seconds(plain["path"])
    assert pixel(plain["path"], 2.5, tmp_path, "p25")[0] > 100                     # 2.5 s is in the second shot (mid grey)
    ED.move_cut(film, "S01-01", "S01-02", 3.0, snap=False)
    moved = E.build(film, "preview")
    assert probe_seconds(moved["path"]) == pytest.approx(before, abs=0.05)         # the film is exactly as long as the song
    assert pixel(moved["path"], 2.5, tmp_path, "m25")[0] < 60                      # 2.5 s now belongs to the first shot (dark)
    assert pixel(moved["path"], 3.5, tmp_path, "m35")[0] > 100                     # and the second shot still starts later
    assert pixel(moved["path"], 5.0, tmp_path, "m5") == pixel(plain["path"], 5.0, tmp_path, "p5")      # the shots after are untouched
    ED.undo(film)
    assert pixel(E.build(film, "preview")["path"], 2.5, tmp_path, "back")[0] > 100


def test_reverse_plays_the_take_backwards_and_only_for_that_shot(film, tmp_path):
    fade_clip(film, tmp_path)
    plain = E.build(film, "preview")
    start_plain = pixel(plain["path"], 0.1, tmp_path, "a")[0]
    ED.set_recipe(film, "S01-01", reverse=True)
    rev = E.build(film, "preview")
    assert start_plain < 60 and pixel(rev["path"], 0.1, tmp_path, "b")[0] > start_plain + 80      # the black-to-white take now starts bright
    assert pixel(rev["path"], 3.0, tmp_path, "c") == pixel(plain["path"], 3.0, tmp_path, "d")     # another shot is the same as before
    assert probe_seconds(rev["path"]) == pytest.approx(probe_seconds(plain["path"]), abs=0.05)


def test_a_freeze_at_the_end_holds_the_last_picture_and_the_shot_keeps_its_slot(film, tmp_path):
    fade_clip(film, tmp_path)
    plain = E.build(film, "preview")
    late_plain = pixel(plain["path"], 1.9, tmp_path, "late")[0]
    ED.set_recipe(film, "S01-01", freeze={"where": "end", "seconds": 1.5})
    frozen = E.build(film, "preview")
    held, mid = pixel(frozen["path"], 1.9, tmp_path, "h")[0], pixel(frozen["path"], 1.0, tmp_path, "m")[0]
    assert abs(held - mid) <= 4 and held < late_plain - 40                         # it stopped moving, and stopped earlier than the take would have
    assert probe_seconds(frozen["path"]) == pytest.approx(probe_seconds(plain["path"]), abs=0.05)


def test_a_freeze_at_the_start_holds_the_first_picture_first(film, tmp_path):
    fade_clip(film, tmp_path)
    ED.set_recipe(film, "S01-01", freeze={"where": "start", "seconds": 1.0})
    v = E.build(film, "preview")
    a, b = pixel(v["path"], 0.2, tmp_path, "s1")[0], pixel(v["path"], 0.8, tmp_path, "s2")[0]
    assert abs(a - b) <= 4 and pixel(v["path"], 1.9, tmp_path, "s3")[0] > a + 20       # still, then it plays


def test_the_master_audio_is_the_same_before_and_after_every_edit(film, tmp_path):
    def audio(path, name):
        out = str(tmp_path / f"{name}.wav")
        ff("-i", path, "-vn", "-ac", "1", "-ar", "22050", out)
        return open(out, "rb").read()
    base = audio(E.build(film, "preview")["path"], "a0")
    ED.move_cut(film, "S01-01", "S01-02", 3.0, snap=False)
    ED.set_recipe(film, "S01-02", reverse=True, freeze={"where": "end", "seconds": 0.5})
    assert audio(E.build(film, "preview")["path"], "a1") == base


def test_the_door_speaks_json_and_refuses_an_unknown_action(film, capsys):
    assert ED.main(["state", film]) == 0 and json.loads(capsys.readouterr().out.splitlines()[-1])["data"]["revision"] == 0
    assert ED.main(["move_cut", film, "--data", json.dumps({"left": "S01-01", "right": "S01-02", "to": 2.5, "snap": False})]) == 0
    assert ED.main(["move_cut", film, "--data", json.dumps({"left": "S01-01", "right": "S02-01", "to": 2.5})]) == 1 and "neighbours" in capsys.readouterr().out
    with pytest.raises(SystemExit, match="Unknown"):
        ED.run(film, "explode", {})
    assert set(ED.ACTIONS) == {"state", "move_cut", "step_cut", "set_recipe", "clear_recipe", "switch_takes", "undo", "redo"}


def test_a_hostile_record_cannot_put_a_nonsense_cut_into_the_plan_or_break_the_export(film):
    ED.move_cut(film, "S01-01", "S01-02", 2.5, snap=False)
    cur = json.load(open(ED._path(film)))
    for bad in (1e9, -5, float("nan"), "soon", None, 0.1):                       # 0.1 would leave S01-01 under half a second
        cur["history"][-1]["before"] = bad
        json.dump(cur, open(ED._path(film), "w"))
        with pytest.raises(SystemExit):
            ED.undo(film)
        assert times(film)["S01-01"] == (0.0, 2.5) and times(film)["S01-02"] == (2.5, 4.0)       # the plan was not touched
    cur["history"][-1]["before"] = 2.0
    cur["history"][-1]["after"] = float("nan")                                   # a nan 'after' must not defeat the check that the cut is still as it was left
    json.dump(cur, open(ED._path(film), "w"))
    with pytest.raises(SystemExit):
        ED.undo(film)


def test_a_hostile_revision_number_reads_as_zero_and_the_recipe_still_reaches_the_export(film):
    ED.set_recipe(film, "S01-01", reverse=True)
    for bad in ("1e999", "NaN", "-1", "999999999999999"):
        text = open(ED._path(film)).read()
        rec = json.loads(text)
        open(ED._path(film), "w").write(json.dumps({**rec, "revision": 0}).replace('"revision": 0', f'"revision": {bad}'))
        assert ED.load(film)["revision"] == 0 and ED.recipe_for(film, "S01-01") == {"reverse": True}


def test_undoing_a_recipe_for_a_shot_that_is_gone_or_has_a_freeze_longer_than_its_slot_is_refused_or_cut_down(film):
    ED.set_recipe(film, "S01-01", freeze={"where": "end", "seconds": 1.0})
    rec = json.load(open(ED._path(film)))
    rec["history"][-1]["shot"] = "S09-09"
    json.dump(rec, open(ED._path(film), "w"))
    with pytest.raises(SystemExit, match="not in the film"):
        ED.undo(film)
    rec["history"][-1]["shot"] = "S01-01"
    rec["history"][-1]["before"] = {"freeze": {"where": "end", "seconds": 30}}
    json.dump(rec, open(ED._path(film), "w"))
    s = ED.undo(film)
    assert s["recipes"].get("S01-01", {}).get("freeze", {"seconds": 0})["seconds"] <= 1.75


def test_undo_puts_a_cut_back_exactly_even_when_it_was_not_on_a_frame(film):
    p = plan(film)
    p["scenes"][0]["shots"][0]["end"] = 2.0137
    p["scenes"][0]["shots"][1]["start"] = 2.0137
    json.dump(p, open(os.path.join(film, "production.json"), "w"))
    ED.move_cut(film, "S01-01", "S01-02", 2.5, snap=False)
    ED.undo(film)
    assert times(film)["S01-01"][1] == 2.0137 and times(film)["S01-02"][0] == 2.0137
