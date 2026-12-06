"""Pictures given to the assistant: checked by content, saved clean, named to the model by number only, and only ever used through a suggestion."""
import io
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import agentapi, agentpictures as AP, directorchat as DC, library

from .test_directorchat import Scripted
from .test_export_window import _project

pytestmark = [pytest.mark.integration, pytest.mark.security]


def _picture(tmp_path, name="face.jpg", size=(300, 200), fmt="JPEG", **save):
    p = tmp_path / name
    Image.new("RGB", size, (200, 30, 30)).save(p, fmt, **save)
    return str(p)


def _waiting_files(d):
    folder = os.path.join(d, "agent", "pictures")
    return os.listdir(folder) if os.path.isdir(folder) else []


def _send(d, calls, files, **kw):
    m = Scripted([{"reply": "ok", "calls": calls}, {"reply": "done", "calls": []}])
    return DC.send(d, "use this picture", client=m, model="m", files=files, **kw), m


def _project_with_ada(tmp_path):
    d = _project(tmp_path)
    library.upsert(d, {"id": "ada", "kind": "character", "name": "Ada"})
    return d


@pytest.mark.parametrize("name, content", [("a.png", b"not a picture"), ("b.jpg", b"<svg onload=x>"), ("c.webp", b""), ("d.png", b"GIF89a" + b"0" * 40)],
                         ids=["text", "svg", "empty", "gif"])
def test_the_content_decides_not_the_name(tmp_path, name, content):
    p = tmp_path / name
    p.write_bytes(content)
    with pytest.raises(SystemExit, match="does not open"):
        AP.read_picture(str(p))


def test_too_large_and_too_many_pixels_are_refused(tmp_path, monkeypatch):
    p = _picture(tmp_path)
    monkeypatch.setattr(AP, "MAX_BYTES", 10)
    with pytest.raises(SystemExit, match="too large"):
        AP.read_picture(p)
    monkeypatch.undo()
    monkeypatch.setattr(AP, "MAX_PIXELS", 1000)
    with pytest.raises(SystemExit, match="too many pixels"):
        AP.read_picture(p)


def test_the_copy_holds_no_camera_or_place_notes_and_is_turned_the_right_way(tmp_path):
    exif = Image.Exif()
    exif[0x0112], exif[0x010F] = 6, "SecretCamera"          # turned a quarter, and the camera's name
    p = _picture(tmp_path, exif=exif.tobytes(), comment=b"home address")
    d = _project(tmp_path)
    rel = AP.stage(d, AP.read_picture(p)["image"])
    raw = open(os.path.join(d, rel), "rb").read()
    assert AP.STAGED.fullmatch(rel) and b"SecretCamera" not in raw and b"home address" not in raw
    with Image.open(io.BytesIO(raw)) as im:
        assert im.size == (200, 300) and not dict(im.getexif())


def test_a_picture_is_only_ever_suggested_even_in_apply_mode_and_no_path_reaches_the_model(tmp_path):
    d = _project_with_ada(tmp_path)
    secret = tmp_path / "private folder"
    secret.mkdir()
    out, m = _send(d, [("picture_for_asset", {"asset": "ada", "picture": 1, "how": "main"}), ("list_proposals", {})], [_picture(secret)], mode="apply")
    assert out["mode"] == "propose" and out["steps"][0]["status"] == "proposed" and "file" not in out["steps"][0]["args"]
    assert not next(i for i in library.load(d)[1]["items"] if i["id"] == "ada")["files"]
    sent = json.dumps([s["input"] for s in m.seen])
    assert "data:image/jpeg;base64," in sent and "private folder" not in sent and "agent/pictures" not in sent
    shown = agentapi.shown_proposals(d)[-1]
    assert shown["says"] == "Use this picture as Ada's picture" and AP.STAGED.fullmatch(shown["args"]["file"]) and len(_waiting_files(d)) == 1


def test_applying_gives_the_asset_its_picture(tmp_path):
    d = _project_with_ada(tmp_path)
    out, _ = _send(d, [("picture_for_asset", {"asset": "ada", "picture": 1, "how": "main"})], [_picture(tmp_path)])
    agentapi.apply_proposal(d, out["proposals"][0])
    files = next(i for i in library.load(d)[1]["items"] if i["id"] == "ada")["files"]
    assert files[0].startswith("assets/refs/chat_") and os.path.isfile(os.path.join(d, files[0]))


def test_a_new_asset_and_a_shot_picture(tmp_path):
    d = _project(tmp_path)
    shot = library._plan_shot_ids(d)[0]
    out, _ = _send(d, [("new_asset_from_picture", {"kind": "prop", "name": "Lamp", "picture": 1}),
                       ("picture_for_shot", {"shot": shot, "picture": "1", "as": "start"})], [_picture(tmp_path)])
    for pid in out["proposals"]:
        agentapi.apply_proposal(d, pid)
    assert any(i["name"] == "Lamp" and i["files"] for i in library.load(d)[1]["items"])
    assert [f for f in os.listdir(os.path.join(d, "media")) if f.startswith(f"{shot}_start_")]


