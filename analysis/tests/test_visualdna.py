"""Visual DNA: the profile is read from what the project holds, the drift findings are free and only flag, and the Supervisor lists them. Nothing is sent or paid."""
import json
import os

import pytest

from pulseframe_analysis import modellock as ML, supervisor as SV, visualdna as VD

KEEP = ("kie", "nano/banana")
OTHER = ("kie", "gpt/image")


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    (d / "keyframes").mkdir(parents=True)
    shots = [{"id": f"S01-0{n}", "scene": 1, "number": n, "start": n, "end": n + 1.0, "beats": ["A man waits."], "performers": ["Sege"] if n < 3 else ["Mira"],
              "framing": "wide", "camera_moves": [], "source_shots": [f"S01-0{n}"]} for n in (1, 2, 3)]
    json.dump({"meta": {}, "characters": [], "scenes": [{"number": 1, "heading": "A", "start": 0, "end": 4, "notes": {}, "shots": shots}]}, open(d / "production.json", "w"))
    json.dump({"title": "T", "song": "song.wav", "aspect_ratio": "16:9", "look": {"style": "claymation", "bible": {"palette": "ochre and indigo", "lighting": "soft practical"}}},
              open(d / "project.json", "w"))
    json.dump({"duration": 4.0, "lyrics": [], "sections": [], "beats": []}, open(d / "songmap.json", "w"))
    for n in (1, 2, 3):
        open(d / "keyframes" / f"k{n}.png", "wb").write(b"x")
    json.dump({"production": {f"S01-0{n}": f"project:keyframes/k{n}.png" for n in (1, 2, 3)}}, open(d / "keyframes.json", "w"))
    jobs = [{"id": f"kj{n}", "shot_id": f"S01-0{n}", "plan": "production", "provider": (KEEP if n != 3 else OTHER)[0], "model": (KEEP if n != 3 else OTHER)[1], "kind": "image", "state": "ready",
             "output": f"keyframes/k{n}.png", "created": 100 + n, "updated": 100 + n, "overrides": {}, "fix_notes": []} for n in (1, 2, 3)]
    jobs += [{**jobs[0], "id": f"kx{n}", "shot_id": f"S01-0{n}", "created": 50 + n} for n in (1, 2)]                   # earlier pictures on the baseline model, to make it the most used
    json.dump({"jobs": jobs}, open(d / "jobs.json", "w"))
    return d


def score(d, **by_shot):
    json.dump({"scores": by_shot, "anchors": ["keyframes/k1.png"]}, open(d / "stylescore.json", "w"))


def add_person(d, name, pictures=1):
    from pulseframe_analysis import library
    project, lib = library.load(str(d))
    files = []
    for i in range(pictures):
        rel = f"refs/{name}{i}.png"
        os.makedirs(d / "refs", exist_ok=True)
        open(d / rel, "wb").write(b"x")
        files.append(rel)
    library.upsert(str(d), {"id": name.lower(), "kind": "character", "name": name, "files": files})


def test_the_profile_says_what_is_set_and_what_is_missing(proj):
    add_person(proj, "Sege")
    p = VD.profile(str(proj))
    assert p["look"]["id"] == "claymation" and p["bible"]["filled"] == ["palette", "lighting"] and "materials" in p["bible"]["empty"]
    assert p["model"]["policy"] == "locked" and p["model"]["baseline"]
    assert [x["name"] for x in p["people"]] == ["Sege"] and p["people"][0]["in_shots"] and p["unnamed_people"] == ["mira"]
    steps = {s["id"]: s for s in p["checklist"]}
    assert steps["look"]["state"] == "set" and steps["bible"]["state"] == "partial" and steps["bible"]["hint"]
    assert steps["identity"]["state"] == "missing" and "mira" in steps["identity"]["hint"]
    assert steps["model"]["state"] == "set" and steps["anchors"]["state"] == "missing" and steps["drift"]["state"] == "missing"


