"""The agent layer over HTTP (for web clients such as ChatGPT, through a tunnel the filmmaker opens) and the one tool that can spend money.

Threats walked (rafter-secure-design): a web page calling it (Origin, Host rebinding), a guessed token (constant-time compare, lock-out), a client making it spend (render is always a request the filmmaker
answers, over every transport), a client making it change the project at once (HTTP is propose-only), a long or odd request (size, type, batch), and what an error tells (kind only)."""
import http.client
import json
import os
import sys
import threading

import pytest

from pulseframe_analysis import agentapi, render
from tests.test_agentapi import _project

pytestmark = [pytest.mark.security, pytest.mark.integration]


@pytest.fixture
def server(tmp_path):
    d = _project(tmp_path)
    srv, token = agentapi.make_http_server(d, "agent:web", 0, None, ("tunnel.example",))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield d, srv.server_address, token
    srv.shutdown()
    srv.server_close()


def post(addr, body, token=None, headers=None, path="/mcp", method="POST", raw=None):
    c = http.client.HTTPConnection(addr[0], addr[1], timeout=20)
    h = {"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {}), **(headers or {})}
    data = raw if raw is not None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    c.request(method, path, body=data if method == "POST" else None, headers=h)
    r = c.getresponse()
    out = r.read()
    c.close()
    return r.status, (json.loads(out) if out else None)


def rpc(addr, token, method, params=None, i=1, **kw):
    return post(addr, {"jsonrpc": "2.0", "id": i, "method": method, **({"params": params} if params is not None else {})}, token, **kw)


def test_it_listens_on_this_computer_only(server):
    _, addr, _ = server
    assert addr[0] == "127.0.0.1"


def test_no_token_or_a_wrong_token_is_refused_the_same_way(server):
    _, addr, token = server
    assert rpc(addr, None, "ping")[0] == 401 and rpc(addr, "wrong", "ping")[0] == 401 and rpc(addr, token + "x", "ping")[0] == 401
    assert rpc(addr, token, "ping") == (200, {"jsonrpc": "2.0", "id": 1, "result": {}})


def test_repeated_wrong_tokens_lock_it_for_a_while_even_for_the_right_one(server):
    _, addr, token = server
    codes = [rpc(addr, "guess%d" % i, "ping")[0] for i in range(agentapi.FAIL_LIMIT)]
    assert codes[-1] == 401 and set(codes) == {401}
    assert rpc(addr, token, "ping")[0] == 429


def test_a_web_page_cannot_call_it(server):
    _, addr, token = server
    assert rpc(addr, token, "ping", headers={"Origin": "https://evil.example"})[0] == 403             # browsers always send an Origin
    assert rpc(addr, token, "ping", headers={"Host": "evil.example"})[0] == 403                       # a name rebound to 127.0.0.1
    assert rpc(addr, token, "ping", headers={"Host": "tunnel.example"})[0] == 200                     # the host the filmmaker named for a tunnel


def test_only_post_to_mcp_with_json_of_a_sane_size(server):
    _, addr, token = server
    assert post(addr, None, token, method="GET")[0] == 405 and post(addr, None, token, path="/other", method="GET")[0] == 404
    assert post(addr, {"jsonrpc": "2.0", "id": 1, "method": "ping"}, token, headers={"Content-Type": "text/plain"})[0] == 415
    assert post(addr, None, token, raw=b"{not json")[0] == 400
    assert post(addr, [{"jsonrpc": "2.0", "id": 1, "method": "ping"}], token)[0] == 400                # one request at a time
    try:
        assert post(addr, None, token, raw=b" " * (agentapi.MAX_LINE + 10))[0] == 413
    except (ConnectionError, OSError):                  # the server answers too large and closes without reading a megabyte; on a busy Windows machine the client can be reset before it reads the answer: also a refusal
        pass
    assert post(addr, None, token, raw=b"[" * 200000 + b"]" * 200000)[0] == 400                        # nested far too deep: refused, and the server is still there
    assert rpc(addr, token, "ping")[0] == 200


def test_a_notification_is_accepted_without_an_answer(server):
    _, addr, token = server
    assert post(addr, {"jsonrpc": "2.0", "method": "notifications/initialized"}, token) == (202, None)


def test_the_tools_carry_hints_and_exporting_a_film_is_not_offered_over_http(server):
    _, addr, token = server
    names = {t["name"]: t for t in rpc(addr, token, "tools/list")[1]["result"]["tools"]}
    assert "export_film" not in names and "render_shots" in names
    assert names["list_shots"]["annotations"]["readOnlyHint"] is True and names["set_take_window"]["annotations"]["readOnlyHint"] is False
    assert all(t["annotations"]["destructiveHint"] is False for t in names.values())
    r = rpc(addr, token, "tools/call", {"name": "export_film", "arguments": {"format": "youtube"}})[1]["result"]
    assert r["isError"] and "not offered" in r["content"][0]["text"]


def test_a_change_over_http_is_only_a_proposal(server):
    d, addr, token = server
    r = rpc(addr, token, "tools/call", {"name": "set_take_window", "arguments": {"shots": ["S01-01"], "fit": {"mode": "tail"}, "reason": "payoff"}})[1]["result"]
    out = json.loads(r["content"][0]["text"])
    assert not r["isError"] and out["status"] == "pending"
    shots = json.load(open(os.path.join(d, "shots.json"))) if os.path.exists(os.path.join(d, "shots.json")) else {}
    assert "fit" not in shots.get("S01-01", {})


def test_an_error_over_http_says_what_kind_not_where(server, monkeypatch):
    d, addr, token = server
    monkeypatch.setitem(agentapi.TOOLS["project_summary"], "fn", lambda d_, a: (_ for _ in ()).throw(OSError("C:\\secret\\path\\x.json")))
    text = rpc(addr, token, "tools/call", {"name": "project_summary", "arguments": {}})[1]["result"]["content"][0]["text"]
    assert text == "The tool failed: OSError" and "secret" not in text


def test_the_token_is_never_written_down_and_a_refusal_is(server):
    d, addr, token = server
    rpc(addr, "nope", "ping")
    rpc(addr, token, "ping")
    log = open(os.path.join(d, "agent", "log.jsonl"), encoding="utf-8").read()
    assert token not in log and "nope" not in log and "wrong or missing token" in log


def test_text_outside_ascii_survives_the_trip(server):
    d, addr, token = server
    r = rpc(addr, token, "tools/call", {"name": "set_take_window", "arguments": {"shots": ["S01-01"], "fit": {"mode": "tail"}, "reason": "L'enfant se dissout → lumière ✨"}})[1]["result"]
    p = [x for x in agentapi.call(d, "list_proposals", {})["proposals"]][0]
    assert not r["isError"] and p["reason"] == "L'enfant se dissout → lumière ✨"


def test_http_refuses_to_start_in_apply_mode(tmp_path):
    d = _project(tmp_path)
    assert agentapi.main(["serve-http", d, "--mode", "apply"]) == 1


# ---------------------------------------------------------------- the one tool that can spend

@pytest.fixture
def priced(monkeypatch):
    queued = []
    monkeypatch.setattr(render, "estimate", lambda d, shots, provider, model=None, kind="video": {"usd": 0.4 * len(shots), "model": model or "m/default"})
    monkeypatch.setattr(render, "enqueue", lambda d, shots, provider, model, ov, notes=None, kind="video": (queued.append((list(shots), provider, model, kind)) or [{"id": s} for s in shots]))
    return queued


def test_a_render_is_always_a_request_with_a_price_in_any_mode(tmp_path, priced):
    d = _project(tmp_path)
    for mode in ("propose", "apply"):
        r = agentapi.call(d, "render_shots", {"shots": ["S01-01"], "provider": "fal", "reason": "the take is bad"}, mode=mode, who="agent:test")
        assert r["status"] == "pending" and r["cost"]["usd"] == 0.4 and "nothing was spent" in r["message"].lower()
        agentapi.reject_proposal(d, r["proposal"])
    assert priced == []


def test_only_the_filmmakers_apply_queues_it(tmp_path, priced):
    d = _project(tmp_path)
    r = agentapi.call(d, "render_shots", {"shots": ["S01-01"], "provider": "kie", "model": "x/y", "reason": "r"}, mode="apply", who="agent:test")
    out = agentapi.apply_proposal(d, r["proposal"])
    assert out["result"] == {"queued": 1, "shots": ["S01-01"], "provider": "kie"} and priced == [(["S01-01"], "kie", "x/y", "video")]


def test_a_dear_or_unpriced_render_is_not_even_proposed(tmp_path, priced, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr(render, "estimate", lambda *a, **k: {"usd": 99.0})
    with pytest.raises(agentapi.ToolError, match="over the"):
        agentapi.call(d, "render_shots", {"shots": ["S01-01"], "provider": "fal", "reason": "r"})
    assert agentapi.call(d, "list_proposals", {})["proposals"] == []


def test_a_price_that_needs_a_key_is_worked_out_in_the_app_not_guessed(tmp_path, priced, monkeypatch):
    d = _project(tmp_path)
    for est in (lambda *a, **k: {"usd": None}, lambda *a, **k: (_ for _ in ()).throw(RuntimeError("no key"))):
        monkeypatch.setattr(render, "estimate", est)
        r = agentapi.call(d, "render_shots", {"shots": ["S01-01"], "provider": "fal", "reason": "r"})
        assert r["status"] == "pending" and r["cost"]["usd"] is None and "price is worked out" in r["message"] and priced == []
        agentapi.reject_proposal(d, r["proposal"])


def test_a_few_renders_may_wait_at_once_and_a_batch_is_capped(tmp_path, priced):
    d = _project(tmp_path)
    for _ in range(agentapi.MAX_PENDING_SPEND):
        agentapi.call(d, "render_shots", {"shots": ["S01-01"], "provider": "fal", "reason": "r"})
    with pytest.raises(agentapi.ToolError, match="already waiting"):
        agentapi.call(d, "render_shots", {"shots": ["S01-01"], "provider": "fal", "reason": "r"})
    with pytest.raises(agentapi.ToolError, match="at most"):
        agentapi.call(d, "estimate_render", {"shots": ["S01-01"] * (agentapi.MAX_RENDER_SHOTS + 1), "provider": "fal"})
    with pytest.raises(agentapi.ToolError, match="one of"):
        agentapi.call(d, "estimate_render", {"shots": ["S01-01"], "provider": "evil"})


def test_estimating_costs_nothing_and_changes_nothing(tmp_path, priced):
    d = _project(tmp_path)
    r = agentapi.call(d, "estimate_render", {"shots": ["S01-01"], "provider": "fal"})
    assert r["usd"] == 0.4 and priced == [] and agentapi.call(d, "list_proposals", {})["proposals"] == []


def test_a_render_over_http_is_a_request_too(server, priced):
    d, addr, token = server
    r = rpc(addr, token, "tools/call", {"name": "render_shots", "arguments": {"shots": ["S01-01"], "provider": "fal", "reason": "r"}})[1]["result"]
    assert not r["isError"] and json.loads(r["content"][0]["text"])["status"] == "pending" and priced == []
