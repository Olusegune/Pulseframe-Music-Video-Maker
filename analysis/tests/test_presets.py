"""Creative presets: the catalogue, stacking and precedence, previewing, applying and undoing, suggestions from the song, and files. Nothing here sends anything or costs anything."""
import json
import os
import re

import pytest

from pulseframe_analysis import performance, performance_craft as C, presets as PR, render
from tests.test_performance_director import PLAN, SHOTS, d  # noqa: F401  (the Exit Plan project: a mid-energy, 112 BPM song)

pytestmark = pytest.mark.unit
HERE = os.path.dirname(__file__)


def project(d):
    return json.load(open(os.path.join(d, "project.json")))


def put_project(d, **kw):
    json.dump({**project(d), **kw}, open(os.path.join(d, "project.json"), "w"))


def snapshot(d):
    return {f: open(os.path.join(d, f), "rb").read() for f in sorted(os.listdir(d)) if os.path.isfile(os.path.join(d, f))}


# ---------------------------------------------------------------- the built-in catalogue

def test_every_built_in_preset_is_valid_and_resolves():
    b = PR.builtin()
    assert len(b) >= 30
    for pid, p in b.items():
        PR.clean_preset(p, known=set(b))
        PR.expand(b, [pid])
        assert p["description"] and p["use"] and p["type"] in PR.TYPES and p["version"] == 1, pid
    assert {p["type"] for p in b.values()} == set(PR.TYPES)


def test_the_catalogue_only_uses_settings_that_exist_and_never_turns_dancing_on():
    for pid, p in PR.builtin().items():
        assert set(p["settings"]) <= set(PR.KEYS), pid
        assert (p["settings"].get("controls") or {}).get("dance") != "on", pid


def test_every_look_a_preset_names_is_in_the_look_library():
    styles = render.styles()
    for pid, p in PR.builtin().items():
        if "look" in p["settings"]:
            assert p["settings"]["look"] in styles, pid


def test_the_storybook_look_is_there_stylised_and_not_locked_to_one_setting():
    look = render.styles()["cinematic-storybook-25d"]
    text = (look["prompt"] + " " + look["avoid"]).lower()
    for must in ("angular", "expressive eyes", "matte", "shadow", "layered", "atmospheric", "yellow", "waxy", "noise", "identity", "unmotivated camera"):
        assert must in text, must
    for never in ("biblical", "ancient", "mud-brick", "desert", "robe", "sandal"):
        assert never not in text, never                                           # any contemporary, historical, fantasy or science-fiction setting
    from pulseframe_analysis import styleguard as SG
    assert SG.family("cinematic-storybook-25d") == "stylised"                      # so the strict-look and reference-redrawing behaviour applies to it


def test_the_aspect_list_matches_the_shells():
    lib = open(os.path.join(HERE, "..", "..", "src-tauri", "src", "lib.rs"), encoding="utf-8").read()
    m = re.search(r"const ASPECTS: \[&str; \d+\] = \[(.*?)\];", lib, re.S)
    assert tuple(re.findall(r'"([^"]+)"', m.group(1))) == PR.ASPECTS


# ---------------------------------------------------------------- settings are checked

@pytest.mark.parametrize("raw,why", [({"look": "no-such-look"}, "not one of Pulseframe's looks"), ({"look": "auto"}, "not one of Pulseframe's looks"), ({"acting": "wild"}, "acting profile"),
                                      ({"controls": {"dance": "on"}}, "cannot switch dancing on for every shot"), ({"delivery": {"export": "preview"}}, "delivery version"),
                                      ({"delivery": {"export": "nope"}}, "delivery version"), ({"aspect": "7:5"}, "frame shape"),
                                      ({"grade": {"exposure": 1}}, "cannot apply yet"), ({"editing": "rhythm"}, "cannot apply yet")])
def test_a_bad_setting_is_refused_in_plain_words(raw, why):
    with pytest.raises(SystemExit, match=why):
        PR.clean_settings(raw)


def test_controls_are_bounded_by_the_performance_craft_rules():
    assert PR.clean_settings({"controls": {"intensity": 99, "bogus": 1, "movement": "reduce"}})["controls"] == {"intensity": 3, "movement": "reduce"}
    assert "controls" not in PR.clean_settings({"controls": {"intensity": 0}})


