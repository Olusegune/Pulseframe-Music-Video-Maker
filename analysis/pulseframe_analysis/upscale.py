"""Sharper, larger pictures and videos: Topaz, Recraft and others, through Kie (first choice) or fal.

Two things can be upscaled:
  * a shot's approved keyframe (a picture): the upscaled picture becomes the approved keyframe, the original is kept, and `revert` brings it back. Takes already made from the old keyframe
    are not marked out of date: it is the same picture, only sharper.
  * a finished take (a video): the upscaled file is added as a new take of the shot and chosen for export; `revert` chooses the take it came from again.

The tool's own inputs are read from its published schema (render.manifest), so the right field gets the file and the right factor gets the size, whatever each tool calls them.
Nothing is sent without being asked for, and each run is written to upscales.json the moment the provider accepts it, so a paid run is never lost if the app closes: `resume` picks it up.

  python -m pulseframe_analysis.upscale tools|status|resume|revert|run|quote <project> --data '{...}'
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import uuid

from . import render as R
from .projectlock import locked, writes

# (id, provider, model, media, label, blurb). Kie first: it is the preferred provider. A tool is only offered when its provider's key is set.
TOOLS = [
    ("kie-topaz-image", "kie", "topaz/image-upscale", "image", "Topaz · picture", "Topaz Gigapixel quality: the usual first choice for faces and detail. 2× or 4×."),
    ("kie-recraft-image", "kie", "recraft/crisp-upscale", "image", "Recraft · crisp", "Clean, crisp edges; good for illustration and 3D renders."),
    ("kie-topaz-video", "kie", "topaz/video-upscale", "video", "Topaz · video", "Topaz Video AI quality for a finished take. 2× or 4×."),
    ("fal-topaz-image", "fal", "fal-ai/topaz/upscale/image", "image", "Topaz · picture (fal)", "Topaz on fal.ai."),
    ("fal-clarity-image", "fal", "fal-ai/clarity-upscaler", "image", "Clarity · picture (fal)", "Adds fine detail while it enlarges: closest to Magnific's look."),
    ("fal-seedvr-image", "fal", "fal-ai/seedvr/upscale/image", "image", "SeedVR · picture (fal)", "Faithful restoration; keeps what is there."),
    ("fal-recraft-image", "fal", "fal-ai/recraft/upscale/crisp", "image", "Recraft · crisp (fal)", "Recraft on fal.ai."),
    ("fal-topaz-video", "fal", "fal-ai/topaz/upscale/video", "video", "Topaz · video (fal)", "Topaz on fal.ai."),
    ("fal-seedvr-video", "fal", "fal-ai/seedvr/upscale/video", "video", "SeedVR · video (fal)", "Restoration for a finished take."),
    ("google-nb3-image", "google", "gemini-nano-banana-3", "image", "Nano Banana 3 · picture (Google)", "Up to 4K, or 8K from a picture that is already 2K. About $0.05 to $0.34."),
    ("topaz-image", "topaz", "Standard MAX", "image", "Topaz · upscale (your Topaz key)", "Bigger and sharper, with your choice of Topaz model."),
    ("topaz-sharpen", "topaz", "Standard", "image", "Topaz · sharpen (your Topaz key)", "Fixes softness and blur. Same size."),
    ("topaz-denoise", "topaz", "Normal", "image", "Topaz · remove noise (your Topaz key)", "Cleans grain and speckle. Same size."),
    ("topaz-video", "topaz", "prob-4", "video", "Topaz · video (your Topaz key)", "Your choice of Topaz model, and smoother motion if you want it. Shows the price first."),
]
TOPAZ_JOB = {"topaz-image": "upscale", "topaz-sharpen": "sharpen", "topaz-denoise": "denoise", "topaz-video": "video"}
SAME_SIZE = ("sharpen", "denoise")
SMOOTH_FPS = 60
# Video upscalers that publish a price per second, in US dollars (read 2026-12-13). The others do not say beforehand.
KIE_TOPAZ_VIDEO_USD = {2: 0.04, 4: 0.07}                        # per second of the take sent
FAL_TOPAZ_VIDEO_USD = ((720, 0.01), (1080, 0.02), (99999, 0.08))  # per second, by the height of the result; twice that at 60 frames a second
KEY_ENV = {"kie": "KIE_KEY", "fal": "FAL_KEY", "google": "GEMINI_API_KEY", "topaz": "TOPAZ_KEY"}
FACTORS = (2, 4)
POLL_S = 4.0
GIVE_UP_S = 25 * 60
FACTOR_NAME = re.compile(r"^(upscale_factor|scale_factor|upscaling_factor|scale|factor|upscale)$", re.I)
MEDIA_NAME = {"image": re.compile(r"^(image_url|image|input_image|input_image_url|image_urls|url)$", re.I), "video": re.compile(r"^(video_url|video|input_video|input_video_url|url)$", re.I)}


def emit(**kw) -> None:
    R.emit(**kw)


def _path(d: str) -> str:
    return os.path.join(d, "upscales.json")


def load(d: str) -> list[dict]:
    data = R._read(_path(d), []) or []
    return [x for x in data if isinstance(x, dict)] if isinstance(data, list) else []


def _save(d: str, items: list[dict]) -> None:
    R._write(_path(d), items)


def tool(tool_id: str) -> dict:
    t = next((x for x in TOOLS if x[0] == tool_id), None)
    if not t:
        raise SystemExit("Choose one of the upscalers in the list.")
    return {"id": t[0], "provider": t[1], "model": t[2], "media": t[3], "label": t[4], "blurb": t[5]}


def tools(media: str | None = None) -> list[dict]:
    """The upscalers, with whether the key for each is set (the key reaches the engine only when asked for)."""
    out = []
    for t in TOOLS:
        if media and t[3] != media:
            continue
        row = {"id": t[0], "provider": t[1], "model": t[2], "media": t[3], "label": t[4], "blurb": t[5], "ready": bool(os.environ.get(KEY_ENV[t[1]])), "factors": list(FACTORS)}
        job = TOPAZ_JOB.get(t[0])
        if job:
            from .topaz import models
            row.update(models=models(job), factors=[1] if job in SAME_SIZE else list(FACTORS), smooth=SMOOTH_FPS if job == "video" else None)
        out.append(row)
    return out


# ---------------------------------------------------------------- the request, read from the tool's own schema
def build_payload(man: dict, media: str, url: str, factor: int) -> dict:
    """The tool's request: the file in the field that takes it, the factor in the field that takes a size, anything else required set to the tool's own default."""
    fields = {f["name"]: f for f in man["inputs"]}
    target = next((f for f in man["inputs"] if MEDIA_NAME[media].match(f["name"]) and f.get("type") in ("string", "array")), None) \
        or next((f for f in man["inputs"] if f.get("required") and f.get("type") in ("string", "array") and re.search(media + r"|url", f["name"], re.I)), None)
    if not target:
        raise SystemExit(f"{man.get('title') or man.get('model')} has no input for a {media}, so it can't be used here.")
    payload: dict = {target["name"]: [url] if target.get("type") == "array" else url}
    fac = next((f for f in man["inputs"] if FACTOR_NAME.match(f["name"])), None)
    if fac:
        payload[fac["name"]] = _pick_factor(fac, factor)
    for f in man["inputs"]:                                   # anything else it requires: its own default
        if f["name"] not in payload and f.get("required"):
            if f.get("default") is not None:
                payload[f["name"]] = f["default"]
            elif f.get("enum"):
                payload[f["name"]] = f["enum"][0]
    return {k: v for k, v in payload.items() if v is not None and k in fields}


def google_payload(url: str, path: str, factor: int) -> dict:
    """Google names a size, not a factor, and will only go to 8K from a picture that is already 2K."""
    from PIL import Image
    with Image.open(path) as im:
        w, h = im.size
    want = max(w, h) * factor
    can_8k = max(w, h) >= 4096 or -(-w // 32) * -(-h // 32) > 2048
    size = "2K" if want <= 2048 else "4K" if want <= 4096 or not can_8k else "8K"
    return {"task": "upscale", "image_urls": [url], "image_size": size}


def _pick_factor(f: dict, factor: int):
    enum = f.get("enum")
    typ = f.get("type")
    if enum:
        def num(v):
            try:
                return float(str(v).lower().replace("x", ""))
            except ValueError:
                return None
        scored = [(abs(n - factor), i, v) for i, v in enumerate(enum) if (n := num(v)) is not None and n >= 1]
        if scored:
            return min(scored)[2]
        return enum[0]
    lo, hi = f.get("minimum"), f.get("maximum")
    v = float(factor)
    if lo is not None:
        v = max(v, float(lo))
    if hi is not None:
        v = min(v, float(hi))
    return int(v) if typ == "integer" else (v if typ == "number" else str(int(v)))


# ---------------------------------------------------------------- sources
def _keyframe_ref(d: str, plan_name: str, shot: str) -> str | None:
    return ((R._read(os.path.join(d, "keyframes.json"), {}) or {}).get(plan_name) or {}).get(shot) or None


def _local(d: str, ref: str) -> str:
    rel = ref[len(R.PROJECT_MEDIA):] if ref.startswith(R.PROJECT_MEDIA) else ref
    path = os.path.normpath(os.path.join(d, rel))
    if not path.startswith(os.path.normpath(d) + os.sep) and path != os.path.normpath(d):
        raise SystemExit("That file is not inside the project.")
    if not os.path.isfile(path):
        raise SystemExit("That picture or video isn't in the project any more.")
    return path


def _plan_name(d: str) -> str:
    return R._load_plan(d)[0]


def _take(d: str, job: str | None) -> dict:
    src = next((j for j in R.Store(d).jobs if j.get("id") == job and j.get("state") == "ready" and j.get("output") and (j.get("kind", "video") != "image")), None)
    if not src:
        raise SystemExit("Choose a finished take to upscale.")
    return src


def _video_info(path: str) -> dict:
    from .editor_export import probe
    return probe(path)


TOPAZ_MAX_SIDE = 4096   # Topaz turns down a video bigger than this, after the file has been sent


def _check_size(info: dict, factor: int) -> None:
    w, h = info.get("w") or 0, info.get("h") or 0
    if max(w, h) * factor > TOPAZ_MAX_SIDE:
        raise SystemExit(f"This take is {w}×{h}. At {factor}× it would be {w * factor}×{h * factor}, and Topaz stops at {TOPAZ_MAX_SIDE} on the long side. "
                         "Upscale a smaller take of this shot instead.")


def list_price(tool_id: str, info: dict, factor: int) -> dict | None:
    """About what a video upscale will cost, from the provider's list price, or None when it publishes none."""
    secs = float(info.get("duration") or 0)
    if secs <= 0:
        return None
    if tool_id == "kie-topaz-video":
        rate = KIE_TOPAZ_VIDEO_USD[factor]
        return {"usd": round(rate * secs, 2), "basis": f"${rate}/s x {secs:.1f}s (Kie's list price)"}
    if tool_id == "fal-topaz-video":
        height = min(int(info.get("w") or 0), int(info.get("h") or 0)) * factor
        if height <= 0:
            return None
        rate = next(r for top, r in FAL_TOPAZ_VIDEO_USD if height <= top) * (2 if float(info.get("fps") or 24) > 45 else 1)
        return {"usd": round(rate * secs, 2), "basis": f"${rate}/s x {secs:.1f}s for a {height}-line result (fal's list price)"}
    return None


