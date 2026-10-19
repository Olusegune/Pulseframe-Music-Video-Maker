"""Newer free local models in ComfyUI: LTX-Video and ACE-Step music workflows, checked against the running ComfyUI's own node list before they are offered."""
import json

import pytest

from pulseframe_analysis import comfy, comfy_setup as CS

pytestmark = pytest.mark.unit


def spec_for(graph: dict, extra_optional=()):
    """What a ComfyUI that really has these nodes would report: each node takes exactly the inputs the workflow gives it (links and plain values alike)."""
    info = {}
    for node in graph.values():
        entry = info.setdefault(node["class_type"], {"input": {"required": {}, "optional": {}}})
        for k in node["inputs"]:
            entry["input"]["required"][k] = ["X"]
    for cls, name in extra_optional:
        info.setdefault(cls, {"input": {"required": {}, "optional": {}}})["input"]["optional"][name] = ["X"]
    return info


def with_files(info, ckpts=(), clips=()):
    info["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"] = [list(ckpts)]
    if "CLIPLoader" in info:
        info["CLIPLoader"]["input"]["required"]["clip_name"] = [list(clips)]
    return info


def full_info(ckpts, clips):
    info = {}
    for g in (CS.ltx_template("a", "b"), CS.ace_template("c")):
        for cls, spec in spec_for(g).items():
            e = info.setdefault(cls, {"input": {"required": {}, "optional": {}}})
            e["input"]["required"].update(spec["input"]["required"])
    info["SaveAudio"] = {"input": {"required": {"audio": ["X"], "filename_prefix": ["X"]}}}
    return with_files(info, ckpts, clips)


def plan(info):
    return {x["id"]: x for x in CS.plan(info)}


def test_ltx_and_music_are_ready_when_their_files_are_there_and_the_nodes_fit():
    p = plan(full_info(["sd_xl_base_1.0.safetensors", "ltx-video-2b-v0.9.5.safetensors", "ace_step_v1_3.5b.safetensors"], ["t5xxl_fp8_e4m3fn.safetensors"]))
    assert p["pulseframe-video-ltx"]["ready"] and p["pulseframe-video-ltx"]["kind"] == "video" and p["pulseframe-video-ltx"]["graph"]["1"]["inputs"]["ckpt_name"] == "ltx-video-2b-v0.9.5.safetensors"
    assert p["pulseframe-audio-acestep"]["ready"] and p["pulseframe-audio-acestep"]["kind"] == "audio"
    assert p["pulseframe-keyframes"]["uses"] == "sd_xl_base_1.0.safetensors"            # a video or music checkpoint is never taken for the picture model


def test_a_music_or_video_checkpoint_alone_is_not_a_picture_model():
    p = plan(full_info(["ltx-video-2b-v0.9.5.safetensors", "ace_step_v1_3.5b.safetensors"], []))
    assert not p["pulseframe-keyframes"]["ready"]


def test_the_missing_files_are_named_with_their_size():
    p = plan(full_info([], []))
    assert any("ltx-video-2b" in m for m in p["pulseframe-video-ltx"]["missing"]) and any("t5xxl" in m for m in p["pulseframe-video-ltx"]["missing"])
    assert any("ace_step" in m for m in p["pulseframe-audio-acestep"]["missing"])
    assert p["pulseframe-video-ltx"]["gb"] == pytest.approx(11.2, abs=0.1) and p["pulseframe-audio-acestep"]["gb"] == 7.7


def test_an_old_comfyui_without_the_nodes_is_told_to_update():
    p = plan({"CheckpointLoaderSimple": {"input": {"required": {"ckpt_name": [["ltx-video-2b-v0.9.5.safetensors"]]}}}, "CLIPLoader": {"input": {"required": {"clip_name": [["t5xxl_fp8_e4m3fn.safetensors"]]}}}})
    assert not p["pulseframe-video-ltx"]["ready"] and "newer ComfyUI" in p["pulseframe-video-ltx"]["missing"][0] and "LTXVImgToVideo" in p["pulseframe-video-ltx"]["missing"][0]


def test_a_node_that_changed_between_versions_is_said_not_run():
    info = full_info(["ltx-video-2b-v0.9.5.safetensors"], ["t5xxl_fp8_e4m3fn.safetensors"])
    info["LTXVScheduler"]["input"]["required"]["a_new_required_setting"] = ["X"]
    p = plan(info)
    assert not p["pulseframe-video-ltx"]["ready"] and p["pulseframe-video-ltx"]["graph"] is None and "a_new_required_setting" in p["pulseframe-video-ltx"]["missing"][0]


