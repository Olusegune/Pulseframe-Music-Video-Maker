"""Versions and A/B cuts (versions.py): named snapshots of the film's choices that can be compared and put back, without ever touching media."""
import json
import os
import subprocess
import sys

import pytest

from pulseframe_analysis import fit, library, versions

from .test_export_window import _project, _source_time_at

pytestmark = pytest.mark.integration
ROOT = os.path.dirname(os.path.dirname(__file__))


def _shots(d):
    p = os.path.join(d, "shots.json")
    return json.load(open(p)) if os.path.exists(p) else {}


def test_a_version_keeps_the_choices_and_restoring_puts_them_back_and_can_itself_be_undone(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    v1 = versions.save(d, "Take the end")
    fit.set_fit(d, ["S01-01"], {"mode": "window", "in_s": 1})
    library.set_shot(d, "S01-02", transition="black")
    assert _shots(d)["S01-01"]["fit"]["mode"] == "window"
    r = versions.restore(d, v1["id"])
    st = _shots(d)
    assert st["S01-01"]["fit"] == {"mode": "tail"} and "transition" not in st.get("S01-02", {})
    assert r["kept_as"]["name"].startswith("Before restoring")
    versions.restore(d, r["kept_as"]["id"])                                                    # going back to just before is one more restore
    assert _shots(d)["S01-01"]["fit"]["mode"] == "window" and _shots(d)["S01-02"]["transition"] == "black"


def test_a_version_never_copies_or_touches_media(tmp_path):
    d = _project(tmp_path)
    take = os.path.join(d, "generations", "S01-01__a.mp4")
    before = (os.path.getsize(take), os.path.getmtime(take), open(os.path.join(d, "jobs.json")).read())
    v = versions.save(d, "x")
    versions.restore(d, v["id"])
    assert (os.path.getsize(take), os.path.getmtime(take), open(os.path.join(d, "jobs.json")).read()) == before
    assert os.path.getsize(os.path.join(d, "versions", f"{v['id']}.json")) < 100_000


def test_the_listing_is_newest_first_and_automatic_ones_are_marked(tmp_path):
    d = _project(tmp_path)
    a = versions.save(d, "first")
    b = versions.save(d, "second")
    versions.restore(d, a["id"])
    items = versions.list_versions(d)["versions"]
    assert items[0]["auto"] is True and items[0]["name"].startswith("Before restoring")
    assert {i["name"] for i in items} >= {"first", "second"}
    assert [i["at"] for i in items] == sorted((i["at"] for i in items), reverse=True)


def test_the_difference_between_two_cuts_is_said_shot_by_shot(tmp_path):
    d = _project(tmp_path)
    a = versions.save(d, "A")
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    library.set_shot(d, "S02-01", transition="dissolve", transition_s=0.5)
    b = versions.save(d, "B")
    r = versions.diff(d, a["id"], b["id"])
    rows = {(c["shot"], c["what"]): c for c in r["changes"]}
    assert rows[("S01-01", "Take window")]["b"] == '{"mode": "tail"}' and rows[("S01-01", "Take window")]["a"] == "-"
    assert rows[("S02-01", "Transition")]["b"] == '"dissolve"'
    assert versions.diff(d, b["id"], "current")["same"] is True
    assert versions.diff(d, a["id"], a["id"])["same"] is True


@pytest.mark.security
@pytest.mark.parametrize("bad", ["../../x", "..", "abc", "g" * 10, "a" * 11, "", "current/../x", "0123456789\0"])
def test_a_version_name_from_outside_is_never_a_path(tmp_path, bad):
    d = _project(tmp_path)
    for fn in (lambda: versions.restore(d, bad), lambda: versions.remove(d, bad), lambda: versions.diff(d, bad, "current")):
        with pytest.raises(SystemExit):
            fn()


@pytest.mark.security
def test_a_damaged_or_foreign_version_file_is_refused_not_applied(tmp_path):
    d = _project(tmp_path)
    os.makedirs(os.path.join(d, "versions"))
    open(os.path.join(d, "versions", "aaaaaaaaaa.json"), "w").write("not json")
    json.dump({"id": "bbbbbbbbbb", "name": "x", "at": 1, "files": {"../../evil.json": "x", "shots.json": "{}"}}, open(os.path.join(d, "versions", "bbbbbbbbbb.json"), "w"))
    json.dump({"id": "cccccccccc", "name": "wrong id", "at": 1, "files": {}}, open(os.path.join(d, "versions", "dddddddddd.json"), "w"))
    with pytest.raises(SystemExit):
        versions.restore(d, "aaaaaaaaaa")
    with pytest.raises(SystemExit):
        versions.restore(d, "dddddddddd")
    versions.restore(d, "bbbbbbbbbb")
    assert not os.path.exists(os.path.join(os.path.dirname(d), "evil.json")) and not os.path.exists(os.path.join(d, "..", "..", "evil.json"))     # only the known settings files are ever written


def test_a_comparison_that_was_stopped_halfway_is_finished_by_the_next_look(tmp_path):
    d = _project(tmp_path)
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    keep = _shots(d)
    safety = versions._make(d, "Before comparing", auto=True)
    fit.clear_fit(d, ["S01-01"])                                                               # the project was left in the state of one of the cuts
    versions._write_text(os.path.join(d, "versions", versions.MARK), json.dumps({"restore": safety["id"]}))
    assert versions.list_versions(d)["recovered"] is True
    assert _shots(d) == keep and not os.path.exists(os.path.join(d, "versions", versions.MARK))
    assert versions.list_versions(d)["recovered"] is False


def test_the_same_stretch_of_two_cuts_is_made_and_the_project_is_left_exactly_as_it_was(tmp_path):
    d = _project(tmp_path)
    a = versions.save(d, "From the start")
    fit.set_fit(d, ["S01-01"], {"mode": "tail"})
    b = versions.save(d, "To the end")
    fit.clear_fit(d, ["S01-01"])
    fit.set_fit(d, ["S01-01"], {"mode": "window", "in_s": 1})                                 # a third state, the one the person is in now
    now = {n: open(os.path.join(d, n)).read() for n in versions.FILES if os.path.exists(os.path.join(d, n))}
    r = versions.compare_films(d, a["id"], b["id"], 0.0, 2.0)
    assert os.path.exists(r["a"]) and os.path.exists(r["b"]) and r["a"] != r["b"] and "compare A" in r["a"] and "compare B" in r["b"]
    assert _source_time_at(r["a"], 1.0, tmp_path) == pytest.approx(1.0, abs=0.35)             # A: from the start of the take
    assert _source_time_at(r["b"], 1.0, tmp_path) == pytest.approx(3.0, abs=0.35)             # B: from the end of it
    assert {n: open(os.path.join(d, n)).read() for n in now} == now                            # the person's own state, byte for byte
    assert not os.path.exists(os.path.join(d, "versions", versions.MARK))
    with pytest.raises(SystemExit):
        versions.compare_films(d, a["id"], b["id"], 5.0, 1.0)


def test_the_command_line(tmp_path):
    d = _project(tmp_path)
    run = lambda *a: json.loads([l for l in subprocess.run([sys.executable, "-m", "pulseframe_analysis.versions", *a], cwd=ROOT, capture_output=True, text=True).stdout.splitlines() if l.startswith("{")][-1])
    vid = run("save", d, "--data", json.dumps({"name": "Cut one"}))["data"]["id"]
    assert [v["name"] for v in run("list", d)["data"]["versions"]] == ["Cut one"]
    assert run("diff", d, "--data", json.dumps({"a": vid}))["data"]["same"] is True
    assert run("restore", d, "--data", json.dumps({"id": "nonsense"}))["event"] == "error"
    assert run("remove", d, "--data", json.dumps({"id": vid}))["data"]["removed"] == vid


def test_versions_saved_in_the_same_clock_step_still_list_newest_first(tmp_path, monkeypatch):
    monkeypatch.setattr(versions.time, "time_ns", lambda: 1_797_000_000_000_000_000)
    monkeypatch.setattr(versions.time, "time", lambda: 1_797_000_000.0)
    d = _project(tmp_path)
    for name in ("first", "second", "third"):
        versions.save(d, name)
    assert [i["name"] for i in versions.list_versions(d)["versions"]] == ["third", "second", "first"]
