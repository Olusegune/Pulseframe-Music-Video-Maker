"""Real sets: a room with positions and cameras; a shot given one of its cameras is sent that view as its layout. Free and local: nothing here reaches a provider."""
import json
import os

import numpy as np
import pytest
from PIL import Image

from pulseframe_analysis import library, render, setview as app_setview, worldlock as app_worldlock
from pulseframe_analysis.setkit import boxroom, people, setview, worldlock

ROOM = {"name": "Living room", "width": 7, "depth": 6, "door": {"wall": "back", "place": "right", "colour": "#2040c0"}, "window": {"wall": "back", "place": "left"},
        "pieces": [{"kind": "table", "across": 0, "depth": 3, "colour": "#e01010"}, {"kind": "item", "name": "Red basket", "across": 0, "depth": 3, "lift": 0.8}]}
SHOTS = ["S01-01", "S01-02", "S01-03"]


@pytest.fixture
def d(tmp_path):
    d = str(tmp_path)
    os.makedirs(os.path.join(d, "assets/refs"))
    Image.new("RGB", (64, 36), "green").save(os.path.join(d, "assets/refs/room.png"))
    items = [{"id": "s1", "kind": "set", "name": "Living room", "files": ["assets/refs/room.png"], "roles": {"assets/refs/room.png": "master"}}]
    shots = [{"id": s, "start": i * 4, "end": i * 4 + 4, "performers": [], "beats": [], "visual_prompt": "The living room, empty."} for i, s in enumerate(SHOTS)]
    for name, data in (("directed.json", {"scenes": [{"number": 1, "shots": shots}]}), ("jobs.json", {"jobs": []}),
                       ("project.json", {"aspect_ratio": "21:9", "look": {"style": "anime"}, "library": {"items": items, "assign": {"project": ["s1"], "scenes": {}, "shots": {}}}})):
        with open(os.path.join(d, name), "w", encoding="utf-8") as f:
            json.dump(data, f)
    return d


@pytest.fixture(autouse=True)
def offline_model(monkeypatch):
    """The model's details are normally read from the provider's site: given here, so no test needs the internet."""
    blank = dict.fromkeys(("items", "enum", "default", "minimum", "maximum", "max_items", "max_length"))
    fields = [{**blank, "name": "prompt", "type": "string", "max_length": 20000, "description": "The prompt for image editing", "required": True},
              {**blank, "name": "image_urls", "type": "array", "items": "string", "max_items": 10, "description": "List of URLs of input images", "required": True},
              {**blank, "name": "aspect_ratio", "type": "string", "enum": ["1:1", "9:16", "16:9", "21:9", "auto"], "description": "Aspect ratio of the output image", "required": False}]
    model = render._finish("kie", "google/nano-banana-edit", "Nano Banana Edit", "", fields)
    monkeypatch.setattr(render, "manifest", lambda provider, model_id, refresh=False: model)


def sent(d, shot=SHOTS[0]):
    return render.preview(d, shot, "kie", "google/nano-banana-edit", {}, "image")


def labels(p):
    return [r["label"] for r in p["references"]]


def cam(s, name):
    return next(c["id"] for c in s["cameras"] if c["name"] == name)


def test_a_project_without_sets_is_sent_exactly_as_before(d):
    p = sent(d)
    assert not os.path.isdir(os.path.join(d, "worldlock")) and len(p["references"]) == 1 and "In this shot:" not in json.dumps(p["payload"])
    assert setview.status(d, SHOTS[0])["sets"] == []


def test_a_shot_with_a_set_camera_is_sent_that_view(d):
    s = boxroom.build(d, ROOM)
    assert len(sent(d)["references"]) == 1, "having a set changes nothing until a shot is given a camera"
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    p = sent(d)
    view = next(r for r in p["references"] if r["label"] == setview.LABEL)
    a = np.asarray(Image.open(os.path.join(d, view["path"])).convert("RGB"), dtype=float) / 255
    assert ((a[..., 0] > 0.3) & (a[..., 1] < 0.2)).mean() > 0.001, "the red table is not in the view"
    assert "a rough layout only" in json.dumps(p["payload"]) and len(sent(d, SHOTS[1])["references"]) == 1


def test_the_view_has_the_shape_of_the_film(d):
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    w, h = Image.open(os.path.join(d, setview.look_up(d, SHOTS[0])["file"])).size
    assert w / h == pytest.approx(21 / 9, abs=0.01)


