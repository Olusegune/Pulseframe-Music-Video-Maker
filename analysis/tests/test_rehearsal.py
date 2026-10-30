"""Rehearsal: the song, the approved stills, the beats and the words on one clock, for free; and the cheapest way to a real acting draft, priced and never queued."""
import json
import os

import pytest

from pulseframe_analysis import performance_director as PD, rehearsal as RH, routing
from tests.test_performance_director import SHOTS, WATCHES_THE_DOOR, d  # noqa: F401  (the same Exit Plan project)

pytestmark = pytest.mark.unit


def keyframe(d, shot, name="kf.png", where="media"):
    os.makedirs(os.path.join(d, where), exist_ok=True)
    open(os.path.join(d, where, name), "wb").write(b"\x89PNG fake")
    kf = json.load(open(os.path.join(d, "keyframes.json"))) if os.path.exists(os.path.join(d, "keyframes.json")) else {}
    kf.setdefault("production", {})[shot] = f"project:{where}/{name}"
    json.dump(kf, open(os.path.join(d, "keyframes.json"), "w"))


def listing(d):
    return sorted(os.path.relpath(os.path.join(r, f), d) for r, _, fs in os.walk(d) for f in fs)


# ---------------------------------------------------------------- the plan

def test_cards_follow_the_shots_in_time_and_carry_what_is_known(d):
    keyframe(d, "S01-01")
    PD.beats_add(d, WATCHES_THE_DOOR)
    r = RH.plan(d)
    assert [c["shot"] for c in r["cards"]] == ["S01-01", "S02-01", "S03-01", "S04-01"]
    first = r["cards"][0]
    assert first["image"].endswith("kf.png") and first["directed"] and "glances toward the door" in first["caption"]
    assert first["beats"] == [{"t": 1.0, "text": "Tunde glances toward the door, then back at Ada"}]
    second = r["cards"][1]
    assert second["image"] is None and not second["directed"] and second["caption"] == "Tunde alone in the room."      # no direction yet: what the plan says
    assert r["missing_pictures"] == ["S02-01", "S03-01", "S04-01"]
    assert r["song"].endswith("song.wav") and r["duration"] == 120.0


def test_a_part_of_the_song_keeps_only_what_falls_in_it(d):
    PD.beats_add(d, WATCHES_THE_DOOR)
    r = RH.plan(d, 30, 40)
    assert [c["shot"] for c in r["cards"]] == ["S02-01"]
    assert [l["text"] for l in r["lyrics"]] == ["Exit plan", "Inside my head again"]
    assert r["markers"] == [] and (r["start"], r["end"]) == (30.0, 40.0)
    assert [m["t"] for m in RH.plan(d, 0, 12)["markers"]] == [4.0]
    assert RH.plan(d, 500, 600)["cards"] == [] and RH.plan(d, 50, 10)["end"] >= RH.plan(d, 50, 10)["start"]       # nonsense ranges do not crash


def test_it_costs_nothing_and_changes_nothing(d):
    before = {f: open(os.path.join(d, f), "rb").read() for f in listing(d)}
    r = RH.plan(d)
    assert r["cost_usd"] == 0.0 and "cannot show motion" in r["honest"]
    assert {f: open(os.path.join(d, f), "rb").read() for f in listing(d)} == before


def test_it_needs_a_shot_plan(tmp_path):
    with pytest.raises(SystemExit, match="no shot plan"):
        RH.plan(str(tmp_path))


# ---------------------------------------------------------------- files stay inside the project

@pytest.mark.security
@pytest.mark.parametrize("ref", ["project:../outside.png", "project:../../outside.png", "project:/etc/passwd", "project:C:\\Windows\\win.ini", "media/kf.png", "", 5, None])
def test_a_picture_outside_the_project_is_never_offered(d, tmp_path, ref):
    outside = os.path.join(os.path.dirname(d), "outside.png")
    open(outside, "wb").write(b"secret")
    json.dump({"production": {"S01-01": ref}}, open(os.path.join(d, "keyframes.json"), "w"))
    assert RH.plan(d)["cards"][0]["image"] is None


@pytest.mark.security
def test_a_song_outside_the_project_is_never_offered(d):
    outside = os.path.join(os.path.dirname(d), "outside.wav")
    open(outside, "wb").write(b"RIFF")
    p = json.load(open(os.path.join(d, "project.json")))
    for bad in ("../outside.wav", outside, "", None, 7):
        json.dump({**p, "song": bad}, open(os.path.join(d, "project.json"), "w"))
        assert RH.plan(d)["song"] is None


@pytest.mark.security
def test_a_linked_picture_that_points_outside_is_not_followed(d):
    outside = os.path.join(os.path.dirname(d), "target.png")
    open(outside, "wb").write(b"x")
    os.makedirs(os.path.join(d, "media"), exist_ok=True)
    try:
        os.symlink(outside, os.path.join(d, "media", "link.png"))
    except (OSError, NotImplementedError):
        pytest.skip("this machine does not allow links")
    json.dump({"production": {"S01-01": "project:media/link.png"}}, open(os.path.join(d, "keyframes.json"), "w"))
    assert RH.plan(d)["cards"][0]["image"] is None


