"""The agent layer: the same engine, offered to an AI agent through typed tools, under rules the filmmaker controls.

A person uses PULSEFRAME through the app. An AI agent (any program that speaks MCP, the Model Context Protocol, or a script) uses the tools below instead. Both change the
same project through the same engine functions, so there is one set of behaviour and one undo history, not two products.

Rules that are built in, not left to the agent's good behaviour:
  * One project. The agent is given one project folder when it starts and cannot name a path, so it cannot reach anything else.
  * Risk tiers. `read`: looks, changes nothing. `local`: free and harmless (making a film file, undoing its own changes). `write`: changes the project's settings. `spend`: would cost
    money (a render): it is ALWAYS only a proposal that shows its price, in every mode and over every transport, and only the filmmaker's Apply in the app can queue it. Nothing that
    deletes work is offered.
  * Proposals. By default (mode "propose") a `write` tool does not change anything: it files a proposal (what, why, and what the settings were when it was thought of) for the
    filmmaker to apply or reject. In mode "apply" it changes the project at once, as one undoable step marked as the agent's.
  * No surprises. A proposal made against settings that have since changed is marked stale and not applied. A person's undo history is never undone along with the agent's:
    "undo my changes" stops at the first change anyone else made.
  * Everything is written down: agent/log.jsonl records each call, and agent/proposals.json each proposal.

  python -m pulseframe_analysis.agentapi serve <project> [--mode propose|apply] [--actor agent:name]    MCP server on stdin/stdout
  python -m pulseframe_analysis.agentapi serve-http <project> [--port N] [--allow-host NAME]            MCP server on this computer only (127.0.0.1), with a bearer token; propose mode only
  python -m pulseframe_analysis.agentapi tools                                                          the tools, as JSON
  python -m pulseframe_analysis.agentapi call <project> <tool> [--data JSON] [--mode ...] [--actor ...] one call
  python -m pulseframe_analysis.agentapi proposals|apply|reject <project> [id]                          the filmmaker's side
"""
from __future__ import annotations

import argparse
import base64
import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sys
import threading
import time
import uuid

from .projectlock import locked
from .projectlock import replace_keeping_damaged

PROTOCOL = "2025-06-18"
PROTOCOLS = ("2025-06-18", "2025-03-26", "2024-11-05")     # the versions this server speaks; a client is answered with its own if it is one of these, else the newest
MAX_ARGS_BYTES = 50_000
MAX_SHOTS = 200
MAX_PENDING = 200
MAX_LINE = 1_000_000                 # the longest message the MCP server will read
EXPORTS_PER_HOUR = 6               # films an agent may ask for in an hour (each takes minutes and a lot of disk)
LOG_MAX = 2_000_000
SHOT_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9 _.\-]{0,31}")
ACTOR = re.compile(r"[A-Za-z0-9_.\-: ]{1,40}")
TIERS = ("read", "local", "write", "spend")
SPEND_CAP_USD = 25.0               # a render proposal dearer than this is refused outright
MAX_RENDER_SHOTS = 12
MAX_PENDING_SPEND = 3
PROVIDERS = ["fal", "kie", "google", "comfyui"]
HTTP_EXCLUDED = ("export_film",)   # over HTTP: a film takes minutes and a lot of disk, and a web client's request would time out

TOOLS: dict[str, dict] = {}
# Tools that use a picture the filmmaker gave the assistant in the app. Only the chat offers them (not an outside program), and they only ever suggest.
PICTURE_TOOLS = ("picture_for_asset", "new_asset_from_picture", "picture_for_shot")
ALWAYS_PROPOSE = PICTURE_TOOLS + ("edit_my_film", "directors_cut", "propose_agreement_terms")          # these never act at once, in any mode: the filmmaker reviews and applies


class ToolError(Exception):
    """A request the tool refuses, in words the agent can act on."""


def tool(name: str, description: str, properties: dict | None = None, required: list[str] | None = None, tier: str = "read"):
    assert tier in TIERS
    def wrap(fn):
        TOOLS[name] = {"name": name, "description": f"[{tier}] {description}", "tier": tier, "fn": fn,
                       "inputSchema": {"type": "object", "properties": properties or {}, "required": required or [], "additionalProperties": False}}
        return fn
    return wrap


# ---------------------------------------------------------------- checking what an agent sends

def _check(value, schema: dict, where: str = "arguments"):
    t = schema.get("type")
    if "enum" in schema and value not in schema["enum"]:
        raise ToolError(f"{where} must be one of {schema['enum']}.")
    if t == "object":
        if not isinstance(value, dict):
            raise ToolError(f"{where} must be an object.")
        props = schema.get("properties", {})
        for k in value:
            if k not in props:
                raise ToolError(f"{where} has an unknown field '{k}'. Known fields: {sorted(props)}.")
        for k in schema.get("required", []):
            if k not in value:
                raise ToolError(f"{where} needs '{k}'.")
        for k, v in value.items():
            _check(v, props[k], f"'{k}'")
    elif t == "array":
        if not isinstance(value, list) or len(value) > schema.get("maxItems", MAX_SHOTS):
            raise ToolError(f"{where} must be a list of at most {schema.get('maxItems', MAX_SHOTS)}.")
        for v in value:
            _check(v, schema.get("items", {}), where)
    elif t == "string":
        if not isinstance(value, str) or len(value) > schema.get("maxLength", 400):
            raise ToolError(f"{where} must be text of at most {schema.get('maxLength', 400)} characters.")
        if schema.get("format") == "shot" and not SHOT_ID.fullmatch(value):
            raise ToolError(f"{where} is not a shot name like S01-02.")
    elif t in ("number", "integer"):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or (t == "integer" and int(value) != value) or value != value:
            raise ToolError(f"{where} must be a {t}.")
        if not (schema.get("minimum", -1e9) <= value <= schema.get("maximum", 1e9)):
            raise ToolError(f"{where} must be between {schema.get('minimum', -1e9)} and {schema.get('maximum', 1e9)}.")
    elif t == "boolean":
        if not isinstance(value, bool):
            raise ToolError(f"{where} must be true or false.")


SHOT = {"type": "string", "format": "shot", "description": "A shot name, like S01-02."}
SHOTS = {"type": "array", "items": SHOT, "maxItems": MAX_SHOTS, "description": "Shot names."}
FIT = {"type": "object", "description": "Which part of a take the shot shows: mode head (from its start), tail (to its end), window (from in_s seconds) or speed (play it all, faster or slower, to fit).",
       "properties": {"mode": {"type": "string", "enum": ["head", "tail", "window", "speed"]}, "in_s": {"type": "number", "minimum": 0, "maximum": 3600},
                      "speed": {"type": "number", "minimum": 0.5, "maximum": 4}}, "required": ["mode"], "additionalProperties": False}


