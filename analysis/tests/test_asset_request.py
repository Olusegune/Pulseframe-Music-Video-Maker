"""From the description form to the request the provider receives: style, saved proportions, sheet layout and reference instructions."""
from pulseframe_analysis import refgen, render as R

from tests.test_asset_stylization import character  # noqa: F401
from tests.test_refgen import FakeKie, _fake_manifest


def test_the_queued_request_carries_style_proportions_sheet_and_reference(character, monkeypatch, tmp_path):  # noqa: F811
    FakeKie.sent, FakeKie.source = [], str(tmp_path / "sheet.png")
    monkeypatch.setitem(R.PROVIDERS, "kie", FakeKie)
    monkeypatch.setattr(R, "manifest", _fake_manifest)
    monkeypatch.setattr(R, "estimate_payload", lambda *a: {"usd": 0.02, "basis": "test"})
    prompts = {"c1": {"text": "Ada", "layout": "sheet"}}
    cid = refgen.prompt_candidates(character, prompts)[0]["id"]
    assert refgen.queue(character, [cid], "kie", "fake/model", confirmed=True, prompts=prompts)["queued"] == 1
    R.run(character, poll_every=0)
    [sent] = FakeKie.sent
    for words in ("plasticine", "Extra long arms and legs", "front, side and back views", "target style and proportions"):
        assert words in sent["prompt"], words
    assert sent["image_urls"] == ["https://files/sheet.png"]


def test_a_sheet_is_asked_for_at_2k_and_a_copy_order_does_not_fight_new_proportions(character, monkeypatch):  # noqa: F811
    import json
    import os
    path = os.path.join(character, "project.json")
    p = json.load(open(path))
    p["look"]["notes"] = "Match the character sheet exactly: same character designs, skin tones, hair and outfits. Warm light."
    json.dump(p, open(path, "w"))
    c = refgen.prompt_candidates(character, {"c1": {"text": "Ada", "layout": "sheet"}})[0]
    assert c["sheet"] and "Match the character sheet" not in c["prompt"] and "Warm light." in c["prompt"]
    assert c["prompt"].index("Extra long arms") < c["prompt"].index("plasticine")
    man = _fake_manifest("kie", "fake/model")
    man["inputs"].append({"name": "resolution", "type": "string", "enum": ["1K", "2K", "4K"], "default": "1K", "required": False})
    monkeypatch.setattr(R, "_uploaded", lambda *a: [{"url": "https://test.invalid/sheet.png"}])
    job = {"asset_prompt": c["prompt"], "asset_refs": c["refs"], "asset_sheet": True}
    assert refgen.build_payload(character, None, job, man)["resolution"] == "2K"