def quote(d: str, tool_id: str, job: str | None = None, factor: int = 2, model: str | None = None, smooth: bool = False, provider=None) -> dict:
    """What a video upscale would cost: Topaz's own figure in its credits, or a list price in dollars. Free to ask; nothing is sent to be processed."""
    t = tool(tool_id)
    factor = int(factor) if str(factor).isdigit() and int(factor) in FACTORS else 2
    if t["media"] != "video":
        return {"credits": None}
    path = _local(d, _take(d, job)["output"])
    if TOPAZ_JOB.get(t["id"]) != "video":
        return {"credits": None, **(list_price(t["id"], _video_info(path), factor) or {})}
    info = _video_info(path)
    _check_size(info, factor)
    p = provider or _client("topaz")
    try:
        q = p.quote_video(path, _video_info(path), factor, model, SMOOTH_FPS if smooth else None)
    except R.RequestProblem as e:
        raise SystemExit(str(e))
    return {"credits": q.get("credits")}


def start(d: str, tool_id: str, kind: str, shot: str | None = None, job: str | None = None, factor: int = 2, provider=None, model: str | None = None, smooth: bool = False) -> dict:
    """Send one picture or video to an upscaler. Returns the saved run (state 'submitted'); `finish` waits for it."""
    t = tool(tool_id)
    if kind not in ("keyframe", "take") or t["media"] != ("image" if kind == "keyframe" else "video"):
        raise SystemExit(f"{t['label']} upscales {'pictures' if t['media'] == 'image' else 'videos'}: choose {'a keyframe' if t['media'] == 'image' else 'a take'} to match.")
    topaz_job = TOPAZ_JOB.get(t["id"])
    factor = 1 if topaz_job in SAME_SIZE else int(factor) if str(factor).isdigit() and int(factor) in FACTORS else 2
    plan_name = _plan_name(d)
    if kind == "keyframe":
        if not shot:
            raise SystemExit("Choose a shot.")
        ref = _keyframe_ref(d, plan_name, str(shot))
        if not ref:
            raise SystemExit(f"{shot} has no approved keyframe to upscale.")
        src_path, src_id = _local(d, ref), ref
    else:
        src = _take(d, job)
        shot, src_path, src_id = src["shot_id"], _local(d, src["output"]), src["id"]
    direct = t["provider"] == "topaz"                              # Topaz takes the file itself, with no published schema to read
    if direct:
        from .topaz import pick
        man = {"model": pick(topaz_job, model), "title": t["label"]}
    else:
        man = R.manifest(t["provider"], t["model"])
    p = provider or _client(t["provider"])
    payload: dict = {}
    if topaz_job == "video":
        info = _video_info(src_path)
        _check_size(info, factor)
    elif direct:
        from PIL import Image
        with Image.open(src_path) as im:
            size = (im.size[0] * factor, im.size[1] * factor)
    else:
        url = R._upload_cached(d, p, src_path)
        payload = google_payload(url, src_path, factor) if t["provider"] == "google" else build_payload(man, t["media"], url, factor)
        problems = [] if t["provider"] == "google" else R.validate_request(man, payload)
        if problems:
            raise SystemExit(f"Not sent (nothing was charged). {man['title']}: " + "; ".join(problems) + ".")
    run = {"id": uuid.uuid4().hex[:10], "tool": t["id"], "provider": t["provider"], "model": man["model"], "kind": kind, "shot": shot, "plan": plan_name, "source": src_id,
           "factor": factor, "state": "queued", "created": int(time.time()), "task": None, "meta": None, "output": None, "error": None, "cost": None}
    with locked(d):
        _save(d, [*load(d), run])
    emit(event="progress", stage=f"sending {shot} to {t['label']}")
    try:
        if topaz_job == "video":
            sub = p.submit_video(src_path, info, factor, man["model"], SMOOTH_FPS if smooth else None)
        elif direct:
            sub = p.submit_image(src_path, topaz_job, man["model"], size)
        else:
            sub = p.submit(man["model"], payload)
    except R.RequestProblem as e:
        _update(d, run, state="failed", error=str(e))
        raise SystemExit(str(e))
    except (Exception, SystemExit) as e:
        said = f"The upscale could not be sent: {e}. Check the provider's history before trying again."
        _update(d, run, state="failed", error=said)
        raise SystemExit(said)
    _update(d, run, state="submitted", task=sub.pop("id"), meta=sub, submitted=int(time.time()))
    return run