def _known(d: str, ids: list[str]) -> list[str]:
    from .library import _plan_shot_ids
    have = set(_plan_shot_ids(d))
    bad = [s for s in ids if s not in have]
    if bad:
        raise ToolError(f"No such shot: {', '.join(bad[:5])}.")
    return ids


# ---------------------------------------------------------------- the tools

@tool("project_summary", "The project in a few lines: title, song length, shape, shots, how many have takes, how much footage the film would leave out, and what is waiting for your approval.")
def _summary(d: str, a: dict) -> dict:
    from . import fit
    proj = _read(os.path.join(d, "project.json"), {}) or {}
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    s = fit.analyze(d)["summary"]
    return {"title": proj.get("title"), "artist": proj.get("artist"), "aspect_ratio": proj.get("aspect_ratio"), "song_seconds": sm.get("duration"), "bpm": sm.get("bpm"),
            "shots": s["shots"], "with_take": s["with_take"], "without_take": s["no_take"], "footage_left_out_s": s["unused_s"], "shots_with_footage_left_out": s["unused_shots"],
            "pending_proposals": len([p for p in _proposals(d) if p["status"] == "pending"])}


@tool("list_shots", "Every shot with its time on the song, what happens in it, whether it has a take, which take is approved, and how the film uses the take.",
      {"scene": {"type": "integer", "minimum": 0, "maximum": 10000, "description": "Only this scene number."}})
def _list_shots(d: str, a: dict) -> dict:
    from . import fit
    from .library import _plan
    plan = _plan(d)[1]
    def said(sh: dict) -> str:
        b = sh.get("beats") or sh.get("description") or ""
        return (" ".join(str(x) for x in b) if isinstance(b, list) else str(b))[:240]
    beats = {sh["id"]: said(sh) for sc in plan.get("scenes", []) for sh in sc.get("shots", [])}
    scene_of = {sh["id"]: sc.get("number") for sc in plan.get("scenes", []) for sh in sc.get("shots", [])}
    rows = []
    for r in fit.analyze(d)["rows"]:
        if "scene" in a and scene_of.get(r["shot"]) != a["scene"]:
            continue
        rows.append({"shot": r["shot"], "scene": scene_of.get(r["shot"]), "start": round(r["start"], 3), "end": round(r["end"], 3), "seconds": r["slot_s"], "what_happens": beats.get(r["shot"], ""),
                     "has_take": bool(r["take"]), "take_seconds": r["take"]["seconds"] if r["take"] else None, "take_model": (r["take"] or {}).get("model"), "take_provider": (r["take"] or {}).get("provider"), "approved": r["approved"],
                     "locked": r["locked"], "take_window": r["fit"], "footage_left_out_s": r["leftover_s"], "flags": r["flags"]})
    return {"shots": rows}


@tool("get_take_windows", "How the film uses each shot's take, and how much footage each shot leaves out (a take is usually longer than its shot).",
      {"only_flagged": {"type": "boolean", "description": "Only shots that leave footage out or hold a picture."}})
def _windows(d: str, a: dict) -> dict:
    from . import fit
    res = fit.analyze(d)
    rows = [r for r in res["rows"] if not a.get("only_flagged") or {"unused", "frozen"} & set(r["flags"])]
    return {"summary": res["summary"], "shots": rows[:MAX_SHOTS]}


@tool("export_check", "The Export Guardian's report before exporting: errors that would stop the film, and warnings (footage left out, held pictures, takes nobody approved).")
def _check_export(d: str, a: dict) -> dict:
    from . import guardian
    r = guardian.check(d)
    return {"level": r["level"], "summary": r["summary"], "findings": r["findings"][:100], "findings_total": len(r["findings"])}


@tool("suggest_take_windows", "For each shot that leaves footage out: what starting at its start, ending at its end, or fitting by speed would show. Nothing is changed.")
def _suggest(d: str, a: dict) -> dict:
    from . import fit
    return fit.suggest(d)


@tool("pacing_report", "For every shot: the things that happen in it, how many its length can hold, and what to do when it holds too many (keep one beat, give it more time, or split it).")
def _pacing(d: str, a: dict) -> dict:
    from . import pacing
    r = pacing.report(d)
    return {"summary": r["summary"], "shots": [s for s in r["shots"] if s["issues"]][:MAX_SHOTS]}


@tool("checkup", "Every free check in one list, worst first (fix, look, note): the Export check, pacing, the Director's review and the Supervisor's serious findings. Costs nothing and sends nothing.")
def _checkup(d: str, a: dict) -> dict:
    from . import checkup
    return checkup.run(d)


@tool("review_cut", "The Director's Review of the whole cut: cuts that miss the beat, a hard cut where the music changes, a climax that is no faster than the rest, shots that hold too much, footage left out, continuity notes. Findings that have a fix say which tool would do it.")
def _review(d: str, a: dict) -> dict:
    from . import directors_review
    r = directors_review.review(d)
    return {"summary": r["summary"], "findings": r["findings"][:60]}


@tool("scene_direction", "How each scene is played (naturalistic, restrained, expressive, symbolic dance or full choreography), with the feeling it was read from, the reasons, and whether the filmmaker chose it. Nothing is changed.")
def _scene_direction(d: str, a: dict) -> dict:
    from . import direction
    r = direction.read_scenes(d)
    return {"profile": r["project"]["profile"], "scenes": [{k: s[k] for k in ("scene", "heading", "mode", "auto_mode", "overridden", "dominant", "secondary", "tension", "vulnerability", "dance", "why")} for s in r["scenes"]]}


@tool("render_integrity", "For every shot: seconds intended, in the take, used by the film and left out, plus shots that list more actions than their time can show, with the repairs on offer (Start and End frames, or split by actions). Nothing is changed.")
def _render_integrity(d: str, a: dict) -> dict:
    from . import integrity
    t, c = integrity.table(d), integrity.coverage(d)
    return {"shots_with_issues": t["with_issues"], "intended_s": t["intended_s"], "flagged": c["shots"][:MAX_SHOTS], "table": t["shots"][:MAX_SHOTS]}


@tool("model_plans", "Economy, Balanced and Premium plans for the whole film: the model for each kind of shot, totals, per-scene cost, assumed remakes, shots a plan cannot do properly, and where each price comes from. Nothing is rendered or spent.")
def _model_plans(d: str, a: dict) -> dict:
    from . import advisor
    r = advisor.advise(d)
    return {"generated_at": r["generated_at"], "budget_usd": r["budget_usd"], "basis": r["basis"],
            "plans": {k: {x: p[x] for x in ("label", "total_usd", "video_usd", "keyframe_usd", "retries_usd", "per_scene", "image_model", "models_used", "unmet", "over_budget", "notes")} for k, p in r["plans"].items()}}


