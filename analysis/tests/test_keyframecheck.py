"""The free look check over the keyframes: a film-wide cast, noise, waxy smoothness and shots that stand out are found from the pictures alone; faces are not compared; fixes only switch on export options."""
import json
import os

import numpy as np
import pytest
from PIL import Image

from pulseframe_analysis import colormatch as CM, keyframecheck as K

RNG = np.random.default_rng(7)


def picture(path, rgb=(128, 128, 128), noise=0.0, blur=False):
    """A 320x180 picture: a soft gradient with some edges, tinted `rgb`, with gaussian noise of the given sigma."""
    x = np.linspace(0, 1, 320)[None, :].repeat(180, 0)
    y = np.linspace(0, 1, 180)[:, None].repeat(320, 1)
    base = 0.35 + 0.3 * x + 0.1 * y + (0.15 * ((x * 8).astype(int) % 2) if not blur else 0)
    img = np.stack([base * (c / 128.0) * 255 for c in rgb], -1)
    img = img + RNG.normal(0, noise, img.shape)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(path)


def project(tmp_path, pics: dict, **kw):
    d = tmp_path / "p"
    (d / "kf").mkdir(parents=True)
    json.dump({"title": "T", "song": "s.wav", **kw}, open(d / "project.json", "w"))
    shots = [{"id": sid, "scene": 1, "number": i, "start": i * 2.0, "end": i * 2.0 + 2, "beats": ["x"], "performers": []} for i, sid in enumerate(pics, 1)]
    json.dump({"scenes": [{"number": 1, "heading": "INT.", "start": 0, "end": 99, "shots": shots}]}, open(d / "production.json", "w"))
    jobs = []
    for i, (sid, spec) in enumerate(pics.items()):
        picture(str(d / "kf" / f"{sid}.png"), **spec)
        jobs.append({"id": f"j{i}", "shot_id": sid, "plan": "production", "kind": "image", "state": "ready", "output": f"kf/{sid}.png", "model": "m", "provider": "kie", "created": i + 1})
    json.dump({"jobs": jobs}, open(d / "jobs.json", "w"))
    return str(d)


def ids(report):
    return {f["id"]: f for f in report["findings"]}


NEUTRAL = {"rgb": (128, 128, 128), "noise": 2.0}
YELLOW = {"rgb": (150, 140, 70), "noise": 2.0}


def test_a_clean_neutral_film_has_nothing_to_report(tmp_path):
    r = K.check(project(tmp_path, {f"S{i}": NEUTRAL for i in range(5)}))
    assert r["checked"] == 5 and r["findings"] == [] and r["ok"] and r["faces_compared"] is False


def test_a_film_wide_yellow_cast_is_found_and_the_advice_is_in_plain_words(tmp_path):
    r = K.check(project(tmp_path, {f"S{i}": YELLOW for i in range(4)}))
    f = ids(r)["cast"]
    assert r["cast"]["name"] in ("yellow", "orange") and f["fix"] == "neutralise" and not f["applied"] and not r["ok"]
    assert f["reroll"] == sorted(f"S{i}" for i in range(4)) and "yellow" in f["reroll_note"]
    assert "Neutralise" in f["advice"]


def test_one_coloured_scene_is_not_a_film_wide_cast(tmp_path):
    r = K.check(project(tmp_path, {**{f"S{i}": NEUTRAL for i in range(4)}, "S9": YELLOW}))
    assert "cast" not in ids(r)


def test_a_warm_look_that_asks_for_warmth_is_left_alone(tmp_path):
    r = K.check(project(tmp_path, {f"S{i}": YELLOW for i in range(4)}, clean_image={"warm": True}))
    assert "cast" not in ids(r)


