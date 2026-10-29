"""Sending the film to an editor with its sound as separate tracks, markers, captions, an edit list and an After Effects folder. Parsed back by independent readers where possible."""
import csv
import json
import os
import re
import xml.etree.ElementTree as ET

import numpy as np
import pytest
import soundfile as sf

from pulseframe_analysis import captions, editor_export as X, spoken as SP, stems, voices as V
from tests.test_editor_export import _clip, project  # noqa: F401  (the fixture builds a small film and its project)

pytestmark = [pytest.mark.integration, pytest.mark.regression]
RATE = 44100


def _tone(path, seconds, amp=0.3, hz=220):
    t = np.arange(int(seconds * RATE)) / RATE
    sf.write(path, (amp * np.sin(2 * np.pi * hz * t)).astype("float32"), RATE, format="WAV", subtype="PCM_16")


@pytest.fixture
def talking(project, monkeypatch):                                                  # noqa: F811
    d, film = project
    monkeypatch.setattr(V, "_speak", lambda text, v, emo, out: (os.makedirs(os.path.dirname(out), exist_ok=True), _tone(out, 1.0))[1] or 1.0)
    pl = json.load(open(os.path.join(d, "production.json")))
    pl["characters"] = [{"name": "Chloe"}, {"name": "Narrator"}]
    json.dump(pl, open(os.path.join(d, "production.json"), "w"))
    SP.set_voice(d, "Chloe", {"voice_id": "Calm_Woman"})
    SP.set_voice(d, "Narrator", {"voice_id": "Deep_Voice_Man"})
    SP.set_lines(d, {"lines": [{"character": "Chloe", "text": "I never said goodbye.", "start": 0.5}, {"character": "Narrator", "text": "Years later.", "start": 2.5}]})
    SP.generate(d, confirmed=True)
    sm = json.load(open(os.path.join(d, "songmap.json")))
    sm["sections"] = [{"start": 0.0, "end": 2.0, "group": "VERSE", "label": "verse"}, {"start": 2.0, "end": 4.0, "group": "CHORUS", "label": "chorus"}]
    json.dump(sm, open(os.path.join(d, "songmap.json"), "w"))
    return d, film


# ---------------------------------------------------------------- stems
def test_each_part_of_the_sound_is_its_own_file_the_length_of_the_film(talking, tmp_path):
    d, film = talking
    out = tmp_path / "stems"
    files = stems.make(d, str(out), 4.0, film)
    names = {f["name"]: f for f in files}
    assert set(names) == {"music.wav", "dialogue.wav", "dialogue - Chloe.wav", "dialogue - Narrator.wav", "film mix (as exported).wav"}
    for f in files:
        info, n = sf.info(f["path"]), None
        assert info.samplerate == RATE and info.channels == 2 and info.duration == pytest.approx(4.0, abs=0.05)
    dia, _ = sf.read(names["dialogue.wav"]["path"])
    chloe, _ = sf.read(names["dialogue - Chloe.wav"]["path"])
    assert float(np.abs(dia[int(0.6 * RATE):int(1.4 * RATE)]).max()) > 0.1 and float(np.abs(dia[int(2.0 * RATE):int(2.4 * RATE)]).max()) < 1e-4     # the voice is at its second, silence elsewhere
    assert float(np.abs(chloe[int(2.6 * RATE):int(3.4 * RATE)]).max()) < 1e-4                                                                      # Chloe's file has none of the narrator's line


def test_a_muted_speaker_is_left_out_and_one_speaker_needs_no_per_speaker_file(talking, tmp_path):
    d, film = talking
    r = SP.read(d)
    SP.set_lines(d, {"lines": r["lines"], "muted": ["Narrator"]})
    names = [f["name"] for f in stems.make(d, str(tmp_path / "s"), 4.0, None)]
    assert "dialogue.wav" in names and not any(n.startswith("dialogue - ") for n in names) and "film mix (as exported).wav" not in names


def test_with_no_spoken_lines_there_is_music_and_the_film_mix_only(project, tmp_path):                 # noqa: F811
    d, film = project
    names = [f["name"] for f in stems.make(d, str(tmp_path / "s"), 4.0, film)]
    assert names == ["music.wav", "film mix (as exported).wav"]


def test_the_stems_command_writes_inside_the_project_only(talking, capsys):
    d, film = talking
    assert stems.main([d, "--data", json.dumps({"film": film, "out": "C:/elsewhere"})]) == 0
    res = json.loads(capsys.readouterr().out.strip().splitlines()[-1])["data"]
    assert os.path.normcase(res["folder"]) == os.path.normcase(os.path.join(d, "exports", "stems"))


# ---------------------------------------------------------------- the XML for Premiere Pro and Resolve
def _tracks(seq):
    return seq.findall("media/audio/track")


def test_the_second_timeline_gets_separate_audio_tracks_and_the_films_own_mix_switched_off(talking):
    d, film = talking
    r = X.package(d, "premiere", stems=True)
    root = ET.parse(r["path"]).getroot()
    shots_seq = list(root.iter("sequence"))[1]
    tracks = _tracks(shots_seq)
    names = [t.find("clipitem/name").text for t in tracks]
    assert names == ["music.wav", "dialogue.wav", "dialogue - Chloe.wav", "dialogue - Narrator.wav", "film mix (as exported).wav"]
    assert [t.find("enabled").text if t.find("enabled") is not None else None for t in tracks] == [None, None, None, None, "FALSE"]
    assert all(t.find("clipitem/start").text == "0" for t in tracks)                                              # every file is dropped at zero and lines up
    assert [s["kind"] for s in r["stems"]] == ["music", "dialogue", "dialogue", "dialogue", "mix"]
    assert len(set(_ids_of(root))) == len(_ids_of(root))                                                          # still one id per clip


