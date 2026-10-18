"""Scripts as they are really written: scene headings and numbered shots in any common form, shot fields, notes before the first scene, repeated locations, a clear preview, and a clear
reason (with an example) when nothing can be read. The strict layout PULSEFRAME already read is read exactly as before."""
import json
import os

import pytest

from pulseframe_analysis import script_import as SI

pytestmark = pytest.mark.unit

SHOT_FORMS = ["**SHOT {n:02d}:** {t}", "SHOT {n} — {t}", "Shot {n}. {t}", "SHOT #{n}: {t}", "(SHOT {n}) {t}", "SHOT {n}A: {t}", "**SHOT {n}** {t}", "SHOT {n}:\n{t}", "SH {n}: {t}"]
SCENE_TITLES = ["THE CITY THAT NEVER STOPS RAINING", "THE BAND", "BEFORE TROUBLE LANDS", "THE INVISIBLE ALARM", "I NO WAN BREAK", "LEARNING TO STAY", "THE EXIT PLAN", "THE MAN BEHIND THE SONG"]
PLACES = ["EXT. CITY STREET - NIGHT", "INT. THE BLUE HOUR JAZZ CLUB - NIGHT", "INT. MODERN APARTMENT - NIGHT", "INT. THE BLUE HOUR JAZZ CLUB - NIGHT", "INT./EXT. CAR - DAWN", "INT. COUNSELING ROOM - DAY",
          "INT. THE BLUE HOUR JAZZ CLUB - NIGHT", "EXT. PARK - DAY"]
PREAMBLE = """# EXIT PLAN
## THE BLUE HOUR
### Revised Music Video Screenplay

**Duration:** 03:16.4
**Genre:** Cinematic musical drama
**NOTE ON MUSIC SYNC:** Time windows below are editorial guides. Do not introduce an imaginary trumpet solo.

## CHARACTERS

### SEGE
A Black man in his late thirties, trimmed beard, olive jacket.

### AMARA
A woman in her thirties, twisted updo, mustard top.

---
"""


