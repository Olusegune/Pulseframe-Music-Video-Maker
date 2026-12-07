"""What a render is sent of a shot's rough animation: nothing unless chosen, and never something weaker than what was chosen. Nothing here calls a provider."""
import json

import pytest

from pulseframe_analysis import previs as PV, render as R
from tests.test_previs import package, project, snapshot  # noqa: F401  (fixtures)


def man(*names, model="m/video", **extra):
    fields = [{"name": n, "type": "array" if n.endswith("urls") else "string", "max_items": 3 if n.endswith("urls") else None, "description": extra.get(n, "")} for n in ("prompt", *names)]
    fields += [{"name": "duration", "type": "integer", "minimum": 2, "maximum": 15}]
    roles = {role: next(n for n in R.ROLE_NAMES[role] if n in names) for role in R.ROLE_NAMES if any(n in names for n in R.ROLE_NAMES[role])}
    roles.update(prompt="prompt", duration="duration")
    return {"provider": "kie", "model": model, "title": "Model M", "inputs": fields, "roles": roles, "ref_syntax": None, "caps": R.capabilities(fields, roles)}


BOTH = man("first_frame_url", "reference_image_urls", "reference_video_urls")
NEITHER = man("first_frame_url")


REAL = R.enqueue, R.estimate


@pytest.fixture
def shot(project, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setattr(R, "enqueue", REAL[0])          # the borrowed project forbids queueing; here that is what is tested (nothing is sent)
    path = json.loads(open(project + "/production.json", encoding="utf-8").read())
    path["scenes"][0]["shots"][0]["visual_prompt"] = "A door opens."
    open(project + "/production.json", "w", encoding="utf-8").write(json.dumps(path))
    open(project + "/jobs.json", "w", encoding="utf-8").write('{"jobs": []}')
    PV.attach(project, "S01-01", package(tmp_path))
    return project


def test_nothing_is_sent_until_chosen(shot):
    assert PV.status(shot, "S01-01")["route"] == "planning" and PV.chosen_route(shot, "S01-01") is None
    assert PV.add_to(shot, "S01-01", None, BOTH, []) == []
    with pytest.raises(SystemExit, match="Choose planning"):
        PV.set_route(shot, "S01-01", "everything")


def test_each_route_adds_its_own_files_and_a_model_that_cannot_take_them_is_refused(shot):
    PV.set_route(shot, "S01-01", "video")
    use = PV.chosen_route(shot, "S01-01")
    assert [r["media"] for r in PV.route_refs(shot, "S01-01", use, BOTH)] == ["video"]
    with pytest.raises(SystemExit, match="takes no reference video"):
        PV.route_refs(shot, "S01-01", use, NEITHER)
    PV.set_route(shot, "S01-01", "frames")
    use = PV.chosen_route(shot, "S01-01")
    assert [r["media"] for r in PV.route_refs(shot, "S01-01", use, BOTH)] == ["image"]
    with pytest.raises(SystemExit, match="takes no reference pictures"):
        PV.route_refs(shot, "S01-01", use, NEITHER)


def test_the_preview_shows_what_goes_and_a_refusal_before_anything_is_queued(shot, monkeypatch):
    PV.set_route(shot, "S01-01", "video")
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: BOTH)
    seen = R.preview(shot, "S01-01", "kie", "m/video", {})
    assert seen["rough"]["route"] == "video" and seen["payload"]["reference_video_urls"] == ["(upload) video.mp4"] and seen["problems"] == []
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: NEITHER)
    refused = R.preview(shot, "S01-01", "kie", "m/video", {})
    assert refused["rough"] is None and any("takes no reference video" in p and ":" not in p for p in refused["problems"])
    with pytest.raises(SystemExit, match="takes no reference video"):
        R.enqueue(shot, ["S01-01"], "kie", "m/video", {})
    assert not any(j["state"] == "queued" for j in R.Store(shot).jobs)


def test_a_queued_job_remembers_the_route_it_was_priced_with(shot, monkeypatch):
    PV.set_route(shot, "S01-01", "video")
    monkeypatch.setattr(R, "manifest", lambda provider, model, refresh=False: BOTH)
    job = R.enqueue(shot, ["S01-01"], "kie", "m/video", {})[0]
    assert job["previs"] == {"route": "video", "version": 1}


def test_comparing_says_no_check_was_run_and_changes_nothing(shot):
    before = snapshot(shot)
    out = PV.compare(shot, "S01-01")
    assert out["review"] == "not run" and out["takes"] == [] and snapshot(shot) == before
