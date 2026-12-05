"""AI steps take a while. What you change while one is running must not be written over when it finishes: each re-reads the file, under the lock, before saving."""
import pytest

from pulseframe_analysis import command as CM, performance_director as pd, producer_plan as P
from tests.test_command import Fake, proj as command_proj, shots_of  # noqa: F401
from tests.test_producer_import import _project
from tests.test_producer_plan import ASSETS, fake, proj, shots_for  # noqa: F401


def test_a_beat_you_add_while_beats_are_written_is_kept(tmp_path, monkeypatch):
    d = _project(tmp_path)
    pd.emotion_set(d, [{"start": 0, "end": 10, "felt": "fear"}])

    def slow(*a, **k):
        pd.beats_add(d, {"id": "mine", "t": 8, "action": "looks away"})
        return {"beats": [{"t": 1, "action": "turns"}]}, "fake"
    monkeypatch.setattr(pd, "_ask", slow)
    pd.beats_write(d)
    assert {b["action"] for b in pd.load(d)["beats"]} == {"looks away", "turns"}


def test_a_plan_edit_made_during_a_revision_is_not_overwritten(proj, fake, monkeypatch):
    first = P.plan_assets(proj)["assets"]

    def slow(*a, **k):
        P.edit_asset(proj, "world", "", {"world": "A beach at dusk."})
        return {**ASSETS, "world": "From the AI."}
    monkeypatch.setattr(P, "_ask", slow)
    with pytest.raises(SystemExit, match="your changes are kept"):
        P.revise_assets(proj, "more colour")
    assert P.load(proj)["assets"]["world"] == "A beach at dusk." != first["world"]


def test_shots_planned_while_the_design_changed_are_marked_out_of_date(proj, fake, monkeypatch):
    P.plan_assets(proj)

    def slow(name, schema, system, user):
        P.edit_asset(proj, "world", "", {"world": "A beach at dusk."})
        return shots_for(user)
    monkeypatch.setattr(P, "_ask", slow)
    v = P.plan_shots(proj)
    assert v["shots"] and v["shots_stale"] is True and v["assets"]["world"] == "A beach at dusk."


def test_a_shot_edit_made_while_a_note_is_applied_is_kept(command_proj, monkeypatch):
    d = command_proj
    f = Fake(["S01-01"], {"summary": "s", "not_done": "", "changes": [{"shot_id": "S01-01", "edits": [{"field": "emotion", "value": "joy"}]}]})

    def client():
        return f
    real = f.queue.pop

    class Slow(list):
        def pop(self, i):
            if len(self) == 1:                           # the second, long call: you edit another shot meanwhile
                path = CM._plan_path(d)
                plan = CM._read(path)
                plan["scenes"][0]["shots"][3]["framing"] = "Mine"
                CM._write(path, plan)
            return super().pop(i)
    f.queue = Slow(f.queue)
    monkeypatch.setattr(CM, "_client", client)
    monkeypatch.setattr(CM, "resolve_model", lambda c, m, **k: "fake")
    CM.run(d, "happier", None, None)
    s = shots_of(d)
    assert s["S01-01"]["emotion"] == "joy" and s["S01-03"]["framing"] == "Mine" and real
