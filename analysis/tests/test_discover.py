"""Finding new, cheap and free video models: the right families, the new ones first, real prices, ComfyUI's own models, and a safe way to use one."""
import json

import pytest

from pulseframe_analysis import discover as D, render, routing

pytestmark = pytest.mark.unit

KIE = [{"provider": "kie", "model": "wan/3-5-video", "title": "Wan 3.5 Image to Video", "category": "video", "fresh": True},
       {"provider": "kie", "model": "wan/3-0-video", "title": "Wan 3.0 Video", "category": "video", "fresh": False},
       {"provider": "kie", "model": "wan/3-5-text-to-video", "title": "Wan 3.5 Text to Video", "category": "video", "fresh": True},
       {"provider": "kie", "model": "bytedance/seedance-2", "title": "Seedance 2", "category": "video"},
       {"provider": "kie", "model": "hailuo/2-3-image-to-video-standard", "title": "Hailuo 2.3 Standard", "category": "video", "fresh": False}]
FAL = [{"provider": "fal", "model": "fal-ai/ltx-2.5/image-to-video", "title": "LTX 2.5 Image to Video", "category": "video", "fresh": True},
       {"provider": "fal", "model": "fal-ai/something-unrelated", "title": "Something else", "category": "video"}]


@pytest.fixture
def fake(monkeypatch):
    monkeypatch.setattr(render, "catalog", lambda p, kind="video", refresh=False: {"kie": KIE, "fal": FAL}[p])
    prices = {"wan/3-5-video": 0.31, "wan/3-0-video": 0.35, "hailuo/2-3-image-to-video-standard": 0.15, "bytedance/seedance-2": 0.82}
    monkeypatch.setattr(routing, "shot_price", lambda p, m: prices.get(m))


def test_the_families_are_recognised():
    assert D.family_of("wan/3-5-video")[0] == "wan" and D.family_of("fal-ai/ltx-2.5/image-to-video")[0] == "ltx"
    assert D.family_of("bytedance/seedance-2-mini")[0] == "seedance-light" and D.family_of("bytedance/seedance-2") is None
    assert D.family_of("fal-ai/something-unrelated") is None


def test_cheap_and_open_models_are_found_new_ones_first_with_real_prices(fake):
    rows, notes = D.cloud()
    names = [r["model"] for r in rows]
    assert "bytedance/seedance-2" not in names and "fal-ai/something-unrelated" not in names           # not a cheap family
    assert "wan/3-5-text-to-video" not in names                                                         # cannot start from a keyframe
    assert names[:2] == ["wan/3-5-video", "fal-ai/ltx-2.5/image-to-video"] and notes == []
    first = rows[0]
    assert first["new"] and first["cheap"] and first["price_usd"] == 0.31 and not first["known"]
    ltx = rows[1]
    assert ltx["new"] and ltx["price_usd"] is None and not ltx["cheap"]
    assert next(r for r in rows if r["model"] == "wan/3-0-video")["known"]                              # PULSEFRAME already has Wan 3.0


def test_one_provider_being_down_does_not_hide_the_other(monkeypatch, fake):
    def catalog(p, kind="video", refresh=False):
        if p == "fal":
            raise SystemExit("fal is down")
        return KIE
    monkeypatch.setattr(render, "catalog", catalog)
    rows, notes = D.cloud()
    assert rows and any("fal" in n for n in notes)


def test_comfyui_not_running_says_how_to_get_free_models(monkeypatch):
    from pulseframe_analysis import comfy
    monkeypatch.setattr(comfy, "reachable", lambda *a, **k: False)
    out = D.local()
    assert out["reachable"] is False and out["installed"] == [] and "Start it" in out["advice"]


def test_installed_comfyui_models_are_listed_and_ready_ones_marked(monkeypatch):
    from pulseframe_analysis import comfy, comfy_setup
    info = {"UNETLoader": {"input": {"required": {"unet_name": [["wan2.2_ti2v_5B_fp16.safetensors", "ltx-video-2b.safetensors", "flux1-dev.safetensors"]]}}}}
    monkeypatch.setattr(comfy, "reachable", lambda *a, **k: True)
    monkeypatch.setattr(comfy, "config", lambda: {"url": "http://127.0.0.1:8188"})
    monkeypatch.setattr(comfy_setup, "_get", lambda url, timeout=2.0: type("R", (), {"json": lambda self: info})())
    monkeypatch.setattr(comfy_setup, "plan", lambda i: [{"id": "pulseframe-video-wan22", "ready": True}])
    out = D.local()
    files = {m["file"]: m for m in out["installed"]}
    assert set(files) == {"wan2.2_ti2v_5B_fp16.safetensors", "ltx-video-2b.safetensors"}               # FLUX is a picture model
    assert files["wan2.2_ti2v_5B_fp16.safetensors"]["ready"] and not files["ltx-video-2b.safetensors"]["ready"]


