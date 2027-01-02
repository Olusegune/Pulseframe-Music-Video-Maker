"""What PulseFrame tells the shared set code (`setkit`) about itself: what a project is, its shots, how its files are read and saved. The package asks for nothing else from the app."""
from __future__ import annotations

import json
import os

from .library import _plan_shot_ids as shot_ids, _write, fit_to_model      # noqa: F401

WORK = "project"
CHOOSE_PICTURE = "Choose a picture file."
NO_SETS = "This folder is not a project, so it has no sets."


def read_json(path: str, default=None, *, check=None):
    """A missing file is the default. A damaged one stops here, so it is never taken for an empty one and written over."""
    try:
        with open(path, encoding="utf-8-sig") as f:
            data = json.load(f)
    except FileNotFoundError:
        return default
    except (OSError, ValueError, RecursionError):
        raise SystemExit(f"{os.path.basename(path)} could not be read, so nothing was changed. Restore the project from a backup and try again.")
    if check is not None and not check(data):
        raise SystemExit(f"{os.path.basename(path)} is not in a form this version understands. It was left as it is.")
    return data


def write_json(path: str, data, *, backup: bool = True) -> None:
    _write(path, data)


def update_json(path: str, change, default) -> None:
    _write(path, change(read_json(path, default)))


def check(d: str) -> None:
    if not isinstance(read_json(os.path.join(d, "project.json")), dict):
        raise SystemExit("That folder is not a project.")


def home(rd: str) -> str | None:
    return os.path.abspath(rd) if os.path.isfile(os.path.join(rd, "project.json")) else None


def _plan(rd: str) -> dict:
    """The film's shot plan as pictures are made from it. None yet, or one that can't be read, is an empty one: a set is still worth drawing."""
    from .render import _load_plan
    try:
        return _load_plan(rd)[1] or {}
    except (SystemExit, OSError, ValueError, KeyError):
        return {}


def people(rd: str, shot: str) -> list[str]:
    """The names of the people in a shot."""
    return next(([str(n) for n in s.get("performers") or []] for sc in _plan(rd).get("scenes") or [] for s in sc.get("shots") or [] if s.get("id") == shot), [])


def cast(d: str) -> list[str]:
    """Everyone in the film by name, for choosing who stands in a set."""
    plan = _plan(d)
    names = [c.get("name") for c in plan.get("characters") or [] if isinstance(c, dict)] + [n for sc in plan.get("scenes") or [] for s in sc.get("shots") or [] for n in s.get("performers") or []]
    return list(dict.fromkeys(str(n) for n in names if n))[:60]


def picture_source(d: str, data: dict) -> None:
    return None                                   # no cutout studio here: a picture comes from a file


def plain(e: Exception) -> str:
    return f"The set could not be worked on ({type(e).__name__}: {str(e)[:200]}). Nothing was lost; try again."


def ask_brain(system: str, message: str, schema: dict, name: str) -> dict:
    """One question to the AI brain chosen in Settings, answered in the form of `schema`."""
    from .director import DEFAULT_MODEL, openai_error, resolve_model
    from .llm import client
    try:
        c = client()
        r = c.responses.create(model=resolve_model(c, DEFAULT_MODEL), input=[{"role": "system", "content": system}, {"role": "user", "content": message}],
                               text={"format": {"type": "json_schema", "name": name, "schema": schema, "strict": True}})
        return json.loads(r.output_text)
    except Exception as e:
        raise SystemExit(openai_error(e)) from None