@tool("keyframe_status", "For every shot: whether its keyframe is approved, ready to choose, rendering, failed or not made yet. Nothing is changed.")
def _keyframe_status(d: str, a: dict) -> dict:
    from . import library
    from .planio import load_plan
    ids = [s["id"] for sc in load_plan(d)[1].get("scenes", []) for s in sc.get("shots", [])][:MAX_SHOTS]
    opts = library.keyframe_options(d, ids)
    def state(o):
        return "rendering" if o["active"] else "approved" if o["chosen"] else "choose" if any(not p["rejected"] for p in o["options"]) else "failed" if o["failed"] else "missing"
    rows = {sid: state(o) for sid, o in opts.items()}
    counts: dict[str, int] = {}
    for v in rows.values():
        counts[v] = counts.get(v, 0) + 1
    return {"counts": counts, "shots": rows}


@tool("instruments_plan", "The instruments the song plays and when, instruments the screenplay or music suggest, and the shots where one plays but the shot does not show it, with the line that would be added. Nothing is changed.")
def _instruments_plan(d: str, a: dict) -> dict:
    from . import instruments
    return instruments.suggest(d)


@tool("art_style", "The project's look, its Style Bible rules, scenes played in their own look, the order of precedence, and how many keyframes and takes were made in another look. Nothing is changed.")
def _art_style(d: str, a: dict) -> dict:
    from . import stylebible
    r = stylebible.read(d)
    return {k: r[k] for k in ("style", "bible", "scenes", "precedence", "impact")}


@tool("shot_prompt", "The exact prompt the model would be given for a shot's keyframe image or its video, the part PULSEFRAME wrote, the filmmaker's own rewrite if there is one, and the negative prompt. Nothing is sent.",
      {"shot": SHOT, "kind": {"type": "string", "enum": ["image", "video"]}, "provider": {"type": "string", "enum": PROVIDERS}, "model": {"type": "string", "maxLength": 120}}, ["shot", "kind", "provider", "model"])
def _shot_prompt(d: str, a: dict) -> dict:
    from . import compose
    if not _known(d, [a["shot"]]):
        raise ToolError(f"There is no shot {a['shot']}.")
    return compose.final_get(d, a["shot"], a["kind"], a["provider"], a["model"])


@tool("list_proposals", "The changes proposed so far and what became of them.")
def _list_proposals(d: str, a: dict) -> dict:
    return {"proposals": [{**{k: p[k] for k in ("id", "tool", "reason", "status", "actor", "created")},
                           "args": {k: v for k, v in p["args"].items() if k != "file"}} for p in _proposals(d)[-50:]]}          # no file names


@tool("list_assets", "The characters, sets, props and wardrobe of this film: id, kind, name, and whether it has a picture.")
def _list_assets(d: str, a: dict) -> dict:
    return {"assets": [{"id": i["id"], "kind": i["kind"], "name": i.get("name"), "has_picture": bool(i.get("files"))} for i in _assets(d)][:MAX_SHOTS]}


def _assets(d: str) -> list[dict]:
    from . import library
    from .refgen import VISUAL
    return [i for i in library.load(d)[1].get("items") or [] if i.get("kind") in VISUAL]


def _asset(d: str, item_id: str) -> dict:
    it = next((i for i in _assets(d) if i["id"] == item_id), None)
    if not it:
        raise ToolError("There is no such character, set, prop or wardrobe. Use list_assets for the ids.")
    return it


def _own_copy(d: str, rel: str) -> str:
    """A waiting picture copied to where the project keeps its reference pictures."""
    from . import agentpictures
    full = agentpictures.staged(d, rel)
    out = f"assets/refs/chat_{uuid.uuid4().hex[:12]}{os.path.splitext(full)[1]}"
    os.makedirs(os.path.join(d, "assets", "refs"), exist_ok=True)
    shutil.copy2(full, os.path.join(d, out))
    return out


_FILE = {"type": "string", "maxLength": 80, "description": "The attached picture."}


@tool("picture_for_asset", "Use an attached picture for a character, set, prop or wardrobe that already exists (list_assets gives ids). how: main replaces its picture, add keeps the others too. Give a reason.",
      {"asset": {"type": "string", "maxLength": 64}, "file": _FILE, "how": {"type": "string", "enum": ["main", "add"]}, "reason": {"type": "string", "maxLength": 400}},
      ["asset", "file", "how", "reason"], tier="write")
def _picture_for_asset(d: str, a: dict) -> dict:
    from . import library, refgen
    _asset(d, a["asset"])
    rel = _own_copy(d, a["file"])
    if a["how"] == "main":
        refgen.own(d, a["asset"], rel)
    else:
        library.replace(d, a["asset"], rel, None)
    return {"asset": a["asset"], "how": a["how"]}


@tool("new_asset_from_picture", "Make a new character, set, prop or wardrobe from an attached picture. Give a reason.",
      {"kind": {"type": "string", "enum": ["character", "set", "prop", "wardrobe"]}, "name": {"type": "string", "maxLength": 80}, "file": _FILE, "reason": {"type": "string", "maxLength": 400}},
      ["kind", "name", "file", "reason"], tier="write")
def _new_asset_from_picture(d: str, a: dict) -> dict:
    from . import library
    rel = _own_copy(d, a["file"])
    try:
        library.upsert(d, {"kind": a["kind"], "name": a["name"], "files": [rel]})
    except SystemExit:
        os.remove(os.path.join(d, rel))
        raise
    return {"kind": a["kind"], "name": a["name"]}


@tool("picture_for_shot", "Use an attached picture as a shot's start picture (its keyframe) or its end picture. Give a reason.",
      {"shot": SHOT, "file": _FILE, "as": {"type": "string", "enum": ["start", "end"]}, "reason": {"type": "string", "maxLength": 400}},
      ["shot", "file", "as", "reason"], tier="write")
def _picture_for_shot(d: str, a: dict) -> dict:
    from . import agentpictures, frames
    from .library import shot_state
    _known(d, [a["shot"]])
    if shot_state(d).get(a["shot"], {}).get("locked"):
        raise ToolError(f"{a['shot']} is locked. Unlock it to change its pictures.")
    full = agentpictures.staged(d, a["file"])
    (frames.use_start_image if a["as"] == "start" else frames.use_image)(d, a["shot"], full)
    return {"shot": a["shot"], "as": a["as"]}


_STYLE = {"type": "string", "enum": ["sleek", "kinetic", "cinematic", "minimal"], "description": "sleek: cuts on the beat, dissolves at section changes. kinetic: cuts on the bar, flashes and whips. cinematic: fewer, longer cuts, slow dissolves. minimal: fix only what is wrong."}
_SCENE = {"type": "integer", "minimum": 1, "maximum": 10000, "description": "Only this scene number (they start at 1); leave this out for the whole film, never 0."}


@tool("plan_edit", "Look at what an editing pass would do to the film in a style, without changing anything: how many cuts, transitions, footage and colour changes, before and after numbers, and what it cannot change.",
      {"style": _STYLE, "scene": _SCENE}, ["style"])