def test_from_another_angle_the_place_picture_does_not_pull_the_camera_back(d):
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    setview.camera(d, SHOTS[1], s["id"], cam(s, "From the left"))
    assert any("the place itself" in x for x in labels(sent(d)))
    turned = sent(d, SHOTS[1])
    assert setview.LABEL in labels(turned) and not any("the place itself" in x for x in labels(turned))


def test_what_is_behind_the_camera_is_named_as_not_to_be_shown(d):
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Opposite side"))
    said = json.dumps(sent(d)["payload"])
    assert "do not show them anywhere" in said and "Door" in said and "Add no furniture, doors or windows" in said


def test_a_thing_moved_by_an_event_has_moved_from_that_shot_on(d):
    s = boxroom.build(d, ROOM)
    basket = next(m["id"] for m in s["models"] if m["name"] == "Red basket")
    for shot in SHOTS:
        setview.camera(d, shot, s["id"], cam(s, "Front"))
    worldlock.event_set(d, s["id"], {"shot": SHOTS[1], "model": basket, "kind": "move", "to": {"x": 2, "y": 0}, "state": "on the floor"})
    views = [setview.look_up(d, x) for x in SHOTS]
    assert views[0]["fingerprint"] != views[2]["fingerprint"] and "Red basket: on the floor" in views[2]["words"] and "on the floor" not in views[0]["words"]


def test_switched_off_means_off(d):
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    setview.use(d, SHOTS[0], False)
    assert len(sent(d)["references"]) == 1


def test_a_picture_made_before_the_set_changed_is_marked(d):
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    _, _, record = setview.reference(d, SHOTS[0])
    with open(os.path.join(d, "jobs.json"), "w", encoding="utf-8") as f:
        json.dump({"jobs": [{"id": "j", "shot_id": SHOTS[0], "kind": "image", "output": "generations/a.png", "set_ref": record}]}, f)
    assert setview.status(d, SHOTS[0])["changed"] is False
    table = next(m["id"] for m in s["models"] if m["name"] == "Table")
    worldlock.model_set(d, s["id"], {"id": table, "x": 1.5})
    assert setview.status(d, SHOTS[0])["changed"] is True


class Sent(Exception):
    pass


def test_the_real_send_uploads_the_view_and_records_the_set(d, monkeypatch):
    """Through the function that sends a job, stopped at the point where money would be spent."""
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "From the left"))
    seen = {}

    def uploaded(_d, _p, files):
        seen["files"] = files
        return [{"label": f["label"], "url": "https://x/" + os.path.basename(f["path"]), "media": "image", "kind": f.get("kind")} for f in files]

    class Store:
        jobs: list = []

        def update(self, j, **kw):
            j.update(kw)

        def begin_send(self, j, **kw):
            seen["saved"] = kw
            raise Sent
    monkeypatch.setattr(render, "_uploaded", uploaded)
    job = {"id": "j", "shot_id": SHOTS[0], "plan": "directed", "kind": "image", "provider": "kie", "model": "google/nano-banana-edit", "attempts": 0, "state": "queued"}
    with pytest.raises(Sent):
        render._submit(d, Store(), json.load(open(os.path.join(d, "project.json"), encoding="utf-8")), type("P", (), {"name": "kie"})(), job)
    assert [f["label"] for f in seen["files"]] == [setview.LABEL]
    assert seen["saved"]["set_ref"]["camera"] == cam(s, "From the left") and "a rough layout only" in json.dumps(seen["saved"]["payload"])


def test_the_commands_refuse_what_is_not_a_project_and_wait_for_others(d, tmp_path_factory, capsys):
    assert app_worldlock.main(["box_room", d, "--data", json.dumps(ROOM)]) == 0
    sid = json.loads(capsys.readouterr().out.splitlines()[-1])["data"]["id"]
    assert app_setview.main(["status", d, "--data", json.dumps({"shot": SHOTS[0]})]) == 0
    assert json.loads(capsys.readouterr().out.splitlines()[-1])["data"]["sets"][0]["id"] == sid
    elsewhere = str(tmp_path_factory.mktemp("no"))
    assert app_worldlock.main(["list", elsewhere]) == 1 and "not a project" in capsys.readouterr().out
    assert app_worldlock.main(["get", d, "--data", json.dumps({"set": "../../x"})]) == 1


