"""Start and end frames: modes, seamless chaining, no circular chains, the model switch, and what is really sent."""
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import frames as FR
from pulseframe_analysis import library as L
from pulseframe_analysis import render as R


def F(**kw):
    return {"description": "", **kw}


def _video(model, last=True):
    fields = [F(name="prompt", type="string"), F(name="image_url", type="string"),
              F(name="duration", type="string", enum=["5"])]
    if last:
        fields.append(F(name="end_image_url", type="string"))
    return R._finish("fal", model, model, "", fields)


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    (d / "media").mkdir(parents=True)
    shots = [{"id": f"S01-0{i}", "start": (i - 1) * 2.0, "end": i * 2.0, "performers": [], "beats": [f"beat {i}"]} for i in (1, 2, 3)]
    (d / "project.json").write_text(json.dumps({"title": "T", "schema_version": 2}))
    (d / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "heading": "EXT", "shots": shots}]}))
    kf = {}
    for i in (1, 2, 3):
        Image.new("RGB", (32, 18), (i * 40, 0, 0)).save(d / "media" / f"kf{i}.png")
        kf[f"S01-0{i}"] = f"project:media/kf{i}.png"
    (d / "keyframes.json").write_text(json.dumps({"production": kf}))
    (d / "jobs.json").write_text(json.dumps({"jobs": []}))
    return str(d)


def test_no_end_frame_by_default(proj):
    g = FR.get(proj)
    assert g["S01-01"]["end_mode"] == "none" and g["S01-01"]["end"] is None
    assert g["S01-01"]["start"] == "project:media/kf1.png" and g["S01-01"]["next"] == "S01-02" and g["S01-03"]["next"] is None


def test_next_mode_lands_on_the_next_shots_start_and_follows_it(proj):
    FR.set_(proj, "S01-01", {"end_mode": "next"})
    assert FR.get(proj)["S01-01"]["end"] == "project:media/kf2.png"
    kf = json.load(open(os.path.join(proj, "keyframes.json")))
    kf["production"]["S01-02"] = "project:media/kf3.png"          # the next shot's start changes...
    json.dump(kf, open(os.path.join(proj, "keyframes.json"), "w"))
    assert FR.get(proj)["S01-01"]["end"] == "project:media/kf3.png"  # ...and this shot's end follows it


def test_last_shot_cannot_flow_into_nothing(proj):
    with pytest.raises(SystemExit, match="last shot"):
        FR.set_(proj, "S01-03", {"end_mode": "next"})


def test_chaining_never_becomes_circular(proj):
    from pulseframe_analysis import continuity
    continuity.set_shot(proj, "S01-02", {"continuous": True})        # S01-02 starts from S01-01's last frame
    with pytest.raises(SystemExit, match="one or the other"):
        FR.set_(proj, "S01-01", {"end_mode": "next"})
    continuity.set_shot(proj, "S01-02", {"continuous": False})
    FR.set_(proj, "S01-01", {"end_mode": "next"})
    with pytest.raises(SystemExit, match="one or the other"):
        FR.set_start(proj, "S01-02", "previous")


def test_chain_selected_skips_the_last_shot(proj):
    r = FR.chain_shots(proj, ["S01-01", "S01-02", "S01-03"])
    assert r["chained"] == ["S01-01", "S01-02"] and r["skipped"][0]["shot"] == "S01-03"


def test_own_end_frame_from_an_image_you_bring(proj, tmp_path):
    src = tmp_path / "mine.jpg"
    Image.new("RGB", (32, 18)).save(src)
    g = FR.use_image(proj, "S01-02", str(src))
    assert g["end_mode"] == "own" and g["end"].startswith("project:media/S01-02_end_") and src.exists()
    with pytest.raises(SystemExit, match="PNG, JPG"):
        FR.use_image(proj, "S01-02", str(proj) + "/project.json")


def test_locked_shot_frames_cannot_change(proj):
    L.set_shot(proj, "S01-01", locked=True)
    with pytest.raises(SystemExit, match="locked"):
        FR.set_(proj, "S01-01", {"end_mode": "next"})


def test_end_stills_are_options_for_the_end_never_the_start(proj):
    out = "generations/S01-01__e1.png"
    os.makedirs(os.path.join(proj, "generations"), exist_ok=True)
    Image.new("RGB", (32, 18)).save(os.path.join(proj, out))
    kf = json.load(open(os.path.join(proj, "keyframes.json")))
    kf["production"].pop("S01-01")
    json.dump(kf, open(os.path.join(proj, "keyframes.json"), "w"))
    job = {"id": "e1", "shot_id": "S01-01", "plan": "production", "kind": "image", "frame": "end", "state": "ready",
           "output": out, "created": 5, "provider": "fal", "model": "m"}
    json.dump({"jobs": [job]}, open(os.path.join(proj, "jobs.json"), "w"))
    assert L.pending_keyframes(proj) == {} and L.keyframe_options(proj, ["S01-01"])["S01-01"]["options"] == []
    assert [o["job"] for o in FR.options(proj, ["S01-01"])["S01-01"]["options"]] == ["e1"]
    assert FR.choose(proj, "S01-01", "e1")["end"] == "project:" + out


