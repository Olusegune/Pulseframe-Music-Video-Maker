"""Creative presets: named bundles of settings Pulseframe already has (the film's look, its acting profile, the performance controls, how it is delivered, the frame shape), that can be stacked,
previewed before they are applied, undone, saved as your own and shared as a file. Ported by hand from FilmCrafter's preset engine (see docs/architecture/PORT_LEDGER.md) and made song-first:
a preset can say what kind of song it suits, and the app SUGGESTS (never applies) the ones that fit.

A preset is data, never code: a name, a type (production, treatment, performance, visual, delivery), the settings it carries, and the other presets it INCLUDES (a production preset stacks the
performance and delivery presets that suit it). The settings it can carry are exactly these, each checked when it is loaded:
  look        a look from the library (the film's visual style)                    -> project.json look.style (the film's look; a scene's or a shot's own look is never touched)
  acting      an acting profile (natural, restrained, expressive, dramatic, energetic) -> the project's performance default
  controls    performance controls (intensity, hesitation, movement, eye contact...)   -> the Performance Director's project-wide settings
  delivery    the export version to make (YouTube, vertical, square, cinema...)      -> advice kept in the preset record; the Export screen starts on it
  aspect      the shape pictures are made in from now on                              -> project.json aspect_ratio (only on your say-so once pictures exist)
Colour and editing presets are not here yet: they arrive with the Colour Studio and the editing foundation, and a preset that asks for them is refused rather than half applied.

RULES (what wins): the person's own choice beats every preset; a later preset in the stack beats an earlier one; a preset's own settings beat the ones it includes. Applying NEVER overwrites a
choice you already made: it is previewed first as a list (new, already so, or yours-and-different), and a different choice of yours is kept unless you tick it. Nothing is rendered, nothing is
regenerated, no provider is called and nothing is spent: only settings change. What an application changed is recorded so it can be undone, and an undo puts back only what is still as the
application left it. A preset never touches the song, a scene's or a shot's own look, or an approved picture or take. A project without a preset record behaves exactly as before.

Music genre informs SUGGESTIONS, not rules: a preset's `fits` says what tempo and energy it suits, `recommend` scores that against the song and gives the reason in words, and nothing is chosen for you.

  <project>/presets/state.json   {"schema": 1, "stack": [ids], "delivery", "applied": [...], "favorites": [...], "recent": [...], "mine": {id: preset}}

  python -m pulseframe_analysis.presets <action> <project> --data '{...}'
  actions: catalog | plan | apply | undo | save_mine | delete_mine | favorite | export | import_file | stack_get
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

from .acting import _num, _read, _txt, _write, emit
from .projectlock import writes
from .projectlock import replace_keeping_damaged

SCHEMA = 1
TYPES = ("production", "treatment", "performance", "visual", "delivery")
KEYS = ("look", "acting", "controls", "delivery", "aspect")
MAX_MINE, MAX_APPLIED, MAX_INCLUDES, MAX_DEPTH, MAX_FILE = 100, 30, 8, 3, 64 * 1024
FORMAT = "pulseframe.preset"
ACTIONS = ("catalog", "plan", "apply", "undo", "save_mine", "delete_mine", "favorite", "export", "import_file", "stack_get")
ASPECTS = ("2.39:1", "21:9", "16:9", "4:3", "1:1", "4:5", "3:4", "9:16", "9:21")          # the shell's own list (lib.rs ASPECTS); a test keeps the two in step
_ID = re.compile(r"^[a-z0-9][a-z0-9_\-]{1,59}$")
BUILTIN_FILE = os.path.join(os.path.dirname(__file__), "presets_builtin.json")
STATE_KEYS = ("delivery",)                      # settings that live in the preset record itself rather than in the project


# ---------------------------------------------------------------- where it lives

def root(d: str) -> str:
    return os.path.join(d, "presets")


def _path(d: str) -> str:
    return os.path.join(root(d), "state.json")


def builtin() -> dict[str, dict]:
    with open(BUILTIN_FILE, encoding="utf-8") as f:
        return {p["id"]: p for p in json.load(f)["presets"]}


# ---------------------------------------------------------------- checking a setting

def clean_settings(raw) -> dict:
    """The settings of a preset made safe: only the known keys, each valid; SystemExit with a plain reason when a value is wrong, so a bad file says so."""
    raw = raw if isinstance(raw, dict) else {}
    out: dict = {}
    if "look" in raw:
        from . import render
        lid = _txt(raw["look"], 60)
        if lid == "auto" or lid not in render.styles():
            raise SystemExit(f"The look \"{lid}\" is not one of Pulseframe's looks.")
        out["look"] = lid
    if "acting" in raw:
        from . import performance
        if raw["acting"] not in performance.PROFILES:
            raise SystemExit("That acting profile is not one of the choices.")
        out["acting"] = raw["acting"]
    if "controls" in raw:
        from . import performance_craft as craft
        if isinstance(raw["controls"], dict) and raw["controls"].get("dance") == "on":
            raise SystemExit("A preset cannot switch dancing on for every shot: dancing is only ever asked for, shot by shot.")
        k = craft.clean_knobs(raw["controls"])
        if k:
            out["controls"] = k
    if "delivery" in raw:
        from . import export
        dv = raw["delivery"] if isinstance(raw["delivery"], dict) else {}
        if dv.get("export") not in export.PRESETS or dv.get("export") == "preview":
            raise SystemExit("That delivery version is not one Pulseframe makes.")
        out["delivery"] = {"export": dv["export"]}
    if "aspect" in raw:
        if raw["aspect"] not in ASPECTS:
            raise SystemExit("That frame shape is not one of the choices.")
        out["aspect"] = raw["aspect"]
    for k in raw:
        if k not in KEYS:
            raise SystemExit(f"This preset sets \"{k}\", which Pulseframe cannot apply yet. Colour and editing presets arrive in a later release.")
    return out


def _fits(raw) -> dict:
    """What kind of song a preset suits (advice only): a tempo range and an energy band."""
    raw = raw if isinstance(raw, dict) else {}
    out: dict = {}
    bpm = raw.get("bpm")
    if isinstance(bpm, list) and len(bpm) == 2 and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in bpm):
        lo, hi = sorted((_num(bpm[0], 60, 30, 300), _num(bpm[1], 120, 30, 300)))
        out["bpm"] = [round(lo), round(hi)]
    if raw.get("energy") in ("low", "mid", "high"):
        out["energy"] = raw["energy"]
    return out


def clean_preset(raw, known: set[str] | None = None) -> dict:
    """A whole preset made safe (used for imports and your own). Raises SystemExit with a plain reason."""
    if not isinstance(raw, dict):
        raise SystemExit("This is not a preset.")
    pid = str(raw.get("id", ""))
    if not _ID.match(pid):
        raise SystemExit("A preset's id is lower-case letters, digits, - and _ (2 to 60 characters).")
    typ = raw.get("type")
    if typ not in TYPES and typ != "custom":
        raise SystemExit("That kind of preset is not one Pulseframe knows.")
    name = _txt(raw.get("name"), 60)
    if not name:
        raise SystemExit("A preset needs a name.")
    inc = [x for x in (raw.get("includes") if isinstance(raw.get("includes"), list) else []) if isinstance(x, str) and _ID.match(x)][:MAX_INCLUDES]
    if known is not None and any(i not in known for i in inc):
        raise SystemExit("This preset includes another preset that is not here: " + ", ".join(i for i in inc if i not in known)[:120] + ".")
    ver = raw.get("version")
    return {"id": pid, "type": typ, "group": _txt(raw.get("group"), 30) or ("Mine" if typ == "custom" else typ.capitalize()), "name": name, "description": _txt(raw.get("description"), 300),
            "use": _txt(raw.get("use"), 200), "version": ver if isinstance(ver, int) and not isinstance(ver, bool) and 1 <= ver <= 999 else 1, "thumbnail": None, "includes": inc,
            "settings": clean_settings(raw.get("settings")), "fits": _fits(raw.get("fits")),
            "complexity": raw.get("complexity") if isinstance(raw.get("complexity"), int) and not isinstance(raw.get("complexity"), bool) and 1 <= raw["complexity"] <= 5 else 1}


# ---------------------------------------------------------------- the project's own record

def parse_state(s) -> dict:
    """The preset record made safe, from whatever was read."""
    s = s if isinstance(s, dict) else {}
    if isinstance(s.get("schema"), int) and not isinstance(s.get("schema"), bool) and s["schema"] > SCHEMA:
        raise SystemExit("This project's preset record was made by a newer Pulseframe. Update Pulseframe to open it; nothing has been changed.")
    mine = {}
    for k, v in (s.get("mine") if isinstance(s.get("mine"), dict) else {}).items():
        try:
            mine[str(k)] = clean_preset(v)
        except SystemExit:
            continue                                        # a damaged preset of yours is left out, not fatal
    ids = lambda x: [i for i in (x if isinstance(x, list) else []) if isinstance(i, str)][:200]       # noqa: E731
    dv = s.get("delivery")
    try:
        delivery = clean_settings({"delivery": dv}).get("delivery") if isinstance(dv, dict) else None
    except SystemExit:
        delivery = None
    return {"schema": SCHEMA, "stack": ids(s.get("stack")), "delivery": delivery, "applied": [a for a in (s.get("applied") if isinstance(s.get("applied"), list) else []) if isinstance(a, dict)][-MAX_APPLIED:],
            "favorites": ids(s.get("favorites")), "recent": ids(s.get("recent"))[-12:], "mine": mine}


def load_state(d: str) -> dict:
    return parse_state(_read(_path(d), {}))


@writes
def _write_state(d: str, change) -> dict:
    os.makedirs(root(d), exist_ok=True)
    cur = load_state(d)
    change(cur)
    _write(_path(d), cur)
    return load_state(d)


# ---------------------------------------------------------------- the catalog and the stack

def all_presets(d: str | None) -> dict[str, dict]:
    out = builtin()
    if d:
        for k, v in load_state(d)["mine"].items():
            if k not in out:
                out[k] = {**v, "mine": True}
    return out


def expand(presets: dict[str, dict], ids: list[str]) -> list[str]:
    """The order settings are laid down in: each preset's included presets first, then the preset itself, later ones after earlier ones. A preset that includes itself, or goes deeper than three
    levels, is refused."""
    order: list[str] = []

    def visit(pid: str, depth: int, trail: tuple):
        if pid not in presets:
            raise SystemExit(f"The preset \"{pid}\" is not here.")
        if pid in trail:
            raise SystemExit("A preset cannot include itself.")
        if depth > MAX_DEPTH:
            raise SystemExit("Presets include presets too deeply.")
        for inc in presets[pid].get("includes", []):
            visit(inc, depth + 1, trail + (pid,))
        if pid not in order:
            order.append(pid)
    for i in ids:
        visit(i, 0, ())
    return order


def resolve(presets: dict[str, dict], ids: list[str]) -> dict:
    """The settings the stack asks for, key by key, with which preset asked: {key: {value, by}}. A later preset wins over an earlier one."""
    out: dict = {}
    for pid in expand(presets, ids):
        for k, v in presets[pid].get("settings", {}).items():
            if k in KEYS:
                out[k] = {"value": v, "by": pid}
    return out


# ---------------------------------------------------------------- what the project has now

def _project(d: str) -> dict:
    p = _read(os.path.join(d, "project.json"), {})
    return p if isinstance(p, dict) else {}


def _has_pictures(d: str) -> bool:
    jobs = (_read(os.path.join(d, "jobs.json"), {"jobs": []}) or {}).get("jobs", [])
    return any(isinstance(j, dict) and j.get("kind") == "image" and j.get("state") == "ready" for j in jobs)


def current(d: str) -> dict:
    """The project's present choice for each key: {key: {"value": ..., "set": bool}}. `set` is whether the person has made a choice (an automatic default is not one)."""
    from . import performance, performance_director as pd
    st = load_state(d)
    p = _project(d)
    look = p.get("look") if isinstance(p.get("look"), dict) else {}
    style = look.get("style") if isinstance(look.get("style"), str) else "auto"
    perf = performance.settings(p)
    controls = pd.load(d)["overrides"]["project"]
    return {"look": {"value": style, "set": style not in ("auto", "", "custom")},
            "aspect": {"value": p.get("aspect_ratio") or "16:9", "set": _has_pictures(d)},
            "acting": {"value": perf["default"], "set": perf["default"] != performance.DEFAULT},        # "natural" is where every project starts, so it is not a choice you made
            "controls": {"value": controls, "set": bool(controls)},
            "delivery": {"value": st["delivery"], "set": st["delivery"] is not None}}