def _plan_edit(d: str, a: dict) -> dict:
    from . import editpass
    p = editpass.plan(d, a["style"], {"scene": a["scene"]} if "scene" in a else None)
    return {"style": p["style"], "changes": p["groups"], "numbers": p["numbers"], "needs_you": [n["title"] for n in p["needs"]], "examples": [i["what"] for i in p["items"][:6]]}


@tool("edit_my_film", "Ask for an editing pass over the film, in a style: cuts moved onto the music, transitions to fit its sections, less footage left out, colour matched. Only a suggestion: the filmmaker "
      "reviews every change, ticks what to keep and applies them as one undo step. Free. Say what you looked at with plan_edit first.",
      {"style": _STYLE, "scene": _SCENE, "reason": {"type": "string", "maxLength": 400}}, ["style", "reason"], tier="write")
def _edit_my_film(d: str, a: dict) -> dict:
    """Runs only when the filmmaker applies the suggestion (the sheet applies the ticked changes itself): the whole pass as it is now."""
    from . import editpass
    made = editpass.make(d, a["style"], {"scene": a["scene"]} if "scene" in a else None)
    if not made["items"]:
        return {"applied": 0, "skipped": [], "note": "There was nothing to change in that style."}
    return editpass.apply(d, made["id"])


@tool("directors_cut", "Ask for a Director's Cut: the whole film edited in a style from the footage it already has (cuts on the music, transitions that fit its sections, colour matched), kept beside the original "
      "so one press puts the original back. Only a suggestion: the filmmaker reviews and presses Apply. The song and the length never change. Free. Look with plan_edit first.",
      {"style": _STYLE, "reason": {"type": "string", "maxLength": 400}}, ["style", "reason"], tier="write")
def _directors_cut(d: str, a: dict) -> dict:
    """Runs only when the filmmaker applies the suggestion."""
    from . import directorscut
    r = directorscut.make(d, a["style"])
    return {"applied": r["applied"], "skipped": r["skipped"], "kept_as": ["Before Director's Cut", "Director's Cut"], "suggestions_filed": r["suggestions"]}


@tool("missing_shots", "The shots that have no take yet, how long each is, and what filling them all would cost on a service (a quote only: nothing is rendered or spent). To fill them, ask for render_shots, which shows the price and "
      "waits for the filmmaker's Apply. A film brought in as a finished video has none.", {"provider": {"type": "string", "enum": PROVIDERS}}, [])
def _missing_shots(d: str, a: dict) -> dict:
    from . import fit, render
    rows = [r for r in fit.analyze(d)["rows"] if not r.get("take")]
    out = {"missing": [{"shot": r["shot"], "scene": r["scene"], "seconds": r["slot_s"]} for r in rows[:MAX_SHOTS]], "count": len(rows), "seconds": round(sum(r["slot_s"] for r in rows), 1), "quote": None}
    if rows:
        try:
            e = render.estimate(d, [r["shot"] for r in rows[:MAX_SHOTS]], a.get("provider", "kie"), None, "video")
            out["quote"] = {"provider": a.get("provider", "kie"), "total_usd": round(float(e.get("total", e.get("total_usd", 0.0)) or 0.0), 2), "note": "A quote. Nothing has been sent or charged."}
        except Exception as e:                                   # noqa: BLE001  an unpriced model or a missing plan is not a reason to hide the list
            out["quote"] = {"provider": a.get("provider", "kie"), "total_usd": None, "note": f"No price could be worked out ({type(e).__name__})."}
    return out


def says(d: str, p: dict) -> str | None:
    """What a picture suggestion would do, in words made from the suggestion itself every time it is shown (never stored words, which could say something else)."""
    name, a = p.get("tool"), p.get("args") if isinstance(p.get("args"), dict) else {}
    if name == "picture_for_asset":
        it = next((i for i in _assets(d) if i["id"] == a.get("asset")), None)
        who = str(it.get("name") if it else "an asset that is gone")[:80]
        return f"Add this picture to {who}" if a.get("how") == "add" else f"Use this picture as {who}'s picture"
    if name == "new_asset_from_picture":
        return f"New {str(a.get('kind'))[:20]} from this picture, called {str(a.get('name'))[:80]}"
    if name == "arrange_set":
        return _agent_sets.says(d, a, p.get("status") == "pending")
    if name == "edit_my_film":
        part = f" (scene {a['scene']})" if isinstance(a.get("scene"), int) else ""
        return f"Edit the film{part} in a {str(a.get('style'))[:20]} style: review the changes, keep the ones you like"
    if name == "directors_cut":
        return f"Create a Director's Cut in a {str(a.get('style'))[:20]} style, kept beside the original film"
    if name == "picture_for_shot":
        return f"Use this picture as the {'end' if a.get('as') == 'end' else 'start'} picture of {str(a.get('shot'))[:32]}"
    return None


def shown_proposals(d: str) -> list[dict]:
    """The suggestions as the app lists them, picture ones with their words."""
    return [{**p, **({"says": s} if (s := says(d, p)) else {})} for p in _proposals(d)]


@tool("set_take_window", "Choose which part of a take the shot shows, for one or more shots. Changes the film's picture for those shots; one undo step.",
      {"shots": SHOTS, "fit": FIT, "reason": {"type": "string", "description": "Why, in a sentence the filmmaker will read."}}, ["shots", "fit"], tier="write")
def _set_window(d: str, a: dict) -> dict:
    from . import fit
    return fit.set_fit(d, _known(d, a["shots"]), a["fit"])


@tool("clear_take_window", "Put these shots back to showing their take from its start.", {"shots": SHOTS, "reason": {"type": "string"}}, ["shots"], tier="write")
def _clear_window(d: str, a: dict) -> dict:
    from . import fit
    return fit.clear_fit(d, _known(d, a["shots"]))


@tool("approve_take", "Approve a finished take for a shot, so the film uses it. A locked shot cannot be changed.",
      {"shot": SHOT, "take_id": {"type": "string", "maxLength": 40}, "reason": {"type": "string"}}, ["shot", "take_id"], tier="write")
def _approve(d: str, a: dict) -> dict:
    from .library import approve
    _known(d, [a["shot"]])
    try:
        return approve(d, a["shot"], a["take_id"])
    except SystemExit as e:
        raise ToolError(str(e))


@tool("list_director_styles", "The filmmaker treatments the film can be directed in the manner of (id, name, region, one line). Only their craft is used, never a name.")
def _list_director_styles(d: str, a: dict) -> dict:
    from . import directorstyle
    return {"styles": directorstyle.listing()}


@tool("director_style", "The director style this project uses now, if any, and the direction it adds.")
def _director_style(d: str, a: dict) -> dict:
    from . import directorstyle
    s = directorstyle.get(d)
    return {"style": s["style"], "treatment": s["treatment"]}


@tool("set_director_style", "Direct the film in the manner of a listed filmmaker (use list_director_styles for the ids). Changes how the Director writes direction the next time it runs; never changes the look, the story or the timing.",
      {"id": {"type": "string", "maxLength": 40}, "reason": {"type": "string"}}, ["id"], tier="write")
