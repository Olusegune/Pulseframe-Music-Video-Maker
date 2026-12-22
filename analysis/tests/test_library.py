"""Reference library inheritance, provider limits, migration, versions and thumbnails (no network)."""
import json
import os
import time

import pytest
from PIL import Image

from pulseframe_analysis import library as L
from pulseframe_analysis import render as R


def F(**kw):
    return {"description": "", **kw}


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    (d / "assets" / "refs").mkdir(parents=True)
    for n in ("sege", "amara", "sheet", "sets", "cup", "neon"):
        Image.new("RGB", (64, 36), (40, 60, 90)).save(d / "assets" / "refs" / f"{n}.png")
    (d / "project.json").write_text(json.dumps({"title": "T", "schema_version": 1, "references": {
        "cast": {"Sege": "assets/refs/sege.png", "Amara": "assets/refs/amara.png"},
        "characters": "assets/refs/sheet.png", "sets": "assets/refs/sets.png"}}))
    shots = [{"id": "S01-01", "start": 0, "end": 2, "performers": ["Sege"], "beats": ["x"]},
             {"id": "S01-02", "start": 2, "end": 4, "performers": [], "beats": ["y"]}]
    (d / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "heading": "EXT", "shots": shots}]}))
    return str(d)


def ids(d, sid):
    p, lib = L.load(d)
    plan = json.load(open(os.path.join(d, "production.json")))
    sh = next(s for s in plan["scenes"][0]["shots"] if s["id"] == sid)
    return [i["id"] for i in L.shot_items(lib, sh, 1)]


def test_migration_keeps_old_references_and_is_idempotent(proj):
    p, lib = L.load(proj)
    assert p["schema_version"] == 2 and p["references"]["sets"] == "assets/refs/sets.png"
    assert {i["name"] for i in lib["items"]} == {"Sege", "Amara", "Character sheet", "Sets and props sheet"}
    assert L.load(proj)[1] == lib


def test_performers_bring_their_own_reference_not_the_sheet(proj):
    got = ids(proj, "S01-01")
    names = {i["id"]: i["name"] for i in L.load(proj)[1]["items"]}
    assert [names[i] for i in got] == ["Sege", "Sets and props sheet"]


def test_inheritance_project_scene_shot(proj):
    L.upsert(proj, {"kind": "prop", "name": "Coffee cup", "files": ["assets/refs/cup.png"]})
    L.upsert(proj, {"kind": "lighting", "name": "Neon", "files": ["assets/refs/neon.png"]})
    lib = L.load(proj)[1]
    cup = next(i["id"] for i in lib["items"] if i["name"] == "Coffee cup")
    neon = next(i["id"] for i in lib["items"] if i["name"] == "Neon")
    assert cup in ids(proj, "S01-02")                      # project-wide by default
    L.assign(proj, "scene", 1, cup, False)                 # scene removes it
    assert cup not in ids(proj, "S01-02")
    L.assign(proj, "shot", "S01-02", cup, True)            # a shot adds it back
    assert cup in ids(proj, "S01-02") and cup not in ids(proj, "S01-01")
    L.reset(proj, "shot", "S01-02", cup)
    assert cup not in ids(proj, "S01-02")
    L.delete(proj, neon)
    assert neon not in ids(proj, "S01-02")


def test_provider_limits_keep_priority_order():
    refs = [{"label": "character a", "media": "image"}, {"label": "character b", "media": "image"},
            {"label": "set", "media": "image"}, {"label": "move", "media": "video"}]
    kept, dropped = L.fit_to_model(refs, {"image": 2, "video": 0, "audio": 0})
    assert [r["label"] for r in kept] == ["character a", "character b"] and dropped == ["set", "move"]


