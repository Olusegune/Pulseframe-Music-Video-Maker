"""Elevate my film: proposals made from the song and the shots, applied only as ticked, undone in one step. The AI part is faked: nothing is ever sent."""
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import elevate as E, library, llm, media


def _write(d, name, data):
    with open(os.path.join(d, name), "w", encoding="utf-8") as f:
        json.dump(data, f)


def _read(d, name):
    with open(os.path.join(d, name), encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture
def film(tmp_path):
    """Eight shots of four seconds at 120 bpm, each a moving still of its own picture; the chorus starts at 16 s."""
    d = str(tmp_path / "Song")
    os.makedirs(os.path.join(d, "generations"))
    _write(d, "project.json", {"title": "Song", "song": "song.wav"})
    _write(d, "songmap.json", {"duration": 32.0, "bpm": 120, "beats": [i * 0.5 for i in range(64)], "downbeats": [i * 2 for i in range(16)],
                               "sections": [{"start": 0, "end": 16, "label": "VERSE", "energy": 3}, {"start": 16, "end": 32, "label": "CHORUS", "energy": 8}]})
    _write(d, "jobs.json", {"jobs": []})
    media.plan_from_song(d, bars=2)
    ids = [s["id"] for sc in _read(d, "production.json")["scenes"] for s in sc["shots"]]
    assert len(ids) == 8
    frames = {}
    for i, sid in enumerate(ids):
        Image.new("RGB", (320, 136), (30 * i, 100, 200 - 20 * i)).save(os.path.join(d, "generations", f"{i}.png"))
        frames[sid] = f"project:generations/{i}.png"
    _write(d, "keyframes.json", {"production": frames})
    media.stills(d, motion="zoom_in")
    return d


def _shots(d):
    return sorted((s for sc in _read(d, "production.json")["scenes"] for s in sc["shots"]), key=lambda s: s["start"])


def _tiles(d):
    s = _shots(d)
    assert s[0]["start"] == 0 and abs(s[-1]["end"] - 32) < 0.01
    assert all(abs(a["end"] - b["start"]) < 0.01 for a, b in zip(s, s[1:])), "the shots must cover the song with no gap"


def _groups(p):
    return {i["group"] for i in p["items"]}


def test_planning_changes_nothing_and_proposes_each_touch(film):
    before = E.fingerprint(film)
    p = E.plan(film)
    assert {"flashes", "hold", "ending", "motion"} <= _groups(p) and not p["advised"]
    assert E.fingerprint(film) == before


def test_applying_keeps_the_song_covered_and_undo_puts_everything_back(film):
    before = {n: _read(film, n) for n in ("production.json", "keyframes.json", "shots.json", "jobs.json")}
    p = E.plan(film)
    r = E.apply(film, p["id"])
    assert r["applied"] == len(p["items"]) and not r["skipped"]
    _tiles(film)
    flashes = [s for s in _shots(film) if s.get("custom") and s["end"] - s["start"] == 0.5]
    assert len(flashes) == 4 and flashes[-1]["end"] == 16.0
    jobs = _read(film, "jobs.json")["jobs"]
    name = "production"
    assert all(library.chosen_take(film, s["id"], name, jobs, library.shot_state(film))["media_kind"] == "image" for s in _shots(film))
    E.undo(film, p["id"])
    assert {n: _read(film, n) for n in before} == before


def test_only_what_is_ticked_is_applied(film):
    p = E.plan(film)
    ending = [i["id"] for i in p["items"] if i["group"] == "ending"]
    E.apply(film, p["id"], ending)
    assert len(_shots(film)) == 9
    assert _read(film, "keyframes.json")["production"][_shots(film)[-1]["id"]] != _read(film, "keyframes.json")["production"][_shots(film)[0]["id"]]  # a copy of its own
    _tiles(film)


def test_a_locked_shot_is_never_touched(film):
    for s in _shots(film):
        library.set_shot(film, s["id"], locked=True)
    assert E.plan(film)["items"] == []


def test_a_stale_plan_and_a_later_change_are_refused(film):
    p = E.plan(film)
    library.set_shot(film, _shots(film)[0]["id"], transition="dissolve")
    with pytest.raises(SystemExit, match="changed since"):
        E.apply(film, p["id"])
    p = E.plan(film)
    E.apply(film, p["id"])
    library.set_shot(film, _shots(film)[0]["id"], transition="cut")
    with pytest.raises(SystemExit, match="changed after"):
        E.undo(film, p["id"])


class FakeBrain:
    def __init__(self, answer):
        self.answer, self.calls = answer, []
        self.responses = self

    def create(self, **kw):
        self.calls.append(kw)
        return type("R", (), {"output_text": self.answer})


@pytest.fixture
def openai(monkeypatch):
    monkeypatch.setattr(llm, "config", lambda: {"provider": "openai", "base_url": "", "model": "", "vision_model": "", "auto": False})
    monkeypatch.setattr("pulseframe_analysis.director.resolve_model", lambda c, m, vision=False: "fake-model")


def test_nothing_is_sent_without_the_confirmed_price(film, openai, monkeypatch):
    brain = FakeBrain("{}")
    monkeypatch.setattr(llm, "client", lambda: brain)
    q = E.look(film)
    assert q["pictures"] == 8 and q["usd"] > 0 and q["recipient"] == "OpenAI"
    for bad in ("", "wrong"):
        with pytest.raises(SystemExit, match="price"):
            E.ask(film, bad)
    assert brain.calls == []


def test_the_answer_shapes_the_next_plan_and_junk_is_dropped(film, openai, monkeypatch):
    ids = [s["id"] for s in _shots(film)]
    answer = {"summary": "Strong <b>colour</b>.", "motif": {"name": "circle", "shots": [{"shot": ids[i], "x": 0.5, "y": 0.5, "size": 0.3} for i in (0, 1, 5, 6)]
                                                          + [{"shot": "../x", "x": 0.5, "y": 0.5, "size": 0.3}, {"shot": ids[2], "x": 9, "y": 0, "size": 1}]},
              "hold": {"shot": ids[5], "why": "The biggest image."}, "ending": {"shot": ids[2], "why": "Quiet."},
              "weak": [{"shot": ids[1], "why": "Flat.", "picture": "A low angle against the sky."}, {"shot": "nope", "why": "", "picture": "x"}]}
    brain = FakeBrain(json.dumps(answer))
    monkeypatch.setattr(llm, "client", lambda: brain)
    p = E.ask(film, E.look(film)["code"])
    assert len(brain.calls) == 1 and p["advised"] and p["motif"] == "circle" and "<" not in p["summary"]
    by = {}
    for i in p["items"]:
        by.setdefault(i["group"], []).append(i)
    assert [f["shot"] for f in by["flashes"][0]["op"]["flashes"]] == [ids[0], ids[1], ids[5], ids[6]]
    assert by["ending"][0]["op"]["picture"] == ids[2]
    assert [i["shots"] for i in by["rewrite"]] == [[ids[1]]]
    E.apply(film, p["id"])
    _tiles(film)
    assert next(s for s in _shots(film) if s["id"] == ids[1])["visual_prompt"] == "A low angle against the sky."


def test_an_unreadable_answer_keeps_nothing(film, openai, monkeypatch):
    monkeypatch.setattr(llm, "client", lambda: FakeBrain("not json"))
    with pytest.raises(SystemExit, match="could not be read"):
        E.ask(film, E.look(film)["code"])
    assert E.advice(film) == {}


def test_a_pass_id_cannot_be_a_path(film):
    with pytest.raises(SystemExit):
        E.apply(film, "../../evil")