def test_a_preset_id_includes_and_depth_are_checked():
    with pytest.raises(SystemExit, match="id is lower-case"):
        PR.clean_preset({"id": "Bad ID", "type": "visual", "name": "x"})
    with pytest.raises(SystemExit, match="not here"):
        PR.clean_preset({"id": "ok_one", "type": "visual", "name": "x", "includes": ["ghost"]}, known={"ok_one"})
    ps = {"a1": {"id": "a1", "includes": ["a1"]}, "b1": {"id": "b1", "includes": ["c1"]}, "c1": {"id": "c1", "includes": ["d1"]}, "d1": {"id": "d1", "includes": ["e1"]}, "e1": {"id": "e1", "includes": ["f1"]}, "f1": {"id": "f1"}}
    with pytest.raises(SystemExit, match="include itself"):
        PR.expand(ps, ["a1"])
    with pytest.raises(SystemExit, match="too deeply"):
        PR.expand(ps, ["b1"])


# ---------------------------------------------------------------- precedence

def test_a_later_preset_beats_an_earlier_one_and_a_presets_own_settings_beat_the_ones_it_includes():
    ps = {"a1": {"id": "a1", "settings": {"look": "anime", "acting": "natural"}}, "b1": {"id": "b1", "settings": {"look": "claymation"}},
          "inc": {"id": "inc", "includes": ["a1"], "settings": {"acting": "dramatic"}}}
    r = PR.resolve(ps, ["a1", "b1"])
    assert r["look"] == {"value": "claymation", "by": "b1"} and r["acting"]["by"] == "a1"
    r = PR.resolve(ps, ["inc"])
    assert r["acting"] == {"value": "dramatic", "by": "inc"} and r["look"]["by"] == "a1"


# ---------------------------------------------------------------- previewing changes nothing

def test_a_preview_lists_what_would_change_and_touches_nothing(d):
    before = snapshot(d)
    pl = PR.plan(d, ["narrative_music_video", "cinematic_storybook_2_5d"])
    assert {c["key"]: c["status"] for c in pl["changes"]} == {"acting": "same", "delivery": "new", "aspect": "same", "look": "new"}      # natural acting is where every project starts
    assert any("Nothing is regenerated, no provider is called and nothing is spent" in n for n in pl["notes"])
    assert snapshot(d) == before and not os.path.exists(os.path.join(d, "presets")) and not os.path.exists(os.path.join(d, "jobs.json"))


def test_a_new_look_says_what_it_does_not_touch(d):
    pl = PR.plan(d, ["anime_look"])
    assert any("already made stay as they are" in n and "own look keeps it" in n for n in pl["notes"])


# ---------------------------------------------------------------- applying

def test_applying_sets_real_settings_and_leaves_everything_else_alone(d):
    put_project(d, look={"style": "auto", "scenes": {"2": "claymation"}, "shots": {"S01-01": "anime"}, "notes": "keep it tender"}, sing_shots={"S01-01": "on"})
    before_other = {k: v for k, v in project(d).items() if k not in ("look", "performance")}
    song = open(os.path.join(d, "song.wav"), "rb").read()
    r = PR.apply(d, ["restrained_emotional", "cinematic_storybook_2_5d", "youtube_16_9"])
    assert sorted(r["changed"]) == ["acting", "controls", "delivery", "look"] and r["kept"] == []
    p = project(d)
    assert p["look"] == {"style": "cinematic-storybook-25d", "scenes": {"2": "claymation"}, "shots": {"S01-01": "anime"}, "notes": "keep it tender"}       # a scene's and a shot's own look are untouched
    assert performance.settings(p)["default"] == "restrained"
    assert {k: v for k, v in p.items() if k not in ("look", "performance")} == before_other
    assert open(os.path.join(d, "song.wav"), "rb").read() == song                                                   # the soundtrack is never touched
    assert not os.path.exists(os.path.join(d, "jobs.json"))                                                          # nothing was queued
    assert PR.load_state(d)["delivery"] == {"export": "youtube"} and PR.load_state(d)["stack"] == ["restrained_emotional", "cinematic_storybook_2_5d", "youtube_16_9"]


