"""Which video model can carry a shot's performance: judged from declared schemas only, with the rest honestly unknown. Schemas and prices are stand-ins; nothing is fetched or sent."""
import json
import os

import pytest

from pulseframe_analysis import render, routing, video_fit as VF
from tests.test_performance_director import SHOTS, d  # noqa: F401  (the same Exit Plan project)
from tests.test_render import field, man

pytestmark = pytest.mark.unit
S0 = SHOTS[0]            # Tunde and Ada, a sung line under it, 8 s


def schema(*fields, provider="fal"):
    m = man(*fields)
    return {**m, "provider": provider}


FULL = schema(field("prompt", required=True), field("image_url"), field("first_frame_image"), field("image_urls", "array", items="string", max_items=4), field("duration", enum=["4", "6", "8", "10"]),
              field("generate_audio", "boolean"))
BARE = schema(field("prompt", required=True), field("duration", enum=["3", "5"]))
FIRST_ONLY = schema(field("prompt", required=True), field("image_url"), field("duration", enum=["5", "10"]))


def sings(d):
    """Someone on screen sings in S01-01 (the project's own rule for that is a shot marked 'sings', or a framed lead)."""
    p = json.load(open(os.path.join(d, "project.json")))
    json.dump({**p, "sing_shots": {"S01-01": "on"}}, open(os.path.join(d, "project.json"), "w"))


def keyframe(d):
    os.makedirs(os.path.join(d, "media"), exist_ok=True)
    open(os.path.join(d, "media", "kf.png"), "wb").write(b"x")
    json.dump({"production": {"S01-01": "project:media/kf.png"}}, open(os.path.join(d, "keyframes.json"), "w"))


NEED = {"mode": "Acting", "people": 2, "seconds": 8.0, "start_picture": True, "mouth": True, "native_dialogue": False}


# ---------------------------------------------------------------- the judgement is pure and comes from the schema

def test_a_model_that_takes_the_picture_the_references_and_the_length_fits():
    j = VF.judge(NEED, FULL, "fal")
    assert j["gaps"] == []
    assert "starts from your approved picture" in j["fits"] and "takes 4 reference pictures for the 2 people" in j["fits"]


def test_a_model_without_those_inputs_has_gaps_and_is_not_assumed_to_cope():
    j = VF.judge(NEED, BARE, "fal")
    assert "cannot start from your approved picture" in j["gaps"]
    assert any("takes 0 reference pictures; the shot has 2 people" in g for g in j["gaps"])
    assert any("longest clip is 5 s; the shot is 8 s" in g for g in j["gaps"])


def test_a_start_picture_that_already_shows_both_people_is_enough():
    j = VF.judge(NEED, FIRST_ONLY, "fal")
    assert any("already shows them together" in f for f in j["fits"]) and not any("reference" in g for g in j["gaps"])


def test_one_person_needs_no_reference_pictures():
    j = VF.judge({**NEED, "people": 1}, BARE, "fal")
    assert not any("reference" in g for g in j["gaps"])


def test_sound_and_lip_sync_are_judged_by_what_the_model_or_its_provider_offers():
    assert any("lip-sync pass is available on fal" in f for f in VF.judge(NEED, BARE, "fal")["fits"])
    assert any("no lip-sync pass" in g for g in VF.judge(NEED, BARE, "google")["gaps"])
    assert any("make sound itself" in f for f in VF.judge(NEED, schema(field("prompt", required=True), field("generate_audio", "boolean")), "fal")["fits"])
    spoken = {**NEED, "native_dialogue": True}
    assert "cannot speak the lines itself" in VF.judge(spoken, BARE, "fal")["gaps"]
    assert not any("lip-sync" in g for g in VF.judge({**NEED, "mouth": False}, BARE, "google")["gaps"])                      # nobody sings: no lip-sync is asked for


def test_a_shot_with_no_approved_picture_does_not_ask_for_one():
    assert not any("picture" in g and "approved" in g for g in VF.judge({**NEED, "start_picture": False}, BARE, "fal")["gaps"])


# ---------------------------------------------------------------- what the shot asks

