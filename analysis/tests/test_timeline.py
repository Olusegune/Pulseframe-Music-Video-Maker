"""B-roll clips (PR 1): a source shot is directed and made like any shot; a clip lays it over the main sequence. Real ffmpeg for the export checks, fake takes, no provider, no key, no money."""
import json
import os
import subprocess
import time

import pytest
from PIL import Image

from pulseframe_analysis import export, guardian, media, timeline

pytestmark = pytest.mark.integration


def _clip(path, colour, seconds=4):
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color=c={colour}:s=320x180:r=24:d={seconds}", "-pix_fmt", "yuv420p", "-c:v", "libx264", str(path)], check=True)


def _job(d, sid, name, **kw):
    now = int(time.time())
    j = {"id": name, "shot_id": sid, "plan": "production", "state": "ready", "kind": "video", "provider": "fal", "model": "test/model", "output": f"generations/{name}.mp4",
         "created": now, "updated": now, **kw}
    p = os.path.join(d, "jobs.json")
    jobs = json.load(open(p))
    jobs["jobs"].append(j)
    json.dump(jobs, open(p, "w"))
    return j


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "Song"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"title": "Song", "song": "song.wav"}))
    (d / "songmap.json").write_text(json.dumps({"duration": 8.0, "bpm": 120, "downbeats": [0, 2, 4, 6], "sections": [{"start": 0, "end": 4, "label": "INTRO"}, {"start": 4, "end": 8, "label": "CHORUS"}]}))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    media.plan_from_song(str(d), bars=1)
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=8", str(d / "song.wav")], check=True)
    os.makedirs(d / "generations")
    _clip(d / "generations" / "main.mp4", "0x203040", 8)
    for sid in [s["id"] for sc in json.load(open(d / "production.json"))["scenes"] for s in sc["shots"]]:
        j = _job(str(d), sid, f"m_{sid}", output="generations/main.mp4")
    return str(d)


def _with_source(d, with_take=True):
    sid = timeline.add_source(d, "Rain on glass", "Rain running down a window at night", 4.0)["source"]
    if with_take:
        _clip(os.path.join(d, "generations", "b.mp4"), "white", 4)
        _job(d, sid, "bt", output="generations/b.mp4")
    return sid


def _luma(film, t, tmp):
    png = os.path.join(tmp, f"f{t}.png")
    subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", film, "-frames:v", "1", png], check=True)
    im = Image.open(png).convert("L").resize((16, 9))
    return sum(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()) / 144


def test_reading_a_project_without_b_roll_writes_nothing(proj):
    assert timeline.state(proj)["clips"] == []
    assert not os.path.exists(os.path.join(proj, "timeline.json")) and not os.path.exists(os.path.join(proj, "broll.json"))
    assert timeline.has_broll(proj) is False


def test_a_source_shot_is_not_in_the_main_sequence(proj):
    before = open(os.path.join(proj, "production.json"), "rb").read()
    sid = _with_source(proj)
    assert open(os.path.join(proj, "production.json"), "rb").read() == before
    assert sid.startswith("B") and timeline.source(proj, sid)["track"] == "T2"


def test_placing_moving_trimming_splitting_removing_never_touch_the_source_or_its_takes(proj):
    sid = _with_source(proj)
    src0, jobs0 = json.dumps(timeline.source(proj, sid), sort_keys=True), open(os.path.join(proj, "jobs.json")).read()
    c = timeline.place(proj, sid, 2.0, 3.0)["clip"]
    timeline.move(proj, c, 3.0)
    timeline.trim(proj, c, head_s=0.5)
    s = timeline.split(proj, c, 4.5)
    st = {x["id"]: x for x in timeline.state(proj)["clips"]}
    assert st[s["left"]]["at_s"] == 3.5 and st[s["right"]]["at_s"] == 4.5
    assert st[s["left"]]["seconds"] + st[s["right"]]["seconds"] == pytest.approx(2.5)
    assert st[s["right"]]["src_in"] == st[s["left"]]["src_out"]          # together they show exactly what the one clip showed
    timeline.remove(proj, s["left"])
    timeline.remove(proj, s["right"])
    assert json.dumps(timeline.source(proj, sid), sort_keys=True) == src0 and open(os.path.join(proj, "jobs.json")).read() == jobs0
    assert timeline.state(proj)["clips"] == [] and timeline.state(proj)["sources"][0]["used"] is False