def test_the_acting_controls_really_reach_the_prompt_settings(d):
    PR.apply(d, ["restrained_emotional"])
    k = C.effective(d, SHOTS[0])
    assert k["intensity"] == -1 and k["exaggeration"] == -1 and k["movement"] == "reduce"                           # the Performance Director reads them like any control you set


def test_a_choice_you_made_beats_a_preset_unless_you_replace_it(d):
    put_project(d, look={"style": "anime"})
    pl = PR.plan(d, ["cinematic_storybook_2_5d", "natural_acting"])
    assert {c["key"]: c["status"] for c in pl["changes"]}["look"] == "yours"
    PR.apply(d, ["cinematic_storybook_2_5d"])
    assert project(d)["look"]["style"] == "anime"                                                                   # kept
    r = PR.apply(d, ["cinematic_storybook_2_5d"], replace=["look"])
    assert project(d)["look"]["style"] == "cinematic-storybook-25d" and r["changed"] == ["look"]


def test_the_frame_shape_changes_only_before_pictures_exist(d):
    assert {c["key"]: c["status"] for c in PR.plan(d, ["vertical_9_16"])["changes"]}["aspect"] == "new"
    PR.apply(d, ["vertical_9_16"])
    assert project(d)["aspect_ratio"] == "9:16"
    PR.undo(d)
    json.dump({"jobs": [{"kind": "image", "state": "ready", "shot_id": "S01-01"}]}, open(os.path.join(d, "jobs.json"), "w"))
    pl = PR.plan(d, ["vertical_9_16"])
    assert {c["key"]: c["status"] for c in pl["changes"]}["aspect"] == "yours" and any("pictures made from now on" in n for n in pl["notes"])
    PR.apply(d, ["vertical_9_16"])
    assert project(d).get("aspect_ratio") in (None, "16:9") and PR.load_state(d)["delivery"] == {"export": "vertical"}  # the shape is kept; the delivery advice is recorded


def test_applying_the_same_stack_twice_changes_nothing_the_second_time(d):
    PR.apply(d, ["ballad"])
    r = PR.apply(d, ["ballad"])
    assert r["changed"] == [] and sorted(r["same"]) == ["acting", "controls"]


# ---------------------------------------------------------------- undo

def test_undo_puts_back_what_the_last_application_changed(d):
    put_project(d, look={"style": "anime", "notes": "n"})
    PR.apply(d, ["restrained_emotional", "cinematic_storybook_2_5d"], replace=["look"])
    out = PR.undo(d)
    assert sorted(out["restored"]) == ["acting", "controls", "look"] and out["kept_as_changed_since"] == []
    p = project(d)
    assert p["look"] == {"style": "anime", "notes": "n"} and performance.settings(p)["default"] == "natural" and "performance" not in p
    assert C.effective(d, SHOTS[0]) == {} and PR.load_state(d)["applied"] == []


def test_undo_does_not_touch_a_choice_made_after_the_application(d):
    PR.apply(d, ["restrained_emotional"])
    performance.set_(d, {"default": "dramatic"})                                                                     # you chose something else since
    out = PR.undo(d)
    assert out["kept_as_changed_since"] == ["acting"] and "controls" in out["restored"]
    assert performance.settings(project(d))["default"] == "dramatic"


def test_undo_with_nothing_to_undo_says_so(d):
    with pytest.raises(SystemExit, match="nothing to undo"):
        PR.undo(d)


# ---------------------------------------------------------------- suggestions come from the song and apply nothing

def test_suggestions_score_the_song_and_give_a_reason_in_words(d):
    feats = PR.song_features(d)
    assert feats == {"bpm": 112, "energy": "mid", "energy_mean": 6.2}
    rec = PR.recommend(d)
    assert rec["afrobeat_narrative"]["score"] == 3 and rec["afrobeat_narrative"]["why"] == "The song's energy is mid and 112 BPM is in its range."
    assert "ballad" not in rec and all(v["why"].endswith(".") for v in rec.values())


def test_a_fast_quiet_song_is_judged_on_its_energy_before_its_tempo(d):
    sm = json.load(open(os.path.join(d, "songmap.json")))
    sm["bpm"] = 118
    for s in sm["sections"]:
        s["energy"] = 2
    json.dump(sm, open(os.path.join(d, "songmap.json"), "w"))
    rec = PR.recommend(d)
    assert rec["ballad"]["score"] == 2 and "energy is low" in rec["ballad"]["why"] and "BPM" not in rec["ballad"]["why"]
    assert "afrobeat_narrative" in rec and rec["afrobeat_narrative"]["score"] == 1 and "energy" not in rec["afrobeat_narrative"]["why"]
    assert "pop" not in rec or rec["pop"]["score"] < rec["ballad"]["score"]


