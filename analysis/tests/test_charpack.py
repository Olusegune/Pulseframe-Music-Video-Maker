"""Character reference pack, whole workflow with a stand-in provider: an imported portrait, an imported character sheet, and a character made in the app."""
import hashlib
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import charpack, library, refgen, render as R

from tests.test_refgen import FakeKie, _fake_manifest, proj  # noqa: F401


def pid(item, sheet, panel):
    return f"pack_{sheet}.{panel}__{item}"


@pytest.fixture
def wired(tmp_path, monkeypatch):
    (tmp_path / "project.json").write_text(json.dumps({"look": {"style": "claymation"}, "routing": {"mode": "balanced"}}))
    made = tmp_path / "made.png"
    Image.new("RGB", (80, 120), "yellow").save(made)
    FakeKie.sent, FakeKie.source = [], str(made)
    monkeypatch.setitem(R.PROVIDERS, "kie", FakeKie)
    monkeypatch.setattr(R, "manifest", _fake_manifest)
    monkeypatch.setattr(R, "estimate_payload", lambda *a: {"usd": 0.02, "basis": "test"})
    return str(tmp_path)


def character(d, name, size, colour, item="c1"):
    Image.new("RGB", size, colour).save(os.path.join(d, f"{item}.png"))
    library.upsert(d, {"id": item, "kind": "character", "name": name, "files": [f"{item}.png"]})
    return item


def digest(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def make(d, ids):
    refgen.queue(d, ids, "kie", "fake/model", confirmed=True, views=ids)
    R.run(d, poll_every=0)
    return {j["asset_id"]: j for j in refgen.status(d)["jobs"] if j["asset_id"] in ids and j["state"] == "ready" and not j.get("used")}


def panel(d, item, sheet, key):
    return next(p for s in charpack.state(d, item)["sheets"] if s["id"] == sheet for p in s["panels"] if p["key"] == key)


def walk(d, item):
    """Price, confirm, generate, approve one, retry it, approve the retry, assemble. The character's own pictures never change."""
    files = next(i for i in library.load(d)[1]["items"] if i["id"] == item)["files"]
    original = digest(os.path.join(d, files[0]))
    ids = [pid(item, "turnaround", "front"), pid(item, "expressions", "joy"), pid(item, "poses", "walk"), pid(item, "vocal", "ah"), pid(item, "detail", "hands")]
    assert refgen.estimate(d, ids, "kie", "fake/model", views=ids)["count"] == 5
    with pytest.raises(SystemExit, match="Confirm the price"):
        refgen.queue(d, ids, "kie", "fake/model", views=ids)
    assert FakeKie.sent == []
    jobs = make(d, ids)
    assert len(jobs) == 5 and len(FakeKie.sent) == 5
    assert all(p["image_urls"] == [f"https://files/{os.path.basename(files[0])}"] for p in FakeKie.sent)           # every panel is shown the master
    assert panel(d, item, "turnaround", "front")["status"] == "review" and panel(d, item, "turnaround", "front")["file"] is None
    first = jobs[ids[0]]
    refgen.use(d, first["id"])
    assert panel(d, item, "turnaround", "front")["file"] == first["output"]
    again = make(d, [ids[0]])[ids[0]]
    assert panel(d, item, "turnaround", "front")["file"] == first["output"]                  # a retry replaces nothing until approved
    refgen.use(d, again["id"])
    after = next(i for i in library.load(d)[1]["items"] if i["id"] == item)
    assert after["files"] == files and digest(os.path.join(d, files[0])) == original
    assert after["pack"]["panels"]["turnaround.front"]["file"] == again["output"] and os.path.isfile(os.path.join(d, first["output"]))
    assert any(h.get("file") == first["output"] for h in after["pack"]["history"])
    sheet = next(s for s in charpack.contact_sheet(d, item, "turnaround")["sheets"] if s["id"] == "turnaround")["contact_sheet"]
    assert os.path.isfile(os.path.join(d, sheet))


def test_an_imported_portrait_names_what_is_inferred_and_needs_it_approved(wired):
    item = character(wired, "Ada", (60, 80), "red")
    assert refgen.candidates(wired, views=[pid(item, "turnaround", "back")]) == []                       # nothing before a master is approved
    with pytest.raises(SystemExit, match="unseen parts"):
        charpack.set_master(wired, item, "c1.png", ["face"], True)
    charpack.set_master(wired, item, "c1.png", ["face"], True, "Plain blue jeans and white trainers; hair tied low at the back.")
    assert panel(wired, item, "turnaround", "back")["inferred"]
    walk(wired, item)
    front = FakeKie.sent[0]["prompt"]
    assert "Plain blue jeans" in front and "art style and rendering" in front and "body proportions" in front and "plasticine" not in front


def test_an_imported_character_sheet_keeps_its_style_unless_a_change_is_asked(wired):
    item = character(wired, "Sege", (140, 70), "blue")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True)
    walk(wired, item)
    assert all("plasticine" not in p["prompt"] and "does not show" not in p["prompt"] for p in FakeKie.sent)
    library.set_proportions(wired, item, {}, "Very long legs.")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True, use_style=True, use_proportions=True, change="now sixty years old")
    assert panel(wired, item, "turnaround", "front")["outdated"]
    prompt = refgen.candidates(wired, views=[pid(item, "poses", "walk")])[0]["prompt"]
    assert "plasticine" in prompt and "Very long legs" in prompt and "now sixty years old" in prompt and "art style and rendering" not in prompt


