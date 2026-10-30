"""The Seedream smoke test script: dry by default, capped, stops a provider at its first failure, never prints keys. Providers are stand-ins; nothing is sent."""
import json
import os

import pytest

from pulseframe_analysis import seedream_smoke as SM

pytestmark = pytest.mark.unit


class FakeAdapter:
    def __init__(self, fail_at=None, cost=None):
        self.calls, self.fail_at, self.cost = [], fail_at, cost

    def submit(self, model, payload):
        self.calls.append((model, payload))
        return {"id": f"t{len(self.calls)}", "status_url": "s", "response_url": "r"}

    def poll(self, model, rid, meta=None):
        if self.fail_at == len(self.calls):
            return {"state": "failed", "error": "blocked"}
        return {"state": "done", "url": f"https://x/{rid}.png", "cost": self.cost, "cost_unit": "credits" if self.cost else None}


@pytest.fixture
def downloads(monkeypatch):
    monkeypatch.setattr(SM, "_download", lambda url, path: (open(path, "wb").write(b"img"), 3)[1])


def test_a_dry_run_sends_nothing_and_needs_no_key(tmp_path, monkeypatch):
    monkeypatch.delenv("KIE_KEY", raising=False)
    monkeypatch.delenv("FAL_KEY", raising=False)
    made = []
    rows = SM.run(["kie", "fal"], False, 0.5, str(tmp_path), make_adapter=lambda p: made.append(p))
    assert made == [] and all(r["ok"] and r["dry_run"] for r in rows) and len(rows) == 4
    assert [r["step"] for r in rows] == ["text", "edit", "text", "edit"]
    assert rows[0]["model"] == "seedream/5-pro-text-to-image" and rows[1]["model"] == "seedream/5-pro-image-to-image"
    assert rows[2]["model"] == "bytedance/seedream/v5/pro/text-to-image" and rows[3]["model"] == "bytedance/seedream/v5/pro/edit"


def test_a_real_run_makes_a_picture_then_edits_that_picture(tmp_path, monkeypatch, downloads):
    monkeypatch.setenv("KIE_KEY", "k")
    fake = FakeAdapter(cost=7)
    rows = SM.run(["kie"], True, 0.5, str(tmp_path), make_adapter=lambda p: fake, sleep=lambda s: None)
    assert [r["step"] for r in rows] == ["text", "edit"] and all(r["ok"] for r in rows)
    assert fake.calls[1][1]["image_urls"] == ["https://x/t1.png"]                  # the edit starts from the first result
    assert rows[0]["charged"] == 7 and rows[0]["charged_usd"] == pytest.approx(0.035) and os.path.exists(os.path.join(tmp_path, rows[0]["file"]))


def test_a_provider_stops_at_its_first_failure_and_the_other_continues(tmp_path, monkeypatch, downloads):
    monkeypatch.setenv("KIE_KEY", "k")
    monkeypatch.setenv("FAL_KEY", "f")
    fakes = {"kie": FakeAdapter(fail_at=1), "fal": FakeAdapter()}
    rows = SM.run(["kie", "fal"], True, 0.5, str(tmp_path), make_adapter=lambda p: fakes[p], sleep=lambda s: None)
    kie = [r for r in rows if r["provider"] == "kie"]
    assert len(kie) == 1 and not kie[0]["ok"] and "blocked" in kie[0]["error"] and len(fakes["kie"].calls) == 1
    assert [r["ok"] for r in rows if r["provider"] == "fal"] == [True, True]


def test_a_request_above_the_cap_is_refused_before_it_is_sent(tmp_path, monkeypatch):
    monkeypatch.setenv("KIE_KEY", "k")
    fake = FakeAdapter()
    rows = SM.run(["kie"], True, 0.01, str(tmp_path), make_adapter=lambda p: fake)
    assert not rows[0]["ok"] and "above the cap" in rows[0]["error"] and fake.calls == []


def test_a_missing_key_skips_the_provider_in_plain_words(tmp_path, monkeypatch):
    monkeypatch.delenv("FAL_KEY", raising=False)
    rows = SM.run(["fal"], True, 0.5, str(tmp_path), make_adapter=lambda p: FakeAdapter())
    assert not rows[0]["ok"] and "no FAL_KEY" in rows[0]["error"]


def test_a_timeout_says_it_may_still_be_charged(tmp_path, monkeypatch):
    monkeypatch.setenv("KIE_KEY", "k")
    monkeypatch.setattr(SM, "TIMEOUT", 0.0)

    class Slow(FakeAdapter):
        def poll(self, model, rid, meta=None):
            return {"state": "running"}
    rows = SM.run(["kie"], True, 0.5, str(tmp_path), make_adapter=lambda p: Slow(), sleep=lambda s: None)
    assert not rows[0]["ok"] and "may still be charged" in rows[0]["error"]


def test_the_cap_has_a_ceiling_and_the_command_line_is_dry_by_default(tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("KIE_KEY", raising=False)
    assert SM.main(["--cap", "999"]) == 0
    out = capsys.readouterr().out
    assert "DRY RUN: nothing was sent" in out and json.loads(out.splitlines()[0])["dry_run"] is True


def test_keys_are_never_printed(tmp_path, monkeypatch, capsys, downloads):
    monkeypatch.setenv("KIE_KEY", "SECRET-KEY-VALUE")
    SM.run(["kie"], True, 0.5, str(tmp_path), make_adapter=lambda p: FakeAdapter(), sleep=lambda s: None)
    assert "SECRET-KEY-VALUE" not in capsys.readouterr().out