def plan(d: str, stack: list[str], replace: list[str] | None = None) -> dict:
    """What applying this stack would do, key by key, WITHOUT doing anything: {changes: [{key, status, now, to, by}], stack, notes}.
    status: new (nothing chosen yet), same (already so), yours (you chose something different: kept unless you replace it), replace (you asked to replace it)."""
    presets = all_presets(d)
    want = resolve(presets, stack)
    now = current(d)
    replace = set(replace or [])
    changes, notes = [], []
    for k in KEYS:
        if k not in want:
            continue
        v, by = want[k]["value"], want[k]["by"]
        cur = now[k]
        st = "same" if cur["value"] == v else "new" if not cur["set"] else "replace" if k in replace else "yours"
        changes.append({"key": k, "status": st, "now": cur["value"], "to": v, "by": by, "set": cur["set"]})
    if any(c["key"] == "aspect" and c["status"] in ("yours", "replace") for c in changes):
        notes.append("This project already has pictures made in its current shape. Changing the shape only affects pictures made from now on; the ones you have stay as they are.")
    if any(c["key"] == "look" and c["status"] in ("new", "replace") for c in changes):
        notes.append("This changes the film's look for pictures and videos made from now on. Pictures and takes already made stay as they are, and a scene or shot with its own look keeps it.")
    notes.append("Nothing is regenerated, no provider is called and nothing is spent: only settings change, and every change can be undone.")
    return {"stack": stack, "order": expand(presets, stack), "changes": changes, "notes": notes}


