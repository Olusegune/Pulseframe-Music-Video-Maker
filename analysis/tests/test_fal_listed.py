"""fal's price lookup answers $0.025 a second for Happy Wan, which its page lists at $0.20, and nothing for sync-lipsync v3: the listed prices are used."""
import pytest

from pulseframe_analysis import render as R

HAPPY = ["alibaba/happy-wan/reference-to-video", "alibaba/happy-wan/image-to-video"]


@pytest.mark.parametrize("model", HAPPY)
@pytest.mark.parametrize("resolution,usd", [("1080p", 1.6), ("720p", 0.8), ("480p", 0.4), (None, 1.6)])
def test_happy_wan_is_priced_at_the_listed_rate(model, resolution, usd):
    payload = {"duration": 8, **({"resolution": resolution} if resolution else {})}
    assert R.estimate_payload("fal", model, {"roles": {}}, payload)["usd"] == usd


def test_a_reference_video_is_billed_too_so_no_total_is_claimed():
    assert R.estimate_payload("fal", HAPPY[0], {"roles": {}}, {"duration": 8, "reference_video_urls": ["x"]})["usd"] is None


def test_the_listed_rate_wins_over_the_lookup(monkeypatch):
    monkeypatch.setenv("FAL_KEY", "fake")
    monkeypatch.setattr(R.requests, "get", lambda *a, **k: pytest.fail("no lookup needed"))
    assert R._fal_price(HAPPY[0]) == {"unit": "second", "unit_price": 0.2}
    assert R._fal_price("fal-ai/sync-lipsync/v3")["unit_price"] * 60 == pytest.approx(8)
