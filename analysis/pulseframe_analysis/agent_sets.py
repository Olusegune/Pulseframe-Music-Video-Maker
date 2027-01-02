"""Agent tools for 3D sets (registered by agentapi.py): the same free, local actions the 3D sets window has. Looking changes nothing; a change is one step to undo, and is only suggested unless the
filmmaker lets agents act. No tool here takes a file path, renders with a provider or charges."""
from __future__ import annotations

SET = {"type": "string", "maxLength": 20, "description": "The set's id, from list_sets."}
SIZE = [768, 432]


def register(tool, ToolError) -> None:
    from .setkit import arrange as A, worldlock as WL

    @tool("list_sets", "The project's 3D sets: rooms with real positions and cameras that shots can be seen from.")
    def _list(d, a):
        return {"sets": [{k: s.get(k) for k in ("id", "name", "version", "locked")} for s in WL.list_sets(d)["sets"]]}

    @tool("get_set", "One 3D set in words and metres: the room, who and what stands where, the cameras, which shot uses which, and what moves during the story.", {"set": SET}, ["set"])
    def _get(d, a):
        return A.describe(d, a["set"])

    @tool("get_set_picture", "Look at a 3D set through one of its cameras: returns a picture of it. People are plain coloured figures. Use it before and after a change. Free.",
          {"set": SET, "camera": {"type": "string", "maxLength": 64, "description": "A camera's id or name. The first one if left out."}, "shot": {"type": "string", "format": "shot", "description": "See it as it stands in this shot."}}, ["set"])
    def _see(d, a):
        s = WL._load(d, a["set"])
        cam = A._find(s, a["camera"], ("cameras",))[1]["id"] if a.get("camera") else None
        v = WL.render(d, a["set"], {"camera": cam, "people": True, "size": SIZE, "shot": a.get("shot")}, s, "agent/set-view.png")
        return {"picture": v["file"], "camera": v["camera"], "warnings": v["warnings"]}

    @tool("arrange_set", "Change what stands in a 3D set, or its cameras. " + A.HOW, {"set": SET, "steps": A.STEPS, "reason": {"type": "string"}}, ["set", "steps"], tier="write")
    def _arrange(d, a):
        r = A.arrange(d, a["set"], {"steps": a["steps"]})
        return {"done": [A.in_words(c) for c in r["changes"]], "in_the_same_spot": r["inside"], "version": r["version"]}


def try_out(d: str, args: dict) -> dict:
    """What an arrange_set suggestion would do, worked out without changing anything. Raises SystemExit when it can't be done."""
    from .setkit import arrange as A
    p = A.preview(d, args["set"], {"steps": args["steps"]})
    if not p["changes"]:
        raise SystemExit("It is already like that, so there is nothing to suggest.")
    return p


def says(d: str, args: dict, waiting: bool) -> str:
    from .setkit import arrange as A, worldlock as WL
    try:
        name = WL._load(d, args["set"])["name"]
        return f"{name}: " + "; ".join(A.in_words(c) for c in try_out(d, args)["changes"]) if waiting else f"A change to {name}"
    except (SystemExit, KeyError, TypeError):
        return "A change to a 3D set that can no longer be made"
