"""The style score: which keyframes drift from the film's look, anchors, and the remake. A fake vision client; no network, no cost."""
import json
import os

import pytest
from PIL import Image

from pulseframe_analysis import stylescore as SS

pytestmark = [pytest.mark.unit, pytest.mark.regression]


def _png(d, rel):
    full = os.path.join(d, rel)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    Image.new("RGB", (64, 36), "grey").save(full)
    return rel


class _Resp:
    def __init__(self, text):
        self.output_text = text


class _Client:
    """Scores by file: the frame to judge is the last image; `by` maps a substring of the call order to a score."""
    def __init__(self, scores):
        self.scores, self.calls = list(scores), []

        class R:
            def create(_, **kw):
                self.calls.append(kw)
                s = self.scores.pop(0)
                return _Resp(json.dumps({"score": s, "drift": "" if s >= 8 else "looks photographic", "fix": "" if s >= 8 else "paint it"}))
        self.responses = R()


@pytest.fixture
def proj(tmp_path, monkeypatch):
    d = str(tmp_path)
    plan = {"scenes": [{"number": 1, "shots": [{"id": "S01-01"}, {"id": "S01-02"}, {"id": "S01-03"}]}]}
    json.dump(plan, open(os.path.join(d, "production.json"), "w"))
    json.dump({"look": {"style": "cinematic-storybook-25d"}}, open(os.path.join(d, "project.json"), "w"))
    kf = {"production": {sid: "project:" + _png(d, f"keyframes/{sid}.png") for sid in ("S01-01", "S01-02", "S01-03")}}
    json.dump(kf, open(os.path.join(d, "keyframes.json"), "w"))
    from pulseframe_analysis import library
    monkeypatch.setattr(library, "_plan", lambda dd: ("production", plan))
    return d


def test_pure_helpers_rank_and_threshold():
    sc = {"a": {"score": 9, "image": "a.png"}, "b": {"score": 4, "image": "b.png"}, "c": {"score": 8, "image": "c.png"}, "d": {"score": None, "image": "d.png"}}
    assert SS.pick_anchors(sc, 2) == ["a.png", "c.png"]
    assert SS.drifting(sc) == ["b"]
    assert SS._num("nan") is None and SS._num(99) == 10.0 and SS._num(-3) == 0.0 and SS._num(None) is None


def test_safe_rel_refuses_paths_outside_the_project(tmp_path):
    d = str(tmp_path / "p")
    os.makedirs(d)
    _png(d, "a.png")
    assert SS._safe_rel(d, "a.png") == "a.png"
    for bad in ("../x.png", "/etc/passwd", "C:/Windows/x.png", "missing.png", "", None, 5):
        assert SS._safe_rel(d, bad) is None


def test_run_scores_every_keyframe_picks_anchors_and_lists_drifters(proj, monkeypatch):
    from pulseframe_analysis import director, llm
    c = _Client([9, 4, 8])
    monkeypatch.setattr(llm, "client", lambda: c)
    monkeypatch.setattr(director, "resolve_model", lambda *a, **k: "m")
    out = SS.run(proj)
    assert out["checked"] == 3 and out["drifting"] == ["S01-02"]
    assert out["anchors"][0].endswith("S01-01.png") and len(out["anchors"]) == 3
    assert SS.status(proj)["scored"] == 3 and SS.fix_notes_for(proj, "S01-02")[-1] == "paint it"


def test_a_rescore_shows_the_anchors_but_not_the_frame_to_itself(proj, monkeypatch):
    from pulseframe_analysis import director, llm
    monkeypatch.setattr(director, "resolve_model", lambda *a, **k: "m")
    monkeypatch.setattr(llm, "client", lambda: _Client([9, 4, 8]))
    SS.run(proj)
    c = _Client([9])
    monkeypatch.setattr(llm, "client", lambda: c)
    SS.run(proj, ["S01-01"])
    imgs = [p for p in c.calls[0]["input"][1]["content"] if p["type"] == "input_image"]
    assert len(imgs) == 3            # two anchors (never the frame itself) plus the frame to judge


def test_a_failing_vision_call_is_reported_not_fatal(proj, monkeypatch):
    from pulseframe_analysis import director, llm
    monkeypatch.setattr(director, "resolve_model", lambda *a, **k: "m")

    class Boom:
        class responses:
            @staticmethod
            def create(**k):
                raise RuntimeError("down")
    monkeypatch.setattr(llm, "client", lambda: Boom)
    out = SS.run(proj)
    assert out["checked"] == 0 and out["errors"]


