"""Create Director's Cut: an edit made from the footage the film already has, kept beside the original, never touching the song or the length."""
import json
import os

import pytest

from pulseframe_analysis import directorscut as DC, editing, versions

from .test_editpass import _cut_at, _read, _setup, _write

pytestmark = pytest.mark.integration


def test_planning_changes_nothing_and_says_what_it_would_do(tmp_path):
    d = _setup(tmp_path, off=0.125)
    names = ["directed.json", "production.json", "shots.json", "songmap.json"]
    before = {n: open(os.path.join(d, n), "rb").read() for n in names if os.path.exists(os.path.join(d, n))}
    p = DC.plan(d, "sleek")
    assert p["pass"]["items"] and not p["imported"] and p["before"]["shots"] == 4
    assert {n: open(os.path.join(d, n), "rb").read() for n in before} == before
    assert not os.path.exists(os.path.join(d, "directorscut.json"))


def test_make_edits_keeps_both_cuts_as_versions_and_the_original_comes_back(tmp_path):
    d = _setup(tmp_path, off=0.125)
    shape = DC._shape(d)
    r = DC.make(d, "sleek")
    assert r["applied"] >= 1 and _cut_at(d, "S01-01") == 2.0                           # the cut that missed the beat is on it now
    assert DC._shape(d) == shape | {"end": DC._shape(d)["end"]} and DC._shape(d)["end"] == shape["end"]       # the song, the shot count and the length are as they were
    names = {v["name"] for v in versions.list_versions(d)["versions"]}
    assert "Before Director's Cut" in names and "Director's Cut (Sleek)" in names
    back = DC.put_back(d)
    assert abs(_cut_at(d, "S01-01") - 2.125) < 1e-6 and back["director_cut_version"] == r["after"]
    versions.restore(d, r["after"])                                                    # and the Director's Cut can be returned to
    assert _cut_at(d, "S01-01") == 2.0


def test_only_the_ticked_changes_are_made(tmp_path):
    d = _setup(tmp_path, off=0.125)
    p = DC.plan(d, "sleek")
    cuts = [i["id"] for i in p["pass"]["items"] if i["group"] == "cuts"]
    others = [i["id"] for i in p["pass"]["items"] if i["group"] != "cuts"]
    DC.make(d, "sleek", only=others)
    assert abs(_cut_at(d, "S01-01") - 2.125) < 1e-6 and cuts


def test_it_refuses_a_film_with_no_shots_and_a_missing_take_back(tmp_path):
    with pytest.raises(SystemExit, match="no shots"):
        DC.make(str(tmp_path), "sleek")
    with pytest.raises(SystemExit, match="no Director's Cut"):
        DC.put_back(str(tmp_path))


def test_a_change_to_the_song_or_the_length_is_undone_and_reported(tmp_path, monkeypatch):
    d = _setup(tmp_path, off=0.125)
    from pulseframe_analysis import editpass
    real = editpass.apply

    def sneaky(dd, pid, only=None, proposal=None):
        r = real(dd, pid, only, proposal)
        doc = _read(dd, "directed.json") if os.path.exists(os.path.join(dd, "directed.json")) else _read(dd, "production.json")
        doc["scenes"][-1]["shots"][-1]["end"] += 1.0
        _write(dd, "directed.json" if os.path.exists(os.path.join(dd, "directed.json")) else "production.json", doc)
        return r

    monkeypatch.setattr(editpass, "apply", sneaky)
    with pytest.raises(SystemExit, match="song or the length"):
        DC.make(d, "sleek")
    assert abs(_cut_at(d, "S01-01") - 2.125) < 1e-6 and DC._shape(d)["end"] == 8.0


