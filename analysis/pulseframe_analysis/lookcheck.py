"""Do the reference pictures agree with the chosen look?

A look is words; the reference pictures are pixels, and an image model that is shown a picture (an "edit" model starts from it) follows the picture before the words. A project
set to Claymation whose character sheet is a painted portrait will keep getting painted portraits. This reads what the project knows, with no model call and no cost:

  status   the look and how firmly it is held; for every reference picture where it came from (made here in which look, or yours); how many takes the director's review
           flagged for the look; and which pictures to redraw (`redraw`), with the plain words to say it
  strength set how firmly the look is held: subtle, standard or strict

Redrawing is done by refgen (`restyle`), which prices it and asks first like any picture; nothing here spends money or changes a picture.

  python -m pulseframe_analysis.lookcheck <status|strength> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from . import styleguard as SG
from .projectlock import writes
from .projectlock import replace_keeping_damaged


def _read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(d: str, project: dict) -> None:
    p = os.path.join(d, "project.json")
    tmp = p + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(project, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(tmp, p)


def _made_in(jobs: list[dict], rel: str) -> str | None:
    """The look a picture was made in, when it was made here and the look was recorded."""
    for j in jobs:
        if j.get("kind") == "asset" and j.get("state") == "ready" and j.get("used") and j.get("output") == rel:
            return j.get("look") or None
    return None


def classify(look_id: str, made_in: str | None, yours: bool) -> str:
    """'match' | 'other' | 'unrecorded' | 'yours' | 'free' (a look that asks for realism, or for the references, has no clash to find). Pure."""
    if SG.family(look_id) != "stylised":
        return "free"
    if yours:
        return "yours"
    if made_in is None:
        return "unrecorded"
    return "match" if made_in == look_id else "other"


def prefer_matching(d: str, project: dict, ref_files: list[dict], fix_notes) -> list[dict]:
    """A retry the review flagged for the look: reference pictures made in this look go first (models weigh the first picture most) and the rest keep their order.
    Nothing is dropped, so every person is still shown. Anything else (no look flag, a look that asks for realism, `subtle`) is returned unchanged."""
    look_id = (project.get("look") or {}).get("style") if isinstance(project.get("look"), dict) else None
    if not SG.flagged_for_look(fix_notes) or not SG.on(project, look_id):
        return ref_files
    try:
        s = status(d)
    except Exception:                                      # noqa: BLE001  (a project the check cannot read keeps the order it had)
        return ref_files
    good = {os.path.normcase(os.path.normpath(os.path.join(d, i["picture"]))) for i in s["items"] if i["state"] == "match"}
    key = lambda r: 0 if os.path.normcase(os.path.normpath(str(r.get("path", "")))) in good else 1       # noqa: E731
    return sorted(ref_files, key=key)


def status(d: str) -> dict:
    from . import library, render
    project, lib = library.load(d)
    look = render.resolve_look(project)
    lid = look["id"]
    name = render.styles().get(lid, {}).get("name", lid)
    jobs = (_read(os.path.join(d, "jobs.json"), {}) or {}).get("jobs", [])
    items = []
    for it in lib.get("items") or []:
        if it.get("kind") not in ("character", "wardrobe", "prop", "set") or it.get("from_show"):
            continue
        imgs = [f for f in it.get("files") or [] if library.media_kind(f) == "image"]
        if not imgs:
            continue
        yours = not it.get("generated_from_spec")
        st = classify(lid, _made_in(jobs, imgs[0]), yours)
        items.append({"id": it["id"], "name": it["name"], "kind": it["kind"], "picture": imgs[0], "state": st})
    flagged = sorted({j.get("shot_id") for j in jobs if j.get("kind") in ("video", "image") and j.get("state") == "ready"
                      and any(isinstance(i, dict) and i.get("kind") == "look" for i in (j.get("review") or {}).get("issues") or [])} - {None})
    redraw = [i["id"] for i in items if i["state"] in ("other", "unrecorded", "yours")]
    lead = next((i for i in items if i["kind"] == "character"), None)
    out = {"look": {"id": lid, "name": name, "family": SG.family(lid)}, "strength": SG.strength(project), "items": items,
           "counts": {k: sum(1 for i in items if i["state"] == k) for k in ("match", "other", "unrecorded", "yours")},
           "flagged_shots": flagged, "redraw": redraw, "lead": lead["id"] if lead else None}
    out["advice"] = advice(out)
    return out


def advice(s: dict) -> str:
    """One plain sentence: what to do about the pictures, or '' when there is nothing to say. Pure."""
    if s["look"]["family"] != "stylised":
        return ""
    c, n, name = s["counts"], len(s["flagged_shots"]), s["look"]["name"]
    off = c["other"] + c["unrecorded"] + c["yours"]
    if not s["items"] or off == 0:
        return f"Every reference picture was made in the {name} look." if s["items"] else ""
    why = f" The director's review flagged the look in {n} {'take' if n == 1 else 'takes'}." if n else ""
    if c["other"]:
        return f"{c['other']} of your reference pictures were made in another look. A picture is followed before the words, so shots keep coming out like them: redraw them in {name}.{why}"
    return (f"{off} of your reference pictures were not made in the {name} look (they are yours, or were made before looks were recorded). If they look unlike {name}, "
            f"redraw them: a picture is followed before the words.{why}")


@writes
def set_strength(d: str, value: str) -> dict:
    if value not in SG.STRENGTHS:
        raise SystemExit("Choose subtle, standard or strict.")
    project = _read(os.path.join(d, "project.json"), {})
    look = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    if value == "standard":
        look.pop("strength", None)
    else:
        look["strength"] = value
    project["look"] = look
    _write(d, project)
    return status(d)


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-lookcheck")
    ap.add_argument("action", choices=["status", "strength"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        res = status(a.project) if a.action == "status" else set_strength(a.project, str(x.get("strength", "")))
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
