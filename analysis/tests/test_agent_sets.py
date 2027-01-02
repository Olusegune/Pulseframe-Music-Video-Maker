"""Agents and 3D sets: look, suggest a change, and nothing else."""
import base64
import json

import pytest

from pulseframe_analysis import agentapi as AP, sethost
from pulseframe_analysis.setkit import boxroom, worldlock as WL

from .test_real_sets import ROOM, SHOTS, d  # noqa: F401


@pytest.fixture
def s(d, monkeypatch):      # noqa: F811
    monkeypatch.setattr(sethost, "cast", lambda _: ["Ada"])
    return boxroom.build(d, ROOM)


STEPS = [{"do": "add_person", "what": "Ada", "by": "Door", "side": "in_front"}]


def rpc(d, name, args, mode="propose"):      # noqa: F811
    return AP.handle(d, {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}}, mode, "agent:t")["result"]


def test_an_agent_can_look_at_a_set_in_words_and_as_a_picture(d, s):      # noqa: F811
    assert AP.call(d, "list_sets", {})["sets"][0]["id"] == s["id"]
    assert AP.call(d, "get_set", {"set": s["id"]})["not_placed"] == ["Ada"]
    r = rpc(d, "get_set_picture", {"set": s["id"], "camera": "front", "shot": SHOTS[0]})
    assert not r["isError"] and base64.b64decode(r["content"][1]["data"])[:4] == b"\x89PNG"
    assert len(rpc(d, "get_set", {"set": s["id"]})["content"]) == 1
    assert rpc(d, "get_set_picture", {"set": "../.."})["isError"]


def test_a_change_waits_for_the_filmmaker_who_reads_what_it_does(d, s):      # noqa: F811
    p = AP.call(d, "arrange_set", {"set": s["id"], "steps": STEPS, "reason": "He guards it."})
    assert WL.get(d, s["id"])["version"] == s["version"]
    assert AP.shown_proposals(d)[-1]["says"] == "Living room: Ada comes into the room"
    AP.apply_proposal(d, p["proposal"])
    assert [c["name"] for c in WL.get(d, s["id"])["characters"]] == ["Ada"] and AP.shown_proposals(d)[-1]["says"] == "A change to Living room"


def test_a_suggestion_that_cannot_be_done_is_refused_at_once_and_a_stale_one_is_not_applied(d, s):      # noqa: F811
    with pytest.raises(AP.ToolError, match="There is no 'Piano'"):
        AP.call(d, "arrange_set", {"set": s["id"], "steps": [{"do": "remove", "what": "Piano"}]})
    p = AP.call(d, "arrange_set", {"set": s["id"], "steps": STEPS})
    WL.camera_set(d, s["id"], {"name": "New"})
    with pytest.raises(AP.ToolError, match="The set changed"):
        AP.apply_proposal(d, p["proposal"])
    assert WL.get(d, s["id"])["characters"] == []


def test_an_agent_allowed_to_act_makes_one_undoable_change(d, s):      # noqa: F811
    r = AP.call(d, "arrange_set", {"set": s["id"], "steps": STEPS}, mode="apply")
    assert r["done"] == ["Ada comes into the room"] and WL.undo(d, s["id"])["characters"] == []
    with pytest.raises(AP.ToolError, match="unknown field"):
        AP.call(d, "arrange_set", {"set": s["id"], "steps": [{"do": "put", "what": "Table", "file": "C:/x"}]}, mode="apply")
    assert "file" not in json.dumps(AP.TOOLS["arrange_set"]["inputSchema"])