def test_a_complete_project_has_nothing_missing(proj):
    add_person(proj, "Sege")
    add_person(proj, "Mira")
    score(proj, **{"S01-01": {"score": 9, "image": "keyframes/k1.png"}})
    steps = {s["id"]: s["state"] for s in VD.profile(str(proj))["checklist"]}
    assert steps["identity"] == "set" and steps["anchors"] == "set" and steps["drift"] == "set"


def test_drifting_keyframes_are_flagged_with_their_score_and_a_fix_only_when_there_is_a_picture_to_redo(proj):
    score(proj, **{"S01-01": {"score": 4.5, "drift": "Looks like a photograph.", "fix": "Redraw as clay.", "image": "keyframes/k1.png"}, "S01-02": {"score": 9, "image": "keyframes/k2.png"}})
    f = [x for x in VD.findings(str(proj)) if x["title"].startswith("Keyframe drifts")]
    assert len(f) == 1 and f[0]["shot"] == "S01-01" and "4.5" in f[0]["detail"] and "photograph" in f[0]["detail"]
    assert f[0]["actions"] == ["accept", "ignore", "fix"] and f[0]["basis"] == "kj1" and f[0]["fix"] == "Redraw as clay."


def test_a_keyframe_from_another_model_is_flagged_not_replaced(proj):
    f = [x for x in VD.findings(str(proj)) if x["title"].startswith("Keyframe made with another")]
    assert [x["shot"] for x in f] == ["S01-03"] and f[0]["severity"] == "minor" and f[0]["actions"] == ["accept", "ignore"]
    jobs_before = open(proj / "jobs.json").read()
    VD.findings(str(proj))
    assert open(proj / "jobs.json").read() == jobs_before                                  # looking changes nothing


def test_an_exception_you_made_or_the_adaptive_policy_lowers_it_to_a_note(proj):
    p = json.load(open(proj / "project.json"))
    p["routing"] = {"image_overrides": {"shots": {"S01-03": {"provider": OTHER[0], "model": OTHER[1]}}}}
    json.dump(p, open(proj / "project.json", "w"))
    f = [x for x in VD.findings(str(proj)) if x["title"].startswith("Keyframe made with another")]
    assert f[0]["severity"] == "info" and "you allowed" in f[0]["detail"]


def test_a_person_in_shots_with_no_picture_is_flagged_once_at_their_first_shot(proj):
    add_person(proj, "Sege")
    f = [x for x in VD.findings(str(proj)) if x["title"].startswith("No reference picture")]
    assert [(x["shot"], x["title"]) for x in f] == [("S01-03", "No reference picture for Mira")]
    add_person(proj, "Mira", pictures=0)
    assert any(x["title"].endswith("Mira") for x in VD.findings(str(proj)))                # a person with no picture still counts


def test_the_supervisor_lists_them_and_a_locked_shot_is_left_alone(proj):
    score(proj, **{"S01-01": {"score": 4, "drift": "x", "fix": "y", "image": "keyframes/k1.png"}})
    items = [i for i in SV.collect(str(proj)) if i["source"] == "visual DNA"]
    assert {i["title"] for i in items} >= {"Keyframe drifts from the film's look", "Keyframe made with another picture model", "No reference picture for Sege"}
    json.dump({"S01-01": {"locked": True}}, open(proj / "shots.json", "w"))
    after = [i for i in SV.collect(str(proj)) if i["source"] == "visual DNA"]
    assert not any(i["shot"] == "S01-01" for i in after) and any(i["shot"] == "S01-03" for i in after)


def test_the_findings_are_free(proj, monkeypatch):
    import pulseframe_analysis.stylescore as SS
    monkeypatch.setattr(SS, "run", lambda *a, **k: pytest.fail("a paid vision call was made"))
    import requests
    monkeypatch.setattr(requests, "post", lambda *a, **k: pytest.fail("the network was used"))
    VD.profile(str(proj))
    VD.findings(str(proj))