def test_a_setting_a_node_no_longer_takes_is_left_out_instead_of_failing():
    info = full_info(["ltx-video-2b-v0.9.5.safetensors"], ["t5xxl_fp8_e4m3fn.safetensors"])
    del info["LTXVImgToVideo"]["input"]["required"]["strength"]
    p = plan(info)
    assert p["pulseframe-video-ltx"]["ready"] and "strength" not in p["pulseframe-video-ltx"]["graph"]["6"]["inputs"]


def test_the_checker_names_problems_and_leaves_unknown_listings_alone():
    g = CS.ltx_template("a", "b")
    assert CS.validate_graph(g, spec_for(g)) == []
    assert "CheckpointLoaderSimple has no input named" in CS.validate_graph(g, {"CheckpointLoaderSimple": {"input": {"required": {"zzz": ["X"]}}}})[0]
    assert any("is not in this ComfyUI" in x for x in CS.validate_graph(g, {}))
    assert CS.validate_graph(g, {n["class_type"]: {} for n in g.values()}) == []           # a listing that says nothing about a node's inputs cannot be checked


def test_the_music_workflow_fills_in_tags_lyrics_and_length():
    g = CS.ace_template("ace.safetensors")
    filled = comfy.fill(g, {"tags": "afrobeats, warm bass", "lyrics": "[verse]\nHello", "seconds": 61, "seed": 5}, None, {"max_side": 1024, "fps": 24})
    assert filled["3"]["inputs"]["tags"] == "afrobeats, warm bass" and filled["3"]["inputs"]["lyrics"].startswith("[verse]")
    assert filled["5"]["inputs"]["seconds"] == 61.0 and filled["6"]["inputs"]["seed"] == 5
    assert comfy._kind(g) == "audio" and comfy._kind(CS.ltx_template("a", "b")) == "video"


def test_the_downloads_for_the_new_models_go_to_comfys_folders(tmp_path, monkeypatch):
    folders = {"checkpoints": [str(tmp_path / "ck")], "text_encoders": [str(tmp_path / "te")]}
    monkeypatch.setattr(CS, "_get", lambda url, timeout=2.0: type("R", (), {"json": lambda self: folders})())
    p = CS.downloads(["pulseframe-video-ltx", "pulseframe-audio-acestep"], "http://x")
    assert {f["name"] for f in p["files"]} == {"ltx-video-2b-v0.9.5.safetensors", "t5xxl_fp8_e4m3fn.safetensors", "ace_step_v1_3.5b.safetensors"}
    assert all(f["url"].startswith("https://huggingface.co/") for f in p["files"]) and p["gb"] == pytest.approx(18.9, abs=0.1)


# ---------------------------------------------------------------- the song made on this computer

def test_lyrics_are_put_in_the_form_ace_step_reads():
    from pulseframe_analysis import songgen
    out = songgen.ace_lyrics("[Verse 1]\nHello there\n\n[Chorus: Amara + Sege]\nSing along\n[Bridge (spoken)]\nYes")
    assert out == "[verse]\nHello there\n[chorus]\nSing along\n[bridge]\nYes" or out.startswith("[verse]\nHello there\n[chorus")
    assert songgen.ace_lyrics("") == ""


def test_a_song_is_made_free_through_comfyui(tmp_path, monkeypatch):
    import types
    from pulseframe_analysis import songgen, voices
    monkeypatch.setattr(songgen, "SONGS_DIR", str(tmp_path))
    monkeypatch.setattr(comfy, "workflows", lambda: [{"model": "pulseframe-audio-acestep", "kind": "audio"}])
    sent = {}

    class Fake:
        def submit(self, model, payload):
            sent.update(payload)
            return {"id": "p1"}

        def poll(self, model, rid, meta=None):
            return {"state": "done", "url": "http://127.0.0.1:8188/view?x=1"}
    monkeypatch.setattr(comfy, "ComfyUI", lambda: Fake())
    import requests
    monkeypatch.setattr(requests, "get", lambda url, **k: types.SimpleNamespace(raw=__import__("io").BytesIO(b"fakemp3" * 500), raise_for_status=lambda: None))
    monkeypatch.setattr(voices, "_decode", lambda p: [0.0] * (voices.RATE * 42))
    r = songgen.make_local("lyrics", "[Verse 1]\nHello\n[Chorus]\nSing", "afrobeats, warm", seconds=60)
    assert r["seconds"] == 42.0 and r["model"].startswith("ACE-Step") and r["path"].endswith(".mp3")
    assert sent["tags"] == "afrobeats, warm" and sent["lyrics"].startswith("[verse]") and 10 <= sent["seconds"] <= 240


def test_the_free_song_says_what_to_set_up_first(monkeypatch):
    from pulseframe_analysis import songgen
    monkeypatch.setattr(comfy, "workflows", lambda: [])
    with pytest.raises(SystemExit, match="isn't set up yet"):
        songgen.make_local("describe", prompt="hopeful", seconds=60)