def test_clips_on_one_track_cannot_overlap_or_leave_the_song(proj):
    sid = _with_source(proj)
    timeline.place(proj, sid, 2.0, 2.0)
    with pytest.raises(SystemExit, match="cannot overlap"):
        timeline.place(proj, sid, 3.0, 2.0)
    with pytest.raises(SystemExit, match="inside the song"):
        timeline.place(proj, sid, 7.5, 2.0)
    with pytest.raises(SystemExit, match="inside the song"):
        timeline.place(proj, sid, -1.0, 2.0)


def test_a_locked_clip_or_track_refuses_every_edit(proj):
    sid = _with_source(proj)
    c = timeline.place(proj, sid, 1.0, 2.0)["clip"]
    timeline.set_locked(proj, "clip", c, True)
    for call in (lambda: timeline.move(proj, c, 2.0), lambda: timeline.trim(proj, c, 0.2), lambda: timeline.split(proj, c, 2.0), lambda: timeline.remove(proj, c)):
        with pytest.raises(SystemExit, match="locked"):
            call()
    timeline.set_locked(proj, "clip", c, False)
    timeline.set_locked(proj, "track", "T2", True)
    with pytest.raises(SystemExit, match="locked"):
        timeline.place(proj, sid, 5.0, 1.0)
    with pytest.raises(SystemExit, match="locked"):
        timeline.move(proj, c, 2.0)


def test_a_clip_cannot_show_more_of_a_take_than_exists(proj):
    sid = _with_source(proj)
    c = timeline.place(proj, sid, 1.0, 4.0)["clip"]
    with pytest.raises(SystemExit, match="only 4.00 s"):
        timeline.trim(proj, c, tail_s=-1.0)


def test_duplicate_placement_shares_the_source_and_an_independent_copy_does_not(proj):
    sid = _with_source(proj)
    c = timeline.place(proj, sid, 0.5, 2.0)["clip"]
    dup = timeline.duplicate_placement(proj, c, 3.0)
    assert dup["same_source"] == sid and len(timeline.source_shots(proj)) == 1
    cp = timeline.independent_copy(proj, c, 5.5)
    assert cp["new_source"] != sid and len(timeline.source_shots(proj)) == 2
    out = timeline.set_source_direction(proj, cp["new_source"], description="A completely different thing")
    assert out["clips_changed"] == [cp["clip"]]
    assert "different" not in json.dumps(timeline.source(proj, sid))
    out = timeline.set_source_direction(proj, sid, lighting="cold")
    assert sorted(out["clips_changed"]) == sorted([c, dup["clip"]]) and "Source-wide" in out["scope"]
    assert not any(j["shot_id"] == cp["new_source"] for j in json.load(open(os.path.join(proj, "jobs.json")))["jobs"])      # a copy starts with no takes or approvals


def test_a_source_that_a_clip_uses_cannot_be_removed(proj):
    sid = _with_source(proj)
    c = timeline.place(proj, sid, 1.0, 2.0)["clip"]
    with pytest.raises(SystemExit, match="still uses"):
        timeline.remove_source(proj, sid)
    timeline.remove(proj, c)
    timeline.remove_source(proj, sid)


def test_undo_goes_back_one_edit_at_a_time(proj):
    sid = _with_source(proj)
    c = timeline.place(proj, sid, 1.0, 2.0)["clip"]
    timeline.move(proj, c, 4.0)
    assert timeline.undo(proj)["undone"].startswith("moved")
    assert timeline.state(proj)["clips"][0]["at_s"] == 1.0
    timeline.undo(proj)
    assert timeline.state(proj)["clips"] == []
    with pytest.raises(SystemExit, match="nothing to undo"):
        timeline.undo(proj)