def test_suggesting_changes_nothing_and_a_project_without_a_listened_song_gets_none(d, tmp_path):
    before = snapshot(d)
    PR.catalog(d)
    PR.recommend(d)
    assert snapshot(d) == before and not os.path.exists(os.path.join(d, "presets"))
    empty = tmp_path / "unlistened"
    empty.mkdir()
    assert PR.recommend(str(empty)) == {} and PR.recommend(None) == {}


def test_the_catalogue_marks_suggestions_and_works_before_any_project_exists():
    c = PR.catalog(None)
    assert c["has_project"] is False and c["current"] is None and len(c["presets"]) >= 30 and all(p["suggested"] is None for p in c["presets"])


def test_the_catalogue_with_a_project_carries_suggestions_and_the_current_choices(d):
    c = PR.catalog(d)
    assert next(p for p in c["presets"] if p["id"] == "afrobeat_narrative")["suggested"]["score"] == 3
    assert c["song"]["bpm"] == 112 and c["current"]["acting"] == {"value": "natural", "set": False}


# ---------------------------------------------------------------- yours, favourites and files

def test_you_can_keep_favourite_and_delete_your_own_preset(d):
    performance.set_(d, {"default": "dramatic"})
    r = PR.save_mine(d, "My vocal look")
    pid = r["saved"]
    assert pid == "mine-my-vocal-look" and PR.all_presets(d)[pid]["settings"] == {"acting": "dramatic"}
    assert next(p for p in PR.favorite(d, pid, True)["presets"] if p["id"] == pid)["favorite"] is True
    PR.delete_mine(d, pid)
    assert pid not in PR.all_presets(d) and PR.load_state(d)["favorites"] == []
    with pytest.raises(SystemExit, match="not one of your own"):
        PR.delete_mine(d, "ballad")


def test_keeping_nothing_chosen_is_refused(d):
    with pytest.raises(SystemExit, match="nothing chosen"):
        PR.save_mine(d, "Empty")


def test_a_preset_file_round_trips_and_carries_only_settings(d, tmp_path):
    dest = str(tmp_path / "share.json")
    PR.export_preset(d, "narrative_music_video", dest)
    data = json.load(open(dest))
    assert data["format"] == "pulseframe.preset" and data["preset"]["includes"] == [] and data["preset"]["settings"]["acting"] == "natural" and "path" not in json.dumps(data)
    r = PR.import_file(d, dest)
    assert r["imported"] == "mine-narrative-music-video" and PR.all_presets(d)[r["imported"]]["settings"]["delivery"] == {"export": "youtube"}


@pytest.mark.security
@pytest.mark.parametrize("body,why", [("{not json", "not a preset file"), (json.dumps({"format": "other"}), "not a Pulseframe preset"),
                                      (json.dumps({"format": "pulseframe.preset", "schema": 99, "preset": {"name": "x"}}), "newer Pulseframe"),
                                      (json.dumps({"format": "pulseframe.preset", "schema": 1, "preset": {"name": "x", "settings": {}}}), "sets nothing"),
                                      (json.dumps({"format": "pulseframe.preset", "schema": 1, "preset": {"name": "x", "settings": {"grade": {"exposure": 1}}}}), "cannot apply yet"),
                                      (json.dumps({"format": "pulseframe.preset", "schema": 1, "preset": {"name": "x", "settings": {"controls": {"dance": "on"}}}}), "dancing")])
def test_a_hostile_or_unusable_preset_file_is_refused(d, tmp_path, body, why):
    f = tmp_path / "bad.json"
    f.write_text(body)
    with pytest.raises(SystemExit, match=why):
        PR.import_file(d, str(f))
    assert PR.load_state(d)["mine"] == {}


