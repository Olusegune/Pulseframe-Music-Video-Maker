"""Nano Banana 3 tools with a fake Google: what is sent, what is kept, and that nothing is lost or replaced unasked."""
import io
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import nb3tools as N
from pulseframe_analysis import render, spendplan, upscale


def png(colour, size=(640, 360)):
    buf = io.BytesIO()
    Image.new("RGB", size, colour).save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture
def film(tmp_path, monkeypatch):
    d = str(tmp_path)
    os.makedirs(os.path.join(d, "media"))
    with open(os.path.join(d, "media", "kf.png"), "wb") as f:
        f.write(png("red"))
    monkeypatch.setattr(N, "_keyframe", lambda d, s: {"rel": "media/kf.png", "locked": False})
    monkeypatch.setattr(render, "_load_plan", lambda d: ("directed", {}))
    return d


class Fake:
    def __init__(self, *blocks, fail=None):
        self.blocks, self.fail, self.sent = list(blocks), fail, []

    def interact(self, body):
        self.sent.append(body)
        if self.fail:
            raise self.fail
        return self.blocks


def test_a_mask_edit_changes_only_the_box_and_waits_to_be_used(film):
    g = Fake(("image/png", png("blue")))
    r = N.run(film, "S1", "mask", "a blue door", [0, 0, 0.5, 1], g)
    marks = [i["annotations"][0]["reference_type"] for i in g.sent[0]["input"][:2]]
    assert marks == ["base_image", "mask"] and g.sent[0]["input"][2]["text"] == "a blue door"
    out = Image.open(os.path.join(film, r["files"][0])).convert("RGB")
    assert out.getpixel((10, 10)) == (0, 0, 255) and out.getpixel((630, 10)) == (255, 0, 0)
    assert not os.path.exists(os.path.join(film, "keyframes.json"))
    N.use(film, r["id"])
    assert json.load(open(os.path.join(film, "keyframes.json")))["directed"]["S1"].endswith("edited.png")
    N.undo(film, r["id"])
    assert json.load(open(os.path.join(film, "keyframes.json")))["directed"]["S1"] == "project:media/kf.png"


def test_layers_are_all_saved_in_order(film):
    r = N.run(film, "S1", "layers", provider=Fake(("image/png", png("red")), ("image/png", png("green")), ("image/png", png("blue"))))
    assert [os.path.basename(f) for f in r["files"]] == ["layer_0.png", "layer_1.png", "layer_2.png"]


def test_the_svg_is_saved_with_its_preview_and_a_scripted_one_is_refused(film):
    g = Fake(("image/svg+xml", b"<svg/>"), ("image/png", png("red")))
    r = N.run(film, "S1", "svg", "a poster", provider=g)
    assert g.sent[0]["generation_config"] == {"image_config": {"task": "svg_layering"}} and len(r["files"]) == 2
    with pytest.raises(SystemExit, match="no usable SVG"):
        N.run(film, "S1", "svg", "a poster", provider=Fake(("image/svg+xml", b"<svg><SCRIPT/></svg>")))


def test_a_failure_is_recorded_and_a_run_in_progress_is_not_sent_twice(film):
    with pytest.raises(SystemExit):
        N.run(film, "S1", "layers", provider=Fake(fail=RuntimeError("timed out")))
    assert N.load(film)[-1]["state"] == "failed"
    N._put(film, {"id": "x", "shot": "S1", "tool": "layers", "state": "sending", "created": int(__import__("time").time())})
    g = Fake()
    with pytest.raises(SystemExit, match="charged twice"):
        N.run(film, "S1", "layers", provider=g)
    assert g.sent == []


def test_running_needs_a_confirmed_spend(film):
    assert spendplan.plan(film, "nb3_tools", "run", {"shot": "S1"}) == {"provider": "google", "kind": "image", "shots": ["S1"], "free": False}
    assert spendplan.plan(film, "nb3_tools", "use", {"shot": "S1"})["free"] is True


def test_google_upscaling_sends_no_words(monkeypatch, tmp_path):
    sent = {}
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    g = render.Google()
    monkeypatch.setattr(g, "interact", lambda body: sent.update(body) or [("image/png", png("red"))])
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    monkeypatch.setenv("HOME", str(tmp_path))
    src = tmp_path / "a.png"
    src.write_bytes(png("red", (1024, 576)))
    payload = upscale.google_payload("file:" + str(src), str(src), 4)
    g.submit(render.NANO_BANANA_3, payload)
    assert sent["generation_config"] == {"image_config": {"task": "upscale"}} and [i["type"] for i in sent["input"]] == ["image"]
    assert sent["response_format"]["image_size"] == "4K" and "aspect_ratio" not in sent["response_format"]     # a 1K picture cannot go to 8K
