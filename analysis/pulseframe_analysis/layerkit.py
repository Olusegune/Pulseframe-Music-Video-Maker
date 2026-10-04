"""Layer styles and lyric layers.

A **style** is how a layer looks and moves (colours, gradient, outline, shadow, size, scale, rotation, opacity, font, fade, movement, keyframes), saved under
a name for the whole computer (`~/.pulseframe/layer_styles.json`), so a title style made in one project can be applied in the next.

**Lyric layers** make one text layer for every lyric line in the song map, timed to the line, all in one group: kinetic lyrics. Making them again replaces the
group; removing it takes them all away. They are ordinary layers afterwards (edit, restyle, reorder, delete any of them).

  python -m pulseframe_analysis.layerkit <styles|save|apply|delete_style|lyrics|lyrics_remove> <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import uuid

from . import overlays as O

STYLES_PATH = os.path.join(os.path.expanduser("~"), ".pulseframe", "layer_styles.json")
MAX_STYLES = 100
GROUP = "lyrics:kinetic"
# what a style keeps; the first block means the same on any kind of layer, the second only on the same kind (a text size is not a picture width)
LOOK = ("color", "color2", "gradient", "angle", "stroke", "stroke_w", "shadow", "scale", "rotation", "opacity", "fade", "anim", "font", "keys")
SAME_KIND = ("size", "width", "height", "radius", "filled", "shape", "icon")
MOVES = ("fade", "rise", "drop", "slide_left", "slide_right", "zoom_in", "zoom_out", "pushin", "wipe", "typewriter", "bounce", "pop", "pulse")
Y = {"top": 0.14, "middle": 0.5, "bottom": 0.86}


def emit(**kw) -> None:
    try:
        print(json.dumps(kw), flush=True)
    except (OSError, ValueError):
        pass


def _read(path, default):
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
    for i in range(40):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if i == 39:
                raise
            time.sleep(0.05)


def _styles() -> list[dict]:
    got = _read(STYLES_PATH, {}).get("styles")
    return [s for s in (got if isinstance(got, list) else []) if isinstance(s, dict) and s.get("name")]


def list_styles() -> dict:
    return {"styles": [{"name": s["name"], "kind": s.get("kind", "text"), "saved": s.get("saved", 0), "has_keys": bool(s.get("look", {}).get("keys"))} for s in _styles()]}


def _name(raw) -> str:
    n = " ".join(str(raw or "").split())[:60]
    if not n:
        raise SystemExit("Give the style a name.")
    return n


def save_style(d: str, layer_id: str, name) -> dict:
    """Keep how this layer looks and moves under a name (the same name replaces the old style)."""
    n = _name(name)
    layer = next((o for o in O.load(d) if o.get("id") == layer_id), None)
    if not layer:
        raise SystemExit("That overlay isn't in the project.")
    look = {k: layer[k] for k in LOOK + SAME_KIND if layer.get(k) is not None}
    style = {"name": n, "kind": layer.get("kind", "text"), "look": look, "saved": int(time.time())}
    styles = [s for s in _styles() if s["name"].lower() != n.lower()]
    if len(styles) >= MAX_STYLES:
        raise SystemExit(f"You can keep {MAX_STYLES} styles at most. Delete one first.")
    styles.append(style)
    styles.sort(key=lambda s: s["name"].lower())
    _write(STYLES_PATH, {"schema": 1, "styles": styles})
    return list_styles()


def delete_style(name) -> dict:
    n = _name(name).lower()
    _write(STYLES_PATH, {"schema": 1, "styles": [s for s in _styles() if s["name"].lower() != n]})
    return list_styles()


def _look_for(style: dict, kind: str) -> dict:
    keep = LOOK + (SAME_KIND if style.get("kind") == kind else ())
    return {k: v for k, v in (style.get("look") or {}).items() if k in keep}


def apply_style(d: str, name, ids: list) -> dict:
    """Give these layers the saved style. Sizes carry over only between layers of the same kind; a font that is not available in this project is left out."""
    n = _name(name).lower()
    style = next((s for s in _styles() if s["name"].lower() == n), None)
    if not style:
        raise SystemExit("That style isn't saved.")
    if not isinstance(ids, list) or not ids:
        raise SystemExit("Choose a layer to style.")
    items = O.load(d)
    skipped_font = False
    for oid in ids:
        i = next((k for k, o in enumerate(items) if o.get("id") == oid), None)
        if i is None:
            raise SystemExit("That overlay isn't in the project.")
        patch = _look_for(style, items[i].get("kind", "text"))
        if patch.get("font"):
            try:
                from . import fonts
                fonts.check(d, patch["font"])
            except SystemExit:
                patch.pop("font")
                skipped_font = True
        items[i] = {**O._clean(d, patch, items[i]), "id": oid}
    O._save(d, items)
    return {"layers": O.resolve(d), "font_missing": skipped_font}


# ---------------------------------------------------------------- lyric layers

def _lines(d: str) -> list[dict]:
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    out = []
    for ln in sm.get("lyrics") or []:
        text = " ".join(str(ln.get("text") or "").split())
        if text and ln.get("start") is not None:
            start = float(ln["start"])
            out.append({"text": text, "start": start, "end": float(ln.get("end") if ln.get("end") is not None else start + 2.0)})
    return sorted(out, key=lambda x: x["start"])


def lyrics_layers(d: str, spec: dict) -> dict:
    """One text layer per lyric line, timed to the line. `style` (a saved name) or `from_layer` (a layer id) sets how they look; otherwise movement, position, size and colour."""
    lines = _lines(d)
    if not lines:
        raise SystemExit("This song has no timed lyric lines yet. Listen to the song with its lyrics first.")
    items = [o for o in O.load(d) if o.get("group") != GROUP]
    if len(items) + len(lines) > O.MAX_OVERLAYS:
        raise SystemExit(f"That would be {len(lines)} layers and the project would pass {O.MAX_OVERLAYS}. Remove some layers first.")
    look: dict = {}
    if spec.get("from_layer"):
        src = next((o for o in O.load(d) if o.get("id") == spec["from_layer"]), None)
        if not src:
            raise SystemExit("That overlay isn't in the project.")
        look = {k: src[k] for k in LOOK + ("size",) if src.get(k) is not None and k != "keys"}
    elif spec.get("style"):
        style = next((s for s in _styles() if s["name"].lower() == _name(spec["style"]).lower()), None)
        if not style:
            raise SystemExit("That style isn't saved.")
        look = {k: v for k, v in _look_for({**style, "kind": "text"}, "text").items() if k != "keys"}
    else:
        move = spec.get("anim", "typewriter")
        if move not in MOVES:
            raise SystemExit("Choose one of the movements in the list.")
        look = {"anim": move, "color": spec.get("color") or "#ffffff", "size": spec.get("size", 0.07), "shadow": True}
    pos = spec.get("position", "bottom")
    if pos not in Y:
        raise SystemExit("Choose top, middle or bottom.")
    lead, hold = 0.05, 0.25
    made = []
    for i, ln in enumerate(lines):
        start = max(0.0, ln["start"] - lead)
        end = ln["end"] + hold
        if i + 1 < len(lines):
            nxt = max(0.0, lines[i + 1]["start"] - lead)       # one line at a time: this one goes before the next arrives
            end = min(end, nxt)
            end = max(end, min(start + 0.6, nxt))              # long enough to read, unless the next line comes sooner
        else:
            end = max(end, start + 0.6)
        end = max(end, start + 0.2)
        text = ln["text"].upper() if spec.get("upper") else ln["text"]
        o = O._clean(d, {**look, "kind": "text", "text": text, "start": round(start, 3), "end": round(end, 3), "x": 0.5, "y": Y[pos], "group": GROUP})
        o["id"] = "ov_" + uuid.uuid4().hex[:8]
        made.append(o)
    O._save(d, items + made)
    from . import captions
    on = bool(captions.load(d).get("enabled"))
    return {"made": len(made), "layers": O.resolve(d), "captions_on": on}


def lyrics_remove(d: str) -> dict:
    items = O.load(d)
    keep = [o for o in items if o.get("group") != GROUP]
    O._save(d, keep)
    return {"removed": len(items) - len(keep), "layers": O.resolve(d)}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-layerkit")
    ap.add_argument("action", choices=["styles", "save", "apply", "delete_style", "lyrics", "lyrics_remove"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        if a.action == "styles":
            res = list_styles()
        elif a.action == "save":
            res = save_style(a.project, str(x.get("id") or ""), x.get("name"))
        elif a.action == "apply":
            res = apply_style(a.project, x.get("name"), x.get("ids"))
        elif a.action == "delete_style":
            res = delete_style(x.get("name"))
        elif a.action == "lyrics":
            res = lyrics_layers(a.project, x)
        else:
            res = lyrics_remove(a.project)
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