# ---------------------------------------------------------------- applying and undoing

@writes
def _put_project(d: str, change) -> None:
    p = _project(d)
    change(p)
    _write(os.path.join(d, "project.json"), p)


@writes
def _set(d: str, key: str, value) -> None:
    from . import performance, performance_director as pd
    if key == "look":
        def f(p):
            look = dict(p["look"]) if isinstance(p.get("look"), dict) else {}
            look["style"] = value
            p["look"] = look
        _put_project(d, f)
    elif key == "aspect":
        _put_project(d, lambda p: p.__setitem__("aspect_ratio", value))
    elif key == "acting":
        performance.set_(d, {"default": value})
    elif key == "controls":
        s = pd.load(d)
        s["overrides"]["project"] = value if isinstance(value, dict) else {}
        pd.save(d, s)
    # delivery lives in the preset record itself (below)


def _unset(d: str, key: str, before) -> None:
    from . import performance
    if key == "acting" and (before is None or before == performance.DEFAULT):
        def f(p):
            perf = p.get("performance") if isinstance(p.get("performance"), dict) else {}
            perf.pop("default", None)
            if any(perf.values()):                      # what is left is only empty groups: put the project back to how it was before, with no performance block at all
                p["performance"] = perf
            else:
                p.pop("performance", None)
        _put_project(d, f)
    elif key == "look" and before is None:
        _set(d, "look", "auto")
    elif key == "controls" and before is None:
        _set(d, "controls", {})
    else:
        _set(d, key, before)


