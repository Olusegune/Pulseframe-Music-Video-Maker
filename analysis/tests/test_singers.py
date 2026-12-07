"""Who sings or speaks each lyric line: the markup in the lyrics, the editor, the audio suggestion, and what the render, the Director, the dance and Check my video do with it."""
import json
import os

import numpy as np
import pytest

from pulseframe_analysis import checkup, dance_plan, director, lyrics as L, render, singers as S

pytestmark = pytest.mark.unit
CAST = ["Amara", "Sege", "Ife"]


def test_the_lyrics_can_name_who_sings_and_how():
    text = "[Verse 1]\nShe walks alone\n[Chorus: Amara + Sege]\nCome downstairs\n(Ife) I will wait\n[Bridge: spoken]\nYes, we know\n[Verse 2 (rap)]\nWords fly fast\n(Sege, spoken) Listen\n(ad-lib) hey"
    s = L.parse_lyrics(text, CAST)
    assert s[0].lines[0].singers is None and s[0].lines[0].mode == ""
    assert s[1].tag == "Chorus" and s[1].label == "CHORUS" and s[1].lines[0].singers == ["Amara", "Sege"]
    assert s[1].lines[1].singers == ["Ife"] and s[1].lines[1].text == "I will wait"
    assert s[2].label == "BRIDGE" and s[2].lines[0].mode == "spoken"
    assert s[3].lines[0].mode == "rap" and s[3].lines[1].singers == ["Sege"] and s[3].lines[1].mode == "spoken" and s[3].lines[2].mode == "adlib"


def test_an_ordinary_lyric_in_brackets_is_not_taken_for_a_tag():
    s = L.parse_lyrics("[Chorus]\n(Oh oh) take me home\n(Yeah) I know\nWhy: because", CAST)
    assert [ln.text for ln in s[0].lines] == ["(Oh oh) take me home", "(Yeah) I know", "Why: because"] and all(not ln.singers and not ln.mode for ln in s[0].lines)
    s = L.parse_lyrics("[Verse: Someone Else]\nhello", CAST)           # not a cast name, not a mode: the tag text stays as written
    assert s[0].tag == "Verse: Someone Else" and s[0].singers is None


def test_everyone_means_the_whole_cast():
    s = L.parse_lyrics("[Chorus: everyone]\nsing", CAST)
    assert s[0].lines[0].singers == CAST and s[0].lines[0].mode == "both"


def test_old_lyrics_parse_exactly_as_before():
    s = L.parse_lyrics("[Verse 1]\na\nb\n\n[Chorus]\nc")
    assert [x.tag for x in s] == ["Verse 1", "Chorus"] and [ln.text for ln in s[0].lines] == ["a", "b"]


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    lines = [{"section": "Verse", "text": "She walks", "start": 0.0, "end": 4.0},
             {"section": "Chorus", "text": "Come downstairs", "start": 4.0, "end": 8.0, "singers": ["Amara", "Sege"], "mode": "both"},
             {"section": "Bridge", "text": "Yes, we know", "start": 8.0, "end": 12.0, "singers": ["Sege"], "mode": "spoken"}]
    json.dump({"bpm": 100, "duration": 12, "sections": [{"start": 0, "end": 12, "group": "Verse", "energy": 0.5}], "lyrics": lines}, open(d / "songmap.json", "w"))
    shots = [{"id": "S01", "scene": 1, "number": 1, "start": 0, "end": 4, "performers": ["Amara"], "framing": "close-up", "beats": ["x"]},
             {"id": "S02", "scene": 1, "number": 2, "start": 4, "end": 8, "performers": ["Amara", "Sege"], "framing": "medium", "beats": ["y"]},
             {"id": "S03", "scene": 1, "number": 3, "start": 8, "end": 12, "performers": ["Sege"], "framing": "medium", "beats": ["z"]}]
    json.dump({"characters": [{"name": n} for n in CAST], "scenes": [{"number": 1, "start": 0, "end": 12, "shots": shots}]}, open(d / "directed.json", "w"))
    return str(d)


def test_the_editor_only_accepts_cast_names_and_never_touches_the_words(proj):
    out = S.set_lines(proj, [{"index": 0, "singers": ["amara", "Nobody"], "mode": "sung"}, {"index": 1, "singers": [], "mode": ""}, {"index": 99, "singers": ["Sege"]}])
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    assert out["changed"] == 2 and sm["lyrics"][0]["singers"] == ["Amara"] and sm["lyrics"][0]["mode"] == "sung" and "singers" not in sm["lyrics"][1]
    assert [x["text"] for x in sm["lyrics"]] == ["She walks", "Come downstairs", "Yes, we know"] and sm["lyrics"][2]["start"] == 8.0