def test_ref_limits_account_for_the_keyframe():
    m = R._finish("fal", "x", "X", "", [F(**{"name": "prompt", "type": "string"}), F(**{"name": "image_urls", "type": "array", "max_items": 4}),
                                        F(**{"name": "duration", "type": "string", "enum": ["5"]})])
    assert R.ref_limits(m, keyframe=True)["image"] == 3 and R.ref_limits(m, keyframe=False)["image"] == 4
    m2 = R._finish("fal", "x", "X", "", [F(**{"name": "prompt", "type": "string"}), F(**{"name": "image_url", "type": "string"}),
                                         F(**{"name": "duration", "type": "string", "enum": ["5"]})])
    assert R.ref_limits(m2, keyframe=True)["image"] == 0 and R.ref_limits(m2, keyframe=False)["image"] == 1
    assert m2["caps"]["first_frame"] and m2["caps"]["kind"] == "video"


def _job(d, jid, state="ready", created=1, kind="video"):
    out = f"generations/S01-01__{jid}.png"
    os.makedirs(os.path.join(d, "generations"), exist_ok=True)
    Image.new("RGB", (32, 18)).save(os.path.join(d, out))
    return {"id": jid, "shot_id": "S01-01", "plan": "production", "state": state, "output": out if state == "ready" else None,
            "created": created, "kind": kind, "provider": "fal", "model": "m"}


def test_versions_regenerating_keeps_the_approved_take(proj):
    jobs = [_job(proj, "a", created=1), _job(proj, "b", created=2)]
    json.dump({"jobs": jobs}, open(os.path.join(proj, "jobs.json"), "w"))
    assert L.chosen_take(proj, "S01-01", "production", jobs)["id"] == "b"   # nothing approved: latest
    L.approve(proj, "S01-01", "a")
    assert L.chosen_take(proj, "S01-01", "production", jobs)["id"] == "a"   # approved wins over newer
    sb = {s["id"]: s for s in L.storyboard(proj)["shots"]}
    assert sb["S01-01"]["status"] == "ready" and sb["S01-01"]["thumb_source"] == "render"
    jobs.append({**_job(proj, "c", created=int(time.time()) + 5)})   # a new take arrives after the choice
    json.dump({"jobs": jobs}, open(os.path.join(proj, "jobs.json"), "w"))
    assert L.storyboard(proj)["shots"][0]["status"] == "needs_review"
    assert L.chosen_take(proj, "S01-01", "production", jobs)["id"] == "a"
    assert sb["S01-02"]["status"] == "planned" and sb["S01-02"]["thumb_source"] == "placeholder"
    L.set_shot(proj, "S01-01", locked=True)
    with pytest.raises(SystemExit):
        L.approve(proj, "S01-01", "b")
    assert L.storyboard(proj)["shots"][0]["status"] == "locked"


def test_locked_shots_are_not_requeued(proj, monkeypatch):
    L.set_shot(proj, "S01-01", locked=True)
    m = R._finish("fal", "test/model", "T", "", [F(**{"name": "prompt", "type": "string"})])
    monkeypatch.setattr(R, "manifest", lambda *a, **k: m)
    assert R.enqueue(proj, ["S01-01"], "fal", "test/model", {}) == []


def test_thumbnails_are_cached(proj):
    t1 = L.thumbnail(proj, "assets/refs/sege.png")
    t2 = L.thumbnail(proj, "assets/refs/sege.png")
    assert t1 == t2 and os.path.exists(os.path.join(proj, t1))
    assert L.thumbnail(proj, "missing.png") is None


def test_materials_checklist_additions_reach_the_library(proj):
    L.load(proj)
    p = json.load(open(os.path.join(proj, "project.json")))
    p["references"]["cast"]["Young Sege"] = "assets/refs/cup.png"
    json.dump(p, open(os.path.join(proj, "project.json"), "w"))
    assert "Young Sege" in {i["name"] for i in L.load(proj)[1]["items"]}


def test_keyframes_never_get_the_sets_sheet(proj):
    from pulseframe_analysis import render as R
    p = json.load(open(os.path.join(proj, "project.json")))
    shot = {"id": "S01-01", "performers": ["Sege"]}
    files = R._reference_files(proj, p, shot)
    assert any(f["label"].startswith("set and props") for f in files)       # videos still get it
    assert all(not f["label"].startswith("set and props") for f in files
               if not f["label"].startswith("set and props"))                # label is what the image filter keys on


