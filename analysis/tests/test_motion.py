"""Motion presets: recipes that make ordinary, editable layers from the song. Free and local; they use the song map once and the same overlay engine as every other layer."""
import json
import os
import subprocess

import numpy as np
import pytest
from PIL import Image

from pulseframe_analysis import layerkit as K, motion as M, overlays as O
from pulseframe_analysis.export import NO_WINDOW, ffmpeg

LYRICS = [{"text": "quiet start", "start": 2.0, "end": 4.0}, {"text": "building now", "start": 6.0, "end": 8.0}, {"text": "LOUD CHORUS HERE", "start": 11.0, "end": 13.0}, {"text": "last one", "start": 14.0, "end": 15.0}]
SECTIONS = [{"start": 0.0, "end": 5.0, "label": "INTRO", "group": "Intro", "energy": 3}, {"start": 5.0, "end": 10.0, "label": "VERSE", "group": "Verse 1", "energy": 5},
            {"start": 10.0, "end": 14.0, "label": "CHORUS", "group": "Chorus", "energy": 9}, {"start": 14.0, "end": 16.0, "label": "OUTRO", "group": "Outro", "energy": 4}]


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T"}, open(d / "project.json", "w"))
    json.dump({"duration": 16.0, "bpm": 120.0, "beats": [0.5 * i for i in range(32)], "downbeats": [0.0, 2.0, 4.0], "accents": [11.0, 12.0], "sections": SECTIONS, "lyrics": LYRICS}, open(d / "songmap.json", "w"))
    return str(d)


def layers(d, group=None):
    return [o for o in O.load(d) if group is None or o.get("group") == group]


# ---------------------------------------------------------------- the catalogue

def test_every_preset_is_described_and_has_a_distinct_id_and_valid_options():
    assert len({p["id"] for p in M.PRESETS}) == len(M.PRESETS) == len(M.BY_ID)
    for p in M.PRESETS:
        assert p["name"] and p["description"] and p["kind"] in ("lyrics", "title", "structure")
        for o in p["options"]:
            assert o["type"] in ("choice", "bool", "colour", "number", "text") and o["key"] and o["label"]
        if p["kind"] == "lyrics":
            assert p["anim"] in O.ANIMS + ("energy",)


def test_the_catalogue_says_what_the_song_offers_and_what_is_applied(proj):
    c = M.catalog(proj)
    assert c["song"] == {"lines": 4, "sections": 4, "duration": 16.0, "tempo": True} and c["applied"] == {}
    M.apply(proj, "lyrics_rise")
    assert M.catalog(proj)["applied"] == {"lyrics_rise": 4}


# ---------------------------------------------------------------- lyrics

def test_a_lyrics_preset_makes_one_ordinary_layer_per_line_timed_to_the_song(proj):
    r = M.apply(proj, "lyrics_pop", {"position": "middle", "upper": True, "color": "#ffd166", "size": 0.09})
    made = layers(proj, "motion:lyrics_pop")
    assert r["made"] == 4 and [o["text"] for o in made][0] == "QUIET START"
    assert all(o["anim"] == "pop" and o["color"] == "#ffd166" and o["y"] == 0.5 and o["size"] == 0.09 for o in made)
    times = K.line_times(K._lines(proj))
    assert [(o["start"], o["end"]) for o in made] == times and made[0]["start"] < 2.0 < made[0]["end"]       # on screen as the line is sung


def test_the_energy_preset_decides_each_lines_movement_from_its_sections_energy(proj):
    r = M.apply(proj, "lyrics_energy")
    anims = {o["text"]: (o["anim"], o["size"]) for o in layers(proj, "motion:lyrics_energy")}
    assert anims["quiet start"][0] == "fade" and anims["building now"][0] == "rise" and anims["LOUD CHORUS HERE"][0] == "accent"
    assert anims["LOUD CHORUS HERE"][1] > anims["building now"][1] > anims["quiet start"][1]                       # louder is bigger
    assert any("1 quiet" in n or "2 quiet" in n or "quiet" in n for n in r["notes"])


