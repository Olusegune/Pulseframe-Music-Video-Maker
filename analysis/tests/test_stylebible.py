"""The Style Bible: written into every prompt, a scene may be played in its own look, references give identity and not rendering style, and changing look never touches what was made."""
import json

from pulseframe_analysis import render as R, stylebible as SB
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
