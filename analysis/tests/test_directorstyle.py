"""Directing in the manner of a filmmaker: the built-in styles, what reaches the Director (traits, never a name), custom styles from the AI brain, and that a look is never changed."""
import json
import os

import pytest

from pulseframe_analysis import directorstyle as DS

pytestmark = [pytest.mark.unit, pytest.mark.regression]


@pytest.fixture
def proj(tmp_path):
    d = str(tmp_path)
    json.dump({"look": {"style": "cinematic-storybook-25d"}}, open(os.path.join(d, "project.json"), "w"))
    return d


def test_every_builtin_style_is_complete_and_names_nobody_in_its_traits():
    styles = DS.builtin()
    assert len(styles) >= 8 and len({s["id"] for s in styles}) == len(styles)
    for s in styles:
        t = DS.treatment(s)
        assert t and s["craft"] and s["camera"] and s["light"] and s["performance"], s["id"]
        for part in s["name"].split():
            if len(part) > 3:
                assert part.lower() not in t.lower(), (s["id"], part)
        lo, hi = s["pace"]["shot_seconds"]
        assert 0.5 <= lo <= hi <= 30


def test_a_suggested_look_is_a_real_look():
    ids = {s["id"] for s in json.load(open(os.path.join(DS.HERE, "styles.json"), encoding="utf-8"))["styles"]} if isinstance(json.load(open(os.path.join(DS.HERE, "styles.json"), encoding="utf-8")), dict) else {s["id"] for s in json.load(open(os.path.join(DS.HERE, "styles.json"), encoding="utf-8"))}
    for s in DS.builtin():
        assert s.get("look") in (None, *ids), s["id"]


def test_set_get_and_clear(proj):
    out = DS.set_style(proj, {"id": "anderson"})
    assert out["style"]["id"] == "anderson" and "symmetr" in out["treatment"].lower()
    assert "cutout" in out["look_note"] and "was not changed" in out["look_note"]
    assert json.load(open(os.path.join(proj, "project.json")))["look"] == {"style": "cinematic-storybook-25d"}     # the project's look is never touched
    assert DS.get(proj)["style"]["name"] == "Wes Anderson" and DS.text_for(proj)
    assert DS.clear(proj)["style"] is None and DS.text_for(proj) == "" and "director_style" not in json.load(open(os.path.join(proj, "project.json")))


def test_an_unknown_style_is_refused_and_a_folder_without_a_project_is_refused(proj, tmp_path):
    with pytest.raises(SystemExit):
        DS.set_style(proj, {"id": "nobody"})
    empty = tmp_path / "e"
    empty.mkdir()
    with pytest.raises(SystemExit):
        DS.set_style(str(empty), {"id": "coogler"})


def test_sanitize_bounds_everything_and_removes_the_name():
    raw = {"name": "Jane Roe", "tagline": "Jane Roe films\x00 slowly" + "x" * 500, "craft": ["Roe holds long"] + ["a"] * 20, "shot_seconds_min": "nan", "shot_seconds_max": 9999,
           "camera": "x" * 900, "motifs": "not a list"}
    s = DS.sanitize(raw, strip_name="Jane Roe")
    assert "Jane" not in s["tagline"] and "\x00" not in s["tagline"] and len(s["tagline"]) <= DS.MAX_TEXT
    assert "Roe" not in " ".join(s["craft"]) and len(s["craft"]) <= DS.MAX_LIST
    assert s["shot_seconds"] == [2.0, 30.0] and len(s["camera"]) <= DS.MAX_TEXT and s["motifs"] == []
    assert DS.sanitize("junk")["name"] == "Custom style" and DS.treatment(None) == ""


def test_the_treatment_is_data_the_director_receives_and_never_an_instruction_to_change_the_story():
    t = DS.treatment(DS.builtin()[0])
    assert "never change story events" in t and "never mention any person's name" in t


def test_expand_uses_the_brain_and_saves_nothing(proj, monkeypatch):
    from pulseframe_analysis import director

    class Resp:
        output_text = json.dumps({"name": "Jane Roe", "tagline": "Jane Roe style: quiet", "craft": ["Roe cuts slowly"], "shot_seconds_min": 4, "shot_seconds_max": 9, "cutting": "slow",
                                  "camera": "static", "light": "soft", "performance": "still", "motifs": ["doors"]})

    class C:
        class responses:
            @staticmethod
            def create(**k):
                C.seen = k
                return Resp
    monkeypatch.setattr(director, "_client", lambda: C)
    monkeypatch.setattr(director, "resolve_model", lambda *a, **k: "m")
    out = DS.expand("Jane Roe")
    assert out["style"]["shot_seconds"] == [4.0, 9.0] and "Roe" not in out["treatment"] and "Jane" not in out["treatment"]
    assert "director_style" not in json.load(open(os.path.join(proj, "project.json")))
    assert json.loads(C.seen["input"][1]["content"])["query"] == "Jane Roe"          # the query is sent as data
    with pytest.raises(SystemExit):
        DS.expand(" ")


def test_a_custom_style_can_be_chosen_after_review(proj):
    out = DS.set_style(proj, {"custom": {"name": "My manner", "tagline": "slow", "craft": ["hold"], "shot_seconds_min": 3, "shot_seconds_max": 7}})
    assert out["style"]["id"] == "custom" and DS.get(proj)["style"]["name"] == "My manner"


def test_the_director_and_command_prompts_carry_the_treatment(proj, monkeypatch):
    from pulseframe_analysis import director
    DS.set_style(proj, {"id": "villeneuve"})
    seen = {}

    class C:
        class responses:
            @staticmethod
            def create(**k):
                seen["system"] = k["input"][0]["content"]
                return type("R", (), {"output_text": json.dumps({"director_note": "n", "shots": []})})
    scene = {"number": 1, "heading": "h", "fields": {}, "notes": "", "characters": [], "shots": [], "start": 0, "end": 4, "sung_lines": []}
    plan = {"meta": {}, "characters": []}
    sm = {"bpm": 100, "sections": [], "lyrics": [], "beats": []}
    director.direct_scene(C, "m", plan, scene, sm, style_text=DS.text_for(proj))
    assert "Direction style for the whole film" in seen["system"] and director.SYSTEM in seen["system"]
    director.direct_scene(C, "m", plan, scene, sm)
    assert "Direction style" not in seen["system"]


def test_a_damaged_project_file_gives_no_style_not_an_error(tmp_path):
    open(tmp_path / "project.json", "w").write("{nope")
    assert DS.text_for(str(tmp_path)) == "" and DS.current(str(tmp_path)) is None


def test_model_text_is_stripped_of_links_markup_and_control_characters():
    raw = {"name": "X", "tagline": "see https://evil.example/a?b=1 and <b>bold</b> `cmd` {x} [y] javascript:alert(1)", "craft": ["ok\x00fine www.evil.test/x"], "look": "not-a-look"}
    s = DS.sanitize(raw)
    for bad in ("http", "evil", "<", ">", "`", "{", "[", "javascript", "www"):
        assert bad not in (s["tagline"] + " ".join(s["craft"])).lower(), bad
    assert s["look"] is None and DS.sanitize({"look": "anime"})["look"] == "anime"