def test_approve_all_keyframes_keeps_existing_approvals(proj):
    jobs = [_job(proj, "k1", created=1, kind="image"), _job(proj, "k2", created=2, kind="image")]
    json.dump({"jobs": jobs}, open(os.path.join(proj, "jobs.json"), "w"))
    assert L.pending_keyframes(proj) == {"S01-01": jobs[1]["output"]}
    assert L.approve_keyframes(proj) == {"approved": ["S01-01"]}
    kf = json.load(open(os.path.join(proj, "keyframes.json")))["production"]
    assert kf["S01-01"] == "project:" + jobs[1]["output"]
    json.dump({"jobs": jobs + [_job(proj, "k3", created=3, kind="image")]}, open(os.path.join(proj, "jobs.json"), "w"))
    assert L.approve_keyframes(proj) == {"approved": []}      # never replaces an approved keyframe


def test_sheets_are_not_sent_when_a_keyframe_sets_the_scene(proj, monkeypatch):
    from pulseframe_analysis import render as R
    p = json.load(open(os.path.join(proj, "project.json")))
    files = R._reference_files(proj, p, {"id": "S01-01", "performers": ["Sege"]})
    assert any(f["sheet"] for f in files) and any(not f["sheet"] for f in files)
    kf = [f for f in files if not f["sheet"]]
    assert all(f["label"].startswith("reference for") for f in kf)


def test_keyframe_options_choose_and_reject(proj):
    jobs = [_job(proj, "k1", created=1, kind="image"), _job(proj, "k2", created=2, kind="image"),
            {**_job(proj, "k3", created=3, kind="image"), "state": "queued", "output": None}]
    json.dump({"jobs": jobs}, open(os.path.join(proj, "jobs.json"), "w"))
    o = L.keyframe_options(proj, ["S01-01", "S01-02"])
    assert [x["job"] for x in o["S01-01"]["options"]] == ["k2", "k1"] and o["S01-01"]["active"] == 1
    assert o["S01-01"]["chosen"] is None and o["S01-02"]["options"] == []
    L.set_keyframe_flag(proj, "k2", rejected=True)                   # a rejected still is never picked automatically
    assert L.pending_keyframes(proj) == {"S01-01": jobs[0]["output"]}
    L.choose_keyframe(proj, "S01-01", "k2")                          # ...but you can still choose it yourself
    assert L.keyframe_options(proj, ["S01-01"])["S01-01"]["chosen"] == jobs[1]["output"]
    assert not json.load(open(os.path.join(proj, "jobs.json")))["jobs"][1]["rejected"]
    L.choose_keyframe(proj, "S01-01", "k1")                          # changing your mind replaces the choice, keeps the files
    assert L.keyframe_options(proj, ["S01-01"])["S01-01"]["chosen"] == jobs[0]["output"]
    assert os.path.exists(os.path.join(proj, jobs[1]["output"]))
    with pytest.raises(SystemExit):
        L.choose_keyframe(proj, "S01-01", "k3")                      # not finished yet
    L.set_shot(proj, "S01-01", locked=True)
    with pytest.raises(SystemExit, match="locked"):
        L.choose_keyframe(proj, "S01-01", "k2")


def test_keyframe_variants_queue_several_options_once(proj, monkeypatch):
    m = R._finish("fal", "test/model", "T", "", [F(**{"name": "prompt", "type": "string"})])
    monkeypatch.setattr(R, "manifest", lambda *a, **k: m)
    monkeypatch.setattr("pulseframe_analysis.routing.guard", lambda *a, **k: None)
    made = R.enqueue(proj, ["S01-01"], "fal", "test/model", {"_variants": 3}, kind="image")
    assert len(made) == 3 and all("_variants" not in j["overrides"] for j in made)
    assert R.enqueue(proj, ["S01-01"], "fal", "test/model", {"_variants": 3}, kind="image") == []   # never doubled
    assert len(R.enqueue(proj, ["S01-02"], "fal", "test/model", {"_variants": 3}, kind="video")) == 1  # videos: one take


