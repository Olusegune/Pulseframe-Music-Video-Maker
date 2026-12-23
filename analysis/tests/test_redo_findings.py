"""Problems met while redoing a film's costumes: prices, uploads, upscales, the video editor and the Resolve package."""
import json
import os
import xml.etree.ElementTree as ET

import pytest

from pulseframe_analysis import editor_export, render as R, upscale

HAPPY = {"model": "alibaba/happy-wan/reference-to-video", "roles": {"duration": "duration", "resolution": "resolution"}, "inputs": []}
FAL_480 = {"unit": "seconds", "unit_price": 0.025}


def test_happywan_price_counts_resolution_and_the_video_sent(monkeypatch):
    monkeypatch.setattr(R, "_fal_price", lambda m: FAL_480)
    payload = {"duration": 6, "resolution": "1080p"}
    assert R.estimate_payload("fal", HAPPY["model"], HAPPY, payload)["usd"] == pytest.approx(0.6)
    assert R.estimate_payload("fal", HAPPY["model"], HAPPY, payload, (0.0, 6.0))["usd"] == pytest.approx(1.2)


def test_happywan_edit_is_priced_on_the_length_of_the_video(monkeypatch):
    monkeypatch.setattr(R, "_fal_price", lambda m: FAL_480)
    man = {"roles": {"resolution": "resolution", "src_video": "video_url"}}
    e = R.estimate_payload("fal", "alibaba/happy-wan/edit-video", man, {"resolution": "720p"}, (10.0, 0.0))
    assert e["usd"] == pytest.approx(1.0)      # 10 s made + 10 s sent at twice the 480p rate


def test_token_priced_video_counts_the_seconds_sent(monkeypatch):
    monkeypatch.setattr(R, "_fal_price", lambda m: {"unit": "1000 tokens", "unit_price": 0.014})
    man = {"roles": {"duration": "duration"}}
    alone = R.estimate_payload("fal", "bytedance/seedance", man, {"duration": 5})["usd"]
    with_video = R.estimate_payload("fal", "bytedance/seedance", man, {"duration": 5}, (0.0, 5.0))["usd"]
    assert with_video == pytest.approx(2 * alone, abs=0.01)


def test_kie_credits_follow_the_resolution():
    jobs = [{"provider": "kie", "model": "x/y", "cost": 250, "payload": {"duration": 6, "resolution": "720p"}}]
    assert R.kie_credits_for(jobs, "x/y", 6, "720p") == 250
    assert R.kie_credits_for(jobs, "x/y", 6, "1080p") == 625
    jobs.append({"provider": "kie", "model": "x/y", "cost": 600, "payload": {"duration": 6, "resolution": "1080p"}})
    assert R.kie_credits_for(jobs, "x/y", 6, "1080p") == 600      # a real render at that size wins


def test_a_video_editor_is_not_a_lip_sync_model():
    edit = [{"name": n, "type": "string"} for n in ("video_url", "prompt")]
    assert R.capabilities(edit, {"src_video": "video_url", "prompt": "prompt"})["kind"] == "edit"
    lips = [{"name": n, "type": "string"} for n in ("video_url", "audio_url")]
    assert R.capabilities(lips, {"src_video": "video_url", "src_audio": "audio_url"})["kind"] == "lipsync"


def test_an_upload_older_than_an_expired_link_is_sent_again(tmp_path, monkeypatch):
    picture = tmp_path / "a.mp3"
    picture.write_bytes(b"sound")
    sent = []

    class Provider:
        name = "fal"

        def upload(self, path):
            sent.append(path)
            return f"https://files.example/{len(sent)}"

    monkeypatch.setattr(R, "_still_there", lambda url: True)
    files = [{"label": "", "path": str(picture), "media": "audio"}]
    R._uploaded(str(tmp_path), Provider(), files)
    assert R._uploaded(str(tmp_path), Provider(), files)[0]["url"].endswith("/1")
    (tmp_path / "jobs.json").write_text(json.dumps({"jobs": [{"provider": "fal", "error_kind": "expired_input", "updated": 4_000_000_000}]}))
    assert R._uploaded(str(tmp_path), Provider(), files)[0]["url"].endswith("/2")


def test_an_upscale_left_queued_is_closed(tmp_path):
    upscale._save(str(tmp_path), [{"id": "old", "state": "queued", "task": None, "created": 0, "shot": "S01", "kind": "take"}])
    run = upscale.status(str(tmp_path))["runs"][0]
    assert run["state"] == "failed" and "Check the provider" in run["error"]


def test_the_shots_timeline_keeps_its_file_descriptions():
    root = ET.fromstring('<xmeml><project><children><bin><children>'
                         '<sequence id="sequence-1"><file id="f1"><pathurl>film.mp4</pathurl></file></sequence>'
                         '<sequence id="sequence-2"><file id="f1"/></sequence>'
                         '</children></bin></children></project></xmeml>')
    out = editor_export._only_sequence(root, "sequence-2")
    assert [s.get("id") for s in out.iter("sequence")] == ["sequence-2"]
    assert next(out.iter("file")).findtext("pathurl") == "film.mp4"
    assert len(list(root.iter("sequence"))) == 2


def test_nano_banana_3_pictures_default_to_2k():
    man = {"model": R.NANO_BANANA_3, "inputs": [{"name": "image_size", "enum": ["1K", "2K", "4K"]}]}
    assert R.picture_size({}, man) == "2K"
    assert R.picture_size({"picture_size": "1K"}, man) == "1K"


def test_a_project_file_reference_cannot_reach_outside_the_project(tmp_path, monkeypatch):
    project = tmp_path / "p"
    project.mkdir()
    (tmp_path / "secret.png").write_bytes(b"x")
    sent = []
    monkeypatch.setattr(R, "_upload_cached", lambda d, provider, path: sent.append(path) or "url")
    for ref in ("project:../secret.png", "project:" + str(tmp_path / "secret.png")):
        with pytest.raises(SystemExit):
            R._resolve_project_media(str(project), None, {"image_urls": [ref]})
    assert sent == []