def test_a_new_take_does_not_replace_the_approved_one(proj):
    from pulseframe_analysis import library
    sid = _with_source(proj)
    library.set_shot(proj, sid, approved="bt")
    _clip(os.path.join(proj, "generations", "b2.mp4"), "red", 4)
    _job(proj, sid, "b2", output="generations/b2.mp4", created=int(time.time()) + 100)
    jobs = json.load(open(os.path.join(proj, "jobs.json")))["jobs"]
    assert library.chosen_take(proj, sid, "production", jobs, library.shot_state(proj))["id"] == "bt"


def test_the_render_queue_sees_b_roll_shots_but_the_plan_on_disk_is_unchanged(proj):
    from pulseframe_analysis import render
    sid = _with_source(proj)
    before = open(os.path.join(proj, "production.json"), "rb").read()
    _, plan = render._load_plan(proj)
    assert any(s["id"] == sid for sc in plan["scenes"] for s in sc["shots"])
    assert open(os.path.join(proj, "production.json"), "rb").read() == before


def test_the_film_shows_the_b_roll_only_while_its_clip_plays_and_the_song_is_whole(proj, tmp_path):
    sid = _with_source(proj)
    timeline.place(proj, sid, 3.0, 2.0)
    out = export.build(proj, "youtube", size=(320, 180), force=True)["path"]
    t = str(tmp_path)
    assert _luma(out, 4.0, t) > 200                      # inside the clip: the white B-roll
    assert _luma(out, 1.5, t) < 90 and _luma(out, 6.0, t) < 90          # outside: the main picture
    from pulseframe_analysis import fit
    dur = fit.media_seconds(out, proj)
    assert dur == pytest.approx(8.0, abs=0.1)


def test_a_cutaway_with_only_a_picture_shows_that_picture_not_a_card_of_words(proj, tmp_path):
    from pulseframe_analysis import guardian
    sid = _with_source(proj, with_take=False)
    Image.new("RGB", (320, 180), (255, 255, 255)).save(os.path.join(proj, "generations", "pic.png"))
    _job(proj, sid, "pic", kind="image", output="generations/pic.png")
    timeline.place(proj, sid, 1.0, 2.0)
    layer = timeline.resolve(proj)[0]
    assert layer["kind"] == "image" and layer["file"].endswith("pic.png") and layer["motion"] == "zoom_in"
    assert timeline.state(proj)["clips"][0]["take"] == "none"            # it is still not a video, and nothing counts it as one
    assert "broll_still" in {f["code"] for f in guardian.check(proj)["findings"]}
    film = export.build(proj, "preview")["path"]
    assert _luma(film, 2.0, str(tmp_path)) > 200, "the white picture should fill the frame while the clip is on"


def test_a_clip_whose_take_is_missing_stays_and_shows_a_slate(proj, tmp_path):
    sid = _with_source(proj, with_take=False)
    c = timeline.place(proj, sid, 3.0, 2.0)["clip"]
    assert timeline.state(proj)["clips"][0]["take"] == "none" and timeline.resolve(proj)[0]["kind"] == "slate"
    out = export.build(proj, "youtube", size=(320, 180), force=True)["path"]
    assert os.path.exists(out) and any(x["id"] == c for x in timeline.state(proj)["clips"])


def test_a_preview_window_inside_a_clip_shows_the_rest_of_it(proj, tmp_path):
    sid = _with_source(proj)
    timeline.place(proj, sid, 2.0, 4.0)
    out = export.build(proj, "youtube", window=(3.0, 5.0), size=(320, 180), force=True)["path"]
    assert _luma(out, 0.5, str(tmp_path)) > 200


def test_hundreds_of_clips_are_listed_and_resolved_quickly(proj):
    sid = _with_source(proj, with_take=False)
    t = timeline.load(proj)
    t["clips"] = [{"id": f"C{i:04d}", "track": "T2", "source": sid, "take": None, "at": i * 6, "src_in": 0, "src_out": 6, "rate": {"num": 1, "den": 1}, "opacity": 1.0, "name": "", "locked": False} for i in range(1, 201)]
    timeline._write(os.path.join(proj, "timeline.json"), t)
    t0 = time.time()
    assert len(timeline.state(proj)["clips"]) == 200 and len(timeline.resolve(proj)) == 200
    assert time.time() - t0 < 5


