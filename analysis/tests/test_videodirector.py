"""Video Model Director: judges a shot against what a provider documents; names what a model drops; never swaps a model, never picks a preview on its own, never calls an unconnected model usable."""
import json
import os

from pulseframe_analysis import advisor, router, routing, videodirector as V

NEEDS = {"kinds": ["close-up"], "hard": [], "seconds": 6.0, "refs": ["Sege", "Amara", "Bar set"], "aspect": "21:9"}


def reg(label="M", provider="fal", model="m", end=False, song=False, usd=0.5, basis="listed", tier="standard", key=True):
    return {"kind": "video", "family": label, "label": label, "provider": provider, "model": model, "tier": tier, "price_usd": usd, "price_basis": basis, "verified": False, "key": key,
            "end_frame": end, "follows_song": song, "sees_references": None}


def test_the_capability_file_is_complete_and_dated():
    doc = json.load(open(V.CAPS_FILE, encoding="utf-8"))
    need = {"provider", "model", "label", "status", "connected", "checked", "source", "duration", "resolutions", "first_frame", "last_frame", "reference_images", "reference_videos",
            "reference_audio", "continuation", "native_audio", "price_per_second_usd", "notes"}
    for m in doc["models"]:
        assert need <= set(m), (m["model"], need - set(m))
        assert m["source"].startswith("https://") and m["checked"][:2] == "20"
        assert m["status"] in ("preview", "documented")
        lo, hi = m["duration"]
        assert 0 < lo <= hi
    assert all(p["status"] == "not_connected" for p in doc["platforms"])


def test_nothing_documented_is_marked_verified():
    for (p, model) in V.load()["models"]:
        assert (p, model) not in router.VERIFIED, "a model is verified only by a real render, not by reading its docs"


def test_a_model_without_reference_pictures_says_which_would_be_left_out():
    cap = V.caps_for("fal", "kling/v4.5-preview/image-to-video")
    j = V.judge(reg(), cap, NEEDS)
    text = " ".join(j["soft"])
    assert "takes no reference pictures" in text and "Sege" in text and "Amara" in text


def test_too_many_reference_pictures_names_the_extra_ones():
    cap = {**V.caps_for("fal", "kling/v4.5-preview/image-to-video"), "reference_images": 2}
    j = V.judge(reg(), cap, NEEDS)
    assert any("Bar set" in s and "left out" in s for s in j["soft"])


def test_a_shot_longer_than_the_longest_take_is_said_to_need_joined_takes():
    cap = {**V.caps_for("fal", "alibaba/happy-horse/v1.1/image-to-video")}
    j = V.judge(reg(), cap, {**NEEDS, "seconds": 20.0, "refs": []})
    assert any("2 takes and joined" in s for s in j["soft"])


def test_an_end_picture_need_is_a_hard_gap_for_a_model_that_takes_none():
    cap = V.caps_for("fal", "alibaba/happy-horse/v1.1/image-to-video")
    j = V.judge(reg(end=False), cap, {**NEEDS, "hard": ["end_frame"], "refs": []})
    assert j["hard"] == ["takes no end picture"]
    assert V.judge(reg(), V.caps_for("fal", "kling/v4.5-preview/image-to-video"), {**NEEDS, "hard": ["end_frame"], "refs": []})["hard"] == []


def test_the_song_need_is_never_traded_away():
    assert V.judge(reg(song=False), None, {**NEEDS, "hard": ["follows_song"]})["hard"] == ["does not follow the song's vocal"]


def test_an_undocumented_model_lists_what_is_unknown_instead_of_guessing():
    j = V.judge(reg(), None, NEEDS)
    assert j["soft"] == [] and "reference pictures" in j["unknown"]


def test_a_real_or_listed_price_beats_the_documented_one_and_the_documented_one_is_the_dearest_resolution():
    cap = V.caps_for("kie", "kling/v4-5-preview-image-to-video")
    assert V._usd(reg(usd=0.4, basis="charged"), cap, 10) == (0.8, "charged")        # two 5 s units
    usd, basis = V._usd(reg(usd=None, basis="assumed"), cap, 10)
    assert basis == "documented" and usd == round(0.177 * 10, 2)


def project(tmp_path, monkeypatch, aspect="21:9"):
    monkeypatch.setattr(router, "available", lambda p: True)
    d = tmp_path / "p"
    d.mkdir()
    (d / "project.json").write_text(json.dumps({"aspect_ratio": aspect, "routing": {"pins": {"video": {"provider": "fal", "model": "alibaba/happy-horse/v1.1/image-to-video"}}}}), encoding="utf-8")
    (d / "directed.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": [{"id": "S01-01", "start": 0, "end": 6, "framing": "close-up", "performers": ["Sege"]}]}]}), encoding="utf-8")
    return str(d)