def test_the_energy_preset_without_section_energy_says_so_and_moves_every_line_the_same_way(proj):
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    for s in sm["sections"]:
        s.pop("energy")
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    r = M.apply(proj, "lyrics_energy")
    assert {o["anim"] for o in layers(proj, "motion:lyrics_energy")} == {"rise"} and any("no section energy" in n for n in r["notes"])


def test_a_lyrics_look_replaces_another_lyrics_look_and_nothing_else(proj):
    O.add(proj, {"kind": "text", "text": "My own title", "start": 0, "end": 3})
    M.apply(proj, "lyrics_clean")
    M.apply(proj, "title_card", {"title": "Exit Plan"})
    r = M.apply(proj, "lyrics_typewriter")
    assert r["replaced"] == 4
    assert layers(proj, "motion:lyrics_clean") == [] and len(layers(proj, "motion:lyrics_typewriter")) == 4
    assert len(layers(proj, "motion:title_card")) == 2 and any(o["text"] == "My own title" for o in O.load(proj))


def test_a_song_without_timed_lyrics_is_told_so_and_nothing_is_written(proj):
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"] = []
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    with pytest.raises(SystemExit, match="no timed lyric lines"):
        M.apply(proj, "lyrics_clean")
    assert not os.path.exists(os.path.join(proj, "overlays.json"))


def test_kinetic_lyrics_from_the_layers_panel_are_warned_about_and_left_alone(proj):
    K.lyrics_layers(proj, {"anim": "fade"})
    r = M.plan(proj, "lyrics_rise")
    assert any("already have kinetic lyrics" in n for n in r["notes"])
    M.apply(proj, "lyrics_rise")
    assert len(layers(proj, K.GROUP)) == 4


# ---------------------------------------------------------------- titles and structure

def test_a_title_card_has_a_title_and_a_subtitle_that_follows_it(proj):
    M.apply(proj, "title_card", {"title": "  Exit   Plan ", "subtitle": "a film by the song", "at": 1, "hold": 5})
    dim, t, s = layers(proj, "motion:title_card")
    assert dim["kind"] == "fill" and dim["opacity"] < 0.5 and (dim["start"], dim["end"]) == (1.0, 6.0)                 # the picture is dimmed behind the lettering
    assert t["text"] == "Exit Plan" and (t["start"], t["end"]) == (1.0, 6.0) and s["start"] == 1.4 and s["end"] == 6.0 and t["size"] > s["size"]
    with pytest.raises(SystemExit, match="Write the title"):
        M.plan(proj, "title_card", {"title": "   "})


def test_a_lower_third_is_a_rule_a_name_and_an_optional_line(proj):
    M.apply(proj, "lower_third", {"name": "Sege Amara", "role": "singer", "at": 2})
    kinds = [(o["kind"], o.get("text", "")) for o in layers(proj, "motion:lower_third")]
    assert kinds == [("shape", ""), ("text", "Sege Amara"), ("text", "singer")]
    M.apply(proj, "lower_third", {"name": "Only a name"})
    assert len(layers(proj, "motion:lower_third")) == 2                                                          # the earlier one was replaced, not added to


def test_end_credits_run_one_after_another_and_say_when_they_run_past_the_song(proj):
    r = M.apply(proj, "end_credits", {"lines": "Directed by A\n\nMusic by B\nThanks to C", "each": 2})
    scrim, *cr = layers(proj, "motion:end_credits")
    assert scrim["kind"] == "fill" and scrim["opacity"] >= 0.5 and scrim["start"] == cr[0]["start"] and scrim["end"] == cr[-1]["end"]       # dimmed for as long as the credits run
    assert [o["text"] for o in cr] == ["Directed by A", "Music by B", "Thanks to C"] and cr[1]["start"] == cr[0]["end"] and r["notes"] == []
    assert cr[-1]["end"] <= 15.0                                                                                  # by default they finish a second before the end
    late = M.plan(proj, "end_credits", {"lines": "A\nB\nC\nD", "each": 4, "at": 10})
    assert any("run past the end" in n for n in late["notes"])
    with pytest.raises(SystemExit, match="at least one credit"):
        M.plan(proj, "end_credits", {"lines": "  \n "})