def _set_director_style(d: str, a: dict) -> dict:
    from . import directorstyle
    try:
        r = directorstyle.set_style(d, {"id": a["id"]})
    except SystemExit as e:
        raise ToolError(str(e))
    return {"style": r["style"]["name"], "look_note": r["look_note"]}


@tool("clear_director_style", "Stop directing in the manner of a filmmaker.", {"reason": {"type": "string"}}, [], tier="write")
def _clear_director_style(d: str, a: dict) -> dict:
    from . import directorstyle
    directorstyle.clear(d)
    return {"style": None}


@tool("give_direction_note", "Give the Director a note in plain words (for example: make the second chorus more energetic). It re-directs only the shots the note is about: acting, framing, lens, camera, light, setting, wardrobe; never the story, order or timing. Uses the AI brain (a few cents, or free on a local model); one undo step.",
      {"note": {"type": "string", "maxLength": 400}, "reason": {"type": "string"}}, ["note"], tier="write")
def _give_direction_note(d: str, a: dict) -> dict:
    from . import command
    try:
        r = command.run(d, str(a["note"]), None, None)
    except SystemExit as e:
        raise ToolError(str(e))
    return {"summary": r.get("summary"), "changed": r.get("changed", [])[:30], "not_done": r.get("not_done")}


def _tracked_transition():
    from .shothistory import tracked

    @tracked("Transition", lambda d, shots, *a, **k: list(shots))
    def go(d: str, shots: list[str], kind: str, seconds) -> dict:
        from . import media
        from .library import shot_state
        st = shot_state(d)
        free = [s for s in dict.fromkeys(shots) if not st.get(s, {}).get("locked")]
        res = media.set_transition(d, free, kind, seconds) if free else {"shots": [], "transition": kind, "seconds": None}
        return {**res, "locked": [s for s in dict.fromkeys(shots) if s not in free]}
    return go


@tool("set_transition", "How these shots enter from the shot before them: a cut, a dissolve, a dip to black or white, a wipe, a slide or a whip. A locked shot is left alone.",
      {"shots": SHOTS, "kind": {"type": "string", "enum": ["cut", "dissolve", "black", "white", "wipe_right", "wipe_left", "wipe_down", "wipe_up", "slide_left", "slide_right", "slide_up",
                                                         "slide_down", "whip_left", "whip_right", "zoom_through"]},
       "seconds": {"type": "number", "minimum": 0.1, "maximum": 2.0, "description": "How long it lasts; leave out for the transition's own length."}, "reason": {"type": "string"}},
      ["shots", "kind"], tier="write")
def _set_transition(d: str, a: dict) -> dict:
    return _tracked_transition()(d, _known(d, a["shots"]), a["kind"], a.get("seconds"))


@tool("focus_on_beat","Make one beat the only thing the shot's next take is asked for (the filmmaker's own words for that take). For a shot that holds more than its length can carry. Nothing is rendered.",
      {"shot": SHOT, "beat": {"type": "integer", "minimum": 0, "maximum": 20, "description": "Which beat, counting from 0, as listed by pacing_report."}, "reason": {"type": "string"}}, ["shot", "beat"], tier="write")
def _focus(d: str, a: dict) -> dict:
    from . import pacing
    _known(d, [a["shot"]])
    return pacing.focus_beat(d, a["shot"], a["beat"])


@tool("export_film","Make the film file from the current project (free: no provider is called). It is checked by the Export Guardian, and the report comes back with the path.",
      {"format": {"type": "string", "enum": ["youtube", "youtube4k", "vertical", "square", "portrait", "classic", "flat", "cinema", "cinema4k", "ultrawide"]}}, ["format"], tier="local")
def _export(d: str, a: dict) -> dict:
    from . import export
    recent = 0
    try:
        with open(os.path.join(d, "agent", "log.jsonl"), encoding="utf-8") as f:
            for line in f:
                e = json.loads(line)
                if e.get("tool") == "export_film" and e.get("outcome") == "ok" and e.get("t", 0) > time.time() - 3600:
                    recent += 1
    except (OSError, ValueError):
        pass
    if recent >= EXPORTS_PER_HOUR:
        raise ToolError(f"{recent} films were made in the last hour. Ask the filmmaker before making more.")
    try:
        r = export.build(d, a["format"])
    except SystemExit as e:
        raise ToolError(str(e))
    g = r.get("guardian") or {}
    v = r.get("validation") or {}
    return {"path": r["path"], "width": r["width"], "height": r["height"], "seconds": r["duration"], "draft": r["draft"], "guardian_level": g.get("level"),
            "problems": [f["message"] for f in g.get("findings", []) if f["level"] in ("warn", "error")][:20], "report": g.get("report"),
            "validation": {"status": v.get("status"), "summary": v.get("summary"), "lost_s": v.get("lost_s"), "shots_losing_footage_without_a_decision": v.get("undecided_shots", [])[:40],
                           "checks": {c["id"]: c["status"] for c in v.get("checks", [])}, "report": v.get("report")}}


def _price(d: str, a: dict) -> dict:
    """What a render of these shots would cost, from the engine's own price sheet (nothing is sent to a provider for it). An agent has no provider keys (they stay in the app), and some prices
    need one to look up: then `usd` is None and the filmmaker's app works the price out and shows it before Render can be pressed."""
    from . import render
    try:
        e = render.estimate(d, a["shots"], a["provider"], a.get("model") or None, a.get("kind", "video"))
    except SystemExit as ex:
        raise ToolError(str(ex))
    except Exception:                                            # noqa: BLE001  not knowing the price here is fine: the filmmaker sees it, worked out in the app, before anything is spent
        e = {}
    usd = e.get("usd")
    known = isinstance(usd, (int, float)) and not isinstance(usd, bool) and usd == usd
    if known and usd > SPEND_CAP_USD:
        raise ToolError(f"That would cost about {usd:.2f} USD, over the {SPEND_CAP_USD:.0f} USD an agent may propose at once. Propose fewer shots.")
    return {"usd": round(float(usd), 2) if known else None, "shots": len(a["shots"]), "provider": a["provider"], "model": e.get("model") or a.get("model"),
            **({} if known else {"note": "The price is worked out in PULSEFRAME when the filmmaker looks at this request."})}


_RENDER_PROPS = {"shots": {"type": "array", "items": SHOT, "maxItems": MAX_RENDER_SHOTS, "description": f"The shots to render (at most {MAX_RENDER_SHOTS})."},
                 "provider": {"type": "string", "enum": PROVIDERS}, "model": {"type": "string", "maxLength": 120, "description": "A model name; leave out for the provider's default."},
                 "kind": {"type": "string", "enum": ["video", "image"], "description": "video (the shot) or image (its keyframe). Default video."}}


