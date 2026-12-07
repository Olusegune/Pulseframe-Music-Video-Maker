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
