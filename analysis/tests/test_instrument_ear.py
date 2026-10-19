"""Listening for instruments: which stem is playing in which shot, an instrument nobody listed, something that is not one of the four, and the cutaway of the player's hands
that is suggested, accepted or refused. The stems are written here as plain tones; no separator runs."""
import json
import os

import numpy as np
import pytest
import soundfile as sf

from pulseframe_analysis import customframe as CF, instrument_ear as EAR, instruments as IN

pytestmark = [pytest.mark.unit, pytest.mark.regression]
RATE = 8000


def _tone(seconds, loud_from, loud_to, amp=0.3):
    t = np.arange(int(seconds * RATE)) / RATE
    y = np.zeros_like(t)
    on = (t >= loud_from) & (t < loud_to)
    y[on] = amp * np.sin(2 * np.pi * 110 * t[on])
    return y.astype("float32")


CAST = [{"name": "Marcus", "appearance": "tall, calm, plays the bass in the band"}, {"name": "Tolu", "appearance": "small and quick"}, {"name": "Ada", "appearance": "tall"}]


def make(tmp_path, stems=True, shots=None, characters=CAST):
    d = tmp_path / "Song"
    d.mkdir()
    shots = shots or [(0, 8), (8, 16), (20, 28), (40, 48)]
    plan = [{"id": f"S01-0{i + 1}", "scene": 1, "number": i + 1, "start": float(a), "end": float(b), "beats": ["He sings."], "performers": [], "framing": "Medium shot"}
            for i, (a, b) in enumerate(shots)]
    json.dump({"title": "T", "song": "song.wav"}, open(d / "project.json", "w"))
    json.dump({"duration": 50.0, "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))
    json.dump({"characters": characters, "scenes": [{"number": 1, "start": 0.0, "end": 48.0, "shots": plan}]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    if stems:
        base = d / "cache" / "stems" / EAR.MODEL / "song"
        base.mkdir(parents=True)
        spec = {"bass": (0, 30), "drums": (12, 30), "guitar": (0, 0), "piano": (0, 0), "other": (40, 50)}
        for s, (a, b) in spec.items():
            sf.write(str(base / f"{s}.wav"), _tone(50, a, b), RATE)
    return str(d)


@pytest.fixture(autouse=True)
def calm(monkeypatch):
    monkeypatch.setattr("pulseframe_analysis.direction.quiet_story_scene", lambda d, s: False)


# ---------------------------------------------------------------- levels
def test_a_stem_is_playing_where_it_is_loud_compared_with_itself_and_not_in_silence():
    v = [0.0] * 50 + [0.3] * 50
    loud = EAR._loud(v)
    assert EAR.window_level(v, loud, 1, 4) == 0.0 and EAR.window_level(v, loud, 5.1, 9.9) > 0.9
    assert EAR.playing(0.35) and not EAR.playing(0.1)
    assert EAR.window_level([], 0.0, 0, 5) == 0.0
    assert EAR.window_level([0.001] * 100, 0.001, 0, 5) == 0.0                         # noise is not an instrument


def test_the_song_must_have_been_listened_to(tmp_path):
    d = make(tmp_path, stems=False)
    assert EAR.activity(d, {"a": (0, 5)}) is None and EAR.heard(d) == [] and not EAR.available(d)
    assert IN.suggest(d)["listened"] is False


def test_activity_and_heard_read_the_stems(tmp_path):
    d = make(tmp_path)
    a = EAR.activity(d, {"s1": (0, 8), "s4": (40, 48)})
    assert EAR.playing(a["s1"]["bass"]) and not EAR.playing(a["s4"]["bass"]) and EAR.playing(a["s4"]["other"]) and not EAR.playing(a["s1"]["guitar"])
    assert set(EAR.heard(d)) == {"bass", "drums"}
    assert os.path.exists(os.path.join(d, "cache", "stems", "activity.json"))          # the levels are kept, so a second look is quick
    assert EAR.activity(d, {"s1": (0, 8)}) == {"s1": a["s1"]}


# ---------------------------------------------------------------- what is recommended
def test_a_bass_nobody_listed_is_found_where_it_plays_and_only_there(tmp_path):
    d = make(tmp_path)
    r = IN.suggest(d)
    bass = [x for x in r["shots"] if x["instrument"] == "bass"]
    assert r["listened"] and [x["shot"] for x in bass] == ["S01-01", "S01-02", "S01-03"] and all(x["source"] == "heard" for x in bass)
    assert not any(x["shot"] == "S01-04" for x in r["shots"])


def test_a_declared_instrument_is_only_recommended_where_it_is_audible(tmp_path):
    d = make(tmp_path)
    r = IN.set_declared(d, ["bass"])
    assert {x["shot"] for x in r["shots"] if x["instrument"] == "bass"} == {"S01-01", "S01-02", "S01-03"}
    assert all(x["source"] == "declared" for x in r["shots"] if x["instrument"] == "bass")


def test_something_that_is_not_one_of_the_four_is_reported_for_you_to_name(tmp_path):
    d = make(tmp_path)
    r = IN.suggest(d)
    assert [u["shot"] for u in r["unnamed"]] == ["S01-04"] and "saxophone" in r["name_candidates"]
    r = IN.set_declared(d, ["saxophone"])                                              # now the other sound is the saxophone
    assert r["unnamed"] == [] and [(x["shot"], x["instrument"]) for x in r["shots"] if x["instrument"] == "saxophone"] == [("S01-04", "saxophone")]


def test_a_shot_that_already_shows_the_instrument_is_left_alone(tmp_path):
    d = make(tmp_path)
    p = json.load(open(os.path.join(d, "production.json")))
    p["scenes"][0]["shots"][0]["description"] = "The bassist plays the bass guitar."
    json.dump(p, open(os.path.join(d, "production.json"), "w"))
    assert "S01-01" not in {x["shot"] for x in IN.suggest(d)["shots"] if x["instrument"] == "bass"}


# ---------------------------------------------------------------- the player
def test_the_player_is_the_cast_member_whose_notes_say_so_or_one_chosen_for_the_whole_video(tmp_path):
    d = make(tmp_path)
    plan = json.load(open(os.path.join(d, "production.json")))
    assert IN.pick_player(d, plan, "bass", []) == "Marcus"                              # his notes say he plays it
    a, b = IN.pick_player(d, plan, "drums", []), IN.pick_player(d, plan, "drums", [])
    assert a == b and a in {"Marcus", "Tolu", "Ada"}                                   # the same person every time
    assert IN.pick_player(d, plan, "drums", [{"name": "drums", "player": "Ada"}]) == "Ada"
    assert IN.pick_player(d, {"characters": []}, "bass", []) is None


def test_you_can_name_the_player_but_only_from_the_cast(tmp_path):
    d = make(tmp_path)
    assert IN.set_declared(d, [{"name": "bass", "player": "Tolu"}])["declared"][0]["player"] == "Tolu"
    with pytest.raises(SystemExit, match="not in the cast"):
        IN.set_declared(d, [{"name": "bass", "player": "Nobody"}])


def test_the_cutaway_prompt_is_hands_only_and_names_the_player():
    p = IN.insert_prompt("bass", "Marcus")
    assert "Marcus's hands playing the bass" in p and "no face" in p and "match Marcus" in p
    assert "the bassist's hands" in IN.insert_prompt("bass", None) and "match" not in IN.insert_prompt("bass", None)


# ---------------------------------------------------------------- cutaways
def test_a_few_cutaways_are_suggested_spread_through_the_song_not_one_for_every_shot(tmp_path):
    d = make(tmp_path)
    ins = [(x["shot"], x["instrument"]) for x in IN.suggest(d)["shots"] if x["insert"] and x["insert"]["state"] == "suggested"]
    bass = [s for s, i in ins if i == "bass"]
    assert 1 <= len(bass) <= IN.PER_INSTRUMENT and "S01-01" not in bass or "S01-02" not in bass         # S01-01 and S01-02 are 8 s apart: not both
    assert not ("S01-01" in bass and "S01-02" in bass)


def test_a_short_shot_gets_no_cutaway_only_the_prompt_line(tmp_path):
    d = make(tmp_path, shots=[(0, 2.5), (2.5, 5), (5, 8), (8, 12)])
    r = IN.suggest(d)
    assert r["shots"] and r["shots"][0]["insert"] is None and r["shots"][0]["cue"]


def test_accepting_adds_a_close_up_frame_made_by_the_player_and_changes_nothing_else(tmp_path):
    d = make(tmp_path)
    r = IN.insert_add(d, "S01-01", "bass")
    assert r["added_frame"]
    frame = {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}[r["added_frame"]]
    assert frame["custom"] and frame["performers"] == ["Marcus"] and frame["framing"] == "Extreme close-up" and frame["instrument_insert"] == {"instrument": "bass", "for_shot": "S01-01"}
    assert "Marcus's hands playing the bass" in frame["visual_prompt"]
    row = [x for x in r["shots"] if x["shot"] == "S01-01" and x["instrument"] == "bass"][0]
    assert row["insert"]["state"] == "added" and row["insert"]["frame"] == r["added_frame"]
    assert not any(x["shot"] == r["added_frame"] for x in r["shots"])                  # the cutaway itself is not asked about
    with pytest.raises(SystemExit, match="already added"):
        IN.insert_add(d, "S01-01", "bass")


def test_accepting_with_another_player_and_a_chosen_length(tmp_path):
    d = make(tmp_path)
    r = IN.insert_add(d, "S01-01", "bass", player="Tolu", length=3)
    frame = {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}[r["added_frame"]]
    assert frame["performers"] == ["Tolu"] and round(frame["end"] - frame["start"], 2) == 3.0
    with pytest.raises(SystemExit, match="not in the cast"):
        IN.insert_add(d, "S01-03", "bass", player="Nobody")


def test_with_no_cast_the_cutaway_is_a_generic_players_hands(tmp_path):
    d = make(tmp_path, characters=[])
    r = IN.insert_add(d, "S01-01", "bass")
    frame = {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}[r["added_frame"]]
    assert frame["performers"] == [] and "the bassist's hands" in frame["visual_prompt"]


def test_refusing_hides_the_suggestion_and_it_can_be_taken_back(tmp_path):
    d = make(tmp_path)
    r = IN.insert_reject(d, "S01-01", "bass")
    row = [x for x in r["shots"] if x["shot"] == "S01-01" and x["instrument"] == "bass"][0]
    assert row["insert"]["state"] == "rejected"
    row = [x for x in IN.insert_reject(d, "S01-01", "bass", undo=True)["shots"] if x["shot"] == "S01-01" and x["instrument"] == "bass"][0]
    assert row["insert"]["state"] == "suggested"
    with pytest.raises(SystemExit):
        IN.insert_reject(d, "S01-01", "kazoo")


def test_removing_an_accepted_cutaway_gives_back_the_frame_and_the_time(tmp_path):
    d = make(tmp_path)
    before = json.load(open(os.path.join(d, "production.json")))["scenes"][0]["shots"][0]["end"]
    r = IN.insert_add(d, "S01-01", "bass")
    shots = {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}
    assert shots["S01-01"]["end"] < before and r["added_frame"] in shots
    r = IN.insert_remove(d, "S01-01", "bass")
    shots = {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}
    assert r["added_frame"] if "added_frame" in r else True
    assert shots["S01-01"]["end"] == before and not [i for i in shots if i.startswith("S01-01c")]
    with pytest.raises(SystemExit, match="was not added"):
        IN.insert_remove(d, "S01-01", "bass")


def test_a_quiet_story_scene_gets_no_cutaway(tmp_path, monkeypatch):
    d = make(tmp_path)
    monkeypatch.setattr("pulseframe_analysis.direction.quiet_story_scene", lambda d, s: True)
    r = IN.suggest(d)
    assert r["shots"] == [] and r["skipped"]


def test_listening_runs_the_separator_once_and_asks_for_the_six_stem_model(tmp_path, monkeypatch):
    d = make(tmp_path, stems=False)
    open(os.path.join(d, "song.wav"), "wb").write(b"RIFF")
    seen = []

    def fake(song, out, device):
        seen.append((song, device))
        base = os.path.join(out, EAR.MODEL, "song")
        os.makedirs(base)
        for s in EAR.STEMS:
            sf.write(os.path.join(base, s + ".wav"), _tone(5, 0, 5), RATE)

    monkeypatch.setattr(EAR, "_run", fake)
    assert IN.listen(d)["listened"] is True and len(seen) == 1
    assert EAR.separate(d)["cached"] is True and len(seen) == 1                       # cached: no second run
    monkeypatch.setattr(EAR, "_run", lambda *a: (_ for _ in ()).throw(AssertionError("must not run")))
    IN.listen(d)


def test_listening_falls_back_to_the_processor_when_the_graphics_card_cannot(tmp_path, monkeypatch):
    d = make(tmp_path, stems=False)
    open(os.path.join(d, "song.wav"), "wb").write(b"RIFF")
    calls = []

    def fake(song, out, device):
        calls.append(device)
        if device is None:
            raise RuntimeError("CUDA out of memory")
        base = os.path.join(out, EAR.MODEL, "song")
        os.makedirs(base)
        for s in EAR.STEMS:
            sf.write(os.path.join(base, s + ".wav"), _tone(5, 0, 5), RATE)

    monkeypatch.setattr(EAR, "_run", fake)
    EAR.separate(d)
    assert calls == [None, "cpu"]


def test_a_project_with_no_song_says_so(tmp_path):
    d = make(tmp_path, stems=False)
    with pytest.raises(SystemExit, match="no song"):
        EAR.separate(d)


def test_the_cutaway_is_not_told_to_have_empty_hands(tmp_path):
    from pulseframe_analysis import anatomy
    d = make(tmp_path)
    r = IN.insert_add(d, "S01-01", "bass")
    frame = {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}[r["added_frame"]]
    assert not anatomy.hands_guard(frame, False)