def test_a_damaged_set_is_never_written_over(d):
    s = boxroom.build(d, ROOM)
    p = os.path.join(d, "worldlock", s["id"], "set.json")
    with open(p, "w", encoding="utf-8") as f:
        f.write('{"schema": 1, "ass')
    with pytest.raises(SystemExit, match="could not be read"):
        worldlock.model_set(d, s["id"], {"id": "x", "x": 1})
    assert open(p, encoding="utf-8").read() == '{"schema": 1, "ass'
    assert library.load(d)


def test_a_wall_is_drawn_in_the_colour_that_was_chosen(d):
    s = boxroom.build(d, {"width": 6, "depth": 5, "wall_colour": "#a98a68"})
    v = worldlock.render(d, s["id"], {"camera": s["cameras"][0]["id"]})
    got = Image.open(os.path.join(d, v["file"])).convert("RGB").getpixel((480, 200))
    assert all(abs(g - w) <= 25 for g, w in zip(got, (0xa9, 0x8a, 0x68))), got


def test_two_renderers_fetching_the_same_picture_do_not_collide(tmp_path, monkeypatch):
    out, a, b = (str(tmp_path / n) for n in ("x.png", "x.png.1.part", "x.png.2.part"))
    for f in (a, b):
        open(f, "wb").write(b"picture")
    render._land(a, out)
    monkeypatch.setattr(render.os, "replace", lambda *x: (_ for _ in ()).throw(PermissionError("open elsewhere")))
    render._land(b, out)
    assert sorted(os.listdir(tmp_path)) == ["x.png"]
    with pytest.raises(OSError):
        render._land(a, str(tmp_path / "missing.png"))


def test_a_film_that_copies_its_look_sends_close_ups_for_another_angle(d):
    """Paid tests, 2027-01-01: with the whole place picture along, the model gave that picture back; with close-ups of it the camera went where the set put it."""
    p = os.path.join(d, "project.json")
    data = json.load(open(p, encoding="utf-8"))
    del data["look"]
    json.dump(data, open(p, "w", encoding="utf-8"))
    rng = np.random.default_rng(1)
    Image.fromarray(rng.integers(0, 255, (360, 640, 3), dtype=np.uint8)).save(os.path.join(d, "assets/refs/room.png"))
    s = boxroom.build(d, ROOM)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "From the left"))
    turned = sent(d)
    assert labels(turned) == [setview.LABEL, setview.CLOSEUP_LABEL]
    assert os.path.getsize(os.path.join(d, turned["references"][1]["path"])) > 1000
    said = json.dumps(turned["payload"])
    assert "Match the visual style of the reference images" not in said and "light of the close-ups" in said
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    assert any("the place itself" in x for x in labels(sent(d)))      # from the same side the place picture is still sent whole


def test_with_people_the_look_is_taken_from_them_and_not_from_the_set_views_blocks():
    """Paid test, 2027-01-01: told to match every picture it was sent, the model painted the furniture as the set view's plain blocks."""
    auto = {"id": "auto", "prompt": "Match the references", "avoid": "another style"}
    said = setview.look_words(auto, [setview.LABEL, "Ada"])
    assert "never the set view" in said["prompt"] and "another style" in said["avoid"] and "blocky" in said["avoid"]
    assert setview.look_words(auto, ["Ada"]) == auto                                              # no set view: as before
    assert setview.look_words({**auto, "id": "anime"}, [setview.LABEL, "Ada"])["prompt"] == auto["prompt"]
    assert setview.look_words(auto, [setview.LABEL])["prompt"].startswith("A finished film picture")


def cast_in(d, shot, *names):
    p = os.path.join(d, "directed.json")
    plan = json.load(open(p, encoding="utf-8"))
    next(s for s in plan["scenes"][0]["shots"] if s["id"] == shot)["performers"] = list(names)
    json.dump(plan, open(p, "w", encoding="utf-8"))


def view_of(d, shot):
    v = setview.look_up(d, shot)
    return v, np.asarray(Image.open(os.path.join(d, v["file"])).convert("RGB")).astype(int)


def orange(a):
    return (a[..., 0] > 150) & (a[..., 1] > 70) & (a[..., 1] < 180) & (a[..., 2] < 80) & (a[..., 0] - a[..., 1] > 50)


