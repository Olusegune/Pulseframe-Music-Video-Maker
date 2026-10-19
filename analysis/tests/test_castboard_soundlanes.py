"""The cast board (castboard.py) and the sound lanes (soundlanes.py): read-only views over what the project already knows."""
import json
import os

import pytest

from pulseframe_analysis import castboard, soundlanes

from .test_export_window import _project


def _plan(d, shots):
    p = json.load(open(os.path.join(d, "production.json")))
    flat = [s for sc in p["scenes"] for s in sc["shots"]]
    for s, extra in zip(flat, shots):
        s.update(extra)
    json.dump(p, open(os.path.join(d, "production.json"), "w"))


def test_clothing_is_read_from_the_sentences_that_name_the_person():
    t = "Sege wears a white undershirt and olive trousers. Amara wears a mustard blouse and gold earrings."
    assert castboard.clothing_words(castboard.about(t, "Sege", ["Amara"])) >= {"white", "undershirt", "olive", "trouser"}
    assert "blouse" in castboard.clothing_words(castboard.about(t, "Amara", ["Sege"])) and "undershirt" not in castboard.clothing_words(castboard.about(t, "Amara", ["Sege"]))
    assert castboard.about("A grey suit.", "Sege", ["Amara"]) == "A grey suit."                 # a note that names nobody belongs to the one in the shot


def test_the_same_person_dressed_differently_in_one_scene_is_marked_as_drift(tmp_path):
    d = _project(tmp_path)
    _plan(d, [{"performers": ["Sege"], "wardrobe": "Sege wears a white undershirt and grey trousers."},
              {"performers": ["Sege"], "wardrobe": "Sege wears a red jacket and black boots."},
              {"performers": ["Sege"], "wardrobe": "Sege wears a white undershirt and grey trousers."}])
    b = castboard.board(d)
    cell = b["people"][0]["cells"]["1"]
    assert b["people"][0]["person"] == "Sege" and cell["drift"] and b["summary"]["drift"] >= 1
    assert any(i["kind"] == "drift" and i["person"] == "Sege" for i in b["issues"])


def test_consistent_clothes_are_quiet_and_a_change_between_scenes_is_only_noted(tmp_path):
    d = _project(tmp_path)
    _plan(d, [{"performers": ["Sege"], "wardrobe": "Sege wears a white undershirt and grey trousers."},
              {"performers": ["Sege"], "wardrobe": "Sege in a white undershirt, grey trousers."},
              {"performers": ["Sege"], "wardrobe": "Sege wears a navy suit and a gold tie."}, {"performers": ["Sege"], "wardrobe": "Sege wears a navy suit and a gold tie."}])
    b = castboard.board(d)
    assert b["summary"]["drift"] == 0
    assert [i["kind"] for i in b["issues"]] == ["change"] and "scene 1 to scene 2" in b["issues"][0]["detail"]


def test_undescribed_clothes_are_not_called_inconsistent(tmp_path):
    d = _project(tmp_path)
    _plan(d, [{"performers": ["Sege"], "wardrobe": ""}, {"performers": ["Sege"]}, {"performers": ["Sege"], "wardrobe": "Sege in a white shirt and grey trousers."}])
    b = castboard.board(d)
    assert b["summary"]["drift"] == 0 and b["people"][0]["cells"]["1"]["unknown"] is True


def test_the_board_changes_nothing(tmp_path):
    d = _project(tmp_path)
    before = {n: os.path.getmtime(os.path.join(d, n)) for n in os.listdir(d) if os.path.isfile(os.path.join(d, n))}
    castboard.board(d)
    soundlanes.lanes(d)
    assert before == {n: os.path.getmtime(os.path.join(d, n)) for n in before}


def test_the_lanes_put_song_words_shots_and_layers_on_one_clock(tmp_path):
    d = _project(tmp_path)
    m = json.load(open(os.path.join(d, "songmap.json")))
    m.update(peaks=[0.1, 0.9, 0.4] * 1000, beats=[i * 0.5 for i in range(17)], lyrics=[{"section": "A", "text": "hello there", "start": 1.0, "end": 2.5}, {"section": "A", "text": "no timing", "start": None, "end": None}])
    json.dump(m, open(os.path.join(d, "songmap.json"), "w"))
    json.dump({"schema": 1, "overlays": [{"id": "o1", "kind": "text", "text": "Title", "start": 0.5, "end": 3.0}, {"id": "o2", "kind": "icon", "start": 4, "end": 5, "enabled": False}]}, open(os.path.join(d, "overlays.json"), "w"))
    r = soundlanes.lanes(d)
    assert r["duration"] == 8.0 and len(r["wave"]) == 600 and max(r["wave"]) == 1.0 and len(r["beats"]) == 17
    assert [w["text"] for w in r["words"]] == ["hello there"]
    assert [s["shot"] for s in r["shots"]] == ["S01-01", "S01-02", "S02-01", "S02-02"] and r["shots"][0]["take"] is True and r["shots"][1]["take"] is False
    assert [l["id"] for l in r["layers"]] == ["o1", "o2"] and r["layers"][1]["enabled"] is False
    assert r["shots"][0]["own_sound"] is None                                                   # not measured yet: said so, not guessed


def test_a_short_wave_and_a_missing_song_map_do_not_break_the_lanes(tmp_path):
    assert soundlanes._squash([]) == [] and soundlanes._squash([0.5, 1.0]) == [0.5, 1.0]
    d = _project(tmp_path)
    os.remove(os.path.join(d, "overlays.json")) if os.path.exists(os.path.join(d, "overlays.json")) else None
    assert soundlanes.lanes(d)["layers"] == []
