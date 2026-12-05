"""Production Model Advisor: hard needs are met or reported, never silently traded for price; the three plans differ for real reasons; applying a plan changes only the pins."""
import json

from pulseframe_analysis import advisor as A


def m(label, family, tier, usd, end=False, song=False, provider="kie", verified=True, key=True):
    return {"kind": "video", "family": family, "label": label, "provider": provider, "model": label.lower().replace(" ", "-"), "tier": tier, "price_usd": usd, "price_basis": "charged",
            "verified": verified, "key": key, "end_frame": end, "follows_song": song, "sees_references": None}


CANDS = [m("Cheap", "vidu-turbo", "economy", 0.10, end=True), m("Wan", "wan", "standard", 0.35), m("Kling", "kling", "standard", 0.50), m("Seedance", "seedance", "premium", 4.5, end=True, song=True)]


def test_economy_is_the_cheapest_that_can_do_the_shot():
    assert A.choose("economy", CANDS, [], ["standard"])[0]["label"] == "Cheap"


def test_a_shot_that_must_land_on_an_end_picture_only_goes_to_a_model_that_takes_one():
    assert A.choose("balanced", CANDS, ["end_frame"], ["transformation"])[0]["end_frame"] is True


def test_balanced_follows_the_apps_own_order_for_people_and_goes_cheap_for_scenery():
    assert A.choose("balanced", CANDS, [], ["close-up"])[0]["label"] == "Kling"
    assert A.choose("balanced", CANDS, [], ["establishing"])[0]["label"] == "Cheap"


def test_premium_takes_the_best_tier_available():
    assert A.choose("premium", CANDS, [], ["standard"])[0]["label"] == "Seedance"


def test_a_need_no_model_meets_is_reported_not_hidden():
    only = [x for x in CANDS if not x["follows_song"]]
    pick, unmet = A.choose("premium", only, ["follows_song"], ["sung"])
    assert pick is not None and unmet == ["follows_song"]


def test_nothing_available_gives_no_model():
    assert A.choose("economy", [], [], ["standard"]) == (None, [])


def test_whole_project_plans_and_apply(tmp_path, monkeypatch):
    from tests.test_lipsync_mode import preview
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    monkeypatch.setattr(A, "registry", lambda kind, providers=None: [dict(x, kind=kind, sees_references=True) for x in CANDS])
    monkeypatch.setattr(A, "shot_kinds", lambda d, shot, plan: {"kinds": ["close-up"], "needs": [], "seconds": 1.2})
    a = A.advise(d, providers=["kie"])
    assert set(a["plans"]) == {"economy", "balanced", "premium"}
    assert a["plans"]["economy"]["total_usd"] < a["plans"]["premium"]["total_usd"]
    assert a["plans"]["premium"]["shots"][0]["model"]["label"] == "Seedance"
    from pulseframe_analysis import routing
    monkeypatch.setattr(routing, "set_", lambda d, data: None)
    out = A.apply(d, "economy", ["kie"])
    assert out["applied"] == "economy" and A.for_shot(d, "S01-01")["plan"] == "economy"
    assert json.load(open(d + "/advisor.json"))["shots"]["S01-01"]["model"]["label"] == "Cheap"


def test_every_plan_keeps_the_films_picture_model_and_says_what_switching_costs(tmp_path, monkeypatch):
    from tests.test_lipsync_mode import preview
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    job = {"kind": "image", "state": "ready", "provider": "kie", "model": "old-banana", "shot_id": "x", "plan": "production", "created": 1}
    json.dump({"jobs": [job, job]}, open(d + "/jobs.json", "w"))
    monkeypatch.setattr(A, "registry", lambda kind, providers=None: [dict(x, kind=kind, sees_references=True) for x in CANDS])
    monkeypatch.setattr(A, "shot_kinds", lambda d, shot, plan: {"kinds": ["close-up"], "needs": [], "seconds": 1.2})
    monkeypatch.setattr(A, "image_limit", lambda p, m: 1)
    monkeypatch.setattr(A, "over_limit", lambda d, shots, limit: ["S01-01"])
    for p in A.advise(d, providers=["kie"])["plans"].values():
        assert p["image_model"]["model"] == "old-banana"
        assert any("Pictures stay on" in n for n in p["notes"]) and any("S01-01" in n for n in p["notes"])


def test_a_recommendation_for_one_shot_says_why_and_warns_when_a_need_cannot_be_met(tmp_path, monkeypatch):
    from tests.test_lipsync_mode import preview
    preview(tmp_path, monkeypatch)
    d = str(tmp_path / "pv")
    sid = A._plan_doc(d)["scenes"][0]["shots"][0]["id"]
    monkeypatch.setattr(A, "registry", lambda kind, providers=None: [dict(x, kind=kind) for x in CANDS if not x["follows_song"]])
    monkeypatch.setattr(A, "shot_kinds", lambda d, shot, plan: {"kinds": ["sung"], "needs": ["follows_song"], "seconds": 4})
    r = A.recommend(d, sid, ["kie"])
    assert r["model"]["provider"] == "kie" and "sung" in r["why"] and "will not lip-sync" in r["warning"] and r["plan"] == "Balanced"
    assert A.recommend(d, sid, []) == {"model": None} and A.recommend(d, "nope", ["kie"]) == {"model": None}
