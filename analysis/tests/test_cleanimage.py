"""The clean-image guard (no colour cast, waxy skin or heavy noise in prompts) and the absolute colour-cast check with its neutralise/denoise export filter."""
import json
import os
import re

import pytest

from pulseframe_analysis import cleanimage as CI, colormatch as CM


def look(i="live-action", prompt="Cinematic live-action footage."):
    return {"id": i, "prompt": prompt, "avoid": ""}


def test_the_guard_asks_for_neutral_colour_natural_skin_and_no_noise():
    t = CI.positive({}, look("photoreal-cgi"))
    assert "neutral white balance" in t and "visible pores" in t and "no heavy grain or noise" in t and "no beauty-filter" in t
    n = CI.negative_terms({}, look("photoreal-cgi"))
    for w in ("yellow cast", "sepia", "waxy skin", "image noise"):
        assert w in n


def test_stylised_looks_get_no_skin_wording_and_grainy_looks_keep_their_grain():
    assert "skin" not in CI.positive({}, look("anime", "Anime-inspired 2D animation."))
    assert "yellow" in CI.positive({}, look("anime", "Anime-inspired 2D animation."))
    film = CI.negative_terms({}, look("live-action"))
    assert "heavy grain" not in film and "excessive noise" in film                                  # film grain is part of live-action; heavy noise still is not


def test_a_warm_or_grainy_look_and_the_project_switch_override_the_guard():
    assert "yellow" not in CI.negative_terms({}, look("auto", "A faded sepia nostalgic memory with soft grain."))
    assert "grain" not in CI.negative_terms({}, look("auto", "Shot on 16mm film."))
    assert "yellow" not in CI.negative_terms({"clean_image": {"warm": True}}, look("auto"))
    assert CI.positive({"clean_image": {"enabled": False}}, look("auto")) == "" and CI.negative_terms({"clean_image": {"enabled": False}}, look("auto")) == ""
    assert "skin" in CI.negative_terms({"clean_image": {"skin": True}}, look("anime", "Anime."))


def test_merge_adds_the_terms_once():
    base = "text, yellow cast"
    out = CI.merge_negative(base, {}, look("auto"))
    assert out.count("yellow cast") == 1 and out.startswith("text")


def test_every_shot_prompt_carries_the_guard_and_negative_models_get_it_as_a_negative():
    from tests.test_anatomy import build, video_model
    p = build({"performers": [], "beats": ["The sea."]}, video_model(negative=False), project={"look": "A watercolour film."})
    assert "neutral white balance" in p["prompt"] and "negative_prompt" not in p
    q = build({"performers": [], "beats": ["The sea."]}, video_model(negative=True), project={"look": "A watercolour film."})
    assert "yellow cast" in q["negative_prompt"]
    off = build({"performers": [], "beats": ["The sea."]}, video_model(negative=False), project={"look": "A watercolour film.", "clean_image": {"enabled": False}})
    assert "neutral white balance" not in off["prompt"]


# ---- cast measurement

def stat(u, v, y=120):
    return {"y": [y, 20], "u": [u, 5], "v": [v, 5]}


def test_cast_names_the_tint_and_measures_distance_from_neutral():
    assert CM.cast_of(stat(128, 128))["name"] == "neutral"
    c = CM.cast_of(stat(104, 138))                                                                  # a yellow film
    assert c["name"] == "yellow" and c["du"] == -24 and c["amount"] > CM.CAST_FLAG
    assert CM.cast_of(stat(150, 110))["name"] == "blue"
    assert CM.cast_of(stat(95, 160))["name"] == "orange"


def test_the_film_cast_ignores_one_coloured_scene():
    stats = {"a": stat(128, 128), "b": stat(127, 129), "c": stat(129, 127), "d": stat(60, 150)}
    assert CM.film_cast(stats)["amount"] < CM.CAST_FLAG
    yellow = {k: stat(105, 137) for k in "abcd"}
    assert CM.film_cast(yellow)["amount"] >= CM.CAST_FLAG


@pytest.fixture
def yellow_film(tmp_path):
    d = tmp_path / "film"
    d.mkdir()
    stats = {f"S01-0{i}": stat(104 + i, 138 - i) for i in range(1, 4)}
    json.dump({"enabled": False, "strength": 0.7, "reference": None, "shots": {}, "stats": stats, "analysed": 1}, open(d / "grade.json", "w"))
    return str(d)