@tool("estimate_render", "What rendering these shots would cost, from PULSEFRAME's price sheet. Nothing is sent to a provider and nothing is spent.", _RENDER_PROPS, ["shots", "provider"])
def _estimate_render(d: str, a: dict) -> dict:
    _known(d, a["shots"])
    return _price(d, a)


@tool("render_shots", "Ask for these shots to be rendered. This only FILES A REQUEST that shows its price: nothing is rendered or spent until the filmmaker presses Apply in PULSEFRAME, "
      "in any mode. Give a reason.", {**_RENDER_PROPS, "reason": {"type": "string", "maxLength": 400}}, ["shots", "provider", "reason"], tier="spend")
def _render_shots(d: str, a: dict) -> dict:
    """Runs only when the filmmaker applies the proposal: the jobs are queued (the app then starts the renderer); the engine's own budget and routing guard still refuses a batch that won't fit."""
    from . import render
    _known(d, a["shots"])
    jobs = render.enqueue(d, a["shots"], a["provider"], a.get("model") or None, {}, None, a.get("kind", "video"))
    return {"queued": len(jobs), "shots": a["shots"], "provider": a["provider"]}


@tool("undo_my_changes", "Undo the changes this agent made, newest first, stopping at the first change anyone else made.", tier="local")
def _undo_mine(d: str, a: dict) -> dict:
    from .shothistory import undo_actor
    return undo_actor(d, _actor_name())


# ---------------------------------------------------------------- files, proposals, log

def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, data) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _ppath(d: str) -> str:
    return os.path.join(d, "agent", "proposals.json")


def _proposals(d: str) -> list[dict]:
    v = _read(_ppath(d), [])
    return [p for p in v if isinstance(p, dict) and p.get("id") and p.get("tool") in TOOLS] if isinstance(v, list) else []


def _log(d: str, who: str, name: str, args: dict, outcome: str) -> None:
    path = os.path.join(d, "agent", "log.jsonl")
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if os.path.exists(path) and os.path.getsize(path) > LOG_MAX:
            replace_keeping_damaged(path, path + ".1")
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps({"t": int(time.time()), "actor": who, "tool": name, "args": json.dumps(args)[:600], "outcome": outcome[:300]}, ensure_ascii=False) + "\n")
    except OSError:
        pass


def _involved(args: dict) -> list[str]:
    ids = list(args.get("shots") or [])
    if isinstance(args.get("shot"), str):
        ids.append(args["shot"])
    return [i for i in ids if isinstance(i, str)]


def _revision(d: str, ids: list[str], sid: str | None = None) -> str:
    """A fingerprint of the settings of these shots: a proposal is only applied if it is still the same when the filmmaker says yes."""
    parts = {}
    for name in ("timeline.json", "coverage.json"):          # the timeline and the coverage plan: a proposal about them is stale once either has been edited
        parts[name] = (_read(os.path.join(d, name), {}) or {}).get("revision") if os.path.exists(os.path.join(d, name)) else None
    for name in ("shots.json", "compose.json"):             # the settings an agent's tools change
        st = _read(os.path.join(d, name), {}) or {}
        parts[name] = {i: st.get(i, {}) for i in sorted(set(ids))} if isinstance(st, dict) else {}
    if sid:                                                  # a 3D set: any change to it counts
        from .setkit import worldlock
        parts["set"] = next((s["version"] for s in worldlock.list_sets(d)["sets"] if s["id"] == sid), None)
    return hashlib.sha1(json.dumps(parts, sort_keys=True).encode(), usedforsecurity=False).hexdigest()[:16]


_current_actor = "agent"


def _actor_name() -> str:
    return _current_actor


@contextlib.contextmanager
def _as(who: str):
    old = os.environ.get("PULSEFRAME_ACTOR")
    os.environ["PULSEFRAME_ACTOR"] = who
    try:
        yield
    finally:
        if old is None:
            os.environ.pop("PULSEFRAME_ACTOR", None)
        else:
            os.environ["PULSEFRAME_ACTOR"] = old


# ---------------------------------------------------------------- calling a tool

from . import agent_timeline as _agent_timeline   # noqa: E402  (B-roll, timeline and coverage tools; registered here so there is one TOOLS table even when this file runs as __main__)
_agent_timeline.register(tool, ToolError)
from . import agent_ledger as _agent_ledger   # noqa: E402  (the production agreement and the budget room)
_agent_ledger.register(tool, ToolError)
from . import agent_sets as _agent_sets   # noqa: E402  (3D sets)
_agent_sets.register(tool, ToolError)
from . import agent_path as _agent_path   # noqa: E402  (where the video is and what comes next)
_agent_path.register(tool, lambda d: [p.get("says") or p["tool"].replace("_", " ") + (f": {p['reason']}" if p.get("reason") else "") for p in shown_proposals(d) if p.get("status") == "pending"])


def call(d: str, name: str, args: dict | None, mode: str = "propose", who: str = "agent") -> dict:
    """Run one tool as `who`. Returns the tool's result; raises ToolError for a refused request."""
    global _current_actor
    if mode not in ("propose", "apply"):
        raise ToolError("Mode must be propose or apply.")
    if not ACTOR.fullmatch(who or ""):
        raise ToolError("The agent's name must be plain text of at most 40 characters.")
    if name not in TOOLS:
        raise ToolError(f"Unknown tool '{name}'. Tools: {sorted(TOOLS)}.")
    args = {} if args is None else args
    if len(json.dumps(args, default=str)) > MAX_ARGS_BYTES:
        raise ToolError("That request is too large.")
    t = TOOLS[name]
    _check(args, t["inputSchema"])
    _current_actor = who
    if t["tier"] == "spend" or name in ALWAYS_PROPOSE or (t["tier"] == "write" and mode == "propose"):
        out = _propose(d, name, args, who)
        _log(d, who, name, args, f"proposed {out['proposal']}")
        return out
    try:
        with _as(who):
            with contextlib.redirect_stdout(sys.stderr):        # the engine prints progress as JSON lines; on stdout they would be mistaken for protocol
                res = t["fn"](d, {k: v for k, v in args.items() if k != "reason"})
    except ToolError as e:
        _log(d, who, name, args, f"refused: {e}")
        raise
    except SystemExit as e:
        _log(d, who, name, args, f"refused: {e}")
        raise ToolError(str(e))
    _log(d, who, name, args, "ok")
    return res