def test_a_character_made_in_the_app(wired):
    library.upsert(wired, {"id": "c9", "kind": "character", "name": "Nia", "files": []})
    prompts = {"c9": {"text": "A tall singer in a green coat"}}
    refgen.queue(wired, ["c9"], "kie", "fake/model", confirmed=True, prompts=prompts)
    R.run(wired, poll_every=0)
    refgen.use(wired, refgen.status(wired)["jobs"][0]["id"])
    file = charpack.state(wired, "c9")["pictures"][0]
    charpack.set_master(wired, "c9", file, list(charpack.SHOWS), True)
    FakeKie.sent = []
    walk(wired, "c9")


def test_a_picture_with_several_people_must_be_cut_out_first(proj):  # noqa: F811  (a ProducerOne package with a cast lineup)
    items = library.load(proj)[1]["items"]
    solomon = next(i for i in items if i["name"] == "Solomon")
    lineup = next(f for f in solomon["files"] if f.endswith(".png"))
    assert charpack.state(proj, solomon["id"])["shared"][lineup]
    with pytest.raises(SystemExit, match="Cut Solomon out"):
        charpack.set_master(proj, solomon["id"], lineup, list(charpack.SHOWS), True)
    cara = next(i for i in items if i["name"] == "Cara")
    with pytest.raises(SystemExit, match="Cut Cara out"):
        charpack.set_master(proj, cara["id"], cara["files"][0], list(charpack.SHOWS), only_them=False)


def test_every_panel_has_an_id_the_engine_reads_back():
    for sheet, (_, panels) in charpack.SHEETS.items():
        for key, *_ in panels:
            assert charpack.split(pid("c1", sheet, key)) == (sheet, key, "c1")
    assert charpack.split("pack_nonsense.x__c1") == ("", "", "") and charpack.split("view_front__c1") == ("", "", "")
    assert sum(len(p) for _, p in charpack.SHEETS.values()) <= refgen.MAX_BATCH


def approved_pose(d):
    item = character(d, "Ada", (80, 120), "red")
    charpack.set_master(d, item, "c1.png", list(charpack.SHOWS), True)
    job = make(d, [pid(item, "poses", "relaxed")])[pid(item, "poses", "relaxed")]
    refgen.use(d, job["id"])
    return item, job