def test_model_switches_to_the_start_end_version_only_when_needed(monkeypatch):
    mans = {"turbo": _video("turbo", last=False), "pro": _video("pro"), "plain": _video("plain", last=False), "both": _video("both")}
    monkeypatch.setattr(R, "manifest", lambda p, m, *a, **k: mans[m])
    monkeypatch.setitem(FR.END_VERSIONS, ("fal", "turbo"), "pro")
    assert FR.model_for("fal", "turbo", False)["model"] == "turbo"                       # no end frame: untouched
    assert FR.model_for("fal", "both", True) == {"provider": "fal", "model": "both", "swapped": False, "supports_end": True, "proven": False}
    assert FR.model_for("fal", "turbo", True) == {"provider": "fal", "model": "pro", "swapped": True, "supports_end": True, "proven": False}
    assert FR.model_for("fal", "plain", True)["supports_end"] is False                   # said plainly, never faked
    monkeypatch.setitem(mans, "bytedance/seedance-2", _video("bytedance/seedance-2"))
    assert FR.model_for("kie", "bytedance/seedance-2", True)["supports_end"] is False      # schema says yes, provider refuses


def test_end_frame_goes_to_the_last_frame_input_and_nowhere_else():
    man = _video("both")
    refs = [{"label": "kf", "url": "START", "keyframe": True}, {"label": "end frame", "url": "END", "endframe": True}]
    p = R.compile_request({"id": "S", "start": 0, "end": 5, "beats": ["x"]}, None, {"scenes": []}, {}, man, refs)
    assert p["image_url"] == "START" and p["end_image_url"] == "END"
    p2 = R.compile_request({"id": "S", "start": 0, "end": 5, "beats": ["x"]}, None, {"scenes": []}, {}, _video("plain", last=False), refs)
    assert "END" not in json.dumps(p2)                                                      # never smuggled in as a reference


def test_enqueue_renders_end_frame_shots_on_the_start_end_version(proj, monkeypatch):
    mans = {"turbo": _video("turbo", last=False), "pro": _video("pro")}
    monkeypatch.setattr(R, "manifest", lambda p, m, *a, **k: mans[m])
    monkeypatch.setitem(FR.END_VERSIONS, ("fal", "turbo"), "pro")
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    FR.set_(proj, "S01-01", {"end_mode": "next"})
    jobs = {j["shot_id"]: j for j in R.enqueue(proj, ["S01-01", "S01-02"], "fal", "turbo", {})}
    assert jobs["S01-01"]["model"] == "pro" and jobs["S01-01"]["swapped_from"] == "turbo"
    assert jobs["S01-01"]["end_frame"] == "project:media/kf2.png"
    assert jobs["S01-02"]["model"] == "turbo" and "end_frame" not in jobs["S01-02"]
    assert R.enqueue(proj, ["S01-01"], "fal", "turbo", {}) == []                            # never queued twice


def test_end_still_prompt_describes_where_the_shot_lands():
    p = FR.end_still_prompt({"visual_prompt": "She runs to the door"}, "her hand on the handle, looking back")
    assert p["visual_prompt"].startswith("The LAST frame") and "hand on the handle" in p["visual_prompt"]
    assert "She runs to the door" in p["visual_prompt"]


# ---------------------------------------------------------------- bringing your own start frame (Midjourney, a photograph, anything)

def test_your_own_image_becomes_the_start_frame_and_is_copied_into_the_project(proj, tmp_path):
    mj = tmp_path / "midjourney_grid_upscaled.png"
    Image.new("RGB", (64, 36), (9, 99, 199)).save(mj)
    g = FR.use_start_image(proj, "S01-02", str(mj))
    assert g["start"].startswith("project:media/S01-02_start_") and g["start_mode"] == "keyframe"
    assert os.path.exists(os.path.join(proj, g["start"][len("project:"):])) and os.path.exists(mj)       # a copy: the original is untouched
    kf = json.load(open(os.path.join(proj, "keyframes.json")))["production"]
    assert kf["S01-02"] == g["start"] and kf["S01-01"] == "project:media/kf1.png"                          # only that shot changed


def test_your_own_start_frame_replaces_a_continue_from_previous_start(proj, tmp_path):
    from pulseframe_analysis import continuity as CT
    CT.set_shot(proj, "S01-02", {"continuous": True})
    assert FR.get(proj)["S01-02"]["start_mode"] == "previous"
    img = tmp_path / "x.jpg"
    Image.new("RGB", (32, 18)).save(img)
    assert FR.use_start_image(proj, "S01-02", str(img))["start_mode"] == "keyframe"


@pytest.mark.parametrize("name,why", [("missing.png", "can't be found"), ("notes.txt", "PNG, JPG or WebP")])
def test_a_bad_start_image_is_refused_in_plain_words(proj, tmp_path, name, why):
    p = tmp_path / name
    if name != "missing.png":
        p.write_text("hi")
    with pytest.raises(SystemExit) as e:
        FR.use_start_image(proj, "S01-01", str(p))
    assert why in str(e.value)


def test_a_locked_shot_keeps_its_start_frame(proj, tmp_path):
    L.set_shot(proj, "S01-01", locked=True)
    img = tmp_path / "x.png"
    Image.new("RGB", (32, 18)).save(img)
    with pytest.raises(SystemExit) as e:
        FR.use_start_image(proj, "S01-01", str(img))
    assert "locked" in str(e.value)
    assert json.load(open(os.path.join(proj, "keyframes.json")))["production"]["S01-01"] == "project:media/kf1.png"