def _ids_of(root):
    return [e.get("id") for e in root.iter("clipitem")]


def test_without_stems_the_package_is_as_it_was(talking):
    d, film = talking
    r = X.package(d, "resolve")
    shots_seq = list(ET.parse(r["path"]).getroot().iter("sequence"))[1]
    assert len(_tracks(shots_seq)) == 1 and r["stems"] == []
    assert not os.path.isdir(os.path.join(r["folder"], "audio"))


def test_both_timelines_carry_markers_for_sections_and_spoken_lines(talking):
    d, film = talking
    r = X.package(d, "premiere")
    root = ET.parse(r["path"]).getroot()
    for seq in root.iter("sequence"):
        marks = seq.findall("marker")
        assert [m.find("name").text for m in marks] == ["VERSE", "Chloe: I never said goodbye.", "CHORUS", "Narrator: Years later."]
        assert [m.find("in").text for m in marks] == ["0", "12", "48", "60"]                                      # at 24 fps: 0, 0.5, 2, 2.5 s
    assert r["markers"] == 4


def test_the_captions_file_has_the_spoken_lines_with_their_speakers(talking):
    d, film = talking
    r = X.package(d, "premiere")
    text = open(r["captions"], encoding="utf-8").read()
    assert "I never said goodbye." in text and "Years later." in text and re.search(r"^1\n00:00:00,5", text, re.M)


def test_the_cuts_come_as_an_edit_list_every_editor_reads(talking):
    d, film = talking
    r = X.package(d, "resolve")
    edl = open(r["edl"], encoding="utf-8").read().splitlines()
    assert edl[0].startswith("TITLE:") and edl[1] == "FCM: NON-DROP FRAME"
    ev = [l for l in edl if re.match(r"^\d{3}  AX", l)]
    assert len(ev) == 2 and ev[0].endswith("00:00:00:00 00:00:01:12 00:00:00:00 00:00:01:12") and ev[1].endswith("00:00:00:00 00:00:01:00 00:00:01:12 00:00:02:12")
    assert [l for l in edl if l.startswith("* FROM CLIP NAME")][0] == "* FROM CLIP NAME: S01-01 - a&b.mp4"


# ---------------------------------------------------------------- After Effects
def test_after_effects_gets_a_folder_with_a_script_and_plain_lists(talking):
    d, film = talking
    r = X.package(d, "aftereffects")
    assert r["target"] == "aftereffects" and r["app"] == "After Effects" and os.path.basename(r["path"]) == "import.jsx" and r["shot_clips"] == 2 and r["missing"] == ["S01-03"]
    jsx = open(r["path"], encoding="utf-8").read()
    assert "app.project.items.addComp" in jsx and "S01-01" in jsx and "dialogue - Chloe.wav" in jsx and "markerProperty.setValueAtTime" in jsx
    assert "\\" not in re.sub(r'\\n|\\u[0-9a-f]{4}|\\"', "", jsx.split("var SHOTS")[1].split("var FILM")[0])               # paths use forward slashes
    shots = list(csv.reader(open(os.path.join(r["folder"], "shots.csv"), encoding="utf-8")))
    assert shots[0] == ["shot", "start_s", "length_s", "file"] and [s[0] for s in shots[1:]] == ["S01-01", "S01-02"] and shots[2][1] == "1.5"
    marks = list(csv.reader(open(os.path.join(r["folder"], "markers.csv"), encoding="utf-8")))
    assert len(marks) == 5 and marks[1] == ["0.0", "VERSE"]
    assert "Run Script File" in open(os.path.join(r["folder"], "README.txt"), encoding="utf-8").read() and os.path.isfile(os.path.join(r["folder"], "captions.srt"))


def test_the_after_effects_script_is_valid_javascript_data(talking):
    d, film = talking
    jsx = open(X.package(d, "aftereffects")["path"], encoding="utf-8").read()
    for name in ("SHOTS", "AUDIO", "MARKERS"):
        literal = re.search(rf"var {name} = (\[.*?\]);", jsx, re.S).group(1)
        assert isinstance(json.loads(literal), list)                                                               # the data parts are plain JSON, so a path with odd characters cannot break the script
    assert jsx.count("{") == jsx.count("}") and jsx.count("(") == jsx.count(")")


def test_after_effects_refuses_what_is_not_the_projects_film(project, tmp_path):                                    # noqa: F811
    d, film = project
    outside = tmp_path / "x.mp4"
    _clip(str(outside), 1.0, True)
    with pytest.raises(SystemExit, match="this project's exports"):
        X.package(d, "aftereffects", str(outside))


def test_captions_take_the_spoken_lines_and_you_can_hide_one(talking):
    d, film = talking
    lines = captions.lines(d)
    sp = [l for l in lines if l["key"].startswith("sp-")]
    assert [(l["performer"], l["text"]) for l in sp] == [("Chloe", "I never said goodbye."), ("Narrator", "Years later.")]
    captions.edit(d, sp[0]["key"], {"hidden": True})
    assert [l["hidden"] for l in captions.lines(d) if l["key"].startswith("sp-")] == [True, False]