def apply(d: str, stack: list[str], replace: list[str] | None = None) -> dict:
    pl = plan(d, stack, replace)
    todo = [c for c in pl["changes"] if c["status"] in ("new", "replace")]
    done = []
    for c in todo:
        k = c["key"]
        before = c["now"] if c.get("set") else None
        if k not in STATE_KEYS:
            _set(d, k, c["to"])
        done.append({"key": k, "before": before, "after": c["to"], "by": c["by"], "was_set": bool(c.get("set"))})
    kept = [c["key"] for c in pl["changes"] if c["status"] == "yours"]

    def change(cur):
        for x in done:
            if x["key"] in STATE_KEYS:
                cur[x["key"]] = x["after"]
        cur["stack"] = [s for s in stack if isinstance(s, str)][:20]
        cur["recent"] = ([r for r in cur["recent"] if r not in stack] + stack)[-12:]
        cur["applied"] = (cur["applied"] + [{"at": int(time.time()), "stack": cur["stack"], "changes": done, "kept": kept}])[-MAX_APPLIED:]
    _write_state(d, change)
    return {"changed": [x["key"] for x in done], "kept": kept, "same": [c["key"] for c in pl["changes"] if c["status"] == "same"], "plan": pl}


def undo(d: str) -> dict:
    """Put back what the last application changed, but only where it is still as that application left it (a choice you made since is not touched)."""
    st = load_state(d)
    if not st["applied"]:
        raise SystemExit("There is nothing to undo.")
    last = st["applied"][-1]
    now = current(d)
    restored, skipped = [], []
    for x in reversed(last["changes"]):
        k = x["key"]
        if now.get(k, {}).get("value") != x["after"]:
            skipped.append(k)
            continue
        if k not in STATE_KEYS:
            _unset(d, k, x["before"])
        restored.append(k)

    def change(c):
        for k in restored:
            if k in STATE_KEYS:
                c[k] = next(x["before"] for x in last["changes"] if x["key"] == k)
        c["applied"] = c["applied"][:-1]
    _write_state(d, change)
    return {"restored": restored, "kept_as_changed_since": skipped}


