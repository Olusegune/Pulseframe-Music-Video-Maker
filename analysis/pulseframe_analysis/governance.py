"""AI governance: one place that says what every AI part of PULSEFRAME may do, where it stands in this project, and what each has done.

Three read-only answers (nothing here sends, spends, changes or deletes anything):

  registry   every AI part, in plain words: what it looks at, what leaves this computer and where it goes, what it may change, whether it can spend, how a person stays in charge, how to undo.
             It is a table kept next to the code, and a test refuses a change that adds a part that can queue paid work or talk to a provider without being listed here.
  standing   this project now: the production agreement and the room left in it, whether unattended work is on, proposals waiting for you, the last time an outside agent was used.
  activity   one timeline of what the AI parts did in this project, newest first: the assistant and outside agents (agent/log.jsonl), their proposals, every picture and video that was
             requested and by which part, and upscales. Each line says who, what, and the price when one was recorded.

  python -m pulseframe_analysis.governance <registry|standing|activity> <project> --data '{"limit": 100}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

# spends: "never" | "price first" (a person confirms the price) | "automatic, inside the budget" | "inside a signed cap, pictures only"
REGISTRY: list[dict] = [
    {"id": "assistant", "label": "Assistant and Director chat", "uses_ai": True, "modules": ["directorchat", "llm", "actions", "agentpictures"],
     "what": "Answers questions about the film and suggests or makes changes through the same typed tools an outside agent gets.",
     "sends": "Your words, the project text it needs and anything you attach (pictures as a small copy) go to the AI model you chose in Settings. A model that runs on this computer (Ollama, LM Studio) sends nothing out. Never the film.",
     "changes": "Free changes wait as suggestions for your Apply; in apply mode a free change is made at once as one undo step. A message with an attached file can only suggest.",
     "spends": "never", "spend_note": "A render is always a suggestion that shows its price; the assistant cannot start paid work in either mode.",
     "approval": "Apply on each suggestion, in Agent suggestions.", "undo": "Undo my changes (one step each).", "log": "agent/log.jsonl, as the actor chat"},
    {"id": "agent_api", "label": "An outside AI program (MCP or local HTTP)", "uses_ai": True, "modules": ["agentapi", "agent_timeline", "agent_ledger"],
     "what": "Lets a program you connect (Claude Desktop, Claude Code, a web program through a tunnel you open) look at one project and suggest changes.",
     "sends": "Nothing by itself. The program you connect sees what its tools return, and its provider's terms apply to that.",
     "changes": "By default every change is a proposal. Over HTTP it can only look and suggest. It cannot sign the production agreement or reserve money.",
     "spends": "price first", "spend_note": "A render is always a request showing its price; only your Apply queues it, and the app then starts it as if you had pressed Render.",
     "approval": "Apply or Reject each proposal. HTTP is this computer only, with a one-time token.", "undo": "Undo my changes stops at the first change anyone else made.",
     "log": "agent/log.jsonl and agent/proposals.json"},
    {"id": "watch_film", "label": "Watch my film", "uses_ai": True, "modules": ["watchfilm"],
     "what": "Shows a small preview clip of the film, with its sound, to Google Gemini, which says what it saw and heard, by time.",
     "sends": "The film itself: a 640×360 preview clip of the part you chose, with its sound, to Google. It is the one place the film leaves this computer. Your own Google key is used.",
     "changes": "Nothing. Findings are words you can turn into suggestions.", "spends": "price first",
     "spend_note": "It runs only when you press the button, with a code the confirmation sheet gave for exactly this part, model and price.",
     "approval": "The confirmation sheet, every time.", "undo": "Nothing to undo; the local preview clip is deleted afterwards.", "log": "the last result is kept in the project"},
    {"id": "supervisor", "label": "Supervisor and keyframe checks", "uses_ai": True, "modules": ["supervisor", "stills", "keyframeset", "directors_review"],
     "what": "Looks at takes, keyframes and continuity and lists what is wrong, each with a decision.",
     "sends": "Pictures and shot descriptions go to the vision model of the AI brain you chose in Settings (a few cents a picture).",
     "changes": "Decisions are kept in the project. New keyframes wait beside the old ones; nothing is replaced until you choose to use them, and that can be undone. Nothing is deleted.",
     "spends": "automatic, inside the budget",
     "spend_note": "Fix and Regenerate go through the normal queue with the price shown. A failed keyframe is re-made once automatically, never twice, inside the project budget.",
     "approval": "Accept, Ignore, Fix or Regenerate on each finding.", "undo": "Use the old keyframe again; the shot history undoes a swap.", "log": "supervisor.json and the generation history"},
    {"id": "advisers", "label": "Advisers: models, Video Director, enhancement, Visual DNA", "uses_ai": False, "modules": ["advisor", "videodirector", "enhanceadvice", "visualdna", "modellock"],
     "what": "Say which model suits a shot, which shots are small or soft, and where a character or place drifts. Measured and checked by rules, not by asking a model.",
     "sends": "Nothing.", "changes": "Nothing. They suggest; a model you chose is never swapped silently.", "spends": "never",
     "spend_note": "They hand a shot to the same price sheet or upscale window you would use yourself.", "approval": "You choose and confirm in the window that shows the price.",
     "undo": "Nothing to undo.", "log": "none needed: they change nothing"},
    {"id": "production_run", "label": "Supervised production run", "uses_ai": False, "modules": ["controller", "ledger"],
     "what": "Keeps a plan of what is still to be made and proposes one batch at a time, with its money reserved in the ledger.",
     "sends": "Nothing.", "changes": "It never queues, renders, sends or charges. The app's own confirmed path queues a batch after you confirm the price.",
     "spends": "price first", "spend_note": "The production agreement (the cap, the most one batch may cost, retries) binds every batch; only you sign it.",
     "approval": "The price sheet and a one-use spend token for every batch.", "undo": "Stop the run; work already with a provider carries on.", "log": "ledger.json and the run's own file"},
    {"id": "autonomy", "label": "Unattended batches", "uses_ai": False, "modules": ["autonomy"],
     "what": "May queue the next batch without waiting for you, only inside a written authorisation, for a short time, with its own smaller limits.",
     "sends": "Nothing itself; the app's runner sends the queued pictures to the provider.",
     "changes": "Off unless you authorise it. Your own go-ahead on the first batch is always needed.",
     "spends": "inside a signed cap, pictures only",
     "spend_note": "Its own daily cap and batch count sit inside the agreement's cap. An unknown price, any trouble, or an expired clock stops it. It refuses a run with video or lip-sync steps.",
     "approval": "Authorise, with a daily cap and a number of batches.", "undo": "Halt is the kill switch: no new batch is proposed.", "log": "autonomy.json and the generation history"},
    {"id": "overnight", "label": "Overnight and Make my film", "uses_ai": False, "modules": ["overnight", "budget"],
     "what": "Renders the whole film while you are away: on ComfyUI on this computer (free), or on the cloud within a cap you set once.",
     "sends": "Cloud mode sends keyframe and video requests to the provider the project's mode picks.",
     "changes": "Queues keyframes and videos, then exports the film when every shot that could be made has been.",
     "spends": "inside a signed cap, pictures only",
     "spend_note": "In cloud mode the cap is checked against what the project has spent before every batch, with a safety margin; a batch that does not fit is not sent. Cloud keyframes are confirmed up front with their price. A budget switch only moves a shot to an alternative model that fits.",
     "approval": "The cap you set and the up-front confirmation.", "undo": "Stop; everything made is kept.", "log": "the generation history"},
    {"id": "retries", "label": "Cheaper retry, hand fix, re-render and motion takes", "uses_ai": True, "modules": ["retrycheap", "handfix", "rerender", "compose"],
     "what": "Retries a failed video on a cheaper proven model, redraws one hand in a keyframe, re-renders a keyframe in another light-and-surface look, or makes a shot from a motion video.",
     "sends": "The shot's prompt and pictures, or a crop of a keyframe, go to the provider that makes it.",
     "changes": "A hand fix or re-render is a new picture beside the old one; nothing is replaced until you press Use the new keyframe.",
     "spends": "price first",
     "spend_note": "A cheaper retry is off unless you turn it on for the project, then only for video, once per shot, only when the new model costs less, never after a content-filter refusal, and inside the budget.",
     "approval": "The price sheet (retry only automatic when you turned it on).", "undo": "The original keyframe or take is kept.", "log": "the generation history"},
    {"id": "you", "label": "You, on a screen", "uses_ai": False, "modules": ["render"],
     "what": "Render, keyframe and lip-sync buttons and Director Command.", "sends": "The shot's prompt and pictures to the provider you pick.",
     "changes": "Queues the job you asked for.", "spends": "price first",
     "spend_note": "Every paid batch needs a confirmation sheet showing the price and a one-use spend token.", "approval": "Your click on the price sheet.", "undo": "Cancel a queued job.", "log": "the generation history"},
]

# modules that talk to a provider, and where. A module that is not here and not in OTHER_NETWORK fails the test: a new network part must be listed.
NETWORK = {
    "render": "the image and video providers (Kie.ai, fal.ai, OpenAI, Google)", "upscale": "Kie.ai, fal.ai, Google or Topaz, whichever you chose", "topaz": "Topaz Labs",
    "watchfilm": "Google Gemini", "llm": "the AI brain you chose (Claude, Gemini, OpenRouter) or one on this computer", "voices": "ElevenLabs", "songgen": "the song provider you chose",
    "upload": "the provider that is making the shot (reference files)",
}
OTHER_NETWORK = {
    "budget": "provider balances (Kie.ai, fal.ai): a read of your own account", "diagnostics": "a free sign-in check of each provider; no generation is sent",
    "comfy": "ComfyUI on this computer (127.0.0.1)", "localmodels": "models on this computer (Ollama, LM Studio)", "comfy_install": "GitHub and comfy.org, to install ComfyUI",
    "comfy_setup": "Hugging Face, to download models you choose", "updates": "GitHub, to see whether a new version exists", "seedream_smoke": "a test address that never resolves",
}


def registry() -> dict:
    spenders = sorted({m for r in REGISTRY for m in r["modules"]})
    return {"parts": REGISTRY, "network": {**NETWORK, **OTHER_NETWORK}, "modules": spenders,
            "note": "Every part that can queue paid work is listed here; a test fails if one is added without being listed."}


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _lines(path: str, limit: int = 400) -> list[dict]:
    out: list[dict] = []
    try:
        with open(path, encoding="utf-8") as f:
            for ln in f.readlines()[-limit:]:
                try:
                    v = json.loads(ln)
                except ValueError:
                    continue
                if isinstance(v, dict):
                    out.append(v)
    except OSError:
        pass
    return out


def standing(d: str) -> dict:
    """This project now. Reads only."""
    from . import ledger
    try:
        led = ledger.status(d)
        agreement = {"signed": bool(led.get("binding")), "room_usd": led.get("room_usd") if led.get("binding") else None,
                     "cap_usd": (led.get("agreement") or {}).get("cap_usd") if led.get("binding") else None, "uncertain": len(led.get("uncertain") or [])}
    except SystemExit:
        agreement = {"signed": False, "room_usd": None, "cap_usd": None, "uncertain": 0, "damaged": True}
    # unattended work is read from its own file, never through the module that can turn it on: nothing but its own screen may import that (a test keeps it so)
    au = _read(os.path.join(d, "autonomy.json"), {}) or {}
    on = bool(au.get("enabled")) and float(au.get("expires") or 0) > time.time()
    unattended = {"on": on, "now_allowed": on, "spent_today_usd": None, "daily_cap_usd": au.get("daily_cap_usd") if on else None}
    props = _read(os.path.join(d, "agent", "proposals.json"), []) or []
    log = _lines(os.path.join(d, "agent", "log.jsonl"), 50)       # the last readable line: a torn one at the end is skipped
    return {"agreement": agreement, "unattended": unattended, "proposals_waiting": len([p for p in props if isinstance(p, dict) and p.get("status") == "pending"]),
            "last_agent_call": log[-1].get("t") if log else None, "last_agent": log[-1].get("actor") if log else None}


def activity(d: str, limit: int = 120) -> dict:
    """What the AI parts did, newest first. Each row: {t, who, what, detail, usd, source}."""
    from . import modelhistory
    rows: list[dict] = []
    for e in _lines(os.path.join(d, "agent", "log.jsonl")):
        rows.append({"t": e.get("t") or 0, "who": str(e.get("actor") or "an agent"), "what": str(e.get("tool") or ""), "detail": str(e.get("outcome") or "")[:200], "usd": None, "source": "agent"})
    for p in _read(os.path.join(d, "agent", "proposals.json"), []) or []:
        if isinstance(p, dict):
            c = p.get("cost") if isinstance(p.get("cost"), dict) else {}
            rows.append({"t": p.get("created") or 0, "who": str(p.get("actor") or "an agent"), "what": f"proposed {p.get('tool')}", "detail": f"{p.get('status')}{(': ' + p['reason']) if p.get('reason') else ''}"[:200],
                         "usd": c.get("usd") if isinstance(c.get("usd"), (int, float)) else None, "source": "proposal"})
    for r in modelhistory.history(d, limit=400)["rows"]:
        cost = r.get("cost")
        rows.append({"t": r.get("created") or 0, "who": r["origin"], "what": f"{r['kind']} for {r['shot']}", "detail": f"{r['label']}, {r['state']}" + (" (model changed)" if r.get("changed_model") else ""),
                     "usd": float(cost) if isinstance(cost, (int, float)) else None, "source": "generation"})
    for u in _read(os.path.join(d, "upscales.json"), []) or []:
        if isinstance(u, dict):
            rows.append({"t": u.get("created") or 0, "who": "you, in the upscale window", "what": f"upscale {u.get('kind')} {u.get('shot')}", "detail": f"{u.get('tool')}, {u.get('state')}",
                         "usd": float(u["cost"]) if isinstance(u.get("cost"), (int, float)) and u.get("cost_unit") in (None, "usd") else None, "source": "upscale"})
    rows.sort(key=lambda r: r["t"], reverse=True)
    spent = round(sum(r["usd"] for r in rows if r["usd"] and r["source"] in ("generation", "upscale")), 2)
    return {"rows": rows[:max(1, min(int(limit or 120), 500))], "total": len(rows), "recorded_usd": spent,
            "note": "Prices appear only where the provider reported one; a blank price is not zero."}


def run(d: str, action: str, x: dict) -> dict:
    if action == "registry":
        return registry()
    if action == "standing":
        return standing(d)
    if action == "activity":
        return activity(d, int(x.get("limit") or 120))
    raise SystemExit("Unknown action.")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-governance")
    ap.add_argument("action", choices=["registry", "standing", "activity"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data or "{}")
        out = run(a.project, a.action, x if isinstance(x, dict) else {})
        print(json.dumps({"event": "result", "data": out}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