def test_a_film_wide_cast_turns_neutralise_on_by_default_and_the_filter_pushes_the_other_way(yellow_film):
    s = CM.state(yellow_film)
    assert s["cast_found"] and s["cast"]["name"] == "yellow" and s["neutralise"] is True
    f = CM.filter_for(yellow_film, "S01-02")
    m = re.fullmatch(r"lutyuv=u='clip\(val\*1\.0000\+\((-?[\d.]+)\),16,240\)':v='clip\(val\*1\.0000\+\((-?[\d.]+)\),16,240\)'", f)
    assert m and float(m[1]) > 0 and float(m[2]) < 0                                                # more blue (U up), less red-yellow (V down)
    assert abs(float(m[1])) <= CM.MAX_SHIFT and abs(float(m[2])) <= CM.MAX_SHIFT
    CM.set_options(yellow_film, {"neutralise": False})
    assert CM.filter_for(yellow_film, "S01-02") == "" and CM.state(yellow_film)["neutralise"] is False


def test_a_neutral_film_is_left_alone_and_denoise_is_a_separate_mild_option(yellow_film):
    g = json.load(open(os.path.join(yellow_film, "grade.json")))
    g["stats"] = {k: stat(128, 128) for k in "abc"}
    json.dump(g, open(os.path.join(yellow_film, "grade.json"), "w"))
    assert CM.state(yellow_film)["cast_found"] is False and CM.filter_for(yellow_film, "a") == ""
    CM.set_options(yellow_film, {"denoise": "light"})
    assert CM.filter_for(yellow_film, "a") == "hqdn3d=1.5:1.2:4:3"
    CM.set_options(yellow_film, {"denoise": "bogus"})
    assert CM.state(yellow_film)["denoise"] == "light"                                              # an unknown value is ignored


def test_the_cast_is_taken_out_of_the_exported_pixels(tmp_path):
    from tests.test_colormatch import ff, pixel
    import subprocess
    from pulseframe_analysis import export as E
    d = tmp_path / "f"
    d.mkdir()
    json.dump({"enabled": False, "strength": 0.7, "shots": {}, "analysed": 1, "stats": {"a": stat(104, 138), "b": stat(104, 138)}}, open(d / "grade.json", "w"))
    f = CM.filter_for(str(d), "a")
    src, out = str(tmp_path / "y.mp4"), str(tmp_path / "o.png")
    ff("-f", "lavfi", "-i", "color=c=0xd8c060:s=64x64:r=24:d=1", "-pix_fmt", "yuv420p", src)         # a yellowish grey-gold frame
    ff("-i", src, "-vf", f, "-frames:v", "1", out)
    ff("-i", src, "-frames:v", "1", str(tmp_path / "raw.png"))
    from PIL import Image
    def bmr(p):
        r, g, b = Image.open(p).convert("RGB").getpixel((32, 32))
        return b - (r + g) / 2
    assert bmr(out) > bmr(str(tmp_path / "raw.png")) + 5                                          # less yellow: blue relative to red/green rises


def test_stylised_materials_never_get_photographic_pores_unless_asked():
    for i in ("feature-3d", "rotoscope", "claymation", "puppet", "auto", "custom", ""):
        assert "pores" not in CI.positive({}, look(i, "Characters sculpted in smooth clay.")), i
        assert "skin" not in CI.negative_terms({}, look(i, "Characters sculpted in smooth clay.")), i
    assert "pores" in CI.positive({}, look("custom", "A photorealistic portrait film."))
    assert "pores" not in CI.positive({}, look("custom", "Painted figures, not photorealistic."))


def test_the_skin_detail_choice_overrides_the_look_and_the_project_switch_overrides_both():
    assert "pores" in CI.positive({"look": {"style": "feature-3d", "skin": "on"}}, look("feature-3d", "3D."))
    assert "pores" not in CI.positive({"look": {"style": "live-action", "skin": "off"}}, look("live-action"))
    assert "pores" not in CI.positive({"clean_image": {"skin": False}, "look": {"style": "live-action", "skin": "on"}}, look("live-action"))
    assert CI.parts({}, {"style": "photoreal-cgi"})["skin"] is True                      # the stored look, as the keyframe check passes it