def _propose(d: str, name: str, args: dict, who: str) -> dict:
    with locked(d):
        pend = _proposals(d)
        if len([p for p in pend if p["status"] == "pending"]) >= MAX_PENDING:
            raise ToolError("There are too many proposals waiting. Ask the filmmaker to review them first.")
        ids = _known(d, _involved(args)) if _involved(args) else []
        extra = {}
        if name == "arrange_set":                            # tried out now, so the agent hears at once what can't be done
            try:
                _agent_sets.try_out(d, args)
            except SystemExit as e:
                raise ToolError(str(e)) from None
        if TOOLS[name]["tier"] == "spend":
            if len([x for x in pend if x["status"] == "pending" and TOOLS.get(x["tool"], {}).get("tier") == "spend"]) >= MAX_PENDING_SPEND:
                raise ToolError("Renders are already waiting for the filmmaker's answer. Wait for it before asking for more.")
            extra = {"cost": _price(d, args)}
        p = {"id": uuid.uuid4().hex[:10], "tool": name, "args": args, "reason": str(args.get("reason", ""))[:400], "actor": who, "created": int(time.time()),
             "status": "pending", "base": _revision(d, ids, args.get("set")), "shots": ids, **extra}
        _write(_ppath(d), (pend + [p])[-500:])
    msg = "Not applied. The filmmaker must apply this proposal (PULSEFRAME > Agent suggestions, or the apply command)."
    if extra:
        usd = extra["cost"].get("usd")
        msg = (f"Nothing was rendered and nothing was spent. It would cost about {usd} USD; " if usd is not None else "Nothing was rendered and nothing was spent. The price is worked out in PULSEFRAME; ") + "only the filmmaker's Apply in PULSEFRAME can start it."
    return {"proposal": p["id"], "status": "pending", "message": msg, **({"cost": extra["cost"]} if extra else {})}


def apply_proposal(d: str, pid: str) -> dict:
    """The filmmaker applies a proposal. It must still be pending and the shots it concerns must be as they were when it was made."""
    with locked(d):
        pend = _proposals(d)
        p = next((x for x in pend if x["id"] == pid), None)
        if not p:
            raise ToolError("There is no such proposal.")
        if p["status"] != "pending":
            raise ToolError(f"That proposal was already {p['status']}.")
        if _revision(d, p.get("shots") or [], p["args"].get("set") if isinstance(p.get("args"), dict) else None) != p.get("base"):
            p["status"] = "stale"
            _write(_ppath(d), pend)
            raise ToolError(f"The {'set' if p.get('tool') == 'arrange_set' else 'shots'} changed after this was proposed, so it was not applied. Ask the agent to look again.")
        who = p["actor"] if ACTOR.fullmatch(str(p.get("actor", ""))) else "agent"
        if p.get("tool") not in TOOLS or not isinstance(p.get("args"), dict):          # the file is part of the project, and a project can come from someone else
            raise ToolError("That proposal is damaged, so it was not applied.")
        _check(p["args"], TOOLS[p["tool"]]["inputSchema"])
        try:
            with _as(who):
                res = TOOLS[p["tool"]]["fn"](d, {k: v for k, v in p["args"].items() if k != "reason"})
        except SystemExit as e:
            raise ToolError(str(e))
        p["status"] = "applied"
        p["applied"] = int(time.time())
        _write(_ppath(d), pend)
    _log(d, who, p["tool"], p["args"], f"applied proposal {pid} by the filmmaker")
    return {"applied": pid, "result": res}


def reject_proposal(d: str, pid: str) -> dict:
    with locked(d):
        pend = _proposals(d)
        p = next((x for x in pend if x["id"] == pid), None)
        if not p or p["status"] != "pending":
            raise ToolError("That proposal is not waiting.")
        p["status"] = "rejected"
        _write(_ppath(d), pend)
    return {"rejected": pid}


# ---------------------------------------------------------------- MCP over stdin/stdout

def tools_list(exclude: tuple = ()) -> list[dict]:
    """The tools, with the hints a client uses to decide how much to ask before calling one (read tools only look; no tool deletes)."""
    return [{"name": t["name"], "description": t["description"], "inputSchema": t["inputSchema"],
             "annotations": {"readOnlyHint": t["tier"] == "read", "destructiveHint": False, "idempotentHint": t["tier"] in ("read", "write"), "openWorldHint": False}}
            for t in TOOLS.values() if t["name"] not in exclude and t["name"] not in PICTURE_TOOLS]


def _picture(d: str, name, res) -> list[dict]:
    """The picture get_set_picture just drew, for the agent to look at. Only ever that one: the file that tool writes."""
    if name != "get_set_picture":
        return []
    from .setkit import common
    with open(common.inside(d, res["picture"]), "rb") as f:
        return [{"type": "image", "data": base64.b64encode(f.read()).decode(), "mimeType": "image/png"}]


def handle(d: str, msg: dict, mode: str, who: str, exclude: tuple = (), quiet: bool = False) -> dict | None:
    """One MCP message in, the reply out (None for a notification). `exclude`: tools not offered on this transport. `quiet`: a failure says only what kind it was (no paths or details)."""
    mid, method = msg.get("id"), msg.get("method")
    ok = lambda result: {"jsonrpc": "2.0", "id": mid, "result": result}
    err = lambda code, text: {"jsonrpc": "2.0", "id": mid, "error": {"code": code, "message": text}}
    if mid is None:
        return None
    if method == "initialize":
        want = (msg.get("params") or {}).get("protocolVersion")
        return ok({"protocolVersion": want if want in PROTOCOLS else PROTOCOL, "capabilities": {"tools": {}},
                   "serverInfo": {"name": "pulseframe", "version": "1"},
                   "instructions": f"You are working on one PULSEFRAME music-video project as '{who}'. Mode: {mode}. Call whats_next first. "
                                   + ("Changes are filed as proposals for the filmmaker to apply." if mode == "propose" else "Changes apply at once and are one undoable step each.")})
    if method == "ping":
        return ok({})
    if method == "tools/list":
        return ok({"tools": tools_list(exclude)})
    if method == "tools/call":
        p = msg.get("params") or {}
        try:
            if p.get("name") in exclude or p.get("name") in PICTURE_TOOLS:
                raise ToolError("That tool is not offered over this connection.")
            res = call(d, p.get("name", ""), p.get("arguments"), mode, who)
            return ok({"content": [{"type": "text", "text": json.dumps(res, ensure_ascii=False)}, *_picture(d, p.get("name"), res)], "isError": False})
        except ToolError as e:
            return ok({"content": [{"type": "text", "text": str(e)}], "isError": True})
        except Exception as e:                                       # noqa: BLE001  a tool's own failure is reported to the agent, never raised through the protocol
            _log(d, who, str(p.get("name")), {}, f"error: {type(e).__name__}")
            return ok({"content": [{"type": "text", "text": f"The tool failed: {type(e).__name__}" + ("" if quiet else f": {e}")}], "isError": True})
    return err(-32601, f"Method not found: {method}")


def serve(d: str, mode: str, who: str, stdin=None, stdout=None) -> int:
    if stdin is None and stdout is None:
        for stream in (sys.stdin, sys.stdout):                  # MCP is UTF-8; a Windows console's own code page would mangle or refuse a name with a character outside it
            try:
                stream.reconfigure(encoding="utf-8")
            except (AttributeError, ValueError):
                pass
    stdin, stdout = stdin or sys.stdin, stdout or sys.stdout
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        if len(line) > MAX_LINE:
            stdout.write(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "That message is too large."}}) + "\n")
            stdout.flush()
            continue
        try:
            msg = json.loads(line)
            if not isinstance(msg, dict):
                raise ValueError
        except (ValueError, RecursionError):
            stdout.write(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}) + "\n")
            stdout.flush()
            continue
        reply = handle(d, msg, mode, who)
        if reply is not None:
            stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            stdout.flush()
    return 0