def test_explicit_panel_routing_preserves_originals_and_queued_revision(wired):
    item, job = approved_pose(wired)
    shot = {"id": "S01-01", "performers": ["Ada"]}
    project, lib = library.load(wired)
    assert len(library.reference_files(wired, project, shot)) == 1
    charpack.route_panel(wired, item, "poses.relaxed", True)
    project, lib = library.load(wired)
    files = library.reference_files(wired, project, shot)
    assert len(files) == 2 and files[1]["role"] == "pose"
    assert any(f["path"].endswith(job["output"]) for f in files)
    used = library.record_refs(wired, lib, shot, 1)
    assert len(used) == 2 and all(r["sha256"] for r in used)
    charpack.route_panel(wired, item, "poses.relaxed", False)
    project, lib = library.load(wired)
    assert next(i for i in lib["items"] if i["id"] == item)["files"] == ["c1.png"]
    assert len(library.reference_files(wired, project, shot)) == 1
    # A previously queued job must still receive the approved panel, via its stored revision.
    assert len(library.reference_files(wired, project, shot, job_refs=used)) == 2
    assert os.path.isfile(os.path.join(wired, job["output"]))


def test_unapproved_or_outdated_panel_cannot_be_routed(wired):
    item, _ = approved_pose(wired)
    with pytest.raises(SystemExit, match="Approve"):
        charpack.route_panel(wired, item, "poses.walk", True)
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True)
    with pytest.raises(SystemExit, match="earlier design"):
        charpack.route_panel(wired, item, "poses.relaxed", True)


def test_applied_style_change_marks_panel_outdated_without_replacing_it(wired):
    item = character(wired, "Ada", (80, 120), "red")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True, use_style=True)
    job = make(wired, [pid(item, "poses", "relaxed")])[pid(item, "poses", "relaxed")]
    refgen.use(wired, job["id"])
    p, lib = library.load(wired)
    p["look"] = {"style": "anime"}
    library.save_library(wired, p, lib)
    row = panel(wired, item, "poses", "relaxed")
    assert row["outdated"] and row["file"] == job["output"]
    with pytest.raises(SystemExit, match="earlier design"):
        charpack.route_panel(wired, item, "poses.relaxed", True)


def test_cancel_is_character_scoped_and_preserves_submitted_and_approved(wired):
    item, approved = approved_pose(wired)
    other = character(wired, "Ben", (80, 120), "blue", "c2")
    charpack.set_master(wired, other, "c2.png", list(charpack.SHOWS), True)
    ids = [pid(item, "poses", "walk"), pid(item, "poses", "seated"), pid(other, "poses", "walk")]
    refgen.queue(wired, ids, "kie", "fake/model", confirmed=True, views=ids)
    store = R.Store(wired)
    sent = next(j for j in store.jobs if j.get("asset_id") == ids[1])
    store.update(sent, state="submitted", provider_job_id="already-sent")
    charpack.cancel_pending(wired, item)
    states = {j["asset_id"]: j["state"] for j in R.Store(wired).jobs}
    assert states[ids[0]] == "dismissed" and states[ids[1]] == "submitted" and states[ids[2]] == "queued"
    assert panel(wired, item, "poses", "relaxed")["file"] == approved["output"]


def test_cancellation_does_not_clobber_a_renderer_claim_or_newer_submission(wired):
    import time
    item = character(wired, "Ada", (80, 120), "red")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True)
    ids = [pid(item, "poses", "walk")]
    refgen.queue(wired, ids, "kie", "fake/model", confirmed=True, views=ids)
    stale = R.Store(wired)
    live = R.Store(wired)
    live.update(live.jobs[0], claimed={"pid": 12345, "t": time.time()})
    assert not stale.cancel_pending(stale.jobs[0])
    live.update(live.jobs[0], state="submitted", provider_job_id="p1")
    assert not stale.cancel_pending(stale.jobs[0])
    assert R.Store(wired).jobs[0]["state"] == "submitted"


