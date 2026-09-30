"""Local Model Manager: what runs on this computer, and getting the right models.

Ollama: installed models with their size, download (pull) and remove, and which one plans / sees.
LM Studio: loaded models (downloads happen in LM Studio itself). ComfyUI: server, GPU and workflows.
Everything here is local; downloads come from Ollama's own library through the Ollama app.

  python -m pulseframe_analysis.localmodels <action> --data '{...}'   actions: status | pull | delete | use
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

import requests

_NOWIN = 0x08000000 if sys.platform == "win32" else 0
OLLAMA = "http://127.0.0.1:11434"
LMSTUDIO = "http://127.0.0.1:1234/v1"
RECOMMENDED = [   # tested sizes that fit an ordinary 8–16 GB GPU or run slowly on CPU
    {"name": "qwen2.5vl:7b", "role": "both", "size_gb": 6.0, "why": "Plans and sees: directions, Director, keyframe and continuity checks."},
    {"name": "gemma3:12b", "role": "both", "size_gb": 8.1, "why": "Strong writing, and it can see images."},
    {"name": "llama3.1:8b", "role": "planning", "size_gb": 4.9, "why": "Fast planning and writing; can't see images."},
    {"name": "llava:7b", "role": "vision", "size_gb": 4.7, "why": "Small vision model for checks only."},
]
VISION_HINT = ("vl", "llava", "vision", "gemma3", "minicpm-v", "moondream", "pixtral")


def emit(**kw) -> None:
    try:
        print(json.dumps(kw), flush=True)
    except (OSError, ValueError):   # the app went away: nobody to tell
        pass


def _ollama() -> dict:
    try:
        r = requests.get(OLLAMA + "/api/tags", timeout=3)
        r.raise_for_status()
        models = [{"name": m["name"], "size_gb": round(m.get("size", 0) / 1e9, 1),
                   "vision": any(h in m["name"].lower() for h in VISION_HINT),
                   "family": (m.get("details") or {}).get("family"), "params": (m.get("details") or {}).get("parameter_size")}
                  for m in r.json().get("models", [])]
        return {"running": True, "models": sorted(models, key=lambda m: m["name"])}
    except (requests.RequestException, ValueError):
        return {"running": False, "models": []}


def _lmstudio() -> dict:
    try:
        r = requests.get(LMSTUDIO + "/models", timeout=3)
        r.raise_for_status()
        return {"running": True, "models": [{"name": m["id"], "vision": any(h in m["id"].lower() for h in VISION_HINT)}
                                            for m in r.json().get("data", [])]}
    except (requests.RequestException, ValueError):
        return {"running": False, "models": []}


def _lms() -> str | None:
    p = os.path.join(os.path.expanduser("~"), ".lmstudio", "bin", "lms.exe" if sys.platform == "win32" else "lms")
    return p if os.path.exists(p) else None


def _installed() -> dict:
    local = os.environ.get("LOCALAPPDATA", os.path.join(os.path.expanduser("~"), "AppData", "Local"))
    pf = os.environ.get("ProgramFiles", "C:\\Program Files")
    ollama = next((p for p in (os.path.join(local, "Programs", "Ollama", "ollama app.exe"), os.path.join(pf, "Ollama", "ollama app.exe"),
                               "/Applications/Ollama.app") if os.path.exists(p)), None)
    lmstudio = next((p for p in (os.path.join(pf, "LM Studio", "LM Studio.exe"), os.path.join(local, "Programs", "LM Studio", "LM Studio.exe"),
                                 os.path.join(local, "Programs", "lm-studio", "LM Studio.exe"), "/Applications/LM Studio.app") if os.path.exists(p)), None)
    return {"ollama": ollama, "lmstudio": lmstudio, "lms": _lms()}


def start(which: str) -> dict:
    """Start Ollama, or LM Studio's local API server (headless, through its own lms tool)."""
    inst = _installed()
    if which == "ollama":
        if not inst["ollama"]:
            raise SystemExit("Ollama isn't installed. It's free from ollama.com.")
        subprocess.Popen([inst["ollama"]] if not inst["ollama"].endswith(".app") else ["open", inst["ollama"]])
    elif which == "lmstudio":
        if inst["lms"]:
            subprocess.run([inst["lms"], "server", "start"], capture_output=True, timeout=60, creationflags=_NOWIN)
        elif inst["lmstudio"]:
            subprocess.Popen([inst["lmstudio"]])
        else:
            raise SystemExit("LM Studio isn't installed. It's free from lmstudio.ai.")
    else:
        raise SystemExit("Start what?")
    return status()