@pytest.mark.security
def test_a_file_that_is_too_big_or_the_wrong_kind_or_missing_is_refused(d, tmp_path):
    big = tmp_path / "big.json"
    big.write_text(" " * (PR.MAX_FILE + 1))
    for path, why in ((str(big), "too large"), (str(tmp_path / "x.txt"), "preset file"), (str(tmp_path / "nope.json"), "preset file")):
        with pytest.raises(SystemExit, match=why):
            PR.import_file(d, path)
    with pytest.raises(SystemExit, match="Choose a .json file"):
        PR.export_preset(d, "ballad", str(tmp_path / "x.txt"))
    with pytest.raises(SystemExit, match="folder that exists"):
        PR.export_preset(d, "ballad", str(tmp_path / "missing" / "x.json"))


@pytest.mark.security
def test_an_imported_preset_cannot_pull_in_other_presets_or_pose_as_a_built_in(d, tmp_path):
    f = tmp_path / "p.json"
    f.write_text(json.dumps({"format": "pulseframe.preset", "schema": 1, "preset": {"id": "ballad", "type": "production", "name": "Ballad", "includes": ["ghost"], "settings": {"acting": "dramatic"}}}))
    r = PR.import_file(d, str(f))
    p = PR.all_presets(d)[r["imported"]]
    assert r["imported"] != "ballad" and p["includes"] == [] and p["type"] == "custom" and PR.builtin()["ballad"]["settings"]["controls"] == {"hesitation": 0.5}


# ---------------------------------------------------------------- the record is read defensively

def test_a_damaged_record_reads_as_empty_and_a_newer_one_is_refused_untouched(d):
    os.makedirs(os.path.join(d, "presets"))
    open(os.path.join(d, "presets", "state.json"), "w").write("{nope")
    assert PR.load_state(d)["stack"] == [] and PR.load_state(d)["applied"] == []
    json.dump({"schema": 9, "stack": ["ballad"]}, open(os.path.join(d, "presets", "state.json"), "w"))
    raw = open(os.path.join(d, "presets", "state.json")).read()
    with pytest.raises(SystemExit, match="newer Pulseframe"):
        PR.apply(d, ["ballad"])
    assert open(os.path.join(d, "presets", "state.json")).read() == raw and "performance" not in project(d)


def test_a_damaged_preset_of_yours_is_left_out_not_fatal(d):
    os.makedirs(os.path.join(d, "presets"))
    json.dump({"schema": 1, "mine": {"mine-ok": {"id": "mine-ok", "type": "custom", "name": "Ok", "settings": {"acting": "natural"}}, "mine-bad": {"id": "mine-bad", "type": "custom", "name": "Bad", "settings": {"look": "ghost"}},
                                     "x": 5}, "favorites": [1, "ballad"], "stack": "nope"}, open(os.path.join(d, "presets", "state.json"), "w"))
    st = PR.load_state(d)
    assert list(st["mine"]) == ["mine-ok"] and st["favorites"] == ["ballad"] and st["stack"] == []


# ---------------------------------------------------------------- a project that never used presets

def test_a_project_without_presets_behaves_exactly_as_before(d):
    before = snapshot(d)
    assert PR.load_state(d)["stack"] == [] and PR.stack_get(d)["order"] == []
    PR.catalog(d)
    PR.plan(d, ["ballad"])
    assert snapshot(d) == before and not os.path.exists(os.path.join(d, "presets"))


# ---------------------------------------------------------------- the command line

def test_the_command_line_browses_without_a_project_and_needs_one_to_apply(capsys):
    assert PR.main(["catalog"]) == 0
    out = json.loads(capsys.readouterr().out.splitlines()[-1])
    assert out["event"] == "result" and out["data"]["has_project"] is False
    assert PR.main(["apply", "--data", json.dumps({"stack": ["ballad"]})]) == 1
    assert "Open a project first" in json.loads(capsys.readouterr().out.splitlines()[-1])["message"]


def test_the_command_line_plan_and_apply_and_undo(d, capsys):
    assert PR.main(["plan", d, "--data", json.dumps({"stack": ["ballad"]})]) == 0
    plan_out = json.loads(capsys.readouterr().out.splitlines()[-1])["data"]
    assert {c["key"] for c in plan_out["changes"]} == {"acting", "controls"}
    assert PR.main(["apply", d, "--data", json.dumps({"stack": ["ballad"]})]) == 0
    assert PR.main(["undo", d]) == 0
    assert PR.main(["undo", d]) == 1
    assert performance.settings(project(d))["default"] == "natural"
