"""The golden path helpers: the next free step, what finishing would cost, the free "prepare" button, and the free sample project."""
import json
import os

import pytest

from pulseframe_analysis import checkup, dance_plan, guide, routing, sample

pytestmark = pytest.mark.unit


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T", "song": "s.wav"}, open(d / "project.json", "w"))
    json.dump({"bpm": 100, "duration": 24, "sections": [{"start": 0, "end": 10, "group": "Verse", "energy": 0.3, "label": "VERSE"}, {"start": 10, "end": 20, "group": "Chorus", "energy": 0.9, "label": "CHORUS"}],
               "lyrics": [{"section": "V", "text": "a", "start": 1.0, "end": 3.0}, {"section": "C", "text": "b", "start": 11.0, "end": 13.0}]}, open(d / "songmap.json", "w"))
    shots = [{"id": "S01-01", "scene": 1, "number": 1, "start": 0, "end": 5, "performers": ["A"], "framing": "wide", "beats": ["x"]},
             {"id": "S01-02", "scene": 1, "number": 2, "start": 10, "end": 15, "performers": ["A", "B"], "framing": "wide", "beats": ["y"]}]
    json.dump({"characters": [{"name": "A"}, {"name": "B"}], "scenes": [{"number": 1, "start": 0, "end": 15, "shots": shots}]}, open(d / "directed.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    return str(d)


# ---------------------------------------------------------------- the next free step

def test_there_is_no_hint_before_there_is_a_plan(tmp_path):
    assert guide.tip(str(tmp_path)) is None


def test_the_hints_come_in_order_and_each_goes_away_when_done(proj):
    assert guide.tip(proj)["id"] == "voices" and guide.tip(proj)["open"] == "voices"
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"][0]["singers"] = ["A"]
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    assert guide.tip(proj)["id"] == "dance"
    dance_plan.plan(proj, ["afrobeats"], 1)
    assert guide.tip(proj)["id"] == "check"
    guide.record_check(proj, {"fix": 0, "look": 0, "note": 0})
    assert guide.tip(proj) is None


def test_one_singer_needs_no_voices_hint(proj):
    d = json.load(open(os.path.join(proj, "directed.json")))
    d["characters"] = [{"name": "A"}]
    json.dump(d, open(os.path.join(proj, "directed.json"), "w"))
    assert guide.tip(proj)["id"] == "dance"


# ---------------------------------------------------------------- what finishing costs

def test_the_cost_to_finish_is_worked_out_for_every_mode(proj, monkeypatch):
    prices = {"balanced": 0.15, "premium": 0.80, "cheapest": 0.10}
    def pick(project, kind="video"):
        mode = project["routing"]["mode"]
        if mode in ("local", "hybrid") and kind == "video":
            return {"provider": "comfyui", "free": True, "label": "ComfyUI"}
        if kind == "image":
            return {"provider": "kie", "free": False, "label": "Nano Banana", "price_usd": 0.02}
        return {"provider": "kie", "free": False, "label": mode.title(), "price_usd": prices[mode]}
    monkeypatch.setattr(routing, "pick", pick)
    r = guide.finish(proj)
    assert r["shots"] == 2 and r["keyframes"] == 2
    assert r["modes"]["balanced"]["usd"] == pytest.approx(2 * 0.15 + 2 * 0.02) and r["modes"]["premium"]["usd"] == pytest.approx(2 * 0.80 + 2 * 0.02)
    assert r["modes"]["balanced"]["usd"] < r["modes"]["premium"]["usd"]
    assert r["modes"]["local"]["usd"] == pytest.approx(2 * 0.02) or r["modes"]["local"]["free"]


def test_a_long_shot_costs_more_than_a_five_second_one(proj, monkeypatch):
    # video prices are per 5 seconds; a 12.4 s shot is billed as 13 s, not as one 5 s shot
    d = json.load(open(os.path.join(proj, "directed.json")))
    d["scenes"][0]["shots"][1].update(start=10, end=22.4)
    json.dump(d, open(os.path.join(proj, "directed.json"), "w"))
    monkeypatch.setattr(routing, "pick", lambda project, kind="video": {"provider": "kie", "free": False, "label": "X", "price_usd": 1.0 if kind == "video" else 0.1})
    assert guide.finish(proj)["modes"]["premium"]["usd"] == pytest.approx(1.0 + 13 / 5 + 2 * 0.1)


def test_shots_that_are_done_are_not_counted_and_a_missing_price_is_marked_approximate(proj, monkeypatch):
    json.dump({"jobs": [{"shot_id": "S01-01", "state": "ready", "kind": "video", "output": "g/a.mp4"}]}, open(os.path.join(proj, "jobs.json"), "w"))
    monkeypatch.setattr(routing, "pick", lambda project, kind="video": {"provider": "fal", "free": False, "label": "X", "price_usd": None})
    r = guide.finish(proj)
    assert r["shots"] == 1 and r["modes"]["balanced"]["approx"] is True and r["modes"]["balanced"]["usd"] == pytest.approx(routing.FALLBACK_USD["video"] + routing.FALLBACK_USD["image"])


def test_a_mode_with_no_key_says_why(proj, monkeypatch):
    monkeypatch.setattr(routing, "pick", lambda project, kind="video": {"provider": None, "free": False, "reason": "Add a fal.ai, Kie.ai or OpenAI key in Settings to render."})
    assert guide.finish(proj)["modes"]["premium"]["usd"] is None and "key" in guide.finish(proj)["modes"]["premium"]["reason"]


# ---------------------------------------------------------------- one button

def test_prepare_designs_the_dance_checks_the_video_and_changes_nothing_else(proj):
    r = guide.prepare(proj)
    names = {s["step"]: s for s in r["steps"]}
    assert names["Design the dance"]["ok"] and not names["Design the dance"].get("skipped") and names["Check the video"]["ok"]
    assert names["Listen to the voices"]["skipped"] and r["ok"]
    assert os.path.exists(os.path.join(proj, "cache", "checkup.json")) and guide.tip(proj)["id"] == "voices"          # the check and the dance are done; naming the singers is still the person's
    again = guide.prepare(proj)
    assert {s["step"]: s for s in again["steps"]}["Design the dance"]["skipped"]          # the dance it designed is left as it is the second time


def test_prepare_keeps_a_dance_the_person_made(proj):
    dance_plan.plan(proj, ["neo-soul"], 4)
    before = json.load(open(os.path.join(proj, "choreography.json")))["plan"]
    guide.prepare(proj)
    assert json.load(open(os.path.join(proj, "choreography.json")))["plan"] == before


def test_the_check_records_that_it_was_run(proj, capsys):
    assert checkup.main(["run", proj]) == 0
    assert os.path.exists(os.path.join(proj, "cache", "checkup.json"))


# ---------------------------------------------------------------- the sample

def test_the_sample_is_a_whole_free_project(tmp_path):
    d = tmp_path / "s"
    d.mkdir()
    sample.make_song(str(d / "song.wav"))
    json.dump({"title": "Try", "song": "song.wav"}, open(d / "project.json", "w"))
    r = sample.finish(str(d))
    assert r["shots"] >= 8 and r["scenes"] == 3
    plan = json.load(open(d / "production.json"))
    shots = [s for sc in plan["scenes"] for s in sc["shots"]]
    assert all(s["performers"] and s["beats"] for s in shots) and {c["name"] for c in plan["characters"]} == {"Mira", "Joel"}
    kfs = json.load(open(d / "keyframes.json"))["production"]
    assert set(kfs) == {s["id"] for s in shots} and all(os.path.exists(d / v[len("project:"):]) for v in kfs.values())
    sm = json.load(open(d / "songmap.json"))
    assert sm["bpm"] == sample.BPM and len(sm["lyrics"]) == 8 and [s["group"] for s in sm["sections"]] == ["Verse", "Chorus", "Outro"]
    # every free tool works on it, with nothing sent anywhere
    assert guide.tip(str(d))["id"] in ("voices", "dance", "check")
    res = dance_plan.plan(str(d), ["afrobeats"], 1)
    assert res["shots"] >= 4
    assert checkup.run(str(d))["ran"]
    assert guide.finish(str(d))["shots"] == r["shots"]


def test_the_sample_song_is_a_song(tmp_path):
    import soundfile as sf
    p = sample.make_song(str(tmp_path / "x.wav"))
    y, sr = sf.read(p)
    assert abs(len(y) / sr - sample.SECONDS) < 0.1 and abs(y).max() > 0.3


def test_the_sample_can_be_previewed_and_exported_for_free(tmp_path):
    """A moving still for every shot from its colour card, cut to the song: the free preview, end to end, with real ffmpeg."""
    from pulseframe_analysis import golden
    d = tmp_path / "s"
    d.mkdir()
    sample.make_song(str(d / "song.wav"))
    json.dump({"title": "Try", "song": "song.wav"}, open(d / "project.json", "w"))
    sample.finish(str(d))
    out = golden.preview(str(d))
    assert os.path.getsize(os.path.join(str(d), out["export"]["path"]) if not os.path.isabs(out["export"]["path"]) else out["export"]["path"]) > 10000