@pytest.mark.parametrize("args", [{"picture": 2}, {"picture": "../../x"}, {"file": "project.json"}, {"file": "agent/pictures/" + "0" * 32 + ".png"}, {}],
                         ids=["wrong-number", "climbing", "file-name", "made-up-file", "none"])
def test_the_model_cannot_name_a_file_of_its_own(tmp_path, args):
    d = _project_with_ada(tmp_path)
    out, _ = _send(d, [("picture_for_asset", {"asset": "ada", "how": "main", **args})], [_picture(tmp_path)])
    assert out["steps"][0]["status"] == "refused" and not out["proposals"] and not _waiting_files(d)          # and an unused picture is not kept


def test_a_suggestion_edited_to_name_another_file_is_not_applied(tmp_path):
    d = _project_with_ada(tmp_path)
    out, _ = _send(d, [("picture_for_asset", {"asset": "ada", "picture": 1, "how": "main"})], [_picture(tmp_path)])
    path = os.path.join(d, "agent", "proposals.json")
    rows = json.load(open(path, encoding="utf-8"))
    rows[-1]["args"]["file"] = "../../outside.png"
    json.dump(rows, open(path, "w", encoding="utf-8"))
    with pytest.raises(agentapi.ToolError, match="no longer here"):
        agentapi.apply_proposal(d, out["proposals"][0])


def test_outside_programs_are_not_given_the_picture_tools(tmp_path):
    assert not {t["name"] for t in agentapi.tools_list()} & set(agentapi.PICTURE_TOOLS)
    r = agentapi.handle(_project(tmp_path), {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "picture_for_shot", "arguments": {}}}, "apply", "agent")
    assert r["result"]["isError"]
    assert not set(DC.allowed()) & set(agentapi.PICTURE_TOOLS) and set(agentapi.PICTURE_TOOLS) <= set(DC.allowed(pictures=True))


def test_a_brain_that_cannot_see_says_so_before_anything_is_sent(tmp_path, monkeypatch):
    from pulseframe_analysis import llm
    monkeypatch.setattr(llm, "config", lambda: {"provider": "openrouter", "vision_model": ""})
    d = _project(tmp_path)
    with pytest.raises(SystemExit, match="can see pictures"):
        DC.send(d, "look at this", client=Scripted([]), model="m", files=[_picture(tmp_path)])
    assert not _waiting_files(d)


def test_a_failed_answer_keeps_no_picture_and_clearing_removes_old_ones(tmp_path):
    d = _project(tmp_path)

    class Broken:
        class responses:
            @staticmethod
            def create(**_):
                raise RuntimeError("down")

    with pytest.raises(RuntimeError):
        DC.send(d, "look at this", client=Broken(), model="m", files=[_picture(tmp_path)])
    assert not _waiting_files(d)
    rel = AP.stage(d, Image.new("RGB", (10, 10)))
    os.utime(os.path.join(d, rel), (0, 0))
    DC.clear(d)
    AP.sweep(d)
    assert not _waiting_files(d)


@pytest.mark.parametrize("n", ["²", "٣", "1" * 40, True, 1.5, [1], {"a": 1}], ids=["superscript", "arabic-digit", "huge", "bool", "float", "list", "dict"])
def test_an_odd_picture_number_is_refused_not_a_crash(tmp_path, n):
    d = _project_with_ada(tmp_path)
    out, _ = _send(d, [("picture_for_asset", {"asset": "ada", "picture": n, "how": "main"})], [_picture(tmp_path)])
    assert out["steps"][0]["status"] in ("refused", "proposed")          # told no, or taken as picture 1: never a crash


def test_a_damaged_or_edited_suggestion_is_not_applied(tmp_path):
    d = _project_with_ada(tmp_path)
    out, _ = _send(d, [("picture_for_asset", {"asset": "ada", "picture": 1, "how": "main"})], [_picture(tmp_path)])
    path = os.path.join(d, "agent", "proposals.json")
    rows = json.load(open(path, encoding="utf-8"))
    rows[-1]["args"]["how"] = "everything"
    json.dump(rows, open(path, "w", encoding="utf-8"))
    with pytest.raises(agentapi.ToolError):
        agentapi.apply_proposal(d, out["proposals"][0])
    rows[-1]["args"], rows[-1]["tool"] = {}, "no_such_tool"
    json.dump(rows, open(path, "w", encoding="utf-8"))
    with pytest.raises(agentapi.ToolError, match="damaged|no such proposal"):          # a stored suggestion naming a tool that is not there is dropped on reading or refused here
        agentapi.apply_proposal(d, out["proposals"][0])
