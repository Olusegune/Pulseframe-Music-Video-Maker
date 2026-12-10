"""Music energy: the performer's direction follows the song, survives a short prompt limit, and gives way to the filmmaker's choices."""
import json

import pytest

from pulseframe_analysis import energy, performance, render


def project(tmp_path, *, section="CHORUS", loud=7, extra=None, lyric="We feed on stars, we live in dreams"):
    (tmp_path / "project.json").write_text(json.dumps({"title": "t", **(extra or {})}), encoding="utf-8")
    (tmp_path / "songmap.json").write_text(json.dumps({
        "bpm": 92.3, "sections": [{"start": 0, "end": 60, "label": section, "group": section.title(), "energy": loud}],
        "lyrics": [{"start": 1.0, "end": 4.0, "text": lyric}]}), encoding="utf-8")
    return str(tmp_path)


def shot(text="Medium close-up of the Vocalist rapping to camera.", **over):
    return {"id": "S01-01", "scene": 1, "start": 0.0, "end": 5.0, "performers": ["Vocalist"], "description": text, "beats": [text], **over}


def test_a_rap_shot_gets_high_energy_a_beat_and_a_feeling(tmp_path):
    got = energy.read(project(tmp_path), shot())
    assert got["level"] == "high"
    assert "92 BPM" in got["text"] and "raps" in got["text"] and "triumphant" in got["text"]
    assert "never slow motion" in got["text"]


def test_the_feeling_comes_from_the_words(tmp_path):
    got = energy.read(project(tmp_path, lyric="I cried alone and lost my way"), shot("The Vocalist sings."))
    assert "raw hurt" in got["text"]


def test_flying_is_asked_to_move_not_to_bounce_on_the_spot(tmp_path):
    got = energy.read(project(tmp_path), shot("The Vocalist flies past camera into sunlight."))
    assert "moves fast" in got["text"] and "never hovering" in got["text"]


@pytest.mark.parametrize("text", ["Extreme macro of a hand on the strings.", "Insert: the pick strikes a string."])
def test_a_detail_picture_is_left_alone(tmp_path, text):
    assert energy.read(project(tmp_path), shot(text)) is None


def test_no_people_spoken_lines_or_switched_off_mean_no_line(tmp_path):
    d = project(tmp_path)
    assert energy.read(d, shot(performers=[])) is None
    assert energy.read(d, shot(), spoken=True) is None
    assert energy.read(project(tmp_path, extra={"music_energy": "off"}), shot()) is None


def test_quiet_story_and_the_filmmakers_restraint_win_unless_maximum_is_chosen(tmp_path):
    d = project(tmp_path)
    assert energy.read(d, shot("She kneels alone and remembers."))["level"] == "feeling"
    d = project(tmp_path, extra={"performance": {"shots": {"S01-01": "restrained"}}})
    assert energy.read(d, shot())["level"] == "feeling"
    d = project(tmp_path, extra={"performance": {"shots": {"S01-01": "restrained"}}, "music_energy": "max"})
    assert energy.read(d, shot())["level"] == "high"


def test_a_project_set_to_natural_still_gets_energy_and_a_quiet_intro_does_not(tmp_path):
    d = project(tmp_path, extra={"performance": {"default": "natural"}})
    assert energy.read(d, shot())["level"] == "high"
    assert energy.read(project(tmp_path, section="INTRO", loud=2), shot("The Vocalist looks up."))["level"] == "feeling"


def manifest(limit):
    return {"model": "x/video", "inputs": [{"name": "prompt", "type": "string", "max_length": limit}, {"name": "duration", "type": "string", "enum": ["5", "10"]}],
            "roles": {"prompt": "prompt", "duration": "duration"}}


def compiled(tmp_path, limit):
    d = project(tmp_path, extra={"performance": {"default": "natural"}})
    s = shot(lyrics=["We feed on stars"])
    s["music_energy"] = energy.read(d, s)
    meta = json.loads((tmp_path / "project.json").read_text(encoding="utf-8"))
    trace = []
    text = render.compile_request(s, None, {"meta": {"VISUAL STYLE": "painted " * 200}}, {**meta, "look": "feature-3d"}, manifest(limit), [], trace=trace)["prompt"]
    return s, text


def test_the_energy_line_survives_a_short_prompt_limit_and_nothing_asks_for_stillness(tmp_path):
    s, text = compiled(tmp_path, 1200)
    assert s["music_energy"]["text"] in text
    assert len(text.encode("utf-8")) <= 1200
    assert "small gestures" not in text and "hold the final pose" not in text
    assert "no holding a pose" in text


def test_the_choice_is_saved_and_read_back(tmp_path):
    d = project(tmp_path)
    assert performance.get(d)["music_energy"] == "auto"
    assert performance.set_(d, {"music_energy": "max"})["music_energy"] == "max"
    with pytest.raises(SystemExit):
        performance.set_(d, {"music_energy": "loads"})
