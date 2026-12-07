"""Watch my film: the film goes to a third party only on a confirmed press, and what comes back is untrusted words."""
import json
import os

import pytest

from pulseframe_analysis import watchfilm as W

pytestmark = [pytest.mark.unit, pytest.mark.regression]


@pytest.fixture
def d(tmp_path):
    (tmp_path / "songmap.json").write_text(json.dumps({"duration": 100.0}), encoding="utf-8")
    return str(tmp_path)


def test_the_plan_names_the_recipient_the_part_and_a_price_and_changes_nothing(d):
    p = W.plan(d, {"start": 10, "end": 40})
    assert p["recipient"] == "Google Gemini" and p["seconds"] == 30.0 and 0 < p["usd"] < 0.5 and p["code"]
    assert os.listdir(d) == ["songmap.json"]


def test_the_confirm_code_is_for_exactly_this_part_and_is_refused_for_another(d):
    code = W.plan(d, {"start": 0, "end": 30})["code"]
    assert W.plan(d, {"start": 0, "end": 31})["code"] != code
    with pytest.raises(SystemExit, match="not confirmed"):
        W.run(d, {"start": 0, "end": 31, "confirm": code})
    with pytest.raises(SystemExit, match="not confirmed"):
        W.run(d, {"start": 0, "end": 30})


def test_no_key_means_nothing_is_sent(d, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    code = W.plan(d, {"start": 0, "end": 30})["code"]
    with pytest.raises(SystemExit, match="Nothing was sent"):
        W.run(d, {"start": 0, "end": 30, "confirm": code})


def test_the_part_is_clamped_to_the_film_and_to_the_longest_allowed(d):
    p = W.plan(d, {"start": -5, "end": 9999})
    assert p["start"] == 0 and p["seconds"] == 100.0                      # the film is 100 s
    open(os.path.join(d, "songmap.json"), "w").write(json.dumps({"duration": 400.0}))
    assert W.plan(d, {"start": 0, "end": 9999})["seconds"] == W.MAX_SECONDS
    assert W.plan(d, {"start": "x", "end": float("nan")})["seconds"] >= W.MIN_SECONDS
    with pytest.raises(SystemExit):
        W.plan(str(os.path.join(d, "nope")), {})


def test_an_answer_is_checked_cut_cleaned_and_clamped_and_shots_come_from_the_plan_not_the_answer(d, monkeypatch):
    monkeypatch.setattr(W, "_shots_at", lambda dd, a, b: ["S01-01"])
    raw = {"summary": "ok <b>x</b>" + "y" * 900, "findings": [
        {"start": 2, "end": 99999, "level": "fix", "kind": "picture", "title": "Hand <script>is off", "detail": "d\x00" * 500, "shots": ["S99-99"], "shot": "../../x"},
        {"start": -4, "end": 1, "level": "BOGUS", "kind": "nope", "title": "Fine"},
        {"start": 1, "end": 2, "level": "note", "title": ""},            # no title: dropped
        "not a dict", 7]}
    r = W.check_answer(d, raw, 20.0, 50.0)
    assert len(r["summary"]) <= 500 and "<" not in r["summary"]
    assert [f["level"] for f in r["findings"]] == ["fix", "note"]        # worst first, unknown level becomes note
    a, b = r["findings"]
    assert "<" not in a["title"] and a["title"].startswith("Hand")
    assert a["start"] == 22.0 and a["end"] == 50.0 and len(a["detail"]) <= 400
    assert b["start"] == 20.0 and b["kind"] == "other"
    assert a["shots"] == ["S01-01"] and "S99-99" not in json.dumps(r)


@pytest.mark.parametrize("bad", [None, [], "text", {"findings": "x"}, {"nothing": 1}])
def test_an_answer_of_the_wrong_shape_keeps_nothing(d, bad):
    with pytest.raises(SystemExit, match="expected shape"):
        W.check_answer(d, bad, 0, 10)


def test_there_are_never_more_than_the_limit_of_findings(d, monkeypatch):
    monkeypatch.setattr(W, "_shots_at", lambda dd, a, b: [])
    raw = {"findings": [{"start": i, "end": i, "level": "note", "title": f"t{i}"} for i in range(200)]}
    assert len(W.check_answer(d, raw, 0, 300)["findings"]) == W.MAX_FINDINGS


def _fake_export(tmp, size=10):
    def build(dd, preset, window, size_, force, tag=""):
        p = os.path.join(tmp, "clip.mp4")
        with open(p, "wb") as f:
            f.write(b"0" * size)
        return {"path": p}
    return build


def test_a_confirmed_run_sends_the_clip_with_the_key_in_a_header_saves_notes_and_deletes_the_clip(d, monkeypatch, tmp_path):
    from pulseframe_analysis import export
    monkeypatch.setenv("GEMINI_API_KEY", "SECRET-KEY-123")
    monkeypatch.setattr(export, "build", _fake_export(str(tmp_path)))
    monkeypatch.setattr(W, "_shots_at", lambda dd, a, b: ["S01-01"])
    seen = {}

    class R:
        status_code = 200
        def json(self):
            return {"candidates": [{"content": {"parts": [{"text": json.dumps({"summary": "s", "findings": [{"start": 1, "end": 2, "level": "look", "title": "A thing"}]})}]}}]}

    import requests
    def post(url, headers=None, json=None, timeout=None):
        seen.update(url=url, headers=headers, body=json)
        return R()
    monkeypatch.setattr(requests, "post", post)
    code = W.plan(d, {"start": 0, "end": 30})["code"]
    out = W.run(d, {"start": 0, "end": 30, "confirm": code})
    assert "SECRET-KEY-123" not in seen["url"] and seen["headers"]["x-goog-api-key"] == "SECRET-KEY-123"
    assert out["findings"][0]["title"] == "A thing" and W.last(d)["findings"][0]["title"] == "A thing"
    assert "SECRET-KEY-123" not in open(os.path.join(d, "agent", "watch.json"), encoding="utf-8").read()
    assert not os.path.exists(os.path.join(str(tmp_path), "clip.mp4"))
    assert W.clear(d)["findings"] == []


def test_a_clip_that_is_too_big_is_not_sent_and_is_still_deleted(d, monkeypatch, tmp_path):
    from pulseframe_analysis import export
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setattr(export, "build", _fake_export(str(tmp_path), W.MAX_BYTES + 1))
    monkeypatch.setattr(W, "_ask", lambda *a: pytest.fail("must not send"))
    code = W.plan(d, {"start": 0, "end": 30})["code"]
    with pytest.raises(SystemExit, match="too big"):
        W.run(d, {"start": 0, "end": 30, "confirm": code})
    assert not os.path.exists(os.path.join(str(tmp_path), "clip.mp4"))


@pytest.mark.parametrize("status,words", [(401, "did not accept the key"), (429, "quota"), (500, "error 500")])
def test_errors_from_google_are_plain_and_carry_no_key(status, words, monkeypatch):
    import requests
    class R:
        status_code = status
    monkeypatch.setattr(requests, "post", lambda *a, **k: R())
    with pytest.raises(SystemExit, match=words) as e:
        W._ask("SECRET", b"x")
    assert "SECRET" not in str(e.value)


def test_the_module_reads_no_files_for_the_key_and_prints_none():
    src = open(W.__file__, encoding="utf-8").read()
    assert "keyring" not in src and "print(key" not in src and "?key=" not in src
