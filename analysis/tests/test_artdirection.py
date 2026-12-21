"""Art direction catalog: one kind of film and look for the whole project, written through the Style Bible; nothing already made is touched."""
import json
import os
import re
import subprocess
import sys

import pytest

from pulseframe_analysis import artdirection as A, render as R, stylebible as SB
from tests.test_lipsync_mode import preview

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _project(tmp_path, look=None, jobs=None):
    (tmp_path / "project.json").write_text(json.dumps({"name": "t", "look": look or {"style": "auto"}}), encoding="utf-8")
    if jobs is not None:
        (tmp_path / "jobs.json").write_text(json.dumps({"jobs": jobs}), encoding="utf-8")
    return str(tmp_path)


def test_every_look_uses_a_style_that_exists():
    styles = R.styles()
    for mode in ("anime", "cartoon"):
        assert A.DEFAULT_STYLE[mode] in styles
        for name in A.LOOKS[mode]:
            assert A._style_of(mode, name) in styles, (mode, name)                       # noqa: SLF001
    assert A._looks_3d() and all(sid in styles for sid, _ in A._looks_3d().values())     # noqa: SLF001


def test_options_number_looks_like_the_sample_pictures():
    o = A.options()
    assert [m["id"] for m in o["modes"]] == ["live", "anime", "cartoon", "3d"]
    for mode in ("anime", "cartoon"):
        files = sorted(os.listdir(os.path.join(ROOT, "public", "animation", mode)), key=lambda f: int(f.split(".")[0]))
        assert [f"{x['n']}.webp" for x in o["looks"][mode]] == files, mode


def test_choosing_a_look_sets_the_project_look_and_the_bible_note(tmp_path):
    d = _project(tmp_path, {"style": "auto", "bible": {"notes": "My own rule."}})
    r = A.set_art(d, "anime", "Mecha")
    p = json.loads((tmp_path / "project.json").read_text(encoding="utf-8"))
    assert p["look"]["style"] == "anime" and p["look"]["art"]["mode"] == "anime"
    assert p["look"]["bible"]["notes"].startswith("My own rule.") and "[Art direction] Mecha: Hard surface panel lines" in p["look"]["bible"]["notes"]
    assert r["mode"] == "anime" and r["look"] == "Mecha" and A.get(d)["words"].startswith("Hard surface")


def test_changing_look_replaces_our_note_and_keeps_the_users(tmp_path):
    d = _project(tmp_path, {"style": "auto", "bible": {"notes": "My own rule."}})
    A.set_art(d, "anime", "Mecha")
    A.set_art(d, "cartoon", "Rubber Hose")
    note = json.loads((tmp_path / "project.json").read_text(encoding="utf-8"))["look"]["bible"]["notes"]
    assert note.count("[Art direction]") == 1 and "Mecha" not in note and "Rubber Hose: flexible curved limbs" in note and note.startswith("My own rule.")
    assert json.loads((tmp_path / "project.json").read_text(encoding="utf-8"))["look"]["style"] == "rubber-hose"


def test_live_clears_the_choice_and_leaves_the_look(tmp_path):
    d = _project(tmp_path)
    A.set_art(d, "cartoon", "Paper Cutout")
    r = A.set_art(d, "live")
    p = json.loads((tmp_path / "project.json").read_text(encoding="utf-8"))
    assert "art" not in p["look"] and p["look"]["style"] == "cutout" and A.get(d)["mode"] == "live" and "stay as they are" in r["note"]


def test_nothing_chosen_reads_as_live_so_older_projects_are_unchanged(tmp_path):
    d = _project(tmp_path, {"style": "claymation"})
    assert A.get(d) == {"mode": "live", "look": None, "words": "", "name": "Live action or other"}


def test_stylized_3d_picks_one_of_the_3d_styles(tmp_path):
    d = _project(tmp_path)
    r = A.set_art(d, "3d")
    assert r["mode"] == "3d" and r["style"] in A.LOOKS_3D
    with pytest.raises(SystemExit):
        A.set_art(d, "3d", "Made up")


def test_bad_choices_are_refused_and_change_nothing(tmp_path):
    d = _project(tmp_path)
    before = (tmp_path / "project.json").read_text(encoding="utf-8")
    for args in (("sketch",), ("anime", "Nope"), ("cartoon", "Mecha")):
        with pytest.raises(SystemExit):
            A.set_art(d, *args)
    assert (tmp_path / "project.json").read_text(encoding="utf-8") == before


def test_a_long_note_is_refused_not_cut(tmp_path):
    d = _project(tmp_path, {"style": "auto", "bible": {"notes": "x" * 390}})
    with pytest.raises(SystemExit):
        A.set_art(d, "anime", "Classic Cel")


def test_pictures_already_made_are_reported_not_remade(tmp_path):
    jobs = [{"state": "ready", "kind": "image", "shot_id": "S01-01", "look": "claymation"}, {"state": "ready", "kind": "video", "shot_id": "S01-01", "look": "claymation"}]
    d = _project(tmp_path, {"style": "claymation"}, jobs)
    r = A.set_art(d, "anime", "Classic Cel")
    assert r["impact"]["keyframes"] == 1 and r["impact"]["takes"] == 1
    assert json.loads((tmp_path / "jobs.json").read_text(encoding="utf-8"))["jobs"] == jobs


def test_the_chosen_look_reaches_the_prompt(tmp_path, monkeypatch):
    out = preview(tmp_path, monkeypatch, look={"style": "anime", "bible": {"notes": "[Art direction] Mecha: Hard surface panel lines, mechanical highlights, precise perspective"}})
    text = out["payload"][out["manifest"]["roles"].get("prompt", "prompt")]
    assert "Hard surface panel lines" in text


def test_the_command_line_answers_in_the_engine_format(tmp_path):
    d = _project(tmp_path)
    run = lambda action, data="{}": json.loads(subprocess.run([sys.executable, "-m", "pulseframe_analysis.stylebible", action, d, "--data", data], capture_output=True, text=True, cwd=os.path.join(ROOT, "analysis")).stdout.strip().splitlines()[-1])
    assert run("art_options")["event"] == "result"
    assert run("art_set", '{"mode": "anime", "look": "Cyberpunk"}')["data"]["look"] == "Cyberpunk"
    assert run("art_get")["data"]["mode"] == "anime"
    assert run("art_set", '{"mode": "sketch"}')["event"] == "error"


def test_the_rust_door_allows_the_art_actions():
    lib = open(os.path.join(ROOT, "src-tauri", "src", "lib.rs"), encoding="utf-8").read()
    arr = re.search(r'async fn stylebible.*?const ACTIONS: \[&str; (\d+)\] = \[(.*?)\];', lib, re.S)
    actions = re.findall(r'"(\w+)"', arr.group(2))
    assert int(arr.group(1)) == len(actions) and {"art_options", "art_get", "art_set"} <= set(actions)
