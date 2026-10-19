"""The look and the reference pictures: do they agree, what a retry says when the look drifted, and how firmly the look is held. No network, no cost."""
import json
import os

import pytest

from pulseframe_analysis import lookcheck as LC, producer_import as PI, refgen, render as R, styleguard as SG
from tests.test_refgen import _package, _project

pytestmark = [pytest.mark.unit, pytest.mark.regression]
CLAY = {"id": "claymation", "prompt": "Claymation: characters sculpted from plasticine clay with visible fingerprints and tool marks.", "avoid": "smooth CGI surfaces, photorealism"}


@pytest.fixture
def proj(tmp_path):
    d = _project(tmp_path)
    PI.apply(d, _package(tmp_path))
    return d


def _set_look(d, **look):
    p = os.path.join(d, "project.json")
    with open(p, encoding="utf-8") as f:
        pr = json.load(f)
    pr["look"] = look
    with open(p, "w", encoding="utf-8") as f:
        json.dump(pr, f)


def _project_json(d):
    with open(os.path.join(d, "project.json"), encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------- the lock
def test_the_lock_carries_the_looks_own_wording_and_never_list_not_only_its_name():
    s = SG.lock({"look": {"style": "claymation"}}, CLAY)
    assert s.startswith("Style lock: Claymation.") and "fingerprints and tool marks" in s and "Never: smooth CGI surfaces, photorealism." in s


def test_strict_names_the_failure_to_avoid_and_subtle_has_no_lock_at_all():
    assert "clean, smooth, generic digital render" in SG.lock({"look": {"style": "claymation", "strength": "strict"}}, CLAY)
    assert "generic digital render" not in SG.lock({"look": {"style": "claymation"}}, CLAY)
    assert SG.lock({"look": {"style": "claymation", "strength": "subtle"}}, CLAY) is None
    assert SG.sanitize("a photographic close-up", {"look": {"style": "claymation", "strength": "subtle"}}, "claymation") == "a photographic close-up"


def test_an_unknown_strength_is_standard():
    assert SG.strength({"look": {"strength": "loud"}}) == "standard" and SG.strength({}) == "standard" and SG.strength({"look": "text"}) == "standard"


def test_a_prompt_with_no_room_keeps_a_short_lock_rather_than_losing_it():
    from tests.test_styleguard import IMG, PLAN, SHOT
    trace = []
    R.compile_request(SHOT, None, PLAN, {"look": {"style": "claymation"}}, IMG(limit=300), [], trace=trace)
    lock = [b for b in trace if b["text"].startswith("Style lock")]
    assert lock and lock[0]["kept"] and "Claymation" in lock[0]["text"]


# ---------------------------------------------------------------- a retry for the look
def test_only_corrections_about_the_look_trigger_the_retry_line():
    assert SG.flagged_for_look(["The rendering is smooth 3D painterly, not claymation plasticine."])
    assert SG.flagged_for_look(["Make the style match the requested look"])
    assert not SG.flagged_for_look(["Sege has no beard", "The framing is too wide"])
    assert not SG.flagged_for_look(None) and not SG.flagged_for_look([])


def test_the_retry_line_says_the_references_are_for_identity_only():
    p = {"look": {"style": "claymation"}}
    s = SG.retry_line(p, CLAY, ["rendering is painterly not clay"])
    assert "Claymation" in s and "never how it is drawn" in s
    assert SG.retry_line(p, CLAY, ["Sege has no beard"]) is None
    assert SG.retry_line({"look": {"style": "claymation", "strength": "subtle"}}, CLAY, ["rendering is painterly"]) is None
    assert SG.retry_line({"look": {"style": "live-action"}}, {"id": "live-action", "prompt": "x", "avoid": ""}, ["style is off"]) is None


def test_the_retry_line_reaches_the_prompt():
    from tests.test_styleguard import IMG, PLAN, SHOT
    out = R.compile_request(SHOT, None, PLAN, {"look": {"style": "claymation"}}, IMG(), [], None, ["The rendering is painterly, not claymation."])["prompt"]
    assert "Redraw everything in that look" in out
    plain = R.compile_request(SHOT, None, PLAN, {"look": {"style": "claymation"}}, IMG(), [], None, ["Sege has no beard."])["prompt"]
    assert "Redraw everything in that look" not in plain


# ---------------------------------------------------------------- pictures against the look
def test_classification():
    assert LC.classify("claymation", "claymation", False) == "match"
    assert LC.classify("claymation", "feature-3d", False) == "other"
    assert LC.classify("claymation", None, False) == "unrecorded"
    assert LC.classify("claymation", None, True) == "yours"
    assert LC.classify("photoreal-cgi", None, True) == "free" and LC.classify("auto", "x", False) == "free"


def test_a_project_whose_pictures_are_not_known_to_match_is_told_to_check_them(proj):
    _set_look(proj, style="claymation")
    s = LC.status(proj)
    assert s["look"]["family"] == "stylised" and s["items"] and all(i["state"] in ("yours", "unrecorded") for i in s["items"])
    assert s["redraw"] and s["lead"] and "redraw" in s["advice"].lower()


def test_a_look_that_asks_for_realism_has_nothing_to_say(proj):
    _set_look(proj, style="photoreal-cgi")
    s = LC.status(proj)
    assert s["advice"] == "" and all(i["state"] == "free" for i in s["items"])


def test_strength_is_saved_in_the_look_and_standard_clears_it(proj):
    _set_look(proj, style="claymation", notes="n")
    assert LC.set_strength(proj, "strict")["strength"] == "strict"
    assert _project_json(proj)["look"] == {"style": "claymation", "notes": "n", "strength": "strict"}
    assert LC.set_strength(proj, "standard")["strength"] == "standard"
    assert "strength" not in _project_json(proj)["look"]
    with pytest.raises(SystemExit):
        LC.set_strength(proj, "loud")


def test_prefer_matching_puts_pictures_made_in_this_look_first_and_drops_nothing(proj, monkeypatch):
    _set_look(proj, style="claymation")
    a, b = os.path.join(proj, "a.png"), os.path.join(proj, "b.png")
    monkeypatch.setattr(LC, "status", lambda d: {"items": [{"picture": "b.png", "state": "match"}, {"picture": "a.png", "state": "other"}]})
    refs = [{"path": a, "label": "a"}, {"path": b, "label": "b"}]
    p = _project_json(proj)
    assert [r["label"] for r in LC.prefer_matching(proj, p, refs, ["rendering style is off"])] == ["b", "a"]
    assert LC.prefer_matching(proj, p, refs, ["Sege has no beard"]) == refs                       # not about the look: unchanged
    p["look"]["strength"] = "subtle"
    assert LC.prefer_matching(proj, p, refs, ["rendering style is off"]) == refs


# ---------------------------------------------------------------- redrawing in the look
def test_a_restyle_candidate_shows_the_current_picture_for_identity_only_and_carries_the_look(proj):
    _set_look(proj, style="claymation")
    ident = LC.status(proj)["lead"]
    c = [x for x in refgen.candidates(proj, restyle=[ident]) if x["id"] == ident][0]
    assert c["restyle"] and c["reason"] == "redrawn in this look"
    assert "plasticine" in c["prompt"] and "Never: smooth CGI surfaces" in c["prompt"]
    assert len(c["refs"]) == 1 and "ONLY for who or what" in c["refs"][0]["label"] and "do NOT copy how it is drawn" in c["refs"][0]["label"]


def test_the_restyle_screen_lists_only_what_was_asked(proj):
    _set_look(proj, style="claymation")
    ident = LC.status(proj)["lead"]
    assert [c["id"] for c in refgen.status(proj, restyle=[ident])["candidates"]] == [ident]


def test_a_built_prompt_carries_the_chosen_looks_wording(proj):
    _set_look(proj, style="claymation")
    out = refgen._built_prompt(_project_json(proj), {"name": "Cup", "kind": "prop", "locked_rules": ["white mug"]})
    assert "Claymation" in out and "white mug" in out