def test_routed_panel_reaches_the_shot_payload_and_model_limit_preview(wired):
    item, job = approved_pose(wired)
    shot = {"id": "S01-01", "performers": ["Ada"], "visual_prompt": "Ada greets us.", "description": "Ada greets us.", "start": 0, "end": 3}
    with open(os.path.join(wired, "production.json"), "w") as f:
        json.dump({"scenes": [{"number": 1, "shots": [shot]}]}, f)
    charpack.route_panel(wired, item, "poses.relaxed", True)
    preview = R.preview(wired, "S01-01", "kie", "fake/model", {}, kind="image")
    assert any(r["path"] == job["output"] for r in preview["references"])
    assert len(preview["payload"]["image_urls"]) == 2
    R.enqueue(wired, ["S01-01"], "kie", "fake/model", {}, kind="image")
    R.run(wired, poll_every=0)
    assert any(job["output"].split("/")[-1] in url for url in FakeKie.sent[-1]["image_urls"])


def test_pack_quote_cannot_queue_a_changed_master(wired):
    item = character(wired, "Ada", (80, 120), "red")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True)
    ids = [pid(item, "turnaround", "front")]
    quote = refgen.estimate(wired, ids, "kie", "fake/model", views=ids)
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True, change="Blue jacket")
    with pytest.raises(SystemExit, match="confirm again"):
        refgen.queue(wired, ids, "kie", "fake/model", confirmed=True, views=ids, quote_signature=quote["signature"])
    assert R.Store(wired).jobs == []


def test_a_changed_master_file_cannot_silently_change_a_queued_panel(wired):
    item = character(wired, "Ada", (80, 120), "red")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True)
    ids = [pid(item, "poses", "walk")]
    quote = refgen.estimate(wired, ids, "kie", "fake/model", views=ids)
    refgen.queue(wired, ids, "kie", "fake/model", confirmed=True, views=ids, quote_signature=quote["signature"])
    Image.new("RGB", (80, 120), "green").save(os.path.join(wired, "c1.png"))
    R.run(wired, poll_every=0)
    job = R.Store(wired).jobs[0]
    assert job["state"] == "failed" and "master picture changed" in job["error"]
    assert FakeKie.sent == []


def test_take_records_design_dependency_and_warns_without_changing_approval(wired):
    item, _ = approved_pose(wired)
    shot = {"id": "S01-01", "performers": ["Ada"]}
    p, lib = library.load(wired)
    used = library.record_refs(wired, lib, shot, 1)
    assert used[0]["design_context"]
    saved_take = {"refs_used": used}
    assert library._earlier(lib, {}, saved_take, library._pack_contexts(p, lib)) == []
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True, change="Blue jacket")
    p, lib = library.load(wired)
    assert library._earlier(lib, {}, saved_take, library._pack_contexts(p, lib)) == ["Ada"]
    assert saved_take == {"refs_used": used}


def _approved(d, item, keys, **master):
    charpack.set_master(d, item, f"{item}.png", shows=list(charpack.SHOWS), only_them=True, **master)
    ids = [pid(item, *k.split(".")) for k in keys]
    for job in make(d, ids).values():
        refgen.use(d, job["id"])
    return {k: panel(d, item, *k.split("."))["file"] for k in keys}


def _item(d, item="c1"):
    return next(i for i in library.load(d)[1]["items"] if i["id"] == item)


