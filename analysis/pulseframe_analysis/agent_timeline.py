"""Agent tools for B-roll, the timeline and the coverage plan (registered by agentapi.py at start-up).

Every tool calls the same engine function the app's B-roll sheet calls (timeline.py, coverage.py): one set of rules, locks and undo, not a second implementation. Write tools are proposals
in the default mode (the filmmaker applies them) and act at once only in apply mode; none of them renders, charges or sends anything. Text an agent writes (a description, a brief, a note) is
stored as data and is never run as an instruction. A proposal made against a timeline or plan that has since changed is marked stale and not applied.
"""
from __future__ import annotations

SRC = {"type": "string", "maxLength": 12, "description": "A B-roll shot name, like B01-01 (see list_clips or get_broll_source)."}
CLIP = {"type": "string", "maxLength": 12, "description": "A clip name, like C0003 (see list_clips)."}
TRACK = {"type": "string", "maxLength": 6, "description": "A track name, like T2 (see list_tracks)."}
SEC = {"type": "number", "minimum": 0, "maximum": 3600}
WHY = {"type": "string", "description": "Why, in a sentence, for the filmmaker to read."}
LOOK = {"opacity": {"type": "number", "minimum": 0, "maximum": 1}, "scale": {"type": "number", "minimum": 0.1, "maximum": 2}, "x": {"type": "number", "minimum": -1, "maximum": 1},
        "y": {"type": "number", "minimum": -1, "maximum": 1}, "fade_in": {"type": "number", "minimum": 0, "maximum": 30}, "fade_out": {"type": "number", "minimum": 0, "maximum": 30}}
INTERVAL = {"start": SEC, "end": SEC, "purpose": {"type": "string", "enum": ["performance", "broll", "graphics", "composite"]},
            "interpretation": {"type": "string", "enum": ["literal", "symbolic", "mixed"], "description": "How the lyrics are read here: what the words say, what they mean, or both."},
            "brief": {"type": "string", "maxLength": 600}, "camera": {"type": "string", "maxLength": 600}, "action": {"type": "string", "maxLength": 600}, "note": {"type": "string", "maxLength": 600},
            "assets": {"type": "array", "items": {"type": "string", "maxLength": 60}, "maxItems": 12}, "depends_on": {"type": "array", "items": {"type": "string", "maxLength": 60}, "maxItems": 12}}