def _client(name: str):
    if name == "topaz":
        from .topaz import Topaz
        return Topaz()
    return R.PROVIDERS[name]()


@writes
def _update(d: str, run: dict, **kw) -> None:
    items = load(d)
    for it in items:
        if it.get("id") == run["id"]:
            it.update(kw)
    run.update(kw)
    _save(d, items)


def finish(d: str, run: dict, provider=None, wait: bool = True, poll_s: float = POLL_S) -> dict:
    """Wait for the provider, download the result and put it where it belongs. With wait=False, look once."""
    p = provider or _client(run["provider"])
    began = time.time()
    while True:
        res = p.poll(run["model"], run["task"], run.get("meta"))
        if res["state"] == "failed":
            _update(d, run, state="failed", error=R.describe_error(res.get("error") or "The upscale failed."))
            return run
        if res["state"] == "done":
            break
        emit(event="progress", stage=f"upscaling {run['shot']}", detail=res.get("detail"))
        if not wait or time.time() - began > GIVE_UP_S:
            return run
        time.sleep(poll_s)
    out = _download(d, run, res, p)
    if run["kind"] == "keyframe":
        _use_keyframe(d, run, out)
    else:
        _add_take(d, run, out, res)
    _update(d, run, state="ready", output=os.path.relpath(out, d).replace(os.sep, "/"), cost=res.get("cost"), cost_unit=res.get("cost_unit"), finished=int(time.time()))
    return run