# ---------------------------------------------------------------- suggestions from the song (advice only, never applied)

def song_features(d: str) -> dict:
    """What the song is like, in the few numbers a suggestion needs: tempo, and how energetic it is overall (low, mid or high). Empty when the song has not been listened to."""
    sm = _read(os.path.join(d, "songmap.json"), {})
    sm = sm if isinstance(sm, dict) else {}
    out: dict = {}
    bpm = _num(sm.get("bpm"), 0.0, 0.0, 400.0)
    if bpm:
        out["bpm"] = round(bpm)
    es = [_num(s.get("energy"), -1.0, -1.0, 10.0) for s in sm.get("sections") or [] if isinstance(s, dict)]
    es = [e for e in es if e >= 0]
    if es:
        mean = sum(es) / len(es)
        out["energy"] = "low" if mean < 4 else "mid" if mean < 7 else "high"
        out["energy_mean"] = round(mean, 1)
    return out


def recommend(d: str | None, presets: dict[str, dict] | None = None) -> dict[str, dict]:
    """{preset id: {score, why}} for the presets that say what song they suit (`fits`), scored against the song. Pure advice: it reads, and never applies anything. Energy counts for more
    than tempo, because a fast song can be a quiet one."""
    f = song_features(d) if d else {}
    if not f:
        return {}
    out: dict = {}
    for pid, p in (presets or all_presets(d)).items():
        fit = p.get("fits") or {}
        if not fit:
            continue
        score, why = 0, []
        if fit.get("energy") and f.get("energy"):
            if fit["energy"] == f["energy"]:
                score += 2
                why.append(f"the song's energy is {f['energy']}")
            elif {fit["energy"], f["energy"]} == {"low", "high"}:
                score -= 1
        if fit.get("bpm") and f.get("bpm"):
            lo, hi = fit["bpm"]
            if lo <= f["bpm"] <= hi:
                score += 1
                why.append(f"{f['bpm']} BPM is in its range")
        if score > 0:
            text = " and ".join(why) + "."
            out[pid] = {"score": score, "why": text[0].upper() + text[1:]}           # not .capitalize(): that would turn "BPM" into "bpm"
    return out


