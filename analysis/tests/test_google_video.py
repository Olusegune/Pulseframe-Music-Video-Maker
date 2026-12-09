"""Google shut down its Veo models: the app must not offer them, choose them or send to them."""
import pytest

from pulseframe_analysis import render, router, routing

DEAD = ["veo-3.1-generate-preview", "veo-3.1-fast-generate-preview", "veo-3.1-lite-generate-preview"]


def test_shut_down_models_are_not_offered_or_chosen():
    assert not [m for m, k in render.GOOGLE_MODELS if k == "video" and m in DEAD]
    assert "google" not in render.AUTO and "google" not in router.FAMILIES["veo"]
    assert not [1 for (_, kind), prefs in routing.PREFS.items() if kind == "video" for _, ps in prefs if "google" in ps]
    with pytest.raises(SystemExit):
        render.default_model("google", "video")


def test_the_services_own_list_cannot_bring_them_back(monkeypatch):
    class R:
        def json(self):
            return {"models": [{"name": f"models/{m}"} for m in DEAD + ["veo-4.0-generate-preview"]]}

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(render, "http_get", lambda *a, **k: R())
    assert render._direct_ids("google", "video") == ["veo-4.0-generate-preview"]


@pytest.mark.parametrize("model", DEAD)
def test_an_old_choice_is_refused_before_anything_is_sent(model, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(render.requests, "post", lambda *a, **k: pytest.fail("sent to Google"))
    with pytest.raises(SystemExit, match="shut down"):
        render.Google().submit(model, {"prompt": "a gate"})