def test_set_anchors_by_hand_and_auto(proj):
    out = SS.set_anchors(proj, {"anchors": ["keyframes/S01-03.png", "../nope.png"]})
    assert out["anchors"] == ["keyframes/S01-03.png"]
    with pytest.raises(SystemExit):
        SS.set_anchors(proj, {"anchors": ["../nope.png"]})
    refs = SS.anchor_refs(proj)
    assert len(refs) == 1 and refs[0]["style_anchor"] and os.path.isfile(refs[0]["path"])


def test_a_damaged_score_file_reads_as_empty(proj):
    open(os.path.join(proj, "stylescore.json"), "w").write("{nope")
    assert SS.status(proj)["scored"] == 0 and SS.anchor_refs(proj) == []


def _current(monkeypatch, rows):
    from pulseframe_analysis import keyframeset
    monkeypatch.setattr(keyframeset, "current", lambda d: rows)


def test_remake_items_lists_only_drifting_unlocked_made_shots_with_the_style_note(proj, monkeypatch):
    SS._write(SS._path(proj), {"scores": {"S01-01": {"score": 9, "image": "x"}, "S01-02": {"score": 3, "image": "y", "fix": "paint it"}, "S01-03": {"score": 2, "image": "z"}}, "anchors": []})
    _current(monkeypatch, [{"shot": "S01-01", "job": "a", "provider": "kie", "model": "m"}, {"shot": "S01-02", "job": "b", "provider": "kie", "model": "m", "locked": False},
                           {"shot": "S01-03", "job": "c", "provider": "kie", "model": "m", "locked": True}])
    items = SS.remake_items(proj)
    assert [i["shot"] for i in items] == ["S01-02"] and items[0]["provider"] == "kie"
    assert any("art style" in n for n in items[0]["notes"]) and "paint it" in items[0]["notes"]
    assert [i["shot"] for i in SS.remake_items(proj, ["S01-01"])] == ["S01-01"]


def test_a_shot_that_is_the_persons_own_picture_is_never_remade(proj, monkeypatch):
    SS._write(SS._path(proj), {"scores": {"S01-02": {"score": 3, "image": "y"}}, "anchors": []})
    _current(monkeypatch, [{"shot": "S01-02", "job": None, "provider": "", "model": ""}])
    assert SS.remake_items(proj) == []


def test_the_style_remake_is_queued_through_the_keyframe_path_and_tagged(proj, monkeypatch):
    from pulseframe_analysis import keyframeset as KS
    SS._write(SS._path(proj), {"scores": {"S01-02": {"score": 3, "image": "y"}}, "anchors": []})
    _current(monkeypatch, [{"shot": "S01-02", "job": "b", "provider": "kie", "model": "m"}])
    got = {}
    monkeypatch.setattr(KS, "queue_swaps", lambda d, items, reason: got.update(items=items, reason=reason) or {"queued": 1})
    assert KS.style_remake_run(proj)["queued"] == 1 and got["reason"] == "style" and got["items"][0]["shot"] == "S01-02"
    SS._write(SS._path(proj), {"scores": {"S01-02": {"score": 9, "image": "y"}}, "anchors": []})
    with pytest.raises(SystemExit):
        KS.style_remake_run(proj)


def test_the_spend_plan_prices_exactly_the_shots_the_remake_would_queue(proj, monkeypatch):
    from pulseframe_analysis import spendplan
    SS._write(SS._path(proj), {"scores": {"S01-02": {"score": 3, "image": "y"}}, "anchors": []})
    _current(monkeypatch, [{"shot": "S01-02", "job": "b", "provider": "kie", "model": "m"}])
    p = spendplan.plan(proj, "keyframe_set", "style_remake_run", {})
    assert p["shots"] == ["S01-02"] and p["kind"] == "image" and p["provider"] == "kie" and not p["free"]


def test_the_vision_models_words_are_kept_plain(proj):
    class Resp:
        output_text = json.dumps({"score": 4, "drift": "see https://x.test <img src=x>", "fix": "paint `it` www.evil.test"})

    class C:
        class responses:
            @staticmethod
            def create(**k):
                return Resp
    out = SS.score_one(proj, "keyframes/S01-01.png", [], "words", C, "m")
    assert "http" not in out["drift"] and "<" not in out["drift"] and "`" not in out["fix"] and "www" not in out["fix"] and out["score"] == 4