def test_a_person_is_drawn_only_in_the_shots_they_are_in_and_the_words_say_who_they_are(d):
    s = boxroom.build(d, ROOM)
    for shot in SHOTS[:2]:
        setview.camera(d, shot, s["id"], cam(s, "Front"))
    before = setview.look_up(d, SHOTS[1])["fingerprint"]
    cast_in(d, SHOTS[0], "Ada")
    made = worldlock.character_set(d, s["id"], {"name": "ada ", "x": -1.8, "z": 4})
    assert made["characters"][0]["height"] == 1.75 and made["cast"] == ["Ada"]
    (v, a), (w, b) = view_of(d, SHOTS[0]), view_of(d, SHOTS[1])
    assert orange(a).sum() > 2000 > 50 > orange(b).sum()
    assert v["people"] == ["ada"] and "ada stands exactly where the plain orange figure is" in v["told"] and "facing the camera" in v["told"]
    assert w["people"] == [] and "figure" not in w["told"] and "figure" not in v["words"]
    assert before != setview.look_up(d, SHOTS[0])["fingerprint"]


def test_a_figure_is_as_tall_as_the_person(d):
    s = boxroom.build(d, {"width": 7, "depth": 6})
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    cast_in(d, SHOTS[0], "Ada")
    tall = []
    for h in (1.0, 2.0):
        p = worldlock.get(d, s["id"])["characters"]
        worldlock.character_set(d, s["id"], {**({"id": p[0]["id"]} if p else {"name": "Ada", "x": 0, "z": 5.8}), "height": h})
        rows = np.nonzero(orange(view_of(d, SHOTS[0])[1]).any(axis=1))[0]
        tall.append(rows.max() - rows.min())
    assert 1.9 < tall[1] / tall[0] < 2.1


def test_a_person_moves_and_turns_in_the_story(d):
    s = boxroom.build(d, ROOM)
    for shot in SHOTS[:2]:
        setview.camera(d, shot, s["id"], cam(s, "Front"))
        cast_in(d, shot, "Ada")
    who = worldlock.character_set(d, s["id"], {"name": "Ada", "x": -2, "z": 4.5})["characters"][0]["id"]
    worldlock.event_set(d, s["id"], {"shot": SHOTS[0], "character": who, "kind": "move", "to": {"x": 2, "z": 4.5, "facing": 90}})
    (v, a), (w, b) = view_of(d, SHOTS[0]), view_of(d, SHOTS[1])
    assert np.nonzero(orange(b))[1].mean() > np.nonzero(orange(a))[1].mean() + 200
    assert "facing the camera" in v["told"] and "in profile, facing the left of the picture" in w["told"]


@pytest.mark.parametrize("facing,yaw,said", [(0, 0, "facing the camera"), (180, 0, "facing away"), (90, 0, "facing the left"), (-90, 0, "facing the right"), (0, 180, "facing away"), (0, 90, "facing the right"), (-90, 90, "facing away"), (45, 0, "partly toward the camera, toward the left")])
def test_which_way_someone_faces_is_said_as_the_camera_sees_it(facing, yaw, said):
    assert said in people.faces(facing, {"yaw": yaw})


def test_nobody_is_drawn_into_a_view_that_did_not_ask_for_people(d):
    """Backgrounds and plates are made from these views."""
    s = boxroom.build(d, ROOM)
    worldlock.character_set(d, s["id"], {"name": "Ada", "x": -1.8, "z": 4})
    count = lambda **k: orange(np.asarray(Image.open(os.path.join(d, worldlock.render(d, s["id"], {"camera": cam(s, "Front"), **k})["file"])).convert("RGB")).astype(int)).sum()
    assert count() < 50 < 500 < count(people=True)


def test_the_words_name_what_the_camera_sees_and_not_what_is_hidden(d):
    room = {"width": 7, "depth": 6, "pieces": [{"kind": "item", "name": "Ball", "across": 0, "depth": 5, "lift": 1}, {"kind": "item", "name": "Lamp", "across": 2, "depth": 4, "lift": 1},
                                               {"kind": "item", "name": "Big crate", "across": 0, "depth": 3, "width": 2, "height": 2, "depth_size": 1}]}
    s = boxroom.build(d, room)
    setview.camera(d, SHOTS[0], s["id"], cam(s, "Front"))
    told = setview.look_up(d, SHOTS[0])["told"].split("no more than that: ")[1].split(";")[0]
    assert "Lamp" in told and "Big crate" in told and "Ball" not in told and "wall" not in told
