"""Your own picture or clip as a cutaway: the same free import the main shots use works on a B-roll shot."""
import json

from pulseframe_analysis import media, timeline

PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                    "1f15c4890000000d4944415478da63fccfc0500f0004850180843ac9d90000000049454e44ae426082")


def test_an_uploaded_picture_becomes_the_cutaways_take(tmp_path):
    d = tmp_path / "film"
    d.mkdir()
    (d / "songmap.json").write_text(json.dumps({"duration": 60.0}), encoding="utf-8")
    (d / "production.json").write_text(json.dumps({"scenes": []}), encoding="utf-8")
    (d / "project.json").write_text(json.dumps({"title": "t"}), encoding="utf-8")
    pic = tmp_path / "mine.png"
    pic.write_bytes(PNG)
    sid = timeline.add_source(str(d), "mine", "mine", 4.0)["source"]
    timeline.place(str(d), sid, 10.0, 4.0)
    job = media.import_media(str(d), sid, str(pic))
    assert job["provider"] == "own" and job["state"] == "ready" and job["cost"] == 0
    assert (d / job["output"]).exists()
    assert [c["take"] for c in timeline.state(str(d))["clips"]] == ["ready"]
