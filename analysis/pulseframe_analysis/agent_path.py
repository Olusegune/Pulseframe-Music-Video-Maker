"""The golden path for an agent (registered by agentapi.py): where the video is on its way from song to film, the one next thing, and who does it. The same steps in the same order as the line above the
player, so the filmmaker and the agent are looking at the same plan. It only reads."""
from __future__ import annotations

import os

MAX_SHOTS = 400


def _steps(d: str) -> tuple[list[dict], dict[str, str]]:
    """The six steps with how far along each is, and each shot's keyframe state."""
    from . import guide, library
    sm = guide._read(os.path.join(d, "songmap.json"))
    got = guide._plan(d)
    shots = [s["id"] for sc in got[1]["scenes"] for s in sc.get("shots", [])][:MAX_SHOTS] if got else []
    jobs = (guide._read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
    video = {j.get("shot_id") for j in jobs if isinstance(j, dict) and j.get("kind", "video") != "image" and j.get("state") == "ready" and j.get("output")}
    keyframes = {}
    for sid, o in library.keyframe_options(d, shots).items() if shots else []:
        keyframes[sid] = "rendering" if o["active"] else "approved" if o["chosen"] else "choose" if any(not x["rejected"] for x in o["options"]) else "missing"
    lib = (guide._read(os.path.join(d, "project.json"), {}) or {}).get("library") or {}          # read as it is: library.load can bring an old project up to date, which is a write
    people = [i for i in lib.get("items") or [] if isinstance(i, dict) and i.get("kind") == "character" and not i.get("sheet")]
    rows = [("song", 1 if sm else 0, 1, False), ("plan", 1 if shots else 0, 1, False), ("references", sum(1 for p in people if p.get("files")), len(people), False),
            ("keyframes", sum(1 for v in keyframes.values() if v == "approved"), len(shots), True), ("video", sum(1 for s in shots if s in video), len(shots), True), ("export", 0, 1, False)]
    return [{"step": n, "done": a, "of": b, "costs_money": paid} for n, a, b, paid in rows], keyframes


def _next(steps: list[dict], keyframes: dict[str, str]) -> dict:
    at = next(s for s in steps if s["step"] == "export" or (s["step"] != "references" and s["done"] < max(s["of"], 1)))
    choose = [k for k, v in keyframes.items() if v == "choose"]
    if at["step"] == "song":
        return {"step": "song", "who": "filmmaker", "what": "Add the song. Everything is planned from it."}
    if at["step"] == "plan":
        return {"step": "plan", "who": "filmmaker", "what": "Press Direct My Video to plan every shot on the song. It is free."}
    if at["step"] == "keyframes":
        if choose:
            return {"step": "keyframes", "who": "filmmaker", "what": f"Choose a keyframe for {len(choose)} shot{'' if len(choose) == 1 else 's'} that {'has' if len(choose) == 1 else 'have'} one ready.", "shots": choose[:20]}
        return {"step": "keyframes", "who": "filmmaker", "what": "Press Generate all keyframes. The price is shown first. A keyframe costs cents and shows what is wrong before the video is paid for.",
                "shots": [k for k, v in keyframes.items() if v == "missing"][:20], "meanwhile": "You can check what each shot will be told (shot_prompt) and its 3D set (get_set_picture) before money is spent."}
    if at["step"] == "video":
        first = at["done"] == 0
        return {"step": "video", "who": "agent", "tools": ["missing_shots", "estimate_render", "render_shots"],
                "what": ("Ask for ONE shot first, as a test. " if first else "Ask for the shots that have no video yet. ") + "render_shots only files a request with its price; the filmmaker presses Apply."}
    return {"step": "export", "who": "agent", "tools": ["checkup", "export_check", "export_film"], "what": "Every shot has video. Check the film, then make the film file. Both are free."}


def path(d: str, waiting: list[str]) -> dict:
    from . import guide
    steps, keyframes = _steps(d)
    out = {"steps": steps, "next": _next(steps, keyframes), "waiting_for_the_filmmaker": waiting[:20]}
    tip = guide.tip(d)
    if tip:
        out["also_free"] = tip["text"]
    return out


def register(tool, waiting) -> None:
    @tool("whats_next", "Start here. Where the video is on its way from song to film, the one next step, who does it (you or the filmmaker) and with which tools, and which of your suggestions are still waiting for an answer.")
    def _whats_next(d, a):
        return path(d, waiting(d))