def test_recommend_advises_and_never_swaps_the_model_in_use(tmp_path, monkeypatch):
    d = project(tmp_path, monkeypatch)
    monkeypatch.setattr(V, "candidates", lambda providers=None: [reg("HappyHorse 1.1", "fal", "alibaba/happy-horse/v1.1/image-to-video", usd=0.9), reg("Other", "kie", "other", usd=0.3)])
    monkeypatch.setattr(advisor, "shot_kinds", lambda d, shot, plan: {"kinds": ["close-up"], "needs": [], "seconds": 6.0})
    monkeypatch.setattr(V, "_reference_names", lambda *a, **k: ["Sege", "Bar set"])
    before = open(os.path.join(d, "project.json"), encoding="utf-8").read()
    r = V.recommend(d, "S01-01")
    assert open(os.path.join(d, "project.json"), encoding="utf-8").read() == before            # nothing was written
    assert r["current"]["model"] == "alibaba/happy-horse/v1.1/image-to-video"
    cur = next(m for m in r["models"] if m["current"])
    assert any("takes no reference pictures" in s for s in cur["soft"])
    assert "only advises" in r["note"]


def test_a_preview_is_shown_but_never_ranked_first_when_an_ordinary_model_fits(tmp_path, monkeypatch):
    d = project(tmp_path, monkeypatch)
    kling = reg("Kling 4.5 Preview", "fal", "kling/v4.5-preview/image-to-video", usd=0.2)
    monkeypatch.setattr(V, "candidates", lambda providers=None: [kling, reg("HappyHorse 1.1", "fal", "alibaba/happy-horse/v1.1/image-to-video", usd=0.9)])
    monkeypatch.setattr(advisor, "shot_kinds", lambda d, shot, plan: {"kinds": ["close-up"], "needs": [], "seconds": 6.0})
    monkeypatch.setattr(V, "_reference_names", lambda *a, **k: [])
    r = V.recommend(d, "S01-01")
    assert r["best"]["model"] == "alibaba/happy-horse/v1.1/image-to-video"
    assert any(m["preview"] for m in r["models"])


def test_a_model_the_app_cannot_call_is_listed_apart_and_never_among_the_models(tmp_path, monkeypatch):
    d = project(tmp_path, monkeypatch)
    monkeypatch.setattr(V, "candidates", lambda providers=None: [reg("HappyHorse 1.1", "fal", "alibaba/happy-horse/v1.1/image-to-video")])
    monkeypatch.setattr(advisor, "shot_kinds", lambda d, shot, plan: {"kinds": ["close-up"], "needs": [], "seconds": 6.0})
    monkeypatch.setattr(V, "_reference_names", lambda *a, **k: ["Sege", "Amara", "Bar set"])
    r = V.recommend(d, "S01-01")
    assert all(m["provider"] != "meta" for m in r["models"])
    muse = next(n for n in r["not_connected"] if n["provider"] == "meta")
    assert "takes all 3 of this shot's reference pictures" in muse["would_help"] and "makes 21:9 natively" in muse["would_help"]
    assert any(p["provider"] == "runninghub" for p in r["platforms"])


def test_plans_never_pick_a_preview_model_on_their_own():
    assert not any(m["family"] == "kling-45" for m in advisor.registry("video", ["fal", "kie"]))
    assert any(m["family"] == "kling-45" for m in advisor.registry("video", ["fal", "kie"], include_preview=True))
    cheapest = routing._cheapest("video")                                      # only proven (really rendered) models can be the cheapest default
    assert cheapest is None or "4.5-preview" not in cheapest["model"]


# ---- review fix (1.131.1): the engine is given no keys, so the caller says which providers are connected ----
def test_the_connected_providers_come_from_the_caller_not_the_environment(monkeypatch):
    for k in ("KIE_API_KEY", "FAL_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    rows = V.candidates(["kie"])
    assert any(r["key"] for r in rows) and all(r["key"] == (r["provider"] == "kie") for r in rows)
    assert not any(r["key"] for r in V.candidates([]))


def test_the_model_in_use_is_read_from_the_project_pin():
    proj = {"routing": {"pins": {"video": {"provider": "kie", "model": "kling/v4-5-preview-image-to-video"}}}}
    assert V._current(proj)["provider"] == "kie" and V._current({}) == {}