def test_heavy_noise_is_found_and_film_grain_that_the_look_wants_is_not(tmp_path):
    noisy = {"rgb": (128, 128, 128), "noise": 14.0}
    d = project(tmp_path, {"S1": noisy, "S2": noisy, "S3": NEUTRAL})
    f = ids(K.check(d))["noise"]
    assert f["shots"] == ["S1", "S2"] and f["fix"] == "denoise"
    (tmp_path / "p" / "project.json").write_text(json.dumps({"title": "T", "clean_image": {"grain": True}}))
    assert "noise" not in ids(K.check(d))


def test_noise_in_one_shot_only_offers_to_make_it_again(tmp_path):
    f = ids(K.check(project(tmp_path, {"S1": {"rgb": (128, 128, 128), "noise": 14.0}, "S2": NEUTRAL, "S3": NEUTRAL, "S4": NEUTRAL})))["noise"]
    assert f["shots"] == ["S1"] and f["fix"] is None and f["reroll"] == ["S1"]


def test_waxy_smoothness_is_flagged_only_where_the_look_has_realistic_people(tmp_path):
    flat = {"rgb": (128, 128, 128), "noise": 0.0, "blur": True}
    d = project(tmp_path, {f"S{i}": flat for i in range(4)})
    assert "smooth" in ids(K.check(d))
    (tmp_path / "p" / "project.json").write_text(json.dumps({"title": "T", "look": {"id": "claymation"}}))
    assert "smooth" not in ids(K.check(d))


def test_a_shot_that_stands_out_from_the_rest_is_named(tmp_path):
    blue = {"rgb": (40, 70, 220), "noise": 2.0}
    f = ids(K.check(project(tmp_path, {**{f"S{i}": NEUTRAL for i in range(1, 5)}, "S5": blue})))["drift"]
    assert f["shots"] == ["S5"] and f["fix"] == "colour_match" and "Faces are not compared" in f["advice"]


def test_too_few_pictures_say_nothing_about_the_whole_film(tmp_path):
    r = K.check(project(tmp_path, {"S1": YELLOW}))
    assert "cast" not in ids(r) and r["checked"] == 1 and r["total"] == 1


def test_a_rejected_or_missing_still_is_not_measured(tmp_path):
    d = project(tmp_path, {"S1": NEUTRAL, "S2": NEUTRAL})
    jobs = json.load(open(os.path.join(d, "jobs.json")))
    jobs["jobs"][1]["rejected"] = True
    json.dump(jobs, open(os.path.join(d, "jobs.json"), "w"))
    r = K.check(d)
    assert r["checked"] == 1 and r["total"] == 2


def test_the_cast_fix_switches_on_the_export_option_changes_no_picture_and_shows_as_applied(tmp_path):
    d = project(tmp_path, {f"S{i}": YELLOW for i in range(4)})
    before = open(os.path.join(d, "kf", "S0.png"), "rb").read()
    r = K.fix(d, "neutralise")
    assert ids(r)["cast"]["applied"] and r["ok"]
    assert CM.load(d)["neutralise"] is True and CM._shift(CM.load(d)) != (0.0, 0.0)             # the export will take the cast out
    assert open(os.path.join(d, "kf", "S0.png"), "rb").read() == before
    assert "lutyuv" in CM.filter_for(d, "S0")


def test_the_denoise_fix_and_unknown_fixes(tmp_path):
    d = project(tmp_path, {"S1": {"rgb": (128, 128, 128), "noise": 14.0}, "S2": {"rgb": (128, 128, 128), "noise": 14.0}})
    assert ids(K.fix(d, "denoise"))["noise"]["applied"] and "hqdn3d" in CM.filter_for(d, "S1")
    with pytest.raises(SystemExit):
        K.fix(d, "format_disk")


def test_the_cli_prints_a_result_event(tmp_path, capsys):
    d = project(tmp_path, {f"S{i}": NEUTRAL for i in range(3)})
    assert K.main(["check", d]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["event"] == "result" and out["data"]["checked"] == 3
    assert K.main(["fix", d, "--data", json.dumps({"fix": "nope"})]) == 1