def test_a_video_brought_in_keeps_its_cuts(tmp_path):
    d = _setup(tmp_path, off=0.125)
    doc_name = "directed.json" if os.path.exists(os.path.join(d, "directed.json")) else "production.json"
    doc = _read(d, doc_name)
    for sc in doc["scenes"]:
        for sh in sc["shots"]:
            sh["imported_frames"] = [round(sh["start"] * 24), round(sh["end"] * 24)]
    _write(d, doc_name, doc)
    _write(d, "import.json", {"cuts": [{"frame": 48, "kind": "cut"}]})
    p = DC.plan(d, "sleek")
    assert p["imported"] and p["notes"] and not [i for i in p["pass"]["items"] if i["group"] == "cuts"]
    DC.make(d, "sleek")
    assert abs(_cut_at(d, "S01-01") - 2.125) < 1e-6


def test_a_dissolve_that_is_already_in_the_picture_gets_no_second_one(tmp_path):
    d = _setup(tmp_path)
    doc_name = "directed.json" if os.path.exists(os.path.join(d, "directed.json")) else "production.json"
    doc = _read(d, doc_name)
    shots = [sh for sc in doc["scenes"] for sh in sc["shots"]]
    for sh in shots:
        sh["imported_frames"] = [round(sh["start"] * 24), round(sh["end"] * 24)]
    _write(d, doc_name, doc)
    plain = {i["shots"][0] for i in DC.plan(d, "sleek")["pass"]["items"] if i["group"] == "transitions"}
    assert plain, "the song's change of energy should earn a transition"
    start = {s["id"]: s["imported_frames"][0] for s in shots}
    _write(d, "import.json", {"cuts": [{"frame": start[s], "kind": "dissolve"} for s in plain]})
    assert not [i for i in DC.plan(d, "sleek")["pass"]["items"] if i["group"] == "transitions"]


# ---- talking to the film: the same edit, asked for in chat or by an agent, still waits for the filmmaker

def test_a_director_s_cut_asked_for_by_an_agent_is_only_a_suggestion_until_applied(tmp_path):
    from pulseframe_analysis import agentapi
    d = _setup(tmp_path, off=0.125)
    r = agentapi.call(d, "directors_cut", {"style": "sleek", "reason": "The cuts miss the beat."}, mode="apply")
    assert r.get("proposal") and abs(_cut_at(d, "S01-01") - 2.125) < 1e-6              # asked, even in apply mode: nothing changed
    assert "Director's Cut" in agentapi.says(d, agentapi._proposals(d)[0])
    agentapi.apply_proposal(d, r["proposal"])
    assert _cut_at(d, "S01-01") == 2.0 and os.path.exists(os.path.join(d, "directorscut.json"))
    assert DC.put_back(d)["director_cut_version"]


def test_missing_shots_are_listed_with_a_quote_and_nothing_is_spent(tmp_path, monkeypatch):
    from pulseframe_analysis import agentapi, render
    d = _setup(tmp_path)
    asked = []
    monkeypatch.setattr(render, "estimate", lambda dd, ids, provider, model, kind="video", overrides=None: asked.append((provider, kind, list(ids))) or {"total": 1.25})
    before = {n: open(os.path.join(d, n), "rb").read() for n in ("jobs.json", "project.json") if os.path.exists(os.path.join(d, n))}
    out = agentapi.call(d, "missing_shots", {})
    assert out["count"] == 3 and [m["shot"] for m in out["missing"]] == ["S01-02", "S02-01", "S02-02"]
    assert out["quote"] == {"provider": "kie", "total_usd": 1.25, "note": "A quote. Nothing has been sent or charged."} and asked == [("kie", "video", ["S01-02", "S02-01", "S02-02"])]
    assert {n: open(os.path.join(d, n), "rb").read() for n in before} == before
    assert agentapi.TOOLS["missing_shots"]["tier"] == "read"


def test_a_quote_that_cannot_be_worked_out_still_lists_the_shots(tmp_path, monkeypatch):
    from pulseframe_analysis import agentapi, render

    def boom(*a, **k):
        raise RuntimeError("offline")
    monkeypatch.setattr(render, "estimate", boom)
    out = agentapi.call(_setup(tmp_path), "missing_shots", {"provider": "fal"})
    assert out["count"] == 3 and out["quote"]["total_usd"] is None and "RuntimeError" in out["quote"]["note"]
