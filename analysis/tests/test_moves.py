"""The Move Library and the beat-aware dance planner: the data is sound, restricted moves are never chosen, the plan fits the song, and the filmmaker's own words are never overwritten."""
import json

import pytest

from pulseframe_analysis import dance_plan as P
from pulseframe_analysis import frames
from pulseframe_analysis import moves as L
from pulseframe_analysis import onboarding as O
from pulseframe_analysis.moves_data import MOVES, TRADITIONS

pytestmark = pytest.mark.unit


@pytest.fixture
def proj(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    (d / "songmap.json").write_text(json.dumps({"bpm": 108, "duration": 48, "sections": [
        {"start": 0, "end": 16, "group": "Verse", "energy": 0.3}, {"start": 16, "end": 32, "group": "Chorus", "energy": 0.9},
        {"start": 32, "end": 48, "group": "Chorus", "energy": 0.8}]}))
    shots = [{"id": "S01-01", "start": 0, "end": 8, "performers": ["Amara"], "framing": "wide", "beats": ["She sways."]},
             {"id": "S01-02", "start": 8, "end": 16, "performers": ["Amara", "Sege"], "framing": "wide", "beats": ["They move."]},
             {"id": "S01-03", "start": 16, "end": 24, "performers": ["Amara", "Sege"], "framing": "wide", "beats": ["Chorus."]},
             {"id": "S01-04", "start": 24, "end": 32, "performers": ["Amara", "Sege", "Ife"], "framing": "wide", "beats": ["Chorus."]},
             {"id": "S01-05", "start": 32, "end": 40, "performers": ["Amara", "Sege"], "framing": "wide", "beats": ["Chorus 2."]}]
    (d / "directed.json").write_text(json.dumps({"meta": {}, "characters": [{"name": "Amara", "appearance": "A woman."}], "scenes": [{"number": 1, "shots": shots}]}))
    return str(d)


def test_the_library_is_sound():
    ids = [m["id"] for m in MOVES]
    assert len(ids) == len(set(ids)) and len(MOVES) >= 100
    trads = {t[0] for t in TRADITIONS}
    for m in MOVES:
        assert m["tradition"] in trads and m["name"] and m["motion"] and m["start_pose"] and m["end_pose"]
        assert 1 <= m["energy"] <= 10 and m["bpm"][0] < m["bpm"][1] and m["confidence"] in ("known", "draft")
    assert all(any(m["tradition"] == t for m in MOVES) for t in trads)
    assert sum(1 for m in MOVES if m["restricted"]) >= 3


def test_search_finds_by_words_tradition_and_tempo_and_hides_restricted():
    assert {m["id"] for m in L.search(None, "shaku")} == {"shaku-shaku"}
    assert all(m["tradition"] == "neo-soul" for m in L.search(None, tradition="neo-soul"))
    assert all(L._fits_tempo(m, 70) for m in L.search(None, bpm=70))
    assert "bata-step" not in {m["id"] for m in L.search(None, "bata")}
    assert "bata-step" in {m["id"] for m in L.search(None, "bata", restricted=True)}


def test_a_project_can_add_and_correct_moves(tmp_path):
    d = str(tmp_path)
    m = L.add(d, {"name": "My Hook", "motion": "wave both hands", "energy": 99, "bpm": [130, 90]})
    assert m["id"] == "my-hook" and m["energy"] == 10 and m["bpm"] == [90.0, 130.0] and L.get(d, "my-hook")["confidence"] == "yours"
    L.add(d, {"id": "shaku-shaku", "name": "Shaku (our crew's way)", "motion": "a slower bounce", "tradition": "afrobeats"})
    assert L.get(d, "shaku-shaku")["name"].startswith("Shaku (our") and L.get(None, "shaku-shaku")["name"] == "Shaku Shaku"
    assert L.remove(d, "my-hook") == {"removed": True} and L.get(d, "my-hook") is None
    with pytest.raises(SystemExit):
        L.add(d, {"name": "", "motion": ""})


def test_a_broken_custom_file_is_ignored(tmp_path):
    (tmp_path / "moves_custom.json").write_text("{not json")
    assert len(L.all_moves(str(tmp_path))) == len(MOVES)


def test_the_plan_fits_the_song(proj):
    res = P.plan(proj, ["afrobeats", "neo-soul"], seed=3, scope="all")
    plan = res["plan"]
    assert set(plan["shots"]) == {"S01-01", "S01-02", "S01-03", "S01-04", "S01-05"} and res["seconds_per_8_count"] == round(8 * 60 / 108, 2)
    sig = res["signature"]["id"]
    assert plan["shots"]["S01-03"]["moves"][0] == sig and plan["shots"]["S01-05"]["moves"][0] == sig       # the chorus gets the signature move, both times
    assert sig not in plan["shots"]["S01-01"]["moves"] + plan["shots"]["S01-02"]["moves"]                   # and the verse does not
    assert plan["shots"]["S01-01"]["energy"] < plan["shots"]["S01-03"]["energy"]
    assert "unison" in plan["shots"]["S01-04"]["motion"] and "8-count at 108 BPM" in plan["shots"]["S01-03"]["motion"]
    assert all(m["tradition"] in ("afrobeats", "neo-soul") for s in plan["shots"].values() for m in map(lambda i: L.get(None, i), s["moves"]))


def test_a_ceremonial_move_is_never_planned(proj):
    for seed in range(8):
        plan = P.plan(proj, ["nigerian-traditional", "amapiano-sa", "east-africa"], seed=seed, scope="all")["plan"]
        used = {i for s in plan["shots"].values() for i in s["moves"]}
        assert not used & {m["id"] for m in MOVES if m["restricted"]}


def test_the_plan_is_in_the_prompt(proj):
    P.plan(proj, ["afrobeats"], seed=1, scope="all")
    shot = {"id": "S01-03", "start": 16, "end": 24, "performers": ["Amara", "Sege"]}
    text = O.movement_for(proj, shot, "video")
    assert text and "108 BPM" in text and O.movement_for(proj, shot, "image").startswith("Dance pose")


def test_the_same_seed_gives_the_same_plan_and_another_seed_a_different_one(proj):
    a = P.plan(proj, [], seed=1, scope="all")["plan"]["shots"]
    b = P.plan(proj, [], seed=1, scope="all")["plan"]["shots"]
    c = [P.plan(proj, [], seed=s, scope="all")["plan"]["shots"] for s in range(2, 7)]
    assert {k: v["moves"] for k, v in a.items()} == {k: v["moves"] for k, v in b.items()} and any(x != a for x in c)


def test_pose_to_pose_sets_end_pictures_but_never_overwrites(proj):
    frames.set_(proj, "S01-03", {"end_mode": "own", "end_state": "she vanishes"})
    res = P.plan(proj, ["afrobeats"], seed=1, pose_to_pose=True, scope="all")
    assert res["end_poses"] == 4
    assert frames.get(proj, ["S01-03"])["S01-03"]["end_state"] == "she vanishes"
    st = frames.get(proj, ["S01-04"])["S01-04"]
    assert st["end_mode"] == "own" and "final pose of the move" in st["end_state"]
    assert P.plan(proj, ["afrobeats"], seed=2, pose_to_pose=True, scope="all")["end_poses"] == 0              # a second run leaves the first run's pictures alone


def test_planning_needs_the_song_and_the_shots(tmp_path):
    with pytest.raises(SystemExit, match="listen"):
        P.plan(str(tmp_path))
    (tmp_path / "songmap.json").write_text(json.dumps({"bpm": 100, "sections": []}))
    with pytest.raises(SystemExit, match="Plan the shots"):
        P.plan(str(tmp_path))


def test_the_command_line_does_what_the_app_asks(proj, capsys):
    assert L.main(["plan", proj, "--traditions=afrobeats", "--seed=2", "--pose-to-pose", "--scope=all"]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["event"] == "result" and out["data"]["shots"] == 5 and out["data"]["end_poses"] >= 1
    assert L.main(["search", proj, "--query=shaku"]) == 0 and json.loads(capsys.readouterr().out)["data"]["moves"][0]["id"] == "shaku-shaku"
    assert L.main(["add", proj, "--json=" + json.dumps({"name": "Our Step", "motion": "clap twice"})]) == 0 and json.loads(capsys.readouterr().out)["data"]["id"] == "our-step"
    assert L.main(["remove", proj, "--", "our-step"]) == 0 and json.loads(capsys.readouterr().out)["data"] == {"removed": True}
    assert L.main(["plan", proj, "--traditions=nope"]) == 1 and json.loads(capsys.readouterr().out)["event"] == "error"