def _download(d: str, run: dict, res: dict, p) -> str:
    import requests
    url = res.get("url") or ""
    ext = os.path.splitext(url.split("?")[0])[1].lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mov", ".webm"):
        ext = ".png" if run["kind"] == "keyframe" else ".mp4"
    out_dir = os.path.join(d, "generations")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{re.sub(r'[^A-Za-z0-9._-]+', '_', str(run['shot']))}__up{run['factor']}x_{run['id']}{ext}")
    emit(event="progress", stage=f"downloading the upscaled {run['shot']}")
    if url.startswith("file:"):
        import shutil
        shutil.copyfile(url[5:], out)
    else:
        with requests.get(url, stream=True, timeout=600) as r:
            r.raise_for_status()
            with open(out + ".part", "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        os.replace(out + ".part", out)
    if run["kind"] == "keyframe":
        from .refgen import verify_picture
        try:
            verify_picture(out)
        except Exception:
            os.remove(out)
            raise SystemExit("The upscaler sent back something that isn't a picture. It may still have been billed: check your provider dashboard.")
    return out


def _use_keyframe(d: str, run: dict, out: str) -> None:
    """The upscaled picture becomes the approved keyframe. Takes made from the old one are the same picture, so they are not marked out of date."""
    path = os.path.join(d, "keyframes.json")
    with locked(d):
        data = R._read(path, {}) or {}
        new = R.PROJECT_MEDIA + os.path.relpath(out, d).replace(os.sep, "/")
        plan = data.setdefault(run["plan"], {})
        plan[run["shot"]] = new
        R._write(path, data)
    store = R.Store(d)
    for j in store.jobs:
        if j.get("shot_id") == run["shot"] and j.get("keyframe_ref") == run["source"]:
            store.update(j, keyframe_ref=new)


def _add_take(d: str, run: dict, out: str, res: dict) -> None:
    """The upscaled video is a new take of the shot, chosen for export; the take it came from is kept and can be chosen again."""
    store = R.Store(d)
    src = next((j for j in store.jobs if j.get("id") == run["source"]), {})
    job = {"id": uuid.uuid4().hex[:12], "shot_id": run["shot"], "plan": run["plan"], "source_shots": src.get("source_shots", []), "shot_start": src.get("shot_start"), "shot_end": src.get("shot_end"),
           "provider": run["provider"], "model": run["model"], "kind": "video", "tool": "upscale", "upscaled_from": run["source"], "source_job": run["source"], "overrides": {}, "fix_notes": [],
           "look": src.get("look"), "state": "ready", "provider_job_id": run["task"], "attempts": 1, "created": int(time.time()), "updated": int(time.time()), "output": os.path.relpath(out, d).replace(os.sep, "/"),
           "error": None, "cost": res.get("cost"), "cost_unit": res.get("cost_unit"), "finished": int(time.time()), "review": {"reviewed": True, "status": "good", "accepted": True, "summary": "Upscaled from a take you chose."}}
    store.jobs.append(job)
    store.save()
    from .library import approve
    approve(d, run["shot"], job["id"])
    run["job"] = job["id"]


def run_one(d: str, tool_id: str, kind: str, shot: str | None = None, job: str | None = None, factor: int = 2, provider=None, poll_s: float = POLL_S, model: str | None = None,
            smooth: bool = False) -> dict:
    run = start(d, tool_id, kind, shot, job, factor, provider, model, smooth)
    return finish(d, run, provider, True, poll_s)


def resume(d: str, provider=None) -> dict:
    """Look once at every upscale that was sent and not finished (the app was closed, say) and finish the ones that are done."""
    done, waiting, failed = 0, 0, 0
    for run in load(d):
        if run.get("state") not in ("submitted",):
            continue
        try:
            r = finish(d, run, provider, False)
        except SystemExit:
            failed += 1
            continue
        done += r["state"] == "ready"
        waiting += r["state"] == "submitted"
        failed += r["state"] == "failed"
    return {"finished": done, "waiting": waiting, "failed": failed, "runs": load(d)[-20:]}


@writes
def revert(d: str, shot: str, kind: str) -> dict:
    """Back to the picture or take that was upscaled."""
    runs = [r for r in load(d) if r.get("shot") == shot and r.get("kind") == kind and r.get("state") == "ready"]
    if not runs:
        raise SystemExit("There is no upscale of this shot to undo.")
    last = runs[-1]
    if kind == "keyframe":
        path = os.path.join(d, "keyframes.json")
        data = R._read(path, {}) or {}
        (data.setdefault(last["plan"], {}))[shot] = last["source"]
        R._write(path, data)
    else:
        from .library import approve
        approve(d, shot, last["source"])
    items = load(d)
    for it in items:
        if it.get("id") == last["id"]:
            it["state"] = "undone"
    _save(d, items)
    return {"shot": shot, "kind": kind, "restored": last["source"]}


STUCK_S = 30 * 60      # longer than any upload is allowed to take


@writes
def _close_stuck(d: str) -> None:
    """A run still "queued" long after it began never reached the provider's answer (the app was closed while sending)."""
    items = load(d)
    stuck = [r for r in items if r.get("state") == "queued" and not r.get("task") and time.time() - r.get("created", 0) > STUCK_S]
    for r in stuck:
        r.update(state="failed", error="This upscale was never confirmed as sent. Check the provider's history before trying again.")
    if stuck:
        _save(d, items)


def status(d: str, shot: str | None = None) -> dict:
    _close_stuck(d)
    runs = [r for r in load(d) if not shot or r.get("shot") == shot]
    return {"runs": runs[-30:], "upscaled_keyframes": sorted({r["shot"] for r in load(d) if r.get("kind") == "keyframe" and r.get("state") == "ready"})}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-upscale")
    ap.add_argument("action", choices=["tools", "status", "resume", "revert", "run", "quote"])
    ap.add_argument("project")
    ap.add_argument("--data", default="{}")
    a = ap.parse_args(argv)
    x = json.loads(a.data)
    try:
        if a.action == "tools":
            res = {"tools": tools(x.get("media"))}
        elif a.action == "status":
            res = status(a.project, x.get("shot"))
        elif a.action == "resume":
            res = resume(a.project)
        elif a.action == "revert":
            res = revert(a.project, str(x["shot"]), str(x["kind"]))
        elif a.action == "quote":
            res = quote(a.project, str(x["tool"]), x.get("job"), x.get("factor", 2), x.get("model"), bool(x.get("smooth")))
        else:
            res = run_one(a.project, str(x["tool"]), str(x["kind"]), x.get("shot"), x.get("job"), x.get("factor", 2), model=x.get("model"), smooth=bool(x.get("smooth")))
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": R.describe_error(e) if hasattr(R, "describe_error") else f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