def test_use_in_shots_gives_three_single_pictures_their_jobs_and_can_be_put_back(wired):
    d = wired
    item = character(d, "Mira", (80, 120), "red")
    f = _approved(d, item, ["detail.face", "turnaround.front", "poses.walk"])
    use = charpack.state(d, item)["use"]
    assert use["ready"] and not use["active"] and use["picks"] == {"identity": "c1.png", "face": f["detail.face"], "figure": f["turnaround.front"]}
    charpack.use_in_shots(d, item)
    it = _item(d)
    assert it["files"] == ["c1.png", f["detail.face"], f["turnaround.front"]] and [it["roles"][x] for x in it["files"]] == ["identity", "face", "figure"]
    sent = library.reference_files(d, library.load(d)[0], {"id": "S1", "performers": ["Mira"]})
    assert [r["role"] for r in sent] == ["identity", "face", "figure"] and not any(r["sheet"] for r in sent)      # keyframes drop sheets
    charpack.use_in_shots(d, item, {"identity": f["detail.face"], "figure": f["poses.walk"]})
    assert _item(d)["files"] == [f["detail.face"], f["poses.walk"]]
    assert charpack.state(d, item)["master"]                                     # the pack can still make panels from the set-aside master
    charpack.stop_using(d, item)
    assert _item(d)["files"] == ["c1.png"] and not charpack.state(d, item)["use"]["active"] and os.path.isfile(os.path.join(d, f["detail.face"]))
    with pytest.raises(SystemExit, match="no earlier pictures"):
        charpack.stop_using(d, item)


def test_a_redrawn_master_is_not_mixed_with_the_new_look(wired):
    d = wired
    item = character(d, "Mira", (80, 120), "red")
    f = _approved(d, item, ["expressions.neutral", "detail.face", "turnaround.front"], use_style=True)
    assert charpack.state(d, item)["use"]["picks"] == {"identity": f["expressions.neutral"], "face": f["detail.face"], "figure": f["turnaround.front"]}


def test_use_in_shots_refuses_other_files_and_nothing_approved(wired):
    d = wired
    item = character(d, "Mira", (80, 120), "red")
    with pytest.raises(SystemExit, match="Approve at least one"):
        charpack.use_in_shots(d, item)
    _approved(d, item, ["turnaround.front"])
    with pytest.raises(SystemExit, match="from the approved ones"):
        charpack.use_in_shots(d, item, {"identity": "../outside.png"})
    assert _item(d)["files"] == ["c1.png"]


def test_close_views_do_not_ask_for_a_new_body(wired):
    item = character(wired, "Mira", (80, 120), "red")
    library.set_proportions(wired, item, {}, "Very long legs.")
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True, use_proportions=True)
    close, figure = [c["prompt"] for c in charpack.candidates(wired, [pid(item, "expressions", "neutral"), pid(item, "turnaround", "front")])]
    assert "new body shape" in figure and "new body shape" not in close
    assert "do not show the whole body" in close and "Very long legs" in close


def test_changed_proportions_lead_with_a_head_panel(wired):
    item = character(wired, "Mira", (80, 120), "red")
    library.set_proportions(wired, item, {}, "Very long legs.")
    f = _approved(wired, item, ["detail.face", "turnaround.three_quarter"], use_proportions=True)
    picks = charpack.state(wired, item)["use"]["picks"]
    assert picks["identity"] == f["detail.face"] and picks["figure"] == f["turnaround.three_quarter"]


def test_identity_pictures_only_go_through_use_in_shots_and_added_poses_stay(wired):
    item = character(wired, "Mira", (80, 120), "red")
    f = _approved(wired, item, ["detail.face", "turnaround.back", "turnaround.front", "poses.walk"])
    for panel_id in ("turnaround.back", "detail.face"):
        with pytest.raises(SystemExit, match="Use in shots"):
            charpack.route_panel(wired, item, panel_id, True)
    charpack.route_panel(wired, item, "poses.walk", True)
    charpack.use_in_shots(wired, item)
    it = _item(wired)
    assert it["files"] == ["c1.png", f["detail.face"], f["turnaround.front"], f["poses.walk"]] and it["roles"][f["poses.walk"]] == "pose"
    charpack.route_panel(wired, item, "poses.walk", False)
    assert f["poses.walk"] not in _item(wired)["files"]


def test_use_in_shots_does_not_offer_panels_from_an_earlier_design(wired):
    item = character(wired, "Mira", (80, 120), "red")
    f = _approved(wired, item, ["detail.face"])
    charpack.set_master(wired, item, "c1.png", list(charpack.SHOWS), True, change="Blue jacket")
    assert f["detail.face"] not in [o["file"] for o in charpack.state(wired, item)["use"]["options"]]