def lms_get(name: str) -> dict:
    """Download a model into LM Studio (its own lms tool; progress is LM Studio's)."""
    if not _lms():
        raise SystemExit("LM Studio's command-line tool (lms) wasn't found. Open LM Studio once, then try again.")
    if not re.match(r"^[\w.\-/@:]+$", name or ""):
        raise SystemExit("Enter a model name, e.g. qwen2.5-vl-7b-instruct.")
    p = subprocess.run([_lms(), "get", name, "--yes"], capture_output=True, text=True, timeout=7200, creationflags=_NOWIN)
    if p.returncode:
        raise SystemExit(f"LM Studio couldn't download {name}: {(p.stderr or p.stdout).strip()[-300:]}")
    return status()


def status() -> dict:
    from . import comfy
    from .llm import config
    try:
        cs = comfy.check()
    except Exception:
        cs = {"connected": False, "workflows": []}
    o = _ollama()
    have = {m["name"] for m in o["models"]}
    return {"ollama": o, "lmstudio": _lmstudio(), "comfyui": cs, "brain": config(), "installed": _installed(),
            "recommended": [{**r, "installed": r["name"] in have} for r in RECOMMENDED]}


def pull(name: str) -> dict:
    """Download a model through the Ollama app, reporting progress."""
    if not re.match(r"^[\w.\-/]+(:[\w.\-]+)?$", name or ""):
        raise SystemExit("Enter a model name from the Ollama library, e.g. qwen2.5vl:7b.")
    if not _ollama()["running"]:
        raise SystemExit("Ollama isn't running. Install it from ollama.com and open it, then try again.")
    try:
        with requests.post(OLLAMA + "/api/pull", json={"model": name, "stream": True}, stream=True, timeout=(5, 600)) as r:
            if r.status_code >= 400:
                raise SystemExit(f"Ollama couldn't download {name}: {r.text[:200]}")
            last = -1
            for line in r.iter_lines():
                if not line:
                    continue
                m = json.loads(line)
                if m.get("error"):
                    raise SystemExit(f"Ollama couldn't download {name}: {m['error']}")
                if m.get("total"):
                    pct = int(m.get("completed", 0) * 100 / m["total"])
                    if pct != last:
                        last = pct
                        emit(event="progress", stage=f"downloading {name}", progress=pct / 100)
                elif m.get("status"):
                    emit(event="progress", stage=m["status"])
    except requests.RequestException as e:
        raise SystemExit(f"Lost contact with Ollama while downloading ({type(e).__name__}).")
    return status()


def delete(name: str) -> dict:
    try:
        r = requests.delete(OLLAMA + "/api/delete", json={"model": name}, timeout=30)
    except requests.RequestException:
        raise SystemExit("Ollama isn't running.")
    if r.status_code >= 400:
        raise SystemExit(f"Ollama couldn't remove {name}: {r.text[:200]}")
    return status()


def use(name: str, role: str, server: str = "ollama") -> dict:
    """Make a local model the AI brain's planning model, vision model, or both."""
    from .llm import DEFAULT_URLS, config, save
    c = config()
    if c["provider"] != server:
        c = {"provider": server, "base_url": DEFAULT_URLS[server], "model": "", "vision_model": ""}
    if role in ("planning", "both"):
        c["model"] = name
    if role in ("vision", "both"):
        c["vision_model"] = name
    if not c["model"]:
        c["model"] = name
    save(c)
    return status()


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-localmodels")
    ap.add_argument("action", choices=["status", "pull", "delete", "use", "start", "lms_get"])
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        res = {"status": status, "pull": lambda: pull(x.get("name", "")), "delete": lambda: delete(x.get("name", "")),
               "use": lambda: use(x.get("name", ""), x.get("role", "both"), x.get("server", "ollama")),
               "start": lambda: start(x.get("which", "")), "lms_get": lambda: lms_get(x.get("name", ""))}[a.action]()
        print(json.dumps({"event": "result", "data": res}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
