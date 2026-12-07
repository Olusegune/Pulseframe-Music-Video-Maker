"""Single views of one item: priced and confirmed like any picture, added only when chosen, and put on a sheet that models are never sent."""
import os
import shutil

import pytest
from PIL import Image

from pulseframe_analysis import library, refgen, render as R

from tests.test_refgen import _fake_manifest, proj  # noqa: F401


def cara(d):
    return next(i for i in library.load(d)[1]["items"] if i["name"] == "Cara")


def ids(d, *angles):
    return [f"view_{a}__{cara(d)['id']}" for a in angles]


def finish(d, view_id, colour):
    """Stand in for the renderer: the job's picture arrives."""
    store = R.Store(d)
    j = next(x for x in store.jobs if x.get("asset_id") == view_id)
    rel = f"generations/{j['id']}.png"
    os.makedirs(os.path.join(d, "generations"), exist_ok=True)
    Image.new("RGB", (40, 60), colour).save(os.path.join(d, rel))
    store.update(j, state="ready", output=rel)
    refgen.use(d, j["id"])
    return rel


def test_a_view_is_shown_the_main_picture_and_asks_for_one_view_only(proj):  # noqa: F811
    got = refgen.view_candidates(proj, ids(proj, "back", "side") + ["view_back__nobody", "view_nonsense__x"])
    assert [c["name"] for c in got] == ["Cara, back", "Cara, side"]
    assert got[0]["refs"][0]["path"] == cara(proj)["files"][0] and "not a sheet" in got[0]["prompt"]


def test_nothing_is_queued_without_the_confirmation(proj):  # noqa: F811
    views = ids(proj, "back")
    with pytest.raises(SystemExit, match="Confirm the price"):
        refgen.queue(proj, views, "kie", "google/nano-banana-edit", views=views)
    assert not [j for j in R.Store(proj).jobs if j.get("kind") == "asset"]


def test_chosen_views_join_the_item_and_make_a_sheet_that_is_never_sent(proj, monkeypatch):  # noqa: F811
    monkeypatch.setattr(R, "manifest", _fake_manifest)                     # the model list and price are stand-ins: nothing is read from the internet
    monkeypatch.setattr(R, "estimate_payload", lambda *a: {"usd": 0.02, "basis": "test"})
    main = cara(proj)["files"][0]
    views = ids(proj, "back", "face")
    assert refgen.queue(proj, views, "kie", "google/nano-banana-edit", confirmed=True, views=views)["queued"] == 2
    with pytest.raises(SystemExit, match="two views"):
        refgen.sheet(proj, cara(proj)["id"])
    back = finish(proj, views[0], "blue")
    face = finish(proj, views[1], "green")
    it = cara(proj)
    assert it["files"][0] == main and set(it["files"]) >= {main, back, face} and it["views"] == {"back": back, "face": face}
    assert it["roles"][face] == "face"
    first = refgen.sheet(proj, it["id"])["sheet"]
    assert first != refgen.sheet(proj, it["id"])["sheet"] and os.path.isfile(os.path.join(proj, first))
    assert not [f for f in cara(proj)["files"] if f.startswith("assets/sheets/")]