def test_a_named_line_moves_only_the_mouths_of_the_people_named(proj):
    plan = json.load(open(os.path.join(proj, "directed.json")))
    shots = {s["id"]: s for s in plan["scenes"][0]["shots"]}
    duet = render.singing(proj, shots["S02"], plan)
    assert duet["mode"] == "both" and duet["together"] and duet["performer"] == "Amara and Sege" and not duet["spoken"]
    talk = render.singing(proj, shots["S03"], plan)
    assert talk["spoken"] and talk["performer"] == "Sege" and talk["mode"] == "spoken"
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"][2]["singers"] = ["Ife"]
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    assert render.singing(proj, shots["S03"], plan) is None            # Ife voices it and is not in the shot: nobody here lip-syncs


def test_the_director_is_told_who_voices_what(proj):
    plan = json.load(open(os.path.join(proj, "directed.json")))
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    scene = {"number": 1, "heading": "H", "fields": {}, "notes": "", "characters": CAST, "start": 0, "end": 12, "shots": []}
    brief = json.loads(director.scene_brief({"meta": {}, "characters": plan["characters"]}, scene, {**sm, "sections": [{"start": 0, "end": 12, "label": "Verse"}]}))
    assert {(v["by"][0], v["how"]) for v in brief["vocals_by_line"]} == {("Amara", "both"), ("Sege", "spoken")}
    assert "SPEAKING" in director.SYSTEM


def test_spoken_words_are_not_danced(proj):
    res = dance_plan.plan(proj, ["afrobeats"], seed=1, scope="all")
    assert "S03" not in res["plan"]["shots"] and "S02" in res["plan"]["shots"]
    assert S.spoken_share(proj, {"start": 8, "end": 12}) == 1.0 and S.spoken_share(proj, {"start": 0, "end": 4}) == 0.0


def test_check_my_video_catches_a_name_that_is_not_in_the_cast(proj):
    assert S.review(proj) == []
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"][0]["singers"] = ["Zed"]
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    assert S.review(proj)[0]["id"] == "voices:unknown"
    assert "Voices" in [r["name"] for r in checkup.run(proj)["ran"]]


def _tone(freqs, sr=16000, seconds=1.6):
    t = np.arange(int(sr * seconds)) / sr
    f = np.interp(t, np.linspace(0, seconds, len(freqs)), freqs)
    return (0.4 * np.sin(2 * np.pi * np.cumsum(f) / sr)).astype(np.float32)


def test_a_held_note_is_sung_and_a_gliding_voice_is_spoken():
    held = S.steadiness(_tone([220.0, 220.0]), 16000)
    speech = S.steadiness(_tone(list(np.random.default_rng(1).uniform(110, 260, 40))), 16000)
    assert held and held["steady"] > 0.85 and S.classify(held)["mode"] == "sung"
    assert speech and S.classify(speech)["mode"] == "spoken" and speech["steady"] < held["steady"]
    assert S.steadiness(np.zeros(100, dtype=np.float32), 16000) is None


def test_the_guess_needs_the_separated_voice_and_never_changes_a_mode(proj):
    with pytest.raises(SystemExit, match="separated"):
        S.guess(proj)
    assert S.listing(proj)["has_vocals"] is False and S.listing(proj)["tagged"] == 2


# ---------------------------------------------------------------- two voices, from pitch

def test_a_low_and_a_high_voice_are_told_apart_and_two_alike_are_not():
    hz = [120, 125, 118, 230, 240, 225, 122, 235]
    r = S.cluster_voices(hz)
    assert r["separable"] and [g["lines"] for g in r["groups"]] == [4, 4] and r["of"] == [0, 0, 0, 1, 1, 1, 0, 1] and r["groups"][0]["hz"] < r["groups"][1]["hz"]
    alike = S.cluster_voices([200, 205, 198, 210, 202, 207, 199, 204])
    assert not alike["separable"]
    assert not S.cluster_voices([200])["separable"] and S.cluster_voices([])["groups"] == []


