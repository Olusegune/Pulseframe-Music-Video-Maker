"""Google pictures have a listed price and count toward what the project has spent."""
import json

import pytest

from pulseframe_analysis import budget, render


@pytest.mark.parametrize("model,size,usd", [("gemini-3-pro-image", "2K", 0.134), ("gemini-3.1-flash-image", None, 0.067), ("gemini-3.1-flash-lite-image", "1K", 0.0336)])
def test_a_google_picture_is_priced(model, size, usd):
    assert render._estimate_payload("google", model, render.google_manifest(model), {"image_size": size})["usd"] == usd


def test_an_unlisted_size_stays_unknown():
    assert render._estimate_payload("google", "gemini-3.1-flash-lite-image", {}, {"image_size": "4K"})["usd"] is None


def test_google_pictures_are_counted_as_spent(tmp_path):
    jobs = [{"state": "ready", "provider": "google", "estimate_usd": 0.134}, {"state": "ready", "provider": "google", "estimate_usd": 0.067},
            {"state": "failed", "provider": "google", "estimate_usd": 0.134}]
    (tmp_path / "jobs.json").write_text(json.dumps({"jobs": jobs}), encoding="utf-8")
    s = budget.spent(str(tmp_path))
    assert s["google_usd"] == 0.2 and s["total_usd"] == 0.2 and s["google_jobs"] == 2
