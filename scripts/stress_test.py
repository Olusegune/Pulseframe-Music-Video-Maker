"""Reproducible stress run on synthetic projects. Nothing is sent or charged: there are no keys, no network and no provider calls.

    analysis/.venv/Scripts/python scripts/stress_test.py [--sizes 50 200 600] [--repeat 3]

Each timing is a fresh engine process, which is how the app runs every action, so it includes start-up. The first run is "cold", the median of the rest "warm".
"""
from __future__ import annotations

import argparse
import json
import os
import random
import shutil
import statistics
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ENGINE = os.path.join(HERE, "..", "analysis")
sys.path.insert(0, ENGINE)


def make(root: str, shots: int, seed: int = 7) -> str:
    from PIL import Image
    rng = random.Random(seed)
    d = os.path.join(root, f"stress-{shots}")
    for sub in ("assets", "generations", "cache"):
        os.makedirs(os.path.join(d, sub), exist_ok=True)

    def picture(rel: str, size=(960, 540)) -> str:
        Image.new("RGB", size, (rng.randrange(256), rng.randrange(256), rng.randrange(256))).save(os.path.join(d, rel))
        return rel

    def write(name: str, data) -> None:
        with open(os.path.join(d, name), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=1)

    items = []
    for kind, n in (("character", 12), ("set", 20), ("prop", 20), ("wardrobe", 15)):
        for i in range(n):
            items.append({"id": f"{kind}-{i}", "kind": kind, "name": f"{kind.title()} {i} with a fairly long descriptive name",
                          "files": [picture(f"assets/{kind}-{i}-{k}.png", (640, 640)) for k in range(4 if kind == "character" else 2)]})
    scenes, t = [], 0.0
    per = 10
    for s in range((shots + per - 1) // per):
        group = []
        for i in range(min(per, shots - s * per)):
            group.append({"id": f"S{s + 1:02d}-{i + 1:02d}", "scene": s + 1, "number": i + 1, "start": t, "end": t + 3.0, "beats": ["Someone crosses the platform."],
                          "performers": [f"Character {rng.randrange(12)} with a fairly long descriptive name"], "framing": "wide", "camera_moves": [],
                          "source_shots": [f"S{s + 1:02d}-{i + 1:02d}"]})
            t += 3.0
        scenes.append({"number": s + 1, "heading": f"EXT. PLATFORM {s + 1}", "start": group[0]["start"], "end": group[-1]["end"], "notes": {}, "shots": group})
    write("production.json", {"meta": {}, "characters": [], "scenes": scenes})
    write("songmap.json", {"duration": t, "bpm": 120, "lyrics": [], "sections": [], "beats": [round(x * 0.5, 2) for x in range(int(t * 2))]})
    write("project.json", {"title": f"Stress {shots}", "song": "song.wav", "aspect_ratio": "16:9",
                           "library": {"items": items, "assign": {"project": [i["id"] for i in items if i["kind"] == "set"][:3], "scenes": {}, "shots": {}}}})
    jobs, keyframes, state, n = [], {}, {}, 0
    for scene in scenes:
        for shot in scene["shots"]:
            for take in range(4):                                   # four takes a shot, in mixed states
                n += 1
                st = rng.choice(["ready", "ready", "ready", "failed", "dismissed", "uncertain"])
                out = picture(f"generations/{shot['id']}-{take}.png") if st == "ready" else None
                jobs.append({"id": f"job{n:05d}", "shot_id": shot["id"], "plan": "production", "provider": "fal", "model": "fake/model", "kind": "image", "state": st,
                             "attempts": 1, "created": 1_700_000_000 + n, "updated": 1_700_000_000 + n, "output": out, "error": None, "cost": 0.03, "overrides": {},
                             "provider_job_id": f"r{n}", "payload": {"prompt": "A long prompt. " * 60}})
                if out:
                    keyframes[shot["id"]] = "project:" + out
            if rng.random() < 0.6:
                state[shot["id"]] = {"approved": f"job{n:05d}", "locked": rng.random() < 0.1}
    write("jobs.json", {"schema_version": 1, "jobs": jobs})
    write("keyframes.json", {"production": keyframes})
    write("shots.json", state)
    return d


def _peak_mb(p: subprocess.Popen) -> float:
    """Peak memory of a finished process, from Windows itself (no extra package). 0 elsewhere."""
    if sys.platform != "win32":
        return 0.0
    import ctypes
    from ctypes import wintypes

    class Counters(ctypes.Structure):
        _fields_ = [("cb", wintypes.DWORD), ("faults", wintypes.DWORD)] + [(n, ctypes.c_size_t) for n in
                    ("peak_ws", "ws", "peak_paged", "paged", "peak_nonpaged", "nonpaged", "pagefile", "peak_pagefile")]

    c = Counters()
    c.cb = ctypes.sizeof(c)
    ok = ctypes.WinDLL("psapi").GetProcessMemoryInfo(wintypes.HANDLE(int(p._handle)), ctypes.byref(c), c.cb)
    return c.peak_ws / 1e6 if ok else 0.0


def timed(args: list[str], env: dict) -> tuple[float, float, str]:
    """(seconds, peak memory in MB, error text) of one engine process."""
    start = time.perf_counter()
    # the venv's python.exe only launches the real one, so run the real one with the venv's packages to measure it
    exe = getattr(sys, "_base_executable", sys.executable) or sys.executable
    p = subprocess.Popen([exe, "-m", *args], cwd=ENGINE, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    out, _ = p.communicate()
    seconds = time.perf_counter() - start
    return seconds, _peak_mb(p), "" if p.returncode == 0 else out.decode("utf-8", "replace")[-300:]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sizes", type=int, nargs="+", default=[50, 200, 600])
    ap.add_argument("--repeat", type=int, default=3)
    ap.add_argument("--json", default="")
    a = ap.parse_args()
    env = {k: v for k, v in os.environ.items() if not k.upper().endswith("_KEY")}
    env.update(HTTP_PROXY="http://127.0.0.1:9", HTTPS_PROXY="http://127.0.0.1:9", PYTHON_KEYRING_BACKEND="keyring.backends.null.Keyring", PULSEFRAME_NO_AUTODETECT="1")
    import site
    env["PYTHONPATH"] = os.pathsep.join(site.getsitepackages())
    results = []
    with tempfile.TemporaryDirectory(prefix="pf-stress-") as root:
        for size in a.sizes:
            t0 = time.perf_counter()
            d = make(root, size)
            print(f"== {size} shots (fixture built in {time.perf_counter() - t0:.1f}s, jobs.json {os.path.getsize(os.path.join(d, 'jobs.json')) / 1e6:.1f} MB)", flush=True)
            lib = "pulseframe_analysis.library"
            steps = [
                ("open: storyboard", [lib, "storyboard", d]),
                ("asset browser: library", [lib, "library", d]),
                ("select shot: shot_refs", [lib, "shot_refs", d, "--data", json.dumps({"shot": "S01-01"})]),
                ("change: lock a shot", [lib, "lock", d, "--data", json.dumps({"shot": "S01-02", "on": True})]),
                ("save: backup", ["pulseframe_analysis.packer", "backup", d, "stress"]),
                ("package: pack .pulse", ["pulseframe_analysis.packer", "pack", d, os.path.join(root, f"p{size}")]),
                ("package: open .pulse", ["pulseframe_analysis.packer", "unpack", os.path.join(root, f"p{size}.pulse"), os.path.join(root, f"opened{size}")]),
            ]
            for name, args in steps:
                runs = [timed(args, env) for _ in range(1 if name.startswith("package") else a.repeat)]
                cold, peak = runs[0][0], max(r[1] for r in runs)
                warm = statistics.median(r[0] for r in runs[1:]) if len(runs) > 1 else None
                error = next((r[2] for r in runs if r[2]), "")
                results.append({"shots": size, "step": name, "cold_s": round(cold, 2), "warm_s": round(warm, 2) if warm else None, "peak_mb": round(peak), "error": error})
                print(f"  {name:28s} cold {cold:6.2f}s  warm {('%6.2fs' % warm) if warm else '     -'}  peak {peak:5.0f} MB  {error}", flush=True)
            shutil.rmtree(os.path.join(root, f"opened{size}"), ignore_errors=True)
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(results, f, indent=1)
    return 1 if any(r["error"] for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
