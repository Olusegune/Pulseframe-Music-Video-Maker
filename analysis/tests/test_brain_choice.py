"""Local AI first: a model server already running here is the free default, Gemini is a paid choice, and nothing the person chose is ever overridden."""
import json
import types

import pytest

from pulseframe_analysis import llm as L

pytestmark = pytest.mark.unit


@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setattr(L, "CONFIG", str(tmp_path / "llm.json"))
    monkeypatch.delenv("PULSEFRAME_NO_AUTODETECT", raising=False)
    return tmp_path


def servers(monkeypatch, ollama=None, lmstudio=None):
    def get(url, timeout=0):
        data = ollama if ":11434" in url else lmstudio if ":1234" in url else None
        if data is None:
            raise OSError("refused")
        return types.SimpleNamespace(json=lambda: {"data": [{"id": m} for m in data]})
    import requests
    monkeypatch.setattr(requests, "get", get)


def test_nothing_chosen_and_nothing_running_is_openai_as_before(home, monkeypatch):
    servers(monkeypatch)
    c = L.config()
    assert c["provider"] == "openai" and c["auto"] is False and not L.is_local()


def test_ollama_running_with_a_model_becomes_the_free_default(home, monkeypatch):
    servers(monkeypatch, ollama=["nomic-embed-text", "llama3.1:8b", "qwen3:8b", "gemma3:12b"])
    c = L.config()
    assert c["provider"] == "ollama" and c["auto"] is True and c["model"] == "qwen3:8b" and c["vision_model"] == "gemma3:12b" and L.is_local() and not L.uses_openai()


def test_lm_studio_is_found_when_ollama_is_not_running(home, monkeypatch):
    servers(monkeypatch, lmstudio=["some-model"])
    assert L.config()["provider"] == "lmstudio" and L.config()["model"] == "some-model"


def test_a_server_with_no_models_is_not_a_default(home, monkeypatch):
    servers(monkeypatch, ollama=["nomic-embed-text"])
    assert L.config()["provider"] == "openai"


def test_what_the_person_chose_is_never_overridden(home, monkeypatch):
    servers(monkeypatch, ollama=["qwen3:8b"])
    json.dump({"provider": "openai"}, open(L.CONFIG, "w"))
    c = L.config()
    assert c["provider"] == "openai" and c["auto"] is False


def test_the_test_suite_never_sees_a_real_server(tmp_path, monkeypatch):
    monkeypatch.setattr(L, "CONFIG", str(tmp_path / "none.json"))
    monkeypatch.setenv("PULSEFRAME_NO_AUTODETECT", "1")
    assert L.detect_local() is None


def test_gemini_is_a_paid_choice_with_googles_own_address(home):
    c = L.save({"provider": "gemini", "model": "gemini-2.5-flash", "base_url": "https://evil.example/v1"})
    assert c["provider"] == "gemini" and c["base_url"] == L.DEFAULT_URLS["gemini"] and L.COST["gemini"] == "paid" and L.COST["openai"] == "paid"
    assert not L.is_local() and L.COST["ollama"] == "free" == L.COST["lmstudio"]
    with pytest.raises(SystemExit, match="Gemini model"):
        L.save({"provider": "gemini", "model": ""})


def test_gemini_needs_its_key(home, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr("keyring.get_password", lambda *a: None)
    L.save({"provider": "gemini", "model": "gemini-2.5-flash"})
    with pytest.raises(SystemExit, match="Gemini key"):
        L.client()
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    assert L.client().cfg["provider"] == "gemini"