def test_a_damaged_timeline_is_refused_and_left_alone(proj):
    _with_source(proj)
    open(os.path.join(proj, "timeline.json"), "w").write("{not json")
    with pytest.raises(SystemExit, match="cannot be read"):
        timeline.load(proj)
    assert open(os.path.join(proj, "timeline.json")).read() == "{not json"
    t = {"schema": 1, "timebase": {"num": 30, "den": 1}, "tracks": [], "clips": []}
    json.dump(t, open(os.path.join(proj, "timeline.json"), "w"))
    with pytest.raises(SystemExit, match="frame rate"):
        timeline.load(proj)


def test_the_export_guardian_reports_b_roll_clips_with_no_take_or_no_shot(proj):
    from pulseframe_analysis import guardian
    sid = _with_source(proj, with_take=False)
    timeline.place(proj, sid, 3.0, 2.0)
    f = {x["code"]: x for x in guardian.check(proj)["findings"]}
    assert f["broll_no_take"]["level"] == "warn"
    b = json.load(open(os.path.join(proj, "broll.json")))
    b["scenes"][0]["shots"] = []                                   # the shot vanished from under the clip
    json.dump(b, open(os.path.join(proj, "broll.json"), "w"))
    f = {x["code"]: x for x in guardian.check(proj)["findings"]}
    assert f["broll_source_missing"]["level"] == "error"
    open(os.path.join(proj, "timeline.json"), "w").write("{bad")
    assert any(x["code"] == "timeline_unreadable" for x in guardian.check(proj)["findings"])


def test_a_production_plan_read_by_the_job_runner_includes_b_roll_shots(proj):
    """A queued job names its plan ("production" when the project was never directed); the runner re-reads that file and must still find a B-roll shot (it said 'Shot B01-01 not found.')."""
    from pulseframe_analysis import render
    sid = _with_source(proj, with_take=False)
    plan = render._with_broll(proj, render._read(os.path.join(proj, "production.json"), {}))
    assert sid in [s["id"] for sc in plan["scenes"] for s in sc["shots"]]
    on_disk = render._read(os.path.join(proj, "production.json"), {})
    assert sid not in [s["id"] for sc in on_disk["scenes"] for s in sc["shots"]]           # in memory only


def test_a_provider_error_that_is_a_list_is_reported_not_crashed_on():
    from pulseframe_analysis import render

    class R:
        status_code = 400
        text = "[]"
        def json(self): return [{"error": {"message": "API key not valid"}}]
    assert render._err_text(R()).startswith("400:")


def test_a_shot_hidden_by_a_cutaway_is_reported_and_its_whole_take_can_be_shown(proj):
    shot = json.load(open(os.path.join(proj, "production.json")))["scenes"][0]["shots"][0]
    length = shot["end"] - shot["start"]
    cover = _with_source(proj)
    assert not timeline.seen(proj, shot["id"])["mostly_hidden"]
    timeline.place(proj, cover, shot["start"], length * 0.75)
    view = timeline.seen(proj, shot["id"])
    assert view["seen_s"] == pytest.approx(length * 0.25, abs=0.1)
    if length * 0.75 >= timeline.HIDDEN_MIN_S:
        assert view["mostly_hidden"] and "shot_hidden" in [f["code"] for f in guardian.check(proj)["findings"]]
    done = timeline.show_whole(proj, shot["id"])
    assert done["at_s"] == pytest.approx(view["first_s"]) and done["seconds"] > view["seen_s"]
    assert "shot_hidden" not in [f["code"] for f in guardian.check(proj)["findings"]]
    with pytest.raises(SystemExit, match="already"):
        timeline.show_whole(proj, shot["id"])


def test_the_phone_copy_is_small_and_never_replaces_a_file(tmp_path):
    film = tmp_path / "Film.mp4"
    _clip(film, "navy", 2)
    first, second = export.phone_copy(str(film)), export.phone_copy(str(film))
    assert first.endswith("Film - phone.mp4") and second.endswith("Film - phone (2).mp4") and os.path.getsize(first) > 0
    assert not list(tmp_path.glob("*.making.mp4"))

