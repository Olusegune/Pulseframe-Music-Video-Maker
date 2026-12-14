"""The Style Bible: written into every prompt, a scene may be played in its own look, references give identity and not rendering style, and changing look never touches what was made."""
import json
import pytest

from pulseframe_analysis import render as R, stylebible as SB
from pulseframe_analysis import grading
from tests.test_lipsync_mode import SEEDANCE, preview


def test_the_bible_is_one_line_in_every_prompt(tmp_path, monkeypatch):
    out = preview(tmp_path, monkeypatch, look={"style": "claymation", "bible": {"proportions": "big heads, small hands", "materials": "thumbprints in the clay"}})
    text = out["payload"][out["manifest"]["roles"].get("prompt", "prompt")]
    assert "Style bible. Proportions: big heads, small hands. Materials: thumbprints in the clay." in text


def test_an_empty_bible_adds_nothing():
    assert SB.bible_line({"look": {"style": "anime"}}) == "" and SB.bible_line({}) == ""


def test_a_scene_can_be_played_in_its_own_look():
    p = {"look": {"style": "claymation", "scenes": {"6": "live-action"}}}
    assert R.resolve_look(p, 6)["id"] == "live-action" and R.resolve_look(p, 5)["id"] == "claymation" and R.resolve_look(p)["id"] == "claymation"


def test_the_scene_look_reaches_the_prompt(tmp_path, monkeypatch):
    out = preview(tmp_path, monkeypatch, look={"style": "claymation", "scenes": {"1": "anime"}})
    text = out["payload"][out["manifest"]["roles"].get("prompt", "prompt")]
    assert R.styles()["anime"]["prompt"].split(":")[0][:30] in text


def test_references_give_identity_only_in_a_stylised_look():
    assert "do not copy their rendering style" in SB.identity_only("claymation")
    assert SB.identity_only("live-action") == "" and SB.identity_only("auto") == ""


def test_setting_things_is_saved_and_never_touches_jobs(tmp_path, monkeypatch):
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    json.dump({"jobs": [{"id": "a", "shot_id": "S01-01", "kind": "image", "state": "ready", "look": "auto"}, {"id": "b", "shot_id": "S01-01", "kind": "video", "state": "ready", "look": "anime"}]}, open(d + "/jobs.json", "w"))
    r = SB.set_bible(d, {"lighting": "soft, practical"})
    assert r["bible"]["lighting"] == "soft, practical"
    r = SB.set_scene(d, 1, "anime")
    assert r["scenes"][0]["style"] == "anime"
    r = SB.set_scene(d, 1, None)
    assert r["scenes"][0]["style"] is None
    imp = SB.impact(d, "anime")
    assert imp == {"style": "anime", "keyframes": 1, "takes": 0, "shots": ["S01-01"]}
    assert json.load(open(d + "/jobs.json"))["jobs"][0]["look"] == "auto"


def test_a_shot_can_be_played_in_its_own_look_and_beats_its_scene():
    p = {"look": {"style": "claymation", "scenes": {"6": "live-action"}, "shots": {"S06-02": "anime"}}}
    assert R.resolve_look(p, 6, "S06-02")["id"] == "anime"
    assert R.resolve_look(p, 6, "S06-03")["id"] == "live-action" and R.resolve_look(p, 5, "S05-01")["id"] == "claymation"
    assert R.resolve_look(p, 6)["id"] == "live-action" and R.resolve_look(p)["id"] == "claymation"


def test_projects_without_shot_looks_and_unknown_looks_are_ignored():
    assert R.resolve_look({"look": {"style": "claymation"}}, 1, "S01-01")["id"] == "claymation"
    assert R.resolve_look({"look": {"style": "claymation", "shots": {"S01-01": "no-such-look"}}}, 1, "S01-01")["id"] == "claymation"


def test_the_shot_look_reaches_the_prompt_and_is_set_and_cleared(tmp_path, monkeypatch):
    out = preview(tmp_path, monkeypatch, look={"style": "claymation", "shots": {"S01-01": "anime"}})
    text = out["payload"][out["manifest"]["roles"].get("prompt", "prompt")]
    assert R.styles()["anime"]["prompt"].split(":")[0][:30] in text
    d = str(tmp_path / "pv")
    r = SB.set_shot(d, "S01-02", "anime")
    assert r["shots"]["S01-02"] == "anime"
    assert "S01-02" not in SB.set_shot(d, "S01-02", None)["shots"]
    for bad in ("../x", ""):
        try:
            SB.set_shot(d, bad, "anime")
            raise AssertionError("accepted a bad shot id")
        except SystemExit:
            pass
    try:
        SB.set_shot(d, "S01-02", "no-such-look")
        raise AssertionError("accepted an unknown look")
    except SystemExit:
        pass


def test_a_world_saved_from_one_video_gives_another_its_look_and_colours(tmp_path, monkeypatch):
    monkeypatch.setenv("PULSEFRAME_WORLDS_FILE", str(tmp_path / "worlds.json"))
    a, b = tmp_path / "a", tmp_path / "b"
    for d in (a, b):
        d.mkdir()
    (a / "project.json").write_text(json.dumps({"look": {"style": "claymation", "bible": {"palette": "warm ochre"}}}), encoding="utf-8")
    (b / "project.json").write_text(json.dumps({"look": {"style": "anime", "shots": {"S01-01": "anime"}}}), encoding="utf-8")
    grading.set_grade(str(a), "film", None, {"saturation": 1.2})
    wid = SB.save_world(str(a), "Clay town")["worlds"][0]["id"]
    SB.use_world(str(b), wid)
    look = json.loads((b / "project.json").read_text(encoding="utf-8"))["look"]
    assert look["style"] == "claymation" and look["bible"]["palette"] == "warm ochre" and look["shots"] == {"S01-01": "anime"}
    assert grading.load(str(b))["grades"]["film"] == grading.load(str(a))["grades"]["film"]
    assert SB.delete_world(str(b), wid)["worlds"] == []
    with pytest.raises(SystemExit):
        SB.save_world(str(a), "  ")