def register(tool, ToolError) -> None:
    from . import coverage, timeline

    def go(fn, *a, **k):
        try:
            return fn(*a, **k)
        except SystemExit as e:               # the engine refuses in words; the agent is told the same words
            raise ToolError(str(e)) from None

    @tool("timeline_capabilities", "What this version can and cannot do with B-roll tracks, so a plan is made within it: frame rate, limits, what is not supported. Nothing is changed.")
    def _caps(d, a):
        return {"frame_rate": "24 frames per second only", "tracks": f"the main film plus up to {timeline.MAX_TRACKS - 1} B-roll tracks; a higher track covers a lower", "clips_per_timeline": timeline.MAX_CLIPS,
                "clip_looks": ["opacity", "scale", "x", "y", "fade_in", "fade_out"], "transitions": "fades only (no dissolve or wipe between clips)", "broll_sound": "per track, off by default",
                "minimum_clip_s": timeline.MIN_FRAMES / timeline.FPS, "spends_money": "never: making a take for a B-roll shot is done in the app with the price shown first",
                "not_supported": ["other frame rates", "live layered player in the app (Preview renders the real film)", "agent-made renders"]}

    @tool("list_tracks", "The tracks of the film: the main film and the B-roll tracks, with whether each picture is shown, solo, locked and whether its own sound is on.")
    def _tracks(d, a):
        return {"tracks": timeline.state(d)["tracks"]}

    @tool("list_clips", "Every B-roll clip: its track, source shot, start and length on the song in seconds, and whether its source has a take. Also the B-roll shots no clip uses.",
          {"track": TRACK})
    def _clips(d, a):
        st = timeline.state(d)
        cl = [c for c in st["clips"] if not a.get("track") or c["track"] == a["track"]]
        return {"clips": cl, "unused_sources": [s for s in st["sources"] if not s["used"]], "revision": st["revision"]}

    @tool("get_broll_source", "One B-roll shot: its direction, length, whether it has a take, and which clips use it. Changing it changes all of those clips.", {"source": SRC}, ["source"])
    def _src(d, a):
        s = timeline.source(d, a["source"])
        if not s:
            raise ToolError("There is no such B-roll shot.")
        st = timeline.state(d)
        return {"source": {k: s.get(k) for k in ("id", "name", "duration_seconds", "beats", "performers", "framing", "camera_movement", "lighting", "environment", "wardrobe", "emotion", "lens")},
                "used_by_clips": [c["id"] for c in st["clips"] if c["source"] == a["source"]], "take": next((c["take"] for c in st["clips"] if c["source"] == a["source"]), "no clip uses it")}

    @tool("model_inputs", "What would be sent to make a take of one B-roll shot: the prompt text and its length. The model, the references and the price are shown in the app's price sheet, not here. Nothing is sent.",
          {"source": SRC}, ["source"])
    def _inputs(d, a):
        s = timeline.source(d, a["source"])
        if not s:
            raise ToolError("There is no such B-roll shot.")
        return {"source": a["source"], "prompt": s.get("visual_prompt", ""), "seconds": s.get("duration_seconds"), "performers": s.get("performers", []),
                "not_shown_here": ["the model", "reference pictures", "the price"], "sends_anything": False}

    @tool("estimate_work", "What the B-roll in the film still needs, in counts, without a price: shots with no take, clips showing a slate, unused shots. The price of a take is shown in the app before any render.")
    def _estimate(d, a):
        st = timeline.state(d)
        no_take = sorted({c["source"] for c in st["clips"] if c["take"] != "ready"})
        return {"clips": len(st["clips"]), "sources": len(st["sources"]), "sources_needing_a_take": no_take, "clips_showing_a_slate": sum(1 for c in st["clips"] if c["take"] != "ready"),
                "unused_sources": [s["id"] for s in st["sources"] if not s["used"]], "price": "not computed here: made takes are priced and confirmed in the app", "spends_nothing": True}

    @tool("create_broll_source", "Add a B-roll shot (a description and a length) that is directed and made like any other shot. It is not placed on the film and nothing is rendered or charged.",
          {"name": {"type": "string", "maxLength": 60}, "description": {"type": "string", "maxLength": 1500}, "seconds": {"type": "number", "minimum": 0.5, "maximum": 30}, "reason": WHY},
          ["description"], tier="write")
    def _create(d, a):
        return go(timeline.add_source, d, a.get("name", ""), a["description"], a.get("seconds", 4.0))

    @tool("set_broll_direction", "Change a B-roll shot's direction. SOURCE-WIDE: every clip that uses this shot changes with it (the answer lists them). A locked shot is left alone.",
          {"source": SRC, "description": {"type": "string", "maxLength": 1500}, "framing": {"type": "string", "maxLength": 200}, "camera_movement": {"type": "string", "maxLength": 200},
           "lighting": {"type": "string", "maxLength": 200}, "environment": {"type": "string", "maxLength": 200}, "emotion": {"type": "string", "maxLength": 200}, "reason": WHY},
          ["source"], tier="write")
    def _dir(d, a):
        return go(timeline.set_source_direction, d, a["source"], **{k: v for k, v in a.items() if k not in ("source", "reason")})

    @tool("place_clip", "Put a B-roll shot on the song from a start time, for a length (default: its own), on a B-roll track (default T2). Clips on one track cannot overlap; a locked track refuses.",
          {"source": SRC, "at": SEC, "seconds": {"type": "number", "minimum": 0.25, "maximum": 30}, "track": TRACK, "reason": WHY}, ["source", "at"], tier="write")
    def _place(d, a):
        return go(timeline.place, d, a["source"], a["at"], a.get("seconds"), a.get("track", timeline.BROLL))

    @tool("move_clip", "Move a clip to a new start time on the song. A locked clip or track refuses.", {"clip": CLIP, "at": SEC, "reason": WHY}, ["clip", "at"], tier="write")
    def _move(d, a):
        return go(timeline.move, d, a["clip"], a["at"])

    @tool("trim_clip", "Trim a clip: seconds off the start and/or the end (negative lengthens, up to what the source holds). Only this clip changes.",
          {"clip": CLIP, "head": {"type": "number", "minimum": -30, "maximum": 30}, "tail": {"type": "number", "minimum": -30, "maximum": 30}, "reason": WHY}, ["clip"], tier="write")
    def _trim(d, a):
        return go(timeline.trim, d, a["clip"], a.get("head", 0), a.get("tail", 0))

    @tool("split_clip", "Cut a clip in two at a time on the song. Together the halves show exactly what the clip showed.", {"clip": CLIP, "at": SEC, "reason": WHY}, ["clip", "at"], tier="write")
    def _split(d, a):
        return go(timeline.split, d, a["clip"], a["at"])

    @tool("unplace_clip", "Take a clip off the timeline. The B-roll shot, its takes and approvals are kept; only the placement goes (undoable in the app).", {"clip": CLIP, "reason": WHY}, ["clip"], tier="write")
    def _unplace(d, a):
        return go(timeline.remove, d, a["clip"])

    @tool("set_clip_look", "How one clip looks: opacity, scale (1 fills the frame), x and y (fraction of the frame), fade in and out in seconds. Only this clip changes.",
          {"clip": CLIP, **LOOK, "reason": WHY}, ["clip"], tier="write")
    def _look(d, a):
        return go(timeline.set_clip, d, a["clip"], **{k: v for k, v in a.items() if k not in ("clip", "reason")})

    @tool("set_track_options", "A B-roll track's name, whether its picture is shown, solo, locked, and whether its own sound is on (mute false). Hiding a picture never silences the track or the song.",
          {"track": TRACK, "name": {"type": "string", "maxLength": 40}, "visible": {"type": "boolean"}, "solo": {"type": "boolean"}, "locked": {"type": "boolean"}, "mute": {"type": "boolean"},
           "gain_db": {"type": "number", "minimum": -30, "maximum": 12}, "reason": WHY}, ["track"], tier="write")
    def _topt(d, a):
        return go(timeline.set_track, d, a["track"], **{k: v for k, v in a.items() if k not in ("track", "reason")})

    @tool("get_coverage_plan", "The production brief and the coverage plan: for each stretch of the song, what is meant to be on screen (performance, B-roll, graphics or a composite), with its revision.")
    def _cget(d, a):
        return go(coverage.get, d)

    @tool("validate_coverage_plan", "Where the coverage plan and the film disagree: overlaps, unplanned stretches, B-roll intervals with no clip or with shots that have no take, and the work each implies. Free.")
    def _cval(d, a):
        return go(coverage.validate, d)

    @tool("set_production_brief", "Write or change the production brief (free text, kept as data) and how lyrics are read: literal, symbolic or mixed.",
          {"brief": {"type": "string", "maxLength": 4000}, "interpretation": {"type": "string", "enum": ["literal", "symbolic", "mixed"]}, "reason": WHY}, tier="write")
    def _brief(d, a):
        return go(coverage.set_brief, d, a.get("brief"), a.get("interpretation"))

    @tool("edit_coverage_interval", "Add, change or drop one interval of the coverage plan. To change or drop, give its id and the plan's revision you read: if the plan has changed since, nothing is changed.",
          {"action": {"type": "string", "enum": ["add", "update", "drop"]}, "id": {"type": "string", "maxLength": 8}, "base_revision": {"type": "integer", "minimum": 0, "maximum": 1000000}, **INTERVAL, "reason": WHY},
          ["action"], tier="write")
    def _cedit(d, a):
        f = {k: v for k, v in a.items() if k not in ("action", "id", "base_revision", "reason")}
        if a["action"] == "add":
            return go(coverage.add, d, **f)
        if "id" not in a:
            raise ToolError("Give the interval's id.")
        return go(coverage.update, d, a["id"], a.get("base_revision"), **f) if a["action"] == "update" else go(coverage.remove, d, a["id"])