def test_a_found_model_can_be_pinned_for_a_project_but_an_invented_one_cannot(tmp_path, fake):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T"}, open(d / "project.json", "w"))
    out = routing.set_(str(d), {"pin": {"kind": "video", "provider": "kie", "model": "wan/3-5-video"}})
    assert out["pins"]["video"] == {"provider": "kie", "model": "wan/3-5-video"}
    with pytest.raises(SystemExit, match="isn't in"):
        routing.set_(str(d), {"pin": {"kind": "video", "provider": "kie", "model": "evil/not-listed"}})
    with pytest.raises(SystemExit, match="isn't in"):
        routing.set_(str(d), {"pin": {"kind": "video", "provider": "openai", "model": "wan/3-5-video"}})


def test_scan_counts_what_it_found(fake, monkeypatch):
    monkeypatch.setattr(D, "local", lambda: {"reachable": False, "installed": [], "advice": ""})
    s = D.scan()
    assert s["new"] == 2 and s["cheap"] >= 2 and s["cheap_usd"] == D.CHEAP_USD and len(s["cloud"]) == 4


FLAG_FAL = [{"provider": "fal", "model": "kling/v4.5-preview/image-to-video", "title": "Kling 4.5 Preview Image to Video", "category": "video", "fresh": True},
            {"provider": "fal", "model": "kling/v4/image-to-video", "title": "Kling 4.0 Image to Video", "category": "video", "fresh": False},
            {"provider": "fal", "model": "fal-ai/kling-video/v3/pro/image-to-video", "title": "Kling v3 Pro", "category": "video"},
            {"provider": "fal", "model": "fal-ai/kling-video/ai-avatar/v2/pro", "title": "Kling AI Avatar v2 Pro", "category": "video", "fresh": True},
            {"provider": "fal", "model": "fal-ai/kling-video/v2.5-turbo/pro/image-to-video", "title": "Kling 2.5 turbo", "category": "video"},
            {"provider": "fal", "model": "sand-ai/magi-2/image-to-video", "title": "Magi 2 Image to Video", "category": "video", "fresh": True},
            {"provider": "fal", "model": "sand-ai/magi-2/text-to-video", "title": "Magi 2 Text to Video", "category": "video", "fresh": True}]


def test_a_model_id_gives_its_version():
    assert D.version_of("kling/v4.5-preview/image-to-video") == (4, 5) and D.version_of("kling/v4/flash/image-to-video") == (4, 0)
    assert D.version_of("fal-ai/kling-video/v3/turbo/pro/image-to-video") == (3, 0) and D.version_of("kling-2.6/image-to-video") == (2, 6)
    assert D.version_of("fal-ai/kling-video/o3/pro/image-to-video") is None and D.version_of("") is None


def test_newer_kling_and_magi_are_found_and_a_newer_kling_is_marked_but_never_made_the_default(monkeypatch):
    monkeypatch.setattr(render, "catalog", lambda p, kind="video", refresh=False: {"fal": FLAG_FAL, "kie": []}[p])
    monkeypatch.setattr(routing, "shot_price", lambda p, m: None)
    rows, notes = D.cloud()
    by = {r["model"]: r for r in rows}
    assert "fal-ai/kling-video/ai-avatar/v2/pro" not in by                         # same brand, a different job
    assert "sand-ai/magi-2/text-to-video" not in by                                 # cannot start from a keyframe
    assert by["kling/v4.5-preview/image-to-video"]["newer"] and by["kling/v4.5-preview/image-to-video"]["flagship"] and by["kling/v4.5-preview/image-to-video"]["known"]   # since 1.129.0 it is a known preview family (kling-45), still never the default
    assert by["kling/v4/image-to-video"]["newer"]
    assert not by["fal-ai/kling-video/v3/pro/image-to-video"]["newer"]              # the version PULSEFRAME already uses on fal is v3
    assert not by["fal-ai/kling-video/v2.5-turbo/pro/image-to-video"]["newer"]
    assert by["sand-ai/magi-2/image-to-video"]["flagship"] and not by["sand-ai/magi-2/image-to-video"]["newer"] and by["sand-ai/magi-2/image-to-video"]["new"]
    assert rows[0]["model"] == "kling/v4.5-preview/image-to-video" or rows[0]["newer"] or rows[0]["new"]    # new and newer ones lead
    assert all(r["price_usd"] is None for r in rows) and notes == []                # no price known: the price is shown before any render
    from pulseframe_analysis import router
    assert router.FAMILIES["kling"]["fal"] == "fal-ai/kling-video/v3/turbo/pro/image-to-video"   # finding a newer model never changes what a render uses
    assert "magi" not in router.FAMILIES


def test_scan_counts_the_newer_ones(monkeypatch):
    monkeypatch.setattr(render, "catalog", lambda p, kind="video", refresh=False: {"fal": FLAG_FAL, "kie": []}[p])
    monkeypatch.setattr(routing, "shot_price", lambda p, m: None)
    monkeypatch.setattr(D, "local", lambda: {"reachable": False, "installed": [], "advice": ""})
    assert D.scan()["newer"] == 2