# ---------------------------------------------------------------- MCP over HTTP, on this computer only

LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1")
FAIL_LIMIT, FAIL_WINDOW_S, LOCKOUT_S = 10, 60, 60


class _Guard:
    """Who may call: one bearer token (256 random bits, compared in constant time), and a short lock-out after repeated wrong ones."""

    def __init__(self, token: str):
        self.token = token
        self.fails: list[float] = []
        self.locked_until = 0.0
        self.lock = threading.Lock()

    def check(self, header: str | None) -> str:
        """"ok", "no" (wrong or missing) or "locked"."""
        now = time.time()
        with self.lock:
            if now < self.locked_until:
                return "locked"
            good = bool(header) and header.startswith("Bearer ") and hmac.compare_digest(header[7:].strip().encode(), self.token.encode())
            if good:
                return "ok"
            self.fails = [t for t in self.fails if now - t < FAIL_WINDOW_S] + [now]
            if len(self.fails) >= FAIL_LIMIT:
                self.locked_until, self.fails = now + LOCKOUT_S, []
            return "no"


def _host_name(value: str) -> str:
    v = (value or "").strip().lower()
    if v.startswith("["):
        return v[1:].split("]")[0]
    return v.rsplit(":", 1)[0] if v.count(":") == 1 else v


def make_http_server(d: str, who: str = "agent:web", port: int = 0, token: str | None = None, allow_hosts: tuple = ()):
    """The MCP server over HTTP: POST /mcp, JSON in and out, bound to 127.0.0.1 only and in propose mode only. Returns (server, token).
    A web client reaches it only if the filmmaker makes it reachable (a tunnel), and then needs the token; `allow_hosts` names the tunnel's host so its requests are accepted."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    guard = _Guard(token or secrets.token_urlsafe(32))
    hosts = set(LOCAL_HOSTS) | {h.lower() for h in allow_hosts}
    run_lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        server_version = "pulseframe"
        sys_version = ""
        timeout = 15

        def log_message(self, *a):
            pass

        def _send(self, code: int, body: dict | None = None, extra: dict | None = None):
            data = json.dumps(body).encode("utf-8") if body is not None else b""
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            if data:
                self.wfile.write(data)

        def _gate(self) -> bool:
            """The checks every request passes, in this order. False when the request was answered."""
            if _host_name(self.headers.get("Host", "")) not in hosts:        # a web page cannot reach this by rebinding a name to 127.0.0.1
                self._send(403, {"error": "forbidden"})
                return False
            if self.headers.get("Origin"):                                   # browsers add an Origin; an agent program does not. No web page may call this
                self._send(403, {"error": "forbidden"})
                return False
            if self.path.split("?")[0] != "/mcp":
                self._send(404, {"error": "not found"})
                return False
            verdict = guard.check(self.headers.get("Authorization"))
            if verdict != "ok":
                _log(d, who, "http", {}, "refused: wrong or missing token" if verdict == "no" else "refused: locked after repeated wrong tokens")
                self._send(429 if verdict == "locked" else 401, {"error": "locked" if verdict == "locked" else "unauthorized"},
                           {"WWW-Authenticate": "Bearer"} if verdict == "no" else {"Retry-After": str(LOCKOUT_S)})
                return False
            return True

        def do_GET(self):
            if self._gate():
                self._send(405, {"error": "use POST"}, {"Allow": "POST"})

        do_PUT = do_DELETE = do_PATCH = do_GET

        def do_POST(self):
            if not self._gate():
                return
            if not (self.headers.get("Content-Type", "").lower().startswith("application/json")):
                return self._send(415, {"error": "send application/json"})
            try:
                n = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self._send(411, {"error": "length required"})
            if n < 0 or n > MAX_LINE:
                return self._send(413, {"error": "too large"})
            try:
                msg = json.loads(self.rfile.read(n).decode("utf-8"))
            except (ValueError, OSError, RecursionError):                    # (a body nested a million deep is a parse error, not a crash)
                return self._send(400, {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
            if not isinstance(msg, dict):
                return self._send(400, {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Send one request at a time."}})
            with run_lock:                                                   # one request at a time: the project is changed by one hand at a time
                reply = handle(d, msg, "propose", who, exclude=HTTP_EXCLUDED, quiet=True)
            if reply is None:
                return self._send(202)
            self._send(200, reply)

    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    srv.daemon_threads = True
    return srv, guard.token


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-agent")
    ap.add_argument("action", choices=["serve", "serve-http", "tools", "call", "proposals", "apply", "reject"])
    ap.add_argument("project", nargs="?")
    ap.add_argument("name", nargs="?", help="a tool (call) or a proposal id (apply, reject)")
    ap.add_argument("--data", default="{}")
    ap.add_argument("--mode", choices=["propose", "apply"], default="propose")
    ap.add_argument("--actor", default="agent")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--allow-host", action="append", default=[], help="the host name a tunnel gives this server (serve-http)")
    a = ap.parse_args(argv)
    try:
        if a.action == "tools":
            print(json.dumps({"event": "result", "data": tools_list()}), flush=True)
            return 0
        if not a.project or not os.path.isfile(os.path.join(a.project, "project.json")):
            raise ToolError("Give the project folder (the one with project.json).")
        d = os.path.abspath(a.project)
        if a.action == "serve":
            return serve(d, a.mode, a.actor)
        if a.action == "serve-http":
            if a.mode != "propose":
                raise ToolError("Over HTTP an agent can only make proposals.")
            if not ACTOR.fullmatch(a.actor):
                raise ToolError("The agent's name must be plain text of at most 40 characters.")
            srv, token = make_http_server(d, a.actor if a.actor != "agent" else "agent:web", a.port, None, tuple(a.allow_host))
            print(json.dumps({"event": "listening", "url": f"http://127.0.0.1:{srv.server_address[1]}/mcp", "token": token,
                              "note": "Send the token as 'Authorization: Bearer <token>'. It is shown only now. Ctrl+C stops the server."}), file=sys.stderr, flush=True)
            try:
                srv.serve_forever()
            except KeyboardInterrupt:
                pass
            return 0
        if a.action == "call":
            data = json.loads(a.data)
            res = call(d, a.name or "", data, a.mode, a.actor)
        elif a.action == "proposals":
            res = {"proposals": [{k: p[k] for k in ("id", "tool", "args", "reason", "status", "actor", "created", "says") if k in p} for p in shown_proposals(d)[-50:]]}
        elif a.action == "apply":
            res = apply_proposal(d, a.name or "")
        else:
            res = reject_proposal(d, a.name or "")
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except (ToolError, ValueError) as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