# ---------------------------------------------------------------- editing, replacing and removing a reference

def _item(d, name):
    return next(i for i in L.load(d)[1]["items"] if i["name"] == name)


def test_editing_a_legacy_character_changes_it_in_place_and_never_brings_back_a_copy(proj):
    sege = _item(proj, "Sege")
    L.upsert(proj, {"id": sege["id"], "kind": "character", "name": "Segun", "notes": "scar on the left cheek", "files": sege["files"]})
    lib = L.load(proj)[1]
    assert [i["name"] for i in lib["items"] if i["kind"] == "character" and not i.get("sheet")].count("Sege") == 0
    assert _item(proj, "Segun")["id"] == sege["id"] and _item(proj, "Segun")["notes"] == "scar on the left cheek"
    assert len(lib["items"]) == 4                                   # not five: the older slot did not add "Sege" back
    assert "Sege" not in json.load(open(os.path.join(proj, "project.json")))["references"]["cast"]


def test_replacing_the_picture_keeps_the_id_and_every_assignment(proj):
    L.upsert(proj, {"kind": "prop", "name": "Cup", "files": ["assets/refs/cup.png"]})
    cup = _item(proj, "Cup")
    L.assign(proj, "scene", 1, cup["id"], False)
    L.assign(proj, "shot", "S01-02", cup["id"], True)
    before = L.load(proj)[1]["assign"]
    lib = L.replace(proj, cup["id"], "assets/refs/neon.png")
    assert next(i for i in lib["items"] if i["id"] == cup["id"])["files"] == ["assets/refs/neon.png"]
    assert lib["assign"] == before
    assert os.path.exists(os.path.join(proj, "assets/refs/cup.png"))   # the old picture is not deleted


@pytest.mark.parametrize("kind,name", [("wardrobe", "Coat"), ("character", "Lead face"), ("set", "Studio"), ("prop", "Lamp")])
def test_a_new_picture_moves_unlocked_shots_pinned_to_the_old_one(proj, kind, name):
    L.upsert(proj, {"kind": kind, "name": name, "files": ["assets/refs/cup.png"]})
    item = _item(proj, name)
    old = item["current"]
    L.set_shot(proj, "S01-01", pins={item["id"]: old})
    L.set_shot(proj, "S01-02", pins={item["id"]: old})
    L.lock(proj, "S01-02", True)                                   # a locked shot is never moved
    Image.new("RGB", (64, 36), (200, 90, 20)).save(os.path.join(proj, "assets", "refs", "new_picture.png"))   # a different picture, not a copy
    L.replace(proj, item["id"], "assets/refs/new_picture.png")
    new = _item(proj, name)["current"]
    assert new and new != old
    state = L.shot_state(proj)
    assert L._pins(state["S01-01"])[item["id"]] == new             # unlocked shot follows the new picture
    assert L._pins(state["S01-02"])[item["id"]] == old             # locked shot keeps its picture


def test_replacing_a_legacy_character_picture_updates_the_older_slot_too(proj):
    sege = _item(proj, "Sege")
    L.replace(proj, sege["id"], "assets/refs/neon.png")
    assert json.load(open(os.path.join(proj, "project.json")))["references"]["cast"]["Sege"] == "assets/refs/neon.png"
    assert _item(proj, "Sege")["files"] == ["assets/refs/neon.png"] and len(L.load(proj)[1]["items"]) == 4
    sheet = _item(proj, "Character sheet")
    L.replace(proj, sheet["id"], "assets/refs/sets.png")
    assert _item(proj, "Character sheet")["files"] == ["assets/refs/sets.png"]
    assert json.load(open(os.path.join(proj, "project.json")))["references"]["characters"] == "assets/refs/sets.png"