def test_section_labels_name_each_section_at_its_start(proj):
    M.apply(proj, "section_labels")
    lab = layers(proj, "motion:section_labels")
    assert [o["text"] for o in lab] == ["INTRO", "VERSE 1", "CHORUS", "OUTRO"][:0] or [o["text"] for o in lab] == ["INTRO", "VERSE 1", "CHORUS"]       # a two-second outro is too short to label
    assert all(o["anim"] == "slide_right" for o in lab) and lab[1]["start"] == pytest.approx(5.1)


# ---------------------------------------------------------------- plan, safety, undo, editing

def test_a_plan_shows_what_would_be_made_and_changes_nothing(proj):
    r = M.plan(proj, "lyrics_clean")
    assert r["count"] == 4 and r["replaces"] == 0 and len(r["sample"]) == 4 and r["sample"][0]["anim"] == "fade"
    assert not os.path.exists(os.path.join(proj, "overlays.json"))


def test_the_layers_made_are_ordinary_and_can_be_edited_restyled_and_undone(proj):
    M.apply(proj, "lyrics_clean")
    first = layers(proj)[0]
    O.update(proj, first["id"], {"text": "Changed by hand", "anim": "bounce", "color": "#ff0000"})
    assert next(o for o in O.load(proj) if o["id"] == first["id"])["text"] == "Changed by hand"
    O.undo(proj)
    O.undo(proj)                                                                                                    # the layers' own undo takes the preset back
    assert O.load(proj) == []


def test_removing_a_preset_takes_away_only_its_layers(proj):
    O.add(proj, {"kind": "text", "text": "Keep me", "start": 0, "end": 2})
    M.apply(proj, "title_card", {"title": "T"})
    assert M.remove(proj, "title_card")["removed"] == 2
    assert [o["text"] for o in O.load(proj)] == ["Keep me"]
    with pytest.raises(SystemExit, match="not here"):
        M.remove(proj, "nonsense")


def test_the_layer_limit_is_respected_with_a_plain_message(proj):
    items = [{"id": f"ov_{i:08x}", "kind": "text", "text": "x", "start": 0, "end": 1, "x": 0.5, "y": 0.5, "size": 0.05, "color": "#ffffff", "anim": "fade", "enabled": True} for i in range(O.MAX_OVERLAYS - 2)]
    O._save(proj, items, track=False)
    with pytest.raises(SystemExit, match="Remove some layers first"):
        M.apply(proj, "lyrics_clean")
    assert len(O.load(proj)) == O.MAX_OVERLAYS - 2


def test_hostile_options_are_cleaned_or_refused_never_passed_on(proj):
    M.apply(proj, "title_card", {"title": "x" * 5000, "color": "red; drawtext=evil", "at": "soon", "hold": 1e9, "subtitle": ["a"]})
    t = next(o for o in layers(proj, "motion:title_card") if o["kind"] == "text")
    assert len(t["text"]) <= 120 and t["color"] == "#ffffff" and t["start"] == 0.5 and t["end"] - t["start"] == 30.0
    M.apply(proj, "lyrics_clean", {"position": "../../x", "size": float("nan"), "color": 5, "upper": "yes"})
    assert {o["y"] for o in layers(proj, "motion:lyrics_clean")} == {0.86}
    with pytest.raises(SystemExit, match="not here"):
        M.build(proj, "../x", {})
    assert M.build.__name__ and M._colour(None) == "#ffffff"