# ---------------------------------------------------------------- yours, favourites, files

def _styles() -> dict:
    from . import render
    return render.styles()


def catalog(d: str | None) -> dict:
    """Everything the library screen shows. With no project (browsing before a song) it lists the built-in presets and suggests nothing."""
    st = load_state(d) if d else parse_state({})
    ps = all_presets(d)
    rec = recommend(d, ps)
    rows = [{**{k: p.get(k) for k in ("id", "type", "group", "name", "description", "use", "version", "thumbnail", "includes", "settings", "fits", "complexity")}, "mine": bool(p.get("mine")),
             "favorite": p["id"] in st["favorites"], "recent": p["id"] in st["recent"], "in_stack": p["id"] in st["stack"], "suggested": rec.get(p["id"])} for p in ps.values()]
    return {"presets": rows, "stack": st["stack"], "types": list(TYPES), "applied": len(st["applied"]), "current": current(d) if d else None, "song": song_features(d) if d else {}, "has_project": bool(d),
            "look_names": {k: v.get("name", k) for k, v in _styles().items()}}


def save_mine(d: str, name: str, stack: list[str] | None = None) -> dict:
    """Keep your own preset: the settings of a stack you name, or, with no stack, of the choices the project has made now."""
    nm = _txt(name, 60)
    if not nm:
        raise SystemExit("Give the preset a name.")
    if stack:
        settings = {k: v["value"] for k, v in resolve(all_presets(d), stack).items()}
    else:
        settings = {k: v["value"] for k, v in current(d).items() if v["set"] and k != "aspect"}
    if not settings:
        raise SystemExit("There is nothing chosen to keep yet.")
    base = re.sub(r"[^a-z0-9]+", "-", nm.lower()).strip("-")[:40] or "mine"
    pid, n = f"mine-{base}", 2
    ps = all_presets(d)
    while pid in ps:
        pid, n = f"mine-{base}-{n}", n + 1
    p = clean_preset({"id": pid, "type": "custom", "name": nm, "description": "Your own preset.", "settings": settings})

    def change(cur):
        if len(cur["mine"]) >= MAX_MINE:
            raise SystemExit("You have kept as many presets as Pulseframe holds. Delete one first.")
        cur["mine"][pid] = p
    _write_state(d, change)
    return {"saved": pid, "catalog": catalog(d)}


def delete_mine(d: str, pid: str) -> dict:
    if pid not in load_state(d)["mine"]:
        raise SystemExit("That is not one of your own presets.")

    def change(cur):
        cur["mine"].pop(pid, None)
        cur["favorites"] = [f for f in cur["favorites"] if f != pid]
        cur["stack"] = [s for s in cur["stack"] if s != pid]
    _write_state(d, change)
    return catalog(d)


def favorite(d: str, pid: str, on: bool) -> dict:
    if pid not in all_presets(d):
        raise SystemExit("That preset is not here.")

    def change(cur):
        cur["favorites"] = [f for f in cur["favorites"] if f != pid] + ([pid] if on else [])
    _write_state(d, change)
    return catalog(d)


