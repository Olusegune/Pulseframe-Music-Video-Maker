"""Render integrity: a shot that lists twelve actions for thirteen seconds and a picture prompt that shows only the last one cannot be saved by a perfect export. It is found free, before rendering,
and repaired without losing a word or moving the song's clock."""
import json
import os

import pytest

from pulseframe_analysis import checkup, frames, integrity as I

pytestmark = pytest.mark.unit

TEXT = ("Location: Int. Childhood Home — Memory Space. Adult Sege walks slowly through the hallway. The house is silent. At the far end, Little Sege sits against the wall, clutching his small bag. "
        "Adult Sege kneels beside him. The boy looks frightened. Sege does not force contact. He sits on the floor and waits. The child studies him. Then slowly moves closer. Adult Sege opens his arms. "
        "Little Sege embraces him. HOLD ON THE EMBRACE. The camera slowly pushes in. No flashy transitions. The music carries the moment. The boy relaxes and rests his head against the adult's shoulder. "
        "The bag slips gently from his hand.")
VP = "A close-up of the boy's face as he moves closer to Adult Sege, with the memory space's walls softly glowing. The camera slowly moves in as the embrace deepens."


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    json.dump({"title": "T"}, open(d / "project.json", "w"))
    json.dump({"duration": 40, "bpm": 100, "beats": [round(i * 0.6, 2) for i in range(66)], "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))
    shots = [{"id": "S06-02", "scene": 6, "number": 2, "start": 10.0, "end": 23.0, "performers": ["Adult Sege", "Little Sege"], "framing": "extreme close-up", "beats": [TEXT], "visual_prompt": VP, "sync_accents": [11.0, 20.0]},
             {"id": "S06-03", "scene": 6, "number": 3, "start": 23.0, "end": 30.0, "performers": ["Amara"], "beats": ["Amara looks out of the window. She breathes in."], "visual_prompt": "Amara at a window."}]
    json.dump({"characters": [], "scenes": [{"number": 6, "start": 10.0, "end": 30.0, "shots": shots}]}, open(d / "directed.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    return str(d)


def plan(d):
    return {s["id"]: s for sc in json.load(open(os.path.join(d, "directed.json"), encoding="utf-8"))["scenes"] for s in sc["shots"]}


def test_the_actions_of_a_shot_are_counted_without_the_camera_the_music_or_the_place():
    acts = I.actions_of(TEXT)
    assert len(acts) == 13 and acts[0].startswith("Adult Sege walks") and acts[-1].startswith("The bag slips")
    assert not any(a.startswith(("The camera", "No flashy", "The music", "HOLD ON", "Location")) or "Memory Space." in a for a in acts)


def test_a_crowded_shot_whose_picture_shows_only_the_last_moment_is_found(proj):
    c = I.coverage(proj)
    assert c["flagged"] == 1
    s = c["shots"][0]
    assert s["shot"] == "S06-02" and s["actions"] == 13 and s["per_action"] == pytest.approx(1.0, abs=0.01) and {i["kind"] for i in s["issues"]} == {"crowded", "later"} and s["repairs"] == ["start_end", "split"]


def test_a_picture_prompt_that_starts_at_the_start_is_not_flagged():
    shot = {"id": "x", "start": 0, "end": 12, "performers": ["A"], "beats": [TEXT], "visual_prompt": "Adult Sege walks slowly through a silent hallway in the childhood house."}
    kinds = {i["kind"] for i in I.coverage_of(shot)["issues"]}
    assert "later" not in kinds and "crowded" in kinds


def test_a_calm_shot_is_fine():
    assert I.coverage_of({"id": "x", "start": 0, "end": 8, "beats": ["She looks out of the window. She breathes in."], "visual_prompt": "At a window."})["issues"] == []


def test_the_accounting_per_shot(proj):
    t = I.table(proj)
    assert [r["shot"] for r in t["shots"]] == ["S06-02", "S06-03"] and t["shots"][0]["intended_s"] == 13.0 and t["shots"][0]["actions"] == 13
    assert {i["kind"] for i in t["shots"][0]["issues"]} >= {"crowded", "later", "no_take"} and t["with_issues"] == 1 or t["with_issues"] == 2


def test_start_and_end_frames_describe_the_first_and_the_last_moment_and_keep_the_original(proj):
    r = I.start_end(proj, "S06-02")
    s = plan(proj)["S06-02"]
    assert "walks slowly" in s["visual_prompt"] and "embrace" not in s["visual_prompt"].lower() and s["visual_prompt_before"] == VP
    assert "bag slips" in r["end"] and frames.get(proj, ["S06-02"])["S06-02"]["end_mode"] == "own" and "bag slips" in frames.get(proj, ["S06-02"])["S06-02"]["end_state"]
    assert {i["kind"] for i in I.coverage_of(s)["issues"]} == {"crowded"}                              # the picture now starts at the start


def test_a_split_keeps_every_word_in_order_and_the_clock(proj):
    r = I.split(proj, "S06-02")
    p = plan(proj)
    ids = r["into"]
    assert ids[0] == "S06-02" and len(ids) >= 3 and all(i in p for i in ids)
    parts = [p[i] for i in ids]
    assert parts[0]["start"] == 10.0 and parts[-1]["end"] == 23.0 and all(a["end"] == b["start"] for a, b in zip(parts, parts[1:]))     # contiguous: nothing after moves
    assert all(b["end"] - b["start"] >= I.MIN_PART_S - 0.01 for b in parts)
    assert " ".join(b["beats"][0] for b in parts) == " ".join(I.sentences(TEXT))                      # every sentence, in order
    assert all(b["split_of"] == "S06-02" and b["revised"] for b in parts)
    assert [x["id"] for x in json.load(open(os.path.join(proj, "directed.json"), encoding="utf-8"))["scenes"][0]["shots"]] == ids + ["S06-03"]       # order of the scene
    assert I.coverage(proj)["flagged"] == 0 or all("crowded" not in [i["kind"] for i in c["issues"]] or c["per_action"] < I.CROWDED_PER_ACTION_S for c in I.coverage(proj)["shots"])


def test_a_short_shot_cannot_be_split(proj):
    d = json.load(open(os.path.join(proj, "directed.json"), encoding="utf-8"))
    d["scenes"][0]["shots"][1]["end"] = 26.0
    json.dump(d, open(os.path.join(proj, "directed.json"), "w"))
    with pytest.raises(SystemExit, match="too short"):
        I.split(proj, "S06-03")
    with pytest.raises(SystemExit, match="no shot"):
        I.split(proj, "S99")


def test_a_locked_shot_is_not_given_frames(proj):
    from pulseframe_analysis.library import set_shot
    set_shot(proj, "S06-02", locked=True)
    with pytest.raises(SystemExit, match="locked"):
        I.start_end(proj, "S06-02")


def test_check_my_video_lists_the_shots_whose_actions_cannot_be_shown(proj):
    item = [i for i in checkup.run(proj)["items"] if i["id"] == "actions"]
    assert item and item[0]["shots"] == ["S06-02"] and item[0]["open"] == "integrity"


def test_with_a_vision_model_the_actions_are_read_against_the_frames(proj, monkeypatch, tmp_path):
    import types
    from pulseframe_analysis import lipsync_check, library
    (tmp_path / "p" / "generations").mkdir(exist_ok=True)
    open(os.path.join(proj, "generations", "t.mp4"), "wb").write(b"x")
    monkeypatch.setattr(library, "chosen_take", lambda d, sid, name, jobs, state=None: {"output": "generations/t.mp4", "media_kind": "video"})
    monkeypatch.setattr(lipsync_check, "_frame", lambda video, t: "QUJD")
    monkeypatch.setattr(I.fitmod, "media_seconds", lambda path, project=None: 14.0)
    seen = {}

    class Client:
        responses = types.SimpleNamespace(create=lambda **kw: (seen.update(kw), types.SimpleNamespace(output_text=json.dumps({"seen": [False] * 9 + [True] * 4, "verdict": "most_missing", "detail": "Only the embrace is visible."})))[1])
    r = I.survival(proj, "S06-02", client=Client(), model="m")
    assert r["verdict"] == "most_missing" and r["seen"].count(True) == 4 and len(r["seen"]) == 13 and r["frames"] == 7 and "Adult Sege walks" in json.dumps(seen["input"])