def test_the_audio_guess_groups_the_lines_by_voice(tmp_path):
    import soundfile as sf
    d = tmp_path / "p"
    (d / "stems" / "htdemucs" / "mix").mkdir(parents=True)
    sr = 16000
    lines, audio = [], []
    for i in range(8):
        hz = 130.0 if i % 2 == 0 else 260.0
        t = np.arange(int(sr * 1.6)) / sr
        audio.append((0.4 * np.sin(2 * np.pi * hz * t)).astype("float32"))
        lines.append({"section": "V", "text": f"line {i}", "start": i * 1.6, "end": (i + 1) * 1.6})
    sf.write(str(d / "stems" / "htdemucs" / "mix" / "vocals.wav"), np.concatenate(audio), sr)
    json.dump({"lyrics": lines, "bpm": 100, "duration": 13}, open(d / "songmap.json", "w"))
    json.dump({"characters": [{"name": n} for n in CAST], "scenes": []}, open(d / "directed.json", "w"))
    res = S.guess(str(d))
    assert res["voices"]["separable"] and [g["lines"] for g in res["voices"]["groups"]] == [4, 4]
    sm = json.load(open(d / "songmap.json"))
    assert [l["guess"]["voice"] for l in sm["lyrics"]] == [0, 1] * 4 and all("mode" not in l for l in sm["lyrics"])


# ---------------------------------------------------------------- the shape of each line, to draw and play

def _wav(path, seconds=4, sr=8000, loud=(2.0, 3.0)):
    import wave
    t = np.arange(int(seconds * sr)) / sr
    y = 0.02 * np.sin(2 * np.pi * 220 * t)
    m = (t >= loud[0]) & (t < loud[1])
    y[m] = 0.9 * np.sin(2 * np.pi * 220 * t[m])
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr)
        f.writeframes((y * 32767).astype("<i2").tobytes())


def _proj(tmp_path, song="song.wav"):
    (tmp_path / "songmap.json").write_text(json.dumps({"lyrics": [{"text": "quiet", "start": 0.0, "end": 1.5}, {"text": "loud", "start": 2.0, "end": 3.0}, {"text": "no time"}]}), encoding="utf-8")
    (tmp_path / "project.json").write_text(json.dumps({"song": song}), encoding="utf-8")
    return str(tmp_path)


def test_a_line_is_drawn_as_forty_bars_against_the_loud_end_of_the_track():
    y = np.concatenate([np.full(8000, 0.1), np.full(8000, 0.8)]).astype("float32")
    quiet, loud = S.bars_of(y, 8000, 0, 1, 0.8), S.bars_of(y, 8000, 1, 2, 0.8)
    assert len(quiet) == len(loud) == S.BARS and max(quiet) <= 13 and min(loud) == 100
    assert S.bars_of(y, 8000, None, 1, 0.8) == [0] * S.BARS and S.bars_of(y, 8000, "x", "y", 0.8) == [0] * S.BARS
    assert S.bars_of(y, 8000, 0, 1, 0.0) == [0] * S.BARS and S.bars_of(y, 8000, 5, 6, 0.8) == [0] * S.BARS      # silent, or past the end
    assert max(S.bars_of(y * 5, 8000, 0, 2, 0.8)) == 100                                                        # never above the top


def test_the_peaks_come_from_the_song_when_there_is_no_separated_voice_and_change_nothing(tmp_path):
    d = _proj(tmp_path); _wav(tmp_path / "song.wav")
    before = sorted(os.listdir(d))
    r = S.peaks(d)
    assert r["source"] == "song" and r["audio"] == "song.wav" and set(r["bars"]) == {"0", "1", "2"}
    assert max(r["bars"]["1"]) > max(r["bars"]["0"]) and r["bars"]["2"] == [0] * S.BARS
    assert sorted(os.listdir(d)) == before


def test_the_separated_voice_is_used_when_there_is_one(tmp_path):
    d = _proj(tmp_path); _wav(tmp_path / "song.wav")
    v = tmp_path / "stems" / "htdemucs" / "song"; v.mkdir(parents=True); _wav(v / "vocals.wav")
    r = S.peaks(d)
    assert r["source"] == "voice" and r["audio"] == "stems/htdemucs/song/vocals.wav"


def test_a_song_path_that_climbs_out_of_the_project_is_never_read(tmp_path):
    outside = tmp_path / "outside.wav"; _wav(outside)
    proj = tmp_path / "p"; proj.mkdir()
    d = _proj(proj, song="../outside.wav")
    with pytest.raises(SystemExit, match="no song file"):
        S.peaks(d)


def test_no_lyrics_or_no_song_is_a_plain_message(tmp_path):
    (tmp_path / "songmap.json").write_text("{}", encoding="utf-8")
    with pytest.raises(SystemExit, match="no lyrics"):
        S.peaks(str(tmp_path))
    d = _proj(tmp_path)
    with pytest.raises(SystemExit, match="no song file"):
        S.peaks(d)