def export_preset(d: str, pid: str, path: str) -> dict:
    """Write one preset as a file you can share (settings only: no paths, no pictures, no keys)."""
    p = all_presets(d).get(pid)
    if not p:
        raise SystemExit("That preset is not here.")
    dest = os.path.abspath(str(path or ""))
    if not dest.lower().endswith(".json") or not os.path.isdir(os.path.dirname(dest)):
        raise SystemExit("Choose a .json file to save it as, in a folder that exists.")
    own = {k: p[k] for k in ("id", "type", "group", "name", "description", "use", "version", "complexity", "fits") if k in p}
    own["includes"] = []                                       # a shared file carries its own settings, so it never needs another file to make sense
    own["settings"] = {k: v["value"] for k, v in resolve(all_presets(d), [pid]).items()}
    tmp = f"{dest}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"format": FORMAT, "schema": SCHEMA, "preset": own}, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, dest)
    return {"path": dest, "preset": pid}


def import_file(d: str, path: str) -> dict:
    p = os.path.realpath(str(path or ""))
    if not p.lower().endswith(".json") or not os.path.isfile(p):
        raise SystemExit("Choose a preset file (.json).")
    if os.path.getsize(p) > MAX_FILE:
        raise SystemExit("This file is too large to be a preset.")
    try:
        data = json.loads(open(p, encoding="utf-8-sig").read())
    except (OSError, ValueError):
        raise SystemExit("This file is not a preset file.")
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        raise SystemExit("This is not a Pulseframe preset file.")
    if isinstance(data.get("schema"), int) and data["schema"] > SCHEMA:
        raise SystemExit("This preset was made by a newer Pulseframe. Update Pulseframe to use it.")
    raw = data.get("preset") if isinstance(data.get("preset"), dict) else {}
    name = _txt(raw.get("name"), 60) or "Imported preset"
    ps = all_presets(d)
    pid = "mine-" + (re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40] or "imported")
    base, n = pid, 2
    while pid in ps:
        pid, n = f"{base}-{n}", n + 1
    clean = clean_preset({**raw, "id": pid, "type": "custom", "name": name, "includes": [], "description": raw.get("description") or "Imported."})
    if not clean["settings"]:
        raise SystemExit("This preset sets nothing Pulseframe can use.")

    def change(cur):
        if len(cur["mine"]) >= MAX_MINE:
            raise SystemExit("You have kept as many presets as Pulseframe holds. Delete one first.")
        cur["mine"][pid] = clean
    _write_state(d, change)
    return {"imported": pid, "name": name, "catalog": catalog(d)}


def stack_get(d: str) -> dict:
    st = load_state(d)
    return {"stack": st["stack"], "order": expand(all_presets(d), st["stack"]) if st["stack"] else [], "applied": st["applied"][-5:]}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-presets")
    ap.add_argument("action", choices=["catalog", "plan", "apply", "undo", "save_mine", "delete_mine", "favorite", "export", "import_file", "stack_get"])      # a literal list: the shell's allow-list is checked against it
    ap.add_argument("project", nargs="?", default="")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    try:
        x = json.loads(a.data)
        x = x if isinstance(x, dict) else {}
        d, act = (a.project or None), a.action
        if act != "catalog" and not d:
            raise SystemExit("Open a project first.")
        stack = [s for s in (x.get("stack") if isinstance(x.get("stack"), list) else []) if isinstance(s, str)][:20]
        if act == "catalog":
            res = catalog(d)
        elif act == "plan":
            res = plan(d, stack, x.get("replace"))
        elif act == "apply":
            res = apply(d, stack, x.get("replace"))
        elif act == "undo":
            res = undo(d)
        elif act == "save_mine":
            res = save_mine(d, str(x.get("name", "")), stack or None)
        elif act == "delete_mine":
            res = delete_mine(d, str(x.get("id", "")))
        elif act == "favorite":
            res = favorite(d, str(x.get("id", "")), bool(x.get("on")))
        elif act == "export":
            res = export_preset(d, str(x.get("id", "")), str(x.get("path", "")))
        elif act == "import_file":
            res = import_file(d, str(x.get("path", "")))
        else:
            res = stack_get(d)
        emit(event="result", data=res)
        return 0
    except SystemExit as e:
        emit(event="error", message=str(e))
        return 1
    except Exception as e:
        emit(event="error", message=f"{type(e).__name__}: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
