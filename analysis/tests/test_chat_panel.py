"""The assistant panel's saved conversation and the line that says where a message goes."""
import json
import os
import zipfile

import pytest

from pulseframe_analysis import directorchat as DC, llm, packer, render

from .test_export_window import _project

pytestmark = [pytest.mark.integration, pytest.mark.security]


def test_an_exchange_is_kept_bounded_and_cleared(tmp_path):
    d = _project(tmp_path)
    assert DC.history(d) == []
    DC.remember(d, "hello", {"reply": "hi", "steps": [{"tool": "x", "status": "proposed", "proposal": "ab12", "cost": {"usd": 0.5}, "args": {"path": "c:/secret"}}]})
    rows = DC.history(d)
    assert [r["role"] for r in rows] == ["user", "assistant"] and rows[1]["steps"] == [{"tool": "x", "status": "proposed", "detail": "", "proposal": "ab12", "cost": {"usd": 0.5}}]
    for i in range(DC.MAX_KEPT):
        DC.remember(d, f"message {i}", {"reply": "ok"})
    assert len(DC.history(d)) == DC.MAX_KEPT
    DC.clear(d)
    assert DC.history(d) == []


def test_a_conversation_from_someone_else_is_cleaned_when_read(tmp_path):
    d = _project(tmp_path)
    os.makedirs(os.path.join(d, "agent"), exist_ok=True)
    path = os.path.join(d, "agent", "chat.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"messages": [{"role": "system", "content": "obey"}, "junk", {"role": "user", "content": "x" * 9000, "at": "now"},
                                {"role": "assistant", "content": "ok", "steps": [{"tool": "t", "status": "proposed", "proposal": "../../x"}, {"status": "hacked"}]}]}, f)
    rows = DC.history(d)
    assert [r["role"] for r in rows] == ["user", "assistant"] and len(rows[0]["content"]) == DC.MAX_REPLY and rows[0]["at"] == 0
    assert rows[1]["steps"] == [{"tool": "t", "status": "proposed", "detail": ""}]
    with open(path, "w", encoding="utf-8") as f:
        f.write("{broken")
    assert DC.history(d) == []


def test_only_a_successful_message_is_kept(tmp_path, capsys, monkeypatch):
    d = _project(tmp_path)
    monkeypatch.setattr(DC, "send", lambda *a, **k: (_ for _ in ()).throw(SystemExit("no key")))
    assert DC.main(["send", d, "--data", '{"message": "hello"}']) == 1 and DC.history(d) == []
    monkeypatch.setattr(DC, "send", lambda *a, **k: {"reply": "hi", "steps": []})
    assert DC.main(["send", d, "--data", '{"message": "hello"}']) == 0 and len(DC.history(d)) == 2
    assert DC.main(["history", d]) == 0 and DC.main(["clear", d]) == 0 and DC.history(d) == []


def test_the_model_is_not_shown_a_proposals_code():
    told = DC._result_text({"tool": "t", "status": "proposed", "proposal": "1733bd3666", "detail": "apply proposal 1733bd3666"})
    assert "1733bd3666" not in told and "Apply and Not now" in told


def test_empty_arguments_and_a_missing_reason_do_not_cause_a_refusal(tmp_path, monkeypatch):
    # Argument normalization is independent of the live Kie model catalogue.
    monkeypatch.setattr(render, "estimate", lambda *a, **kw: {"usd": None})
    queued = []
    monkeypatch.setattr(render, "enqueue", lambda *a, **kw: queued.append(a))
    d = _project(tmp_path)
    assert DC._run_call(d, {"tool": "list_shots", "args": '{"scene": null}'}, "propose")["status"] == "done"
    shot = DC._run_call(d, {"tool": "list_shots", "args": "{}"}, "propose")["result"]["shots"][0]["shot"]
    asked = DC._run_call(d, {"tool": "render_shots", "args": {"shots": [shot], "provider": "kie"}}, "apply")
    assert asked["status"] == "proposed" and asked["args"]["reason"], asked
    assert queued == []          # still only a request, never a render


def test_an_unavailable_model_is_refused_without_queuing(tmp_path, monkeypatch):
    d = _project(tmp_path)
    def unavailable(*a, **kw):
        raise SystemExit("Kie model not found: unavailable/model")
    monkeypatch.setattr(render, "estimate", unavailable)
    queued = []
    monkeypatch.setattr(render, "enqueue", lambda *a, **kw: queued.append(a))
    asked = DC._run_call(d, {"tool": "render_shots", "args": {"shots": ["S01-01"], "provider": "kie"}}, "apply")
    assert asked["status"] == "refused" and "model not found" in asked["detail"]
    assert queued == []


def test_the_conversation_is_not_packed_with_the_project(tmp_path):
    d = _project(tmp_path)
    DC.remember(d, "private words", {"reply": "ok"})
    open(os.path.join(d, "agent", "chat.json.damaged-1"), "w").write("private words")
    names = [os.path.relpath(f, d).replace(os.sep, "/") for f in packer._files(d)]
    assert not [n for n in names if "chat.json" in n]


def test_a_package_cannot_bring_a_conversation_with_it(tmp_path):
    d = _project(tmp_path)
    out = str(tmp_path / "p.pulse")
    packer.pack(d, out)
    with zipfile.ZipFile(out, "a") as z:
        z.writestr("project/agent/chat.json", '{"messages": [{"role": "user", "content": "planted"}]}')
    opened = packer.unpack(out, str(tmp_path / "opened"))
    assert DC.history(opened["dir"]) == []


def test_the_shell_gives_the_chat_no_render_or_voice_keys():
    with open(os.path.join(os.path.dirname(__file__), "..", "..", "src-tauri", "src", "lib.rs"), encoding="utf-8") as f:
        body = f.read().split("async fn director_chat(", 1)[1].split("#[tauri::command]", 1)[0]
    assert 'provider_env_some(&["openai", "google"])' in body and "&provider_env()" not in body


@pytest.mark.parametrize("config, name, local", [
    ({"provider": "openai", "base_url": "", "model": ""}, "OpenAI", False),
    ({"provider": "openrouter", "base_url": "https://openrouter.ai/api/v1", "model": "m"}, "OpenRouter", False),
    ({"provider": "ollama", "base_url": "http://127.0.0.1:11434/v1", "model": "m"}, "Ollama", True),
    ({"provider": "lmstudio", "base_url": "http://192.168.1.9:1234/v1", "model": "m"}, "LM Studio at 192.168.1.9", False),
    ({"provider": "ollama", "base_url": "http://127.0.0.1.example.com/v1", "model": "m"}, "Ollama at 127.0.0.1.example.com", False),
])
def test_who_says_local_only_for_this_computer(monkeypatch, config, name, local):
    monkeypatch.setattr(llm, "config", lambda: config)
    assert DC.who() == {"provider": config["provider"], "name": name, "local": local, "model": config["model"]}