def test_a_picture_outside_the_project_or_missing_is_refused_and_nothing_changes(proj, tmp_path):
    cup = L.upsert(proj, {"kind": "prop", "name": "Cup", "files": ["assets/refs/cup.png"]})["items"][-1]
    outside = tmp_path / "other.png"
    Image.new("RGB", (8, 8)).save(outside)
    for bad in (str(outside), "../other.png", "assets/refs/gone.png"):
        with pytest.raises(SystemExit):
            L.replace(proj, cup["id"], bad)
        with pytest.raises(SystemExit, match="not in the project folder"):
            L.upsert(proj, {"id": cup["id"], "kind": "prop", "name": "Cup", "files": [bad]})
    assert _item(proj, "Cup")["files"] == ["assets/refs/cup.png"]


def test_adding_a_second_picture_and_dropping_one(proj):
    L.upsert(proj, {"kind": "character", "name": "Zed", "files": ["assets/refs/neon.png"]})
    zed = _item(proj, "Zed")
    assert L.replace(proj, zed["id"], "assets/refs/cup.png", None)["items"][-1]["files"] == ["assets/refs/neon.png", "assets/refs/cup.png"]
    L.upsert(proj, {"id": zed["id"], "kind": "character", "name": "Zed", "files": ["assets/refs/cup.png"]})
    assert _item(proj, "Zed")["files"] == ["assets/refs/cup.png"]


def test_two_characters_cannot_share_a_name_but_renaming_to_the_same_name_is_fine(proj):
    sege, amara = _item(proj, "Sege"), _item(proj, "Amara")
    with pytest.raises(SystemExit, match="already a character"):
        L.upsert(proj, {"id": amara["id"], "kind": "character", "name": "sege", "files": amara["files"]})
    L.upsert(proj, {"id": sege["id"], "kind": "character", "name": "SEGE", "files": sege["files"]})   # only the capitals changed
    assert _item(proj, "SEGE")["id"] == sege["id"]


def test_remove_then_restore_puts_it_back_with_its_assignments(proj):
    L.upsert(proj, {"kind": "prop", "name": "Cup", "files": ["assets/refs/cup.png"]})
    cup = _item(proj, "Cup")
    L.assign(proj, "scene", 1, cup["id"], False)
    L.assign(proj, "shot", "S01-02", cup["id"], True)
    order = [i["id"] for i in L.load(proj)[1]["items"]]
    after = L.delete(proj, cup["id"])
    assert cup["id"] not in [i["id"] for i in after["items"]] and cup["id"] not in json.dumps(after["assign"])
    back = L.restore(proj, cup["id"])
    assert [i["id"] for i in back["items"]] == order
    assert cup["id"] in back["assign"]["project"] and cup["id"] in back["assign"]["scenes"]["1"]["remove"] and cup["id"] in back["assign"]["shots"]["S01-02"]["add"]
    with pytest.raises(SystemExit, match="too long ago|already"):
        L.restore(proj, cup["id"])


def test_removing_a_legacy_character_sticks_and_can_be_undone(proj):
    sege = _item(proj, "Sege")
    L.delete(proj, sege["id"])
    assert "Sege" not in [i["name"] for i in L.load(proj)[1]["items"]]       # reloading did not resurrect it from the older slot
    L.restore(proj, sege["id"])
    assert _item(proj, "Sege")["id"] == sege["id"] and len(L.load(proj)[1]["items"]) == 4
    assert json.load(open(os.path.join(proj, "project.json")))["references"]["cast"]["Sege"] == sege["files"][0]


def test_the_shell_actions_run_end_to_end(proj, capsys):
    L.upsert(proj, {"kind": "prop", "name": "Cup", "files": ["assets/refs/cup.png"]})
    cup = _item(proj, "Cup")
    assert L.main(["replace", proj, "--data", json.dumps({"id": cup["id"], "file": "assets/refs/neon.png"})]) == 0
    assert L.main(["delete", proj, "--data", json.dumps({"id": cup["id"]})]) == 0
    assert L.main(["restore", proj, "--data", json.dumps({"id": cup["id"]})]) == 0
    assert _item(proj, "Cup")["files"] == ["assets/refs/neon.png"]
    assert L.main(["replace", proj, "--data", json.dumps({"id": "nope", "file": "assets/refs/neon.png"})]) == 1