def test_a_damaged_song_map_reads_as_nothing_rather_than_crashing(proj):
    open(os.path.join(proj, "songmap.json"), "w").write("[" * 100000)
    with pytest.raises(SystemExit, match="no timed lyric lines"):
        M.apply(proj, "lyrics_clean")
    assert M.catalog(proj)["song"]["lines"] == 0


def test_the_door_speaks_json_and_refuses_an_unknown_action(proj, capsys):
    assert M.main(["catalog", proj]) == 0 and json.loads(capsys.readouterr().out.splitlines()[-1])["data"]["presets"]
    assert M.main(["apply", proj, "--data", json.dumps({"preset": "lyrics_rise"})]) == 0
    assert M.main(["apply", proj, "--data", json.dumps({"preset": "nonsense"})]) == 1 and "not here" in capsys.readouterr().out
    with pytest.raises(SystemExit, match="Unknown"):
        M.run(proj, "explode", {})
    assert set(M.ACTIONS) == {"catalog", "plan", "apply", "remove"}


# ---------------------------------------------------------------- drawn by the same engine as every other layer

@pytest.mark.integration
def test_the_layers_a_preset_makes_are_drawn_by_the_overlay_engine_only_while_they_are_up(proj, tmp_path):
    video = str(tmp_path / "v.mp4")
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=blue:s=320x180:r=24:d=6", "-f", "lavfi", "-i", "sine=frequency=330:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-shortest", video], check=True, creationflags=NO_WINDOW)
    M.apply(proj, "title_card", {"title": "HELLO", "at": 2, "hold": 3, "color": "#ffffff"})
    assert O.burn(proj, video, 320, 180) == {"count": 2, "captions": 0}                      # the lettering and the layer that dims the picture behind it

    def bright(t):
        out = str(tmp_path / f"f{t}.png")
        subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", video, "-frames:v", "1", out], check=True, creationflags=NO_WINDOW)
        return int((np.asarray(Image.open(out).convert("RGB")).astype(int).sum(axis=2) > 500).sum())
    assert bright(0.5) == 0 and bright(3.5) > 100 and bright(5.8) == 0


def test_a_hostile_song_map_leaves_out_what_it_cannot_read_and_never_stops_the_preset(proj):
    sm = {"duration": "forever", "sections": [5, {"start": "x", "end": 3}, {"start": 0, "end": 1e999, "label": "BAD"}, {"start": 2, "end": 9, "group": "Good", "energy": "loud"}, {"start": 12, "end": 20, "group": "Fine", "energy": 8}],
          "lyrics": [{"text": "ok", "start": 1, "end": 3}, {"text": "bad", "start": float("nan"), "end": 2}, {"text": "huge", "start": 10 ** 400, "end": 1}, "junk", {"text": "late", "start": 90000, "end": 90001}, {"text": "fine too", "start": 4, "end": 6}]}
    open(os.path.join(proj, "songmap.json"), "w").write(json.dumps(sm))
    c = M.catalog(proj)
    assert c["song"]["lines"] == 2 and c["song"]["sections"] == 2 and c["song"]["duration"] == 0.0
    assert M.apply(proj, "lyrics_energy")["made"] == 2
    assert M.apply(proj, "section_labels")["made"] == 2
    assert [o["text"] for o in layers(proj, "motion:section_labels")] == ["GOOD", "FINE"]


def test_a_song_with_more_lines_than_the_layer_limit_is_refused_before_any_work(proj):
    sm = json.load(open(os.path.join(proj, "songmap.json")))
    sm["lyrics"] = [{"text": f"line {i}", "start": i, "end": i + 0.5} for i in range(O.MAX_OVERLAYS + 5)]
    json.dump(sm, open(os.path.join(proj, "songmap.json"), "w"))
    with pytest.raises(SystemExit, match="layers at most"):
        M.plan(proj, "lyrics_clean")