# ---------------------------------------------------------------- real drafts: priced, never queued

ROWS = [{"label": "Cheap A", "provider": "kie", "model": "a", "price_usd": 0.10, "verified": True}, {"label": "Cheap B", "provider": "fal", "model": "b", "price_usd": 0.20, "verified": False},
        {"label": "Mystery", "provider": "fal", "model": "c", "price_usd": None, "verified": False}, {"label": "Dear", "provider": "kie", "model": "d", "price_usd": 1.5, "verified": True}]


def test_draft_options_are_priced_for_the_whole_batch_and_say_what_is_unproven(d, monkeypatch):
    monkeypatch.setattr(routing, "models", lambda kind: ROWS)
    r = RH.drafts(d, ["S01-01", "S02-01", "S03-01"], 2)
    assert [o["label"] for o in r["options"]] == ["Cheap A", "Cheap B"]
    assert r["options"][0]["total_usd"] == 0.3 and r["options"][0]["proven"] and r["options"][0]["note"] == ""
    assert r["options"][1]["note"] == "Not yet proven with a real render here." and r["unpriced"] == ["Mystery"]
    assert "Nothing is sent from here" in r["how"]


def test_draft_options_need_shots_and_survive_a_failing_price_lookup(d, monkeypatch):
    monkeypatch.setattr(routing, "models", lambda kind: ROWS)
    with pytest.raises(SystemExit, match="at least one shot"):
        RH.drafts(d, [])
    monkeypatch.setattr(routing, "models", lambda kind: (_ for _ in ()).throw(RuntimeError("offline")))
    with pytest.raises(SystemExit, match="could not be read"):
        RH.drafts(d, ["S01-01"])


def test_nothing_is_queued_by_asking_for_drafts(d, monkeypatch):
    monkeypatch.setattr(routing, "models", lambda kind: ROWS)
    RH.drafts(d, ["S01-01"])
    assert not os.path.exists(os.path.join(d, "jobs.json"))


# ---------------------------------------------------------------- the command line

def test_the_command_line_actions(d, capsys):
    assert PD.main(["rehearsal", d, "--data", json.dumps({"start": 30, "end": 40})]) == 0
    out = json.loads(capsys.readouterr().out.splitlines()[-1])
    assert out["event"] == "result" and [c["shot"] for c in out["data"]["cards"]] == ["S02-01"]


# ---------------------------------------------------------------- Seedream Pro is priced in the model list

def test_the_model_list_prices_seedream_pro_from_its_listed_price():
    assert routing.shot_price("kie", "seedream/5-pro-image-to-image") == pytest.approx(0.035)
    assert routing.shot_price("fal", "bytedance/seedream/v5/pro/edit") == pytest.approx(0.0675)
    assert routing.shot_price("kie", "seedream/5-pro-text-to-image") == pytest.approx(0.035)


# ---------------------------------------------------------------- from the security review: damaged plans and songmaps

@pytest.mark.security
def test_a_damaged_plan_or_songmap_still_gives_a_plan_that_can_be_sent_to_the_screen(d):
    plan = json.load(open(os.path.join(d, "production.json")))
    plan["scenes"][0]["shots"].append({"id": "BAD1", "start": "soon", "end": 5})
    plan["scenes"][0]["shots"].append({"id": "BAD2", "start": float("nan"), "end": float("nan")})
    plan["scenes"][0]["shots"].append({"id": "BAD3", "start": float("inf"), "end": 9})
    json.dump(plan, open(os.path.join(d, "production.json"), "w"))
    sm = json.load(open(os.path.join(d, "songmap.json")))
    sm["lyrics"] += [{"text": "x", "start": float("nan"), "end": 3}, {"text": "y", "start": "later"}, {"text": "z", "start": 5, "end": float("inf")}, "junk", None]
    json.dump(sm, open(os.path.join(d, "songmap.json"), "w"))
    r = RH.plan(d)
    json.dumps(r, allow_nan=False)                                                  # no NaN or Infinity on its way to the screen
    assert [c["shot"] for c in r["cards"]] == ["S01-01", "S02-01", "S03-01", "S04-01"]


@pytest.mark.security
def test_a_huge_project_cannot_make_a_huge_answer(d):
    sm = json.load(open(os.path.join(d, "songmap.json")))
    sm["lyrics"] = [{"text": f"line {i}", "start": 1.0, "end": 2.0} for i in range(RH.MAX_LINES + 500)]
    json.dump(sm, open(os.path.join(d, "songmap.json"), "w"))
    assert len(RH.plan(d)["lyrics"]) == RH.MAX_LINES
