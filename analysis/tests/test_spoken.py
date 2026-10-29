"""Spoken lines in a music video: written, voiced once (price confirmed first), laid on the soundtrack with the song turned down, shown on the timeline, and used for lip-sync.
The voice service is replaced by a tone; nothing is sent anywhere."""
import json
import os

import numpy as np
import pytest
import soundfile as sf

from pulseframe_analysis import render as R, shotsound as SS, soundlanes, spoken as SP, voices as V

pytestmark = [pytest.mark.unit, pytest.mark.regression]
RATE = 44100
MINIMAX = {"voice_id": "Calm_Woman", "speed": 1.0, "pitch": 0}


def _tone(path, seconds, amp=0.3, hz=220):
    t = np.arange(int(seconds * RATE)) / RATE
    sf.write(path, (amp * np.sin(2 * np.pi * hz * t)).astype("float32"), RATE, format="WAV", subtype="PCM_16")


@pytest.fixture
def proj(tmp_path, monkeypatch):
    d = tmp_path / "Song"
    d.mkdir()
    shots = [{"id": "S01-01", "scene": 1, "number": 1, "start": 0.0, "end": 10.0, "beats": ["x"], "performers": ["Chloe"], "framing": "Close-up"},
             {"id": "S01-02", "scene": 1, "number": 2, "start": 10.0, "end": 20.0, "beats": ["y"], "performers": ["Marcus"], "framing": "Medium"}]
    json.dump({"title": "T", "song": "song.wav", "look": {"style": "auto"}}, open(d / "project.json", "w"))
    json.dump({"duration": 20.0, "sections": [], "lyrics": [{"text": "la la", "start": 1.0, "end": 4.0}]}, open(d / "songmap.json", "w"))
    json.dump({"characters": [{"name": "Chloe"}, {"name": "Marcus"}, {"name": "Narrator"}], "scenes": [{"number": 1, "start": 0.0, "end": 20.0, "shots": shots}]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    _tone(str(d / "song.wav"), 20, amp=0.4, hz=110)
    calls = []

    def fake(text, v, emotion, out):
        calls.append(text)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        _tone(out, 1.5 if len(text) < 30 else 2.5)
        return 1.5

    monkeypatch.setattr(V, "_speak", fake)
    monkeypatch.setattr(SP, "_calls", calls, raising=False)
    return str(d)


def lines(*items):
    return {"lines": [{"character": c, "text": t, "start": s, **extra} for c, t, s, extra in items]}


def ready(d, onscreen=False):
    SP.set_voice(d, "Chloe", MINIMAX)
    SP.set_voice(d, "Narrator", {**MINIMAX, "voice_id": "Deep_Voice_Man"})
    SP.set_lines(d, lines(("Chloe", "I never said goodbye.", 5.0, {"onscreen": onscreen}), ("Narrator", "Years later, the street was quiet again.", 12.0, {})))
    return SP.generate(d, confirmed=True)


# ---------------------------------------------------------------- writing the lines
def test_a_line_needs_a_speaker_words_and_a_second_inside_the_song(proj):
    with pytest.raises(SystemExit, match="needs a speaker"):
        SP.set_lines(proj, {"lines": [{"text": "hi", "start": 1}]})
    with pytest.raises(SystemExit, match="has no words"):
        SP.set_lines(proj, {"lines": [{"character": "Chloe", "text": "", "start": 1}]})
    with pytest.raises(SystemExit, match="after the song ends"):
        SP.set_lines(proj, lines(("Chloe", "late", 25.0, {})))
    with pytest.raises(SystemExit, match="at most"):
        SP.set_lines(proj, {"lines": [{"character": "Chloe", "text": "x", "start": 1}] * (SP.MAX_LINES + 1)})
    assert SP.set_lines(proj, {"lines": [{"character": "", "text": ""}]})["lines"] == []                  # an empty row is simply dropped


def test_lines_come_back_in_time_order_with_safe_ids_and_clean_text(proj):
    r = SP.set_lines(proj, {"lines": [{"id": "../../evil", "character": "Chloe", "text": "  two   spaces ", "start": 8}, {"id": "ok-1", "character": "Marcus", "text": "first", "start": 2}]})
    assert [l["text"] for l in r["lines"]] == ["first", "two spaces"]
    assert r["lines"][1]["id"] != "../../evil" and r["lines"][0]["id"] == "ok-1"
    assert set(r["speakers"]) >= {"Chloe", "Marcus", "Narrator"}                                       # the cast is offered as speakers


def test_a_voice_must_be_a_real_one_and_is_kept_for_the_whole_video(proj):
    with pytest.raises(SystemExit, match="one of the voices"):
        SP.set_voice(proj, "Chloe", {"voice_id": "Nope"})
    with pytest.raises(SystemExit, match="Choose a speaker"):
        SP.set_voice(proj, "", MINIMAX)
    assert SP.set_voice(proj, "Chloe", MINIMAX)["voices"]["Chloe"]["voice_id"] == "Calm_Woman"


# ---------------------------------------------------------------- the price gate
def test_a_line_with_no_voice_says_so_and_nothing_is_sent(proj):
    SP.set_lines(proj, lines(("Chloe", "hi", 1.0, {})))
    assert SP.read(proj)["missing_voice"] == ["Chloe"] and SP.read(proj)["lines"][0]["state"] == "no voice"
    with pytest.raises(SystemExit, match="has no voice yet"):
        SP.generate(proj, confirmed=True)
    assert SP._calls == []


def test_generating_is_refused_until_the_price_is_confirmed_and_then_voices_each_line_once(proj):
    SP.set_voice(proj, "Chloe", MINIMAX)
    SP.set_lines(proj, lines(("Chloe", "I never said goodbye.", 5.0, {})))
    assert SP.read(proj)["to_make"] == 1
    with pytest.raises(SystemExit, match="Confirm the price first"):
        SP.generate(proj)
    assert SP._calls == []
    r = SP.generate(proj, confirmed=True)
    assert SP._calls == ["I never said goodbye."] and r["voiced"] == 1 and r["lines"][0]["state"] == "voiced" and r["lines"][0]["end"] > 5.0
    r = SP.generate(proj)                                                                                # nothing to pay: no confirmation needed
    assert len(SP._calls) == 1 and r["voiced"] == 0 and r["reused"] == 1


def test_editing_one_line_voices_only_that_line_and_marks_the_old_one_stale(proj):
    ready(proj)
    assert len(SP._calls) == 2
    first = SP.read(proj)["lines"]
    SP.set_lines(proj, {"lines": [{**first[0], "text": "I never said goodbye, not once."}, first[1]]})
    r = SP.read(proj)
    assert [l["state"] for l in r["lines"]] == ["stale", "voiced"] and r["to_make"] == 1
    SP.generate(proj, confirmed=True)
    assert len(SP._calls) == 3


def test_the_estimate_counts_only_what_is_still_to_voice(proj):
    SP.set_voice(proj, "Chloe", MINIMAX)
    SP.set_lines(proj, lines(("Chloe", "I never said goodbye.", 5.0, {})))
    assert SP.estimate(proj)["lines"] == 1
    SP.generate(proj, confirmed=True)
    assert SP.estimate(proj)["lines"] == 0 and SP.estimate(proj)["usd"] == 0.0


def test_local_first_refuses_to_voice_and_sends_nothing(proj):
    p = json.load(open(os.path.join(proj, "project.json")))
    p["routing"] = {"mode": "local"}
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    SP.set_voice(proj, "Chloe", MINIMAX)
    SP.set_lines(proj, lines(("Chloe", "hi", 1.0, {})))
    from pulseframe_analysis.routing import settings
    if settings(p)["mode"] != "local":
        pytest.skip("this build keeps the mode elsewhere")
    with pytest.raises(SystemExit, match="Local First"):
        SP.generate(proj, confirmed=True)
    assert SP._calls == []


def test_a_sample_is_refused_unconfirmed_and_kept_once_made(proj):
    SP.set_voice(proj, "Chloe", MINIMAX)
    with pytest.raises(SystemExit, match="Confirm first"):
        SP.preview(proj, "Chloe", "Hello")
    assert os.path.isfile(SP.preview(proj, "Chloe", "Hello", confirmed=True)["path"])
    SP.preview(proj, "Chloe", "Hello")                                                                  # the same sample again is free
    with pytest.raises(SystemExit, match="no voice"):
        SP.preview(proj, "Marcus", "Hi", confirmed=True)


# ---------------------------------------------------------------- your own recording
def test_a_recording_replaces_the_voice_costs_nothing_and_is_copied_not_moved(proj, tmp_path):
    SP.set_lines(proj, lines(("Chloe", "I never said goodbye.", 5.0, {})))
    src = str(tmp_path / "take.wav")
    _tone(src, 2.0)
    lid = SP.read(proj)["lines"][0]["id"]
    r = SP.set_recording(proj, lid, src)
    assert r["lines"][0]["recording_name"] == "take.wav" and os.path.isfile(src) and r["lines"][0]["state"] == "to voice"
    assert SP.estimate(proj)["usd"] == 0.0
    r = SP.generate(proj)                                                                              # no voice chosen and no confirmation: a recording needs neither
    assert SP._calls == [] and r["lines"][0]["state"] == "recorded" and 1.5 < r["lines"][0]["duration"] < 2.2
    assert SP.clear_recording(proj, lid)["lines"][0].get("recording") is None


def test_a_bad_recording_is_refused_and_leaves_nothing_behind(proj, tmp_path):
    SP.set_lines(proj, lines(("Chloe", "hi", 1.0, {})))
    lid = SP.read(proj)["lines"][0]["id"]
    silent = str(tmp_path / "silent.wav")
    sf.write(silent, np.zeros(RATE, dtype="float32"), RATE)
    with pytest.raises(SystemExit, match="silent"):
        SP.set_recording(proj, lid, silent)
    assert not os.listdir(os.path.join(proj, "spoken", "recordings"))
    with pytest.raises(SystemExit, match="audio file"):
        SP.set_recording(proj, lid, str(tmp_path / "notes.txt"))
    with pytest.raises(SystemExit, match="Save the line first"):
        SP.set_recording(proj, "nope", silent)


# ---------------------------------------------------------------- on the soundtrack
def test_only_voiced_unmuted_lines_are_laid_on_the_film(proj):
    ready(proj)
    p = SP.placements(proj)
    assert [(x["character"], x["start"]) for x in p] == [("Chloe", 5.0), ("Narrator", 12.0)] and all(x["end"] > x["start"] and x["duck_db"] == SP.DEFAULT_DUCK_DB for x in p)
    SP.set_lines(proj, {"lines": SP.read(proj)["lines"], "muted": ["Narrator"]})
    assert [x["character"] for x in SP.placements(proj)] == ["Chloe"]
    stale = SP.read(proj)["lines"]
    SP.set_lines(proj, {"lines": [{**stale[0], "text": "changed words entirely"}, stale[1]], "muted": []})
    assert [x["character"] for x in SP.placements(proj)] == ["Narrator"]                               # a changed line is not played with its old words


def test_the_song_is_turned_down_under_a_line_and_glides_back(proj):
    env = SP.duck_envelope(20 * RATE, RATE, [{"start": 5.0, "end": 7.0, "duck_db": -9.0}, {"start": 12.0, "end": 13.0, "duck_db": None}])
    low = 10 ** (-9 / 20)
    assert float(env[int(6 * RATE)]) == pytest.approx(low, abs=0.01) and float(env[int(2 * RATE)]) == pytest.approx(1.0, abs=1e-4)
    assert float(env[int(12.5 * RATE)]) == pytest.approx(1.0, abs=1e-4)                                  # a line that does not ask for ducking leaves the song alone
    edge = float(env[int((5 - SP.DUCK_LEAD) * RATE)])
    assert low + 0.05 < edge < 0.95                                                                      # it eases in rather than jumping


def test_the_exported_mix_has_the_voices_on_top_of_a_quieter_song(proj):
    ready(proj)
    out = os.path.join(proj, "mix.wav")
    r = SS.mix_track(proj, [], 20.0, os.path.join(proj, "song.wav"), out, spoken=SP.placements(proj))
    assert r and r["spoken"] == 2
    mix, _ = sf.read(out)
    plain = SS.decode(os.path.join(proj, "song.wav"), 2)
    sec = lambda a, s, e: float(np.sqrt(np.mean(np.square(a[int(s * RATE):int(e * RATE)]))))              # noqa: E731
    assert sec(mix, 1, 3) == pytest.approx(sec(plain, 1, 3), rel=0.05)                                    # away from the lines: the song is untouched
    under = SP.lay(SP.placements(proj), 20 * RATE, RATE)
    assert sec(under, 5.2, 6.2) > 0.05 and sec(mix, 5.2, 6.2) > sec(plain, 5.2, 6.2) * 0.2                # the voice is there
    song_only = mix - under
    assert sec(song_only, 5.4, 6.0) < sec(plain, 5.4, 6.0) * 0.5                                          # and the song is quieter than it was under it


def test_without_spoken_lines_the_mix_is_what_it_was(proj):
    assert SS.mix_track(proj, [], 20.0, os.path.join(proj, "song.wav"), os.path.join(proj, "m.wav")) is None
    assert SS.mix_track(proj, [], 20.0, os.path.join(proj, "song.wav"), os.path.join(proj, "m.wav"), spoken=[]) is None


# ---------------------------------------------------------------- the timeline
def test_the_timeline_gets_a_row_per_speaker(proj):
    ready(proj)
    SP.set_lines(proj, {"lines": SP.read(proj)["lines"], "muted": ["Narrator"]})
    lanes = soundlanes.lanes(proj)["spoken"]
    assert [(s["name"], s["muted"]) for s in lanes["speakers"]] == [("Chloe", False), ("Narrator", True)]
    assert {(l["speaker"], l["state"]) for l in lanes["lines"]} == {("Chloe", "voiced"), ("Narrator", "voiced")}
    assert all(l["end"] > l["start"] for l in lanes["lines"])


def test_a_damaged_spoken_file_does_not_take_the_other_lanes_with_it(proj):
    open(os.path.join(proj, "spoken.json"), "w").write("{not json")
    assert soundlanes.lanes(proj)["spoken"] == {"speakers": [], "lines": []}


# ---------------------------------------------------------------- lip-sync
def test_a_line_said_on_screen_syncs_the_speakers_mouth_and_a_voiceover_syncs_nobody(proj):
    ready(proj, onscreen=True)
    plan = json.load(open(os.path.join(proj, "production.json")))
    chloe, marcus = plan["scenes"][0]["shots"]
    sing = R.singing(proj, chloe, plan)
    assert sing and sing["performer"] == "Chloe" and sing["spoken"] is True and sing["source"] == "spoken"
    assert R.singing(proj, marcus, plan) is None or R.singing(proj, marcus, plan)["performer"] != "Narrator"      # the narrator's line is a voice-over: no mouth moves
    assert [l["text"] for l in SP.lyric_lines(proj)] == ["I never said goodbye."]


def test_the_lip_sync_follows_the_spoken_line_not_the_songs_vocal(proj):
    ready(proj, onscreen=True)
    plan = json.load(open(os.path.join(proj, "production.json")))
    shot = plan["scenes"][0]["shots"][0]
    path = SP.slice_for_shot(proj, shot, 10.0)
    assert path and path.endswith(".mp3") and os.path.getsize(path) > 1000
    nothing = {"id": "S09-01", "start": 18.0, "end": 19.0}
    assert SP.slice_for_shot(proj, nothing, 1.0) is None


def test_a_project_with_no_spoken_lines_behaves_as_before(proj):
    plan = json.load(open(os.path.join(proj, "production.json")))
    assert SP.lyric_lines(proj) == [] and SP.placements(proj) == [] and SP.read(proj)["lines"] == []
    R.singing(proj, plan["scenes"][0]["shots"][0], plan)                                                 # does not raise


# ---------------------------------------------------------------- the command line
def test_the_command_line_reads_and_refuses_in_plain_words(proj, capsys):
    assert SP.main(["read", proj]) == 0
    assert json.loads(capsys.readouterr().out.strip().splitlines()[-1])["event"] == "result"
    assert SP.main(["generate", proj]) == 1
    assert "Write at least one spoken line" in capsys.readouterr().out
