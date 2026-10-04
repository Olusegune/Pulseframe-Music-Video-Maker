"""Acceptance tests: the promises PULSEFRAME makes to the people who use it, each written as a scenario in the user's words and traced to a requirement in
docs/ACCEPTANCE.md. They use the real engine and real ffmpeg; only the paid services are stood in for."""
import json
import os
import socket
import subprocess
import wave

import pytest
from PIL import Image

from pulseframe_analysis import cleanup, customframe, export as E, library as L, media, overlays as O, refgen, render as R
from tests.test_render import FakeProvider, field, man

pytestmark = pytest.mark.acceptance


def ff(*args):
    subprocess.run([E.ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", *args], check=True, creationflags=E.NO_WINDOW)


@pytest.fixture
def film(tmp_path):
    """A 12 s project with three planned shots and a quiet song."""
    d = tmp_path / "film"
    d.mkdir()
    with wave.open(str(d / "song.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(22050)
        w.writeframes(b"\0\0" * int(22050 * 12))
    json.dump({"title": "Film", "song": "song.wav", "aspect_ratio": "16:9"}, open(d / "project.json", "w"))
    json.dump({"duration": 12.0, "sections": [], "lyrics": []}, open(d / "songmap.json", "w"))
    shots = [{"id": f"S01-0{i}", "scene": 1, "number": i, "start": (i - 1) * 4.0, "end": i * 4.0, "beats": ["A moment."], "performers": []} for i in (1, 2, 3)]
    json.dump({"scenes": [{"number": 1, "heading": "INT. ROOM", "start": 0, "end": 12, "shots": shots}]}, open(d / "production.json", "w"))
    json.dump({"jobs": []}, open(d / "jobs.json", "w"))
    ff("-f", "lavfi", "-i", "color=c=0xcc0000:s=320x180:r=24:d=5", "-pix_fmt", "yuv420p", str(tmp_path / "red.mp4"))
    return str(d), tmp_path


@pytest.fixture
def offline(monkeypatch):
    """No network at all: any attempt to open a connection fails the test."""
    def refuse(*a, **k):
        raise AssertionError("the free path tried to use the network")
    monkeypatch.setattr(socket.socket, "connect", refuse)
    import requests
    for name in ("get", "post", "put", "request"):
        monkeypatch.setattr(requests, name, refuse)


def plan(d):
    return {s["id"]: s for sc in json.load(open(os.path.join(d, "production.json")))["scenes"] for s in sc["shots"]}


def test_ACC01_everything_that_is_free_works_with_no_internet_and_never_calls_a_service(film, offline):
    """REQ-01: my own clips, layers, inserted frames and the export cost nothing and need no account or connection."""
    d, tmp = film
    media.import_media(d, "S01-02", str(tmp / "red.mp4"))
    customframe.insert(d, {"where": "before", "shot": "S01-03", "length": 1.5, "mode": "colour", "color": "#ffff00"})
    O.add(d, {"kind": "text", "text": "TITLE", "start": 0, "end": 6, "size": 0.15, "x": 0.5, "y": 0.5, "anim": "pop"})
    O.add(d, {"kind": "shape", "shape": "circle", "start": 2, "end": 9, "keys": [{"t": 0, "x": 0.2}, {"t": 3, "x": 0.8}]})
    out = E.build(d, "square")
    assert os.path.isfile(out["path"]) and out["overlays"] == 2


def test_ACC02_nothing_is_sent_to_a_paid_service_until_I_have_confirmed_the_price(film, monkeypatch):
    """REQ-02: a picture batch needs the price confirmed; a shot I have not described is never sent; a refusal sends nothing and charges nothing."""
    d, _ = film
    FakeProvider.submits, FakeProvider.submit_error = 0, None
    monkeypatch.setitem(R.PROVIDERS, "fal", FakeProvider)
    m = man(field("prompt", required=True), field("duration", enum=["5", "10"]))
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: m)
    plan_json = json.load(open(os.path.join(d, "production.json")))
    plan_json["scenes"][0]["shots"][0]["beats"] = []
    json.dump(plan_json, open(os.path.join(d, "production.json"), "w"))
    assert R.enqueue(d, ["S01-01"], "fal", "test/model", {}) == [] and FakeProvider.submits == 0           # nothing described: nothing queued
    with pytest.raises(SystemExit, match="Confirm the price first: nothing was sent"):
        refgen.queue(d, ["whatever"], "fal", "test/model", confirmed=False)
    FakeProvider.submit_error = R.ProviderError("422: Input failed safety check", 422)
    R.enqueue(d, ["S01-02"], "fal", "test/model", {})
    R.run(d, poll_every=0)
    j = next(x for x in R.Store(d).jobs if x["shot_id"] == "S01-02")
    assert j["state"] != "ready" and not j.get("cost") and FakeProvider.submits == 0                          # refused: no take, no charge


def test_ACC03_a_new_render_never_replaces_the_take_I_chose(film, monkeypatch):
    """REQ-03: every render is kept as another version; the one I approved stays in the film until I choose another."""
    d, _ = film
    FakeProvider.submits, FakeProvider.submit_error = 0, None
    FakeProvider.poll_result = {"state": "done", "url": "https://cdn/out.mp4"}
    monkeypatch.setitem(R.PROVIDERS, "fal", FakeProvider)
    m = man(field("prompt", required=True), field("duration", enum=["5", "10"]))
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: m)
    monkeypatch.setattr(R, "_review", lambda d, store, j: None)

    class Dl:
        status_code = 200
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def raise_for_status(self): pass
        def iter_content(self, n): yield b"\0" * 64
    monkeypatch.setattr(R.requests, "get", lambda url, **kw: Dl())
    R.enqueue(d, ["S01-01"], "fal", "test/model", {})
    R.run(d, poll_every=0)
    first = next(j for j in R.Store(d).jobs if j["shot_id"] == "S01-01")
    L.approve(d, "S01-01", first["id"])
    R.enqueue(d, ["S01-01"], "fal", "test/other", {})
    R.run(d, poll_every=0)
    ready = [j for j in R.Store(d).jobs if j["shot_id"] == "S01-01" and j["state"] == "ready"]
    assert len(ready) == 2 and all(os.path.isfile(os.path.join(d, j["output"])) for j in ready)               # both kept
    chosen = L.chosen_take(d, "S01-01", "production", R.Store(d).jobs)
    assert chosen["id"] == first["id"]                                                                       # and mine is still the one in the film


def test_ACC04_inserting_or_removing_a_frame_never_moves_the_rest_of_the_film(film):
    """REQ-04: the film stays in step with the song: shots after a change keep their times, and removing the frame gives the time back."""
    d, _ = film
    before = {k: (v["start"], v["end"]) for k, v in plan(d).items()}
    r = customframe.insert(d, {"where": "after", "shot": "S01-01", "length": 1.5, "mode": "colour"})
    after = plan(d)
    assert (after["S01-02"]["start"], after["S01-03"]["start"], after["S01-03"]["end"]) == (before["S01-02"][0], before["S01-03"][0], before["S01-03"][1])
    assert after["S01-01"]["end"] - after["S01-01"]["start"] >= 1.0 and max(s["end"] for s in after.values()) == 12.0
    customframe.remove(d, r["shot"])
    assert {k: (v["start"], v["end"]) for k, v in plan(d).items()} == before


def test_ACC05_I_can_always_get_back_what_I_cleaned_up_until_I_empty_the_trash(film):
    """REQ-05: removing unused files is a step I can undo; only emptying the trash deletes."""
    d, _ = film
    os.makedirs(os.path.join(d, "generations"))
    spare = os.path.join(d, "generations", "S01-01__old.mp4")
    open(spare, "wb").write(b"x" * 100)
    old = os.path.getmtime(spare) - 7200
    os.utime(spare, (old, old))
    assert [i["path"] for i in cleanup.scan(d)["items"]] == ["generations/S01-01__old.mp4"]
    cleanup.discard(d, ["generations/S01-01__old.mp4"])
    assert not os.path.exists(spare) and cleanup.scan(d)["trash"]["files"] == 1
    cleanup.restore(d)
    assert os.path.exists(spare)
    cleanup.discard(d, ["generations/S01-01__old.mp4"])
    cleanup.empty(d)
    assert not os.path.exists(spare) and cleanup.scan(d)["trash"]["files"] == 0


def test_ACC06_the_film_is_always_as_long_as_the_song_even_before_anything_is_rendered(film):
    """REQ-06: an export with nothing rendered still gives a complete film (slates stand in), so I can check the timing before I spend."""
    d, _ = film
    out = E.build(d, "square")
    p = subprocess.run([E.ffmpeg(), "-hide_banner", "-i", out["path"]], capture_output=True, text=True, creationflags=E.NO_WINDOW)
    import re
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", p.stderr)
    assert abs(float(m[1]) * 3600 + float(m[2]) * 60 + float(m[3]) - 12.0) < 0.5 and out["draft"]


@pytest.mark.parametrize("module,args", [
    ("cleanup", ["discard", "{d}", "--data", "{}"]), ("customframe", ["insert", "{d}", "--data", '{"shot": "nope", "length": 2, "mode": "colour"}']),
    ("titlecard", ["make", "{d}", "--data", '{"title": ""}']), ("overlays", ["update", "{d}", "--data", '{"id": "missing"}']),
])
def test_ACC07_when_something_cannot_be_done_I_am_told_in_plain_words_not_given_a_crash(film, capsys, module, args):
    """REQ-07: refusals are one readable sentence, never a stack trace or a technical class name."""
    import importlib
    d, _ = film
    mod = importlib.import_module(f"pulseframe_analysis.{module}")
    assert mod.main([a.replace("{d}", d) for a in args]) == 1
    msg = json.loads(capsys.readouterr().out.splitlines()[-1])["message"]
    assert msg and "Traceback" not in msg and "Error:" not in msg and "KeyError" not in msg and msg[0].isupper()
