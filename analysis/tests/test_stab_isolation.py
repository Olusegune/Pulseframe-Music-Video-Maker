"""STAB-12: a saved key in the shell must never reach a test."""
from tests.conftest import strip_keys


def test_every_provider_key_is_taken_out():
    env = {n: "secret" for n in ("FAL_KEY", "KIE_KEY", "KIE_API_KEY", "ELEVENLABS_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "PULSEFRAME_OPENROUTER_KEY")}
    env["PATH"] = "kept"
    strip_keys(env)
    assert env == {"PATH": "kept"}