def long_script(shots=70, scenes=8, fields=True, times=True):
    out, n = [PREAMBLE], 0
    per = [shots // scenes + (1 if i < shots % scenes else 0) for i in range(scenes)]
    t = 0
    for i in range(scenes):
        out.append(f"\n## SCENE {i + 1} — {SCENE_TITLES[i]}\n")
        if times:
            out.append(f"**{t // 60:02d}:{t % 60:02d}–{(t + 24) // 60:02d}:{(t + 24) % 60:02d} | Section {i + 1}**\n")
            t += 24
        out.append(f"**{PLACES[i]}**\n")
        for _ in range(per[i]):
            n += 1
            body = f"Sege and Amara move through beat {n}. The camera finds a new detail."
            out.append(SHOT_FORMS[n % len(SHOT_FORMS)].format(n=n, t=body) + "\n")
            if fields:
                out.append(f"CAMERA: slow push in, close-up\nFRAMING: tight\nPERFORMANCE: restrained, honest\nEXPRESSION: eyes down, then up\nLYRIC: \"line {n}\"\n")
        out.append("**CUT TO:**\n")
    out.append("\n**END CARD (ADD IN EDIT, NOT AS GENERATED TEXT):**\nYour past may explain your survival responses.\n\n**THE END.**\n")
    return "\n".join(out)


def write(tmp_path, text, name="script.txt"):
    p = tmp_path / name
    p.write_text(text, encoding="utf-8")
    return str(p)


def songmap(tmp_path, dur=196.0):
    p = tmp_path / "songmap.json"
    p.write_text(json.dumps({"duration": dur, "bpm": 100, "beats": [round(i * 0.6, 2) for i in range(int(dur / 0.6))], "downbeats": [round(i * 2.4, 2) for i in range(int(dur / 2.4))],
                             "sections": [{"start": 0, "end": dur, "group": "Verse", "label": "VERSE"}], "lyrics": [], "accents": []}))
    return str(p)


# ---------------------------------------------------------------- the Exit Plan style, 70 numbered shots

def test_seventy_numbered_shots_in_every_common_form_are_all_found_in_order(tmp_path):
    p = write(tmp_path, long_script())
    meta, chars, scenes, how = SI.read_script(p)
    assert how == "flexible" and len(scenes) == 8 and sum(len(s.shots) for s in scenes) == 70 and sum(s.numbered for s in scenes) == 70
    assert [len(s.shots) for s in scenes] == [9, 9, 9, 9, 9, 9, 8, 8]
    descs = [s.description for sc in scenes for s in sc.shots]
    assert [int(d.split("beat ")[1].split(".")[0]) for d in descs] == list(range(1, 71))                 # shot order is the script's order
    assert all(s.scene == sc.number and s.id == f"S{sc.number:02d}-{k:02d}" for sc in scenes for k, s in enumerate(sc.shots, 1))
    assert [sc.heading for sc in scenes] == SCENE_TITLES                                                 # scene order too


def test_shot_fields_belong_to_their_shot_and_never_start_a_scene_or_a_shot(tmp_path):
    p = write(tmp_path, long_script())
    _, _, scenes, _ = SI.read_script(p)
    s = scenes[0].shots[0]
    assert s.performance == "restrained, honest" and s.expression == "eyes down, then up" and s.lyric_cue == "line 1" and s.camera_movement.startswith("slow push in") and s.framing == "close-up"
    assert "CAMERA" not in s.description and "PERFORMANCE" not in s.description
    assert len(scenes) == 8                                                                              # CAMERA:, FRAMING: ... made no scenes


def test_the_notes_and_cast_before_the_first_scene_are_information_not_a_scene(tmp_path):
    meta, chars, scenes, _ = SI.read_script(write(tmp_path, long_script()))
    assert meta["TITLE"] == "EXIT PLAN" and meta["GENRE"] == "Cinematic musical drama" and meta["NOTES"].startswith("NOTE ON MUSIC SYNC") and "END CARD" in meta
    assert [c.name for c in chars] == ["Sege", "Amara"] and "olive jacket" in chars[0].appearance
    assert "imaginary trumpet" not in " ".join(s.description for sc in scenes for s in sc.shots)


def test_repeated_locations_stay_separate_scenes_in_order(tmp_path):
    _, _, scenes, _ = SI.read_script(write(tmp_path, long_script()))
    club = [sc for sc in scenes if "JAZZ CLUB" in sc.fields.get("SETTING", "")]
    assert len(club) == 3 and [sc.number for sc in club] == [2, 4, 7]


def test_the_time_ranges_place_the_scenes_and_the_plan_keeps_every_shot_in_order(tmp_path):
    p, sm = write(tmp_path, long_script()), songmap(tmp_path)
    out = SI.build(p, sm)
    shots = [s for sc in out["scenes"] for s in sc["shots"]]
    assert [sc["number"] for sc in out["scenes"]] == list(range(1, 9)) and shots
    flat = [b for s in shots for b in s["beats"]]
    assert [int(b.split("beat ")[1].split(".")[0]) for b in flat] == list(range(1, 71))                  # nothing lost, nothing reordered, even where short shots are merged
    assert all(a["end"] <= b["start"] + 0.01 for a, b in zip(shots, shots[1:])) and shots[0]["start"] == 0.0 and out["scenes"][1]["start"] == pytest.approx(24, abs=2.4)
    assert set(shots[0]["performers"]) == {"Sege", "Amara"} and shots[0]["performance"] == "restrained, honest"
    assert len(shots) <= 70


def test_the_preview_matches_what_the_plan_is_made_from(tmp_path):
    p, sm = write(tmp_path, long_script()), songmap(tmp_path)
    pv = SI.preview(p, sm)
    assert pv["ok"] and pv["format"] == "flexible" and pv["shots"] == 70 and pv["numbered_shots"] == 70 and len(pv["scenes"]) == 8 and pv["found"]["numbered_shots"] == 70
    assert sum(s["shots"] for s in pv["scenes"]) == 70 and pv["planned"]["shots"] + pv["planned"]["merged"] == 70
    built = SI.build(p, sm)
    assert pv["planned"]["per_scene"] == [len(sc["shots"]) for sc in built["scenes"]]                  # what it said is what it makes
    assert pv["scenes"][0]["hint"] == [0.0, 24.0] and pv["scenes"][0]["first"]


# ---------------------------------------------------------------- short, long and odd scripts

def test_a_short_script_without_scene_headings_is_one_scene(tmp_path):
    p = write(tmp_path, "SHOT 1: Wide on the street at night.\nSHOT 2: Close on her face.\nSHOT 3: She smiles.\n")
    _, _, scenes, how = SI.read_script(p)
    assert len(scenes) == 1 and [s.number for s in scenes[0].shots] == [1, 2, 3] and scenes[0].shots[1].framing == "close-up"


def test_a_script_with_only_sluglines_and_paragraphs(tmp_path):
    p = write(tmp_path, "INT. KITCHEN - MORNING\n\nShe pours the tea and watches the rain.\n\nHe walks in, tired.\n\nEXT. GARDEN - DAY\n\nThey sit under the tree.\n")
    _, _, scenes, _ = SI.read_script(p)
    assert [sc.heading for sc in scenes] == ["INT. KITCHEN - MORNING", "EXT. GARDEN - DAY"] and len(scenes[0].shots) == 1 and len(scenes[1].shots) == 1
    assert "She pours the tea" in scenes[0].shots[0].description and "He walks in" in scenes[0].shots[0].description


def test_a_long_script_with_hundreds_of_numbered_shots_keeps_them_all(tmp_path):
    _, _, scenes, _ = SI.read_script(write(tmp_path, long_script(shots=400, scenes=8, fields=False)))
    assert sum(len(s.shots) for s in scenes) == 400 and sum(s.numbered for s in scenes) == 400


def test_a_shot_sentence_is_not_a_shot_number(tmp_path):
    p = write(tmp_path, "SCENE 1 — TEST\nINT. ROOM - DAY\nSHOT 1: She waits.\nShot 5 minutes later, the door opens and he enters.\nSHOT 2: He sits.\n")
    _, _, scenes, _ = SI.read_script(p)
    assert [len(sc.shots) for sc in scenes] == [2] and "5 minutes later" in scenes[0].shots[0].description


def test_a_script_in_the_strict_layout_is_read_exactly_as_before(tmp_path):
    strict = ("TITLE: T LOGLINE: L INT. ROOM - NIGHT LOGLINE: x CHARACTER(S): Sege ACTION: a DIALOGUE: d PRODUCTION NOTES: CAMERA: handheld SHOTS: SHOT 1: Close-up on Sege. SHOT 2: Wide on the room.")
    p = write(tmp_path, strict)
    _, _, scenes, how = SI.read_script(p)
    assert how == "strict" and [len(s.shots) for s in scenes] == [2]


# ---------------------------------------------------------------- when nothing can be read

def test_an_unreadable_script_says_exactly_why_and_shows_an_example(tmp_path):
    pv = SI.preview(write(tmp_path, "Just some thoughts about a song and how it makes me feel."))
    assert not pv["ok"] and "found no scene text at all" in pv["reason"]
    assert "INT." in pv["example"] and "SHOT 1:" in pv["example"] and pv["reason"]


def test_numbered_shots_without_a_scene_heading_are_still_read_and_the_reason_when_not(tmp_path):
    assert SI.preview(write(tmp_path, "SHOT 1: A.\nSHOT 2: B.\n"))["ok"]
    pv = SI.preview(write(tmp_path, "INT. ROOM - DAY\n"))
    assert not pv["ok"] and "no text under them" in pv["reason"]


def test_adopt_refuses_with_the_reason_and_the_example_and_changes_nothing(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    (d / "songmap.json").write_text(open(songmap(tmp_path)).read())
    before = sorted(os.listdir(d))
    with pytest.raises(SystemExit) as e:
        SI.adopt(str(d), write(tmp_path, "nothing here that looks like a screenplay at all"))
    msg = str(e.value)
    assert "No scenes or shots were found" in msg and "SHOT 1:" in msg and "INT." in msg
    assert sorted(os.listdir(d)) == before


def test_adopt_places_a_flexible_script_and_archives_nothing_when_there_was_no_plan(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    (d / "songmap.json").write_text(open(songmap(tmp_path)).read())
    r = SI.adopt(str(d), write(tmp_path, long_script(shots=20, scenes=4)))
    assert r["scenes"] == 4 and r["shots"] >= 10 and r["archived"] == []
    plan = json.load(open(d / "production.json"))
    assert plan["scenes"][0]["shots"][0]["id"] == "S01-01"


# ---------------------------------------------------------------- the real Exit Plan screenplay, when it is on this computer

REAL = r"C:\Users\eduni\Documents\PULSEFRAME\Exit Plan Uncle Sege 3\script.txt"


@pytest.mark.skipif(not os.path.exists(REAL), reason="the real script is only on the author's computer")
def test_the_real_exit_plan_screenplay_is_read(tmp_path):
    pv = SI.preview(REAL, songmap(tmp_path))
    assert pv["ok"] and len(pv["scenes"]) == 8 and pv["shots"] >= 15
    assert [s["number"] for s in pv["scenes"]] == list(range(1, 9)) and pv["scenes"][0]["hint"] == [0.0, 12.0]
    assert pv["planned"]["shots"] >= 8