def test_what_a_shot_needs_comes_from_the_project(d):
    plan = json.load(open(os.path.join(d, "production.json")))
    n = VF.needs(d, S0, plan)
    assert n["people"] == 2 and n["seconds"] == 8.0 and n["start_picture"] is False and n["mouth"] is False      # an unframed shot is not assumed to sing
    keyframe(d)
    sings(d)
    n = VF.needs(d, S0, plan)
    assert n["start_picture"] is True and n["mouth"] is True


# ---------------------------------------------------------------- ranking

ROWS = [{"label": "Bare", "provider": "fal", "model": "bare", "price_usd": 0.05, "verified": True},
        {"label": "Full", "provider": "fal", "model": "full", "price_usd": 0.40, "verified": False},
        {"label": "Pic", "provider": "kie", "model": "pic", "price_usd": 0.20, "verified": True},
        {"label": "Hidden", "provider": "kie", "model": "hidden", "price_usd": 0.01, "verified": False},
        {"label": "NoPrice", "provider": "kie", "model": "np", "price_usd": None, "verified": True}]
SCHEMAS = {"bare": BARE, "full": FULL, "pic": FIRST_ONLY}


@pytest.fixture
def models(monkeypatch):
    monkeypatch.setattr(routing, "models", lambda kind: ROWS)

    def manifest(provider, model, refresh=False):
        if model not in SCHEMAS:
            raise SystemExit("not readable")
        return SCHEMAS[model]
    monkeypatch.setattr(render, "manifest", manifest)


def test_fewest_gaps_first_then_price_and_a_cheap_model_that_cannot_do_it_is_not_recommended(d, models):
    keyframe(d)
    sings(d)
    r = VF.rank(d, "S01-01")
    labels = [m["label"] for m in r["models"]]
    assert labels[:2] == ["Pic", "Full"]                                   # equal fits and no gaps: the cheaper first
    assert labels.index("Bare") > labels.index("Full")                     # Bare is the cheapest of all but has gaps
    assert r["models"][0]["gaps"] == [] and r["models"][1]["gaps"] == [] and r["models"][2]["gaps"]


def test_a_schema_that_cannot_be_read_is_unknown_not_a_verdict_and_sorts_last(d, models):
    r = VF.rank(d, "S01-01")
    hidden = next(m for m in r["models"] if m["label"] == "Hidden")
    assert hidden["readable"] is False and hidden["fits"] == [] and hidden["gaps"] == [] and "nothing is claimed" in hidden["note"]
    assert r["models"][-1]["label"] == "Hidden" and all(m["label"] != "NoPrice" for m in r["models"])


def test_acting_quality_is_never_claimed_and_proven_models_are_marked_only_as_proven(d, models):
    r = VF.rank(d, "S01-01")
    assert len(r["unknown"]) == 5 and any("face and eyes" in u for u in r["unknown"]) and any("two people interacting" in u for u in r["unknown"])
    assert "not stated by any schema" in r["honest"]
    bare = next(m for m in r["models"] if m["label"] == "Bare")
    assert bare["proven"] is True and next(m for m in r["models"] if m["label"] == "Full")["note"] == "Not yet proven with a real render here."


def test_a_missing_shot_and_a_failing_model_list_are_said_in_plain_words(d, monkeypatch):
    with pytest.raises(SystemExit, match="not in the plan"):
        VF.rank(d, "S99-99")
    monkeypatch.setattr(routing, "models", lambda kind: (_ for _ in ()).throw(RuntimeError("offline")))
    with pytest.raises(SystemExit, match="could not be read"):
        VF.rank(d, "S01-01")


def test_nothing_is_queued_or_written(d, models):
    before = sorted(os.listdir(d))
    VF.rank(d, "S01-01")
    assert sorted(os.listdir(d)) == before and not os.path.exists(os.path.join(d, "jobs.json"))


def test_the_command_line_action(d, models, capsys):
    from pulseframe_analysis import performance_director as PD
    assert PD.main(["video_fit", d, "--data", json.dumps({"shot": "S01-01", "limit": 2})]) == 0
    out = json.loads(capsys.readouterr().out.splitlines()[-1])
    assert out["event"] == "result" and len(out["data"]["models"]) == 2
