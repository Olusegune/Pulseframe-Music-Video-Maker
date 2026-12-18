"""Overnight on ComfyUI: the whole video rendered while you sleep. And "Make my film": the same, on the cloud, with a spend cap you set.

start()    queues a keyframe for every described shot without one: on ComfyUI (free), or in Hybrid mode on the cloud
           (cheap, and the model sees the character images). Cloud keyframes need confirming at their price first.
advance()  is called by the renderer whenever its queue empties: it approves the best new keyframes, queues a ComfyUI
           video for every shot that has a keyframe but no take, and when nothing is left, exports the video.
Videos always render on your own ComfyUI; the only possible cost is the confirmed Hybrid keyframes.

Make my film (cloud mode): keyframes and videos on the cloud models the project's mode picks, within a cap you set once. The cap is checked against what the project has really spent
before EVERY batch, with a safety margin on the estimate (prices are estimates), and a batch that does not fit is not sent: it stops there, says so, and keeps everything made. Nothing is
exported as a film until every shot that could be made has been. Keyframes are the one batch confirmed up front (with the price and the cap); the videos follow under the same cap.

  python -m pulseframe_analysis.overnight <start|stop|status> <project> [--confirmed] [--cloud --cap <usd>]
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sys
import time
from .projectlock import replace_keeping_damaged


def _read(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _set(d: str, **kw) -> dict:
    """Change the overnight record in project.json. A cloud record is signed again after every change made here, so anything changed by hand no longer matches."""
    path = os.path.join(d, "project.json")
    p = _read(path, {})
    o = dict(p.get("overnight") or {})
    o.update(kw)
    if o.get("cloud") and "armed" not in kw:
        try:
            o["armed"] = _sign(d, o)
        except Exception:                                       # noqa: BLE001 - a record that cannot be signed is simply not armed
            o["armed"] = None
    p["overnight"] = o
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(p, f, indent=2, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)
    return o


def _flows() -> tuple[dict | None, dict | None]:
    from .routing import _comfy_flow
    return _comfy_flow("image"), _comfy_flow("video")


def _n(v) -> float:
    """A number from the project's own record, or 0: that file may have been edited or come from another computer."""
    try:
        x = float(v)
    except (TypeError, ValueError, OverflowError):
        return 0.0
    return x if x == x and abs(x) != float("inf") else 0.0


SECRET_PATH = os.path.join(os.path.expanduser("~"), ".pulseframe", "overnight_secret")      # made once on this computer; a project that did not get its permission here cannot spend
MAX_CHUNK = 12               # most videos in one batch, so a batch is priced for real and spending is re-read between batches
CLOUD_SAFETY = 1.25          # a batch is sent only if its estimated price times this fits in what is left of the cap
CHUNK_OF_CAP = 0.34         # no video batch (of more than one) is more than about a third of the cap, so spending is re-read between batches
MIN_CAP, MAX_CAP = 0.25, 10000.0


def _secret() -> bytes:
    """The key this computer signs with. Made once, atomically, readable only by this user. If it cannot be kept, there is no safe way to arm spending, so this raises."""
    try:
        with open(SECRET_PATH, "rb") as f:
            raw = f.read()
        if len(raw) >= 32:
            return raw
    except OSError:
        pass
    raw = secrets.token_bytes(32)
    tmp = f"{SECRET_PATH}.{os.getpid()}.tmp"
    try:
        os.makedirs(os.path.dirname(SECRET_PATH), exist_ok=True)
        fd = os.open(tmp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(raw)
        if os.path.exists(SECRET_PATH):                          # another process made it first: use theirs
            os.remove(tmp)
            with open(SECRET_PATH, "rb") as f:
                return f.read()
        os.replace(tmp, SECRET_PATH)
    except OSError as e:
        raise SystemExit("Pulseframe could not save its safety key on this computer, so it will not start spending on its own. Check that your user folder is writable.") from e
    return raw


def _sign(d: str, o: dict) -> str:
    """What this computer vouches for: this project folder, this series, this cap, these models, and where the run is (active, stopped, which shots were tried). A record copied from elsewhere, moved,
    or edited by hand does not match."""
    body = json.dumps([os.path.realpath(d), o.get("series"), o.get("started"), o.get("cap_usd"), o.get("video_provider"), o.get("video"), o.get("image_provider"), o.get("image"),
                       bool(o.get("active")), o.get("stopped"), sorted(o.get("video_tried") or [])], sort_keys=True, default=str)
    return hmac.new(_secret(), body.encode("utf-8"), hashlib.sha256).hexdigest()


def _armed(d: str, o: dict) -> bool:
    a = o.get("armed")
    try:
        return isinstance(a, str) and hmac.compare_digest(a, _sign(d, o))
    except Exception:                                           # noqa: BLE001
        return False


class LedgerUnreadable(Exception):
    pass


def _jobs(d: str) -> list:
    """The project's jobs. A missing file means none; a file that exists but cannot be read means we do not know what has been spent, which is never the same as nothing."""
    path = os.path.join(d, "jobs.json")
    if not os.path.exists(path):
        return []
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError, RecursionError) as e:
        raise LedgerUnreadable("The list of renders could not be read, so what has been spent is not known.") from e
    jobs = data.get("jobs") if isinstance(data, dict) else None
    if not isinstance(jobs, list):
        raise LedgerUnreadable("The list of renders is damaged, so what has been spent is not known.")
    return jobs


def _ledger(d: str, o: dict) -> tuple[float, float]:
    """(charged, committed) in dollars for this series of runs. EVERY job counts that could have cost money: what was really billed (ready, submitted, billed-then-failed, and a dismissed job that was sent),
    plus what is queued, sending or uncertain at its estimate. A price that is unknown, zero, negative or not a number counts at the high fallback, never at nothing. A job counts if it is in the series' time
    window or is still billing whatever its date. Raises LedgerUnreadable when the jobs cannot be read."""
    from .budget import KIE_USD_PER_CREDIT
    from .routing import FALLBACK_USD
    since = _n(o.get("series"))
    charged = committed = 0.0
    for j in _jobs(d):
        if not isinstance(j, dict) or j.get("provider") in ("comfyui", "own"):
            continue
        st = j.get("state")
        billing_now = st in ("queued", "submitting", "submitted", "uncertain")
        stamp = max(_n(j.get("created")), _n(j.get("updated")), _n(j.get("submitted")))
        if not billing_now and j.get("created") is not None and stamp < since:
            continue                                           # an earlier film's finished job (a job with no date counts: unknown is never free)
        kind = j.get("kind") if j.get("kind") in FALLBACK_USD else "video"
        est = _n(j.get("estimate_usd"))
        est = est if est > 0 else FALLBACK_USD[kind]
        credits = _n(j.get("cost"))
        credits = credits if j.get("cost_unit") in (None, "credits") else 0.0
        real = credits * KIE_USD_PER_CREDIT if j.get("provider") == "kie" and credits > 0 else est
        sent = bool(j.get("provider_job_id") or j.get("output") or j.get("output_url") or j.get("submitted") or credits > 0)
        if st in ("ready", "submitted"):
            charged += real
            committed += real
        elif st in ("failed", "dismissed"):
            if sent:                                           # it was sent and billed (even if it then failed or was put away); one refused before sending cost nothing
                charged += real
                committed += real
        elif st == "uncertain":
            committed += max(real, est)
        elif st in ("queued", "submitting"):
            committed += est
    return round(max(0.0, charged), 2), round(max(0.0, committed), 2)


def status(d: str) -> dict:
    from .golden import status as gs
    img, vid = _flows()
    o = (_read(os.path.join(d, "project.json"), {}) or {}).get("overnight") or {}
    g = gs(d)
    src = _keyframe_source(d, img)
    out = {**o, "comfy_image": (img or {}).get("title"), "comfy_video": (vid or {}).get("title"),
           "keyframes_from": (src or {}).get("provider"), "ready": bool(vid and src), "shots": g["total"], "with_video": len(g["video"])}
    if o.get("cloud"):
        try:
            charged, committed = _ledger(d, o)
            out.update(spent_usd=charged, committed_usd=committed, room_usd=round(max(0.0, _n(o.get("cap_usd")) - committed), 2))
        except LedgerUnreadable as e:
            out.update(spent_usd=None, committed_usd=None, room_usd=0.0, ledger_error=str(e))
        out.update(with_keyframe=sum(1 for s in g["shots"] if s["keyframe"]), described=sum(1 for s in g["shots"] if s["described"] and not s["locked"]), armed=_armed(d, o))
    return out


def cloud_routes(d: str) -> tuple[dict, dict]:
    """The cloud models the project's mode picks for keyframes and for videos. Raises, plainly, when the project cannot make a film on the cloud."""
    from .routing import pick, settings
    p = _read(os.path.join(d, "project.json"), {}) or {}
    if settings(p)["mode"] == "local":
        raise SystemExit("Local First is on, so nothing is sent to paid cloud services. Switch this project to Balanced or Premium (Plan & budget) to make the film on the cloud.")
    from . import modellock      # the mode's picture model, held to the project's picture-model lock before it is asked for
    img, vid = modellock.honour(d, p, pick(p, "image")), pick(p, "video")
    for kind, r in (("keyframes", img), ("videos", vid)):
        if not r.get("provider") or r["provider"] == "comfyui":
            raise SystemExit(r.get("reason") or f"There is no cloud model to make the {kind} with. Add a fal.ai or Kie.ai key in Settings.")
    return img, vid


def cloud_plan(d: str) -> dict:
    """What making the film on the cloud would take, priced, and nothing sent. `suggested_cap` is the estimate with room to spare."""
    from .golden import status as gs
    from .routing import batch_usd
    img, vid = cloud_routes(d)
    g = gs(d)
    todo_kf = [s["id"] for s in g["shots"] if s["described"] and not s["locked"] and not s["keyframe"] and s["take"] == "none"]
    todo_vid = [s["id"] for s in g["shots"] if s["described"] and not s["locked"] and s["take"] == "none"]
    if not todo_vid:
        raise SystemExit("Every shot already has a video, or none is described yet. There is nothing to make.")
    kf_usd = batch_usd(d, todo_kf, img["provider"], img["model"], "image") if todo_kf else 0.0
    vid_usd = batch_usd(d, todo_vid, vid["provider"], vid["model"], "video")
    total = round(kf_usd + vid_usd, 2)
    missing = 0
    try:
        from .refgen import candidates
        missing = len(candidates(d, [], None, []))
    except Exception:      # noqa: BLE001 - a hint only
        pass
    return {"keyframes": len(todo_kf), "keyframe_usd": round(kf_usd, 2), "keyframe_model": img.get("label") or img["model"], "keyframe_provider": img["provider"],
            "videos": len(todo_vid), "video_usd": round(vid_usd, 2), "video_model": vid.get("label") or vid["model"], "video_provider": vid["provider"],
            "total_usd": total, "suggested_cap": max(1.0, float(-(-total * 1.3 * 2 // 1)) / 2), "missing_references": missing, "shots": len(g["shots"])}


def _cap(v) -> float:
    try:
        x = float(v)
    except (TypeError, ValueError, OverflowError):
        raise SystemExit("Say how much it may spend at most, in dollars.")
    if not (x == x and MIN_CAP <= x <= MAX_CAP):
        raise SystemExit(f"The most it may spend must be between ${MIN_CAP:.2f} and ${MAX_CAP:,.0f}.")
    return round(x, 2)


def _keyframe_source(d: str, img: dict | None) -> dict | None:
    """Where overnight keyframes come from: the cloud in Hybrid mode (cheap, sees the characters), else ComfyUI."""
    from .routing import pick, settings
    p = _read(os.path.join(d, "project.json"), {}) or {}
    if settings(p)["mode"] == "hybrid":
        k = pick(p, "image")
        return k if k.get("provider") else None
    return {"provider": "comfyui", "model": img["model"], "free": True} if img else None


def start_plan(d: str) -> tuple[dict | None, dict | None, dict, list[str]]:
    """(image flow, video flow, keyframe source, the shots that need a keyframe made first). Raises when overnight can't run here."""
    from .golden import status as gs
    img, vid = _flows()
    src = _keyframe_source(d, img)
    if not (vid and src):
        raise SystemExit("Overnight needs ComfyUI running with a video workflow (and a keyframe source). Settings → ComfyUI → Find ComfyUI.")
    g = gs(d)
    todo = [s["id"] for s in g["shots"] if s["described"] and not s["locked"] and not s["keyframe"] and s["take"] == "none"]
    return img, vid, src, todo


def start_cloud(d: str, confirmed: bool, cap_usd) -> dict:
    """Make the film on the cloud within a cap. Without `confirmed` it only prices the plan; with it the keyframes are queued (the one batch confirmed up front) and the renderer carries on."""
    from .projectlock import locked
    from .render import enqueue
    try:
        _jobs(d)                                                    # what has been spent has to be readable before anything is priced or sent
    except LedgerUnreadable as e:
        raise SystemExit(str(e) + " Nothing was sent.")
    plan = cloud_plan(d)
    if not confirmed:
        return {"needs_confirm": True, "cloud": True, **plan}
    cap = _cap(cap_usd)
    img, vid = cloud_routes(d)
    _secret()                                                   # raises, plainly, if this computer cannot keep its key
    from .golden import status as gs
    with locked(d):
        todo = [s["id"] for s in gs(d)["shots"] if s["described"] and not s["locked"] and not s["keyframe"] and s["take"] == "none"]
        prev = (_read(os.path.join(d, "project.json"), {}) or {}).get("overnight") or {}
        now = int(time.time())
        # starting again carries on the SAME series unless the last film finished: what was spent still counts, and a new limit is the new total, not a fresh allowance
        series = int(_n(prev.get("series"))) if prev.get("cloud") and prev.get("stopped") != "done" and _n(prev.get("series")) > 0 else now
        probe = {"series": series}
        try:
            _, committed = _ledger(d, probe)
        except LedgerUnreadable as e:
            raise SystemExit(str(e) + " Nothing was sent.")
        if (committed + plan["keyframe_usd"] * CLOUD_SAFETY) > cap + 1e-9:
            raise SystemExit(f"${cap:.2f} is not enough: about ${committed:.2f} is already spent or queued in this film and the keyframes need about ${plan['keyframe_usd']:.2f} more, with a margin. Raise the limit.")
        _set(d, active=True, cloud=True, cap_usd=cap, series=series, started=now, finished=None, export=None, image=img["model"], image_provider=img["provider"],
             video=vid["model"], video_provider=vid["provider"], log=[], video_tried=[], stopped=None, message="", error=None)
        made = enqueue(d, todo, img["provider"], img["model"], {}, [], kind="image") if todo else []
    advanced = advance(d) if not made else False
    return {"keyframes_queued": len(made), "advanced": advanced, **status(d)}


def start(d: str, confirmed: bool = False, cloud: bool = False, cap_usd=None) -> dict:
    from .render import enqueue
    if cloud:
        return start_cloud(d, confirmed, cap_usd)
    img, vid, src, todo = start_plan(d)
    if todo and not src.get("free") and not confirmed:   # keyframes cost money in Hybrid: show the price first
        from .routing import batch_usd
        return {"needs_confirm": True, "keyframes": len(todo), "provider": src["provider"], "model": src["model"],
                "label": src.get("label"), "usd": batch_usd(d, todo, src["provider"], src["model"], "image"), **status(d)}
    made = enqueue(d, todo, src["provider"], src["model"], {}, [], kind="image") if todo else []
    _set(d, active=True, cloud=False, started=int(time.time()), finished=None, export=None, image=src["model"], video=vid["model"], log=[], video_tried=[], stopped=None, message="")
    advanced = advance(d) if not made else False
    return {"keyframes_queued": len(made), "advanced": advanced, **status(d)}


def stop(d: str) -> dict:
    from .projectlock import locked
    with locked(d):
        _set(d, active=False)
    return status(d)


def _stop_blocked(d: str, message: str) -> bool:
    _set(d, active=False, stopped="blocked", finished=int(time.time()), message=message)
    return False


def _stamp_estimates(d: str, made: list, total: float) -> None:
    """The jobs just queued carry the batch's price, so they count at it (not at the high fallback) until they are sent."""
    ids = {j.get("id") for j in made if isinstance(j, dict)}
    if not ids or not made:
        return
    path = os.path.join(d, "jobs.json")
    data = _read(path, None)
    if not isinstance(data, dict) or not isinstance(data.get("jobs"), list):
        return
    each = round(total / len(made), 4)
    for j in data["jobs"]:
        if isinstance(j, dict) and j.get("id") in ids and not _n(j.get("estimate_usd")) > 0:
            j["estimate_usd"] = each
    tmp = path + f".{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    replace_keeping_damaged(tmp, path)


def _advance_cloud(d: str, o: dict, todo: list[str], tried: set) -> bool:
    """Queue the next batch of cloud videos, but only if it fits in what is left of the cap, checked against everything the series has spent or queued. Stops, and says so, when it does not.
    One decision at a time (a lock across processes), the record is read again under it, and anything unexpected stops the run rather than leaving it armed."""
    from .projectlock import locked
    from .render import enqueue
    from .routing import FALLBACK_USD, batch_usd
    try:
        with locked(d):
            o = (_read(os.path.join(d, "project.json"), {}) or {}).get("overnight") or {}
            if not o.get("active") or not o.get("cloud"):
                return False
            cap = _n(o.get("cap_usd"))
            if not (MIN_CAP <= cap <= MAX_CAP) or not _armed(d, o):          # no cap that can be read, and no record this computer did not make, is permission to spend
                return _stop_blocked(d, "This project's Make my film settings were not made on this computer, or were changed, so nothing more was sent. Start Make my film again and set the limit.")
            tried = set(o.get("video_tried") or [])
            todo = [t for t in todo if t not in tried]
            _, committed = _ledger(d, o)
            room = cap - committed
            provider, model = o.get("video_provider"), o["video"]
            chunk, est = [], 0.0
            for n in range(1, min(len(todo), MAX_CHUNK) + 1):
                e = batch_usd(d, todo[:n], provider, model, "video")           # the batch itself is priced, not one shot multiplied
                e = e if isinstance(e, (int, float)) and e == e and e > 0 else FALLBACK_USD["video"] * n
                if e * CLOUD_SAFETY > room + 1e-9 or (n > 1 and e > cap * CHUNK_OF_CAP):
                    break
                chunk, est = todo[:n], e
            if not chunk:
                left = len(todo)
                nxt = batch_usd(d, todo[:1], provider, model, "video") if todo else 0.0
                nxt = nxt if isinstance(nxt, (int, float)) and nxt == nxt and nxt > 0 else FALLBACK_USD["video"]
                _set(d, active=False, stopped="cap", finished=int(time.time()),
                     message=f"Stopped at your ${cap:.2f} limit: about ${committed:.2f} is spent or queued and the next video (about ${nxt:.2f}) does not fit. {left} shot{'s' if left != 1 else ''} still {'have' if left != 1 else 'has'} no video. "
                             "Raise the limit to carry on; everything made is kept.")
                return False
            try:
                made = enqueue(d, chunk, provider, model, {}, [], kind="video")
            except SystemExit as e:                                             # the project's own budget or a provider check said no: stop, nothing is sent
                return _stop_blocked(d, str(e))
            _stamp_estimates(d, made, est)
            _set(d, video_tried=sorted(tried | set(chunk)))
            return True
    except LedgerUnreadable as e:
        return _stop_blocked(d, str(e) + " Nothing more was sent.")
    except Exception as e:                                                      # noqa: BLE001 - never leave a run armed after something unexpected
        return _stop_blocked(d, f"Make my film stopped because of an unexpected problem ({type(e).__name__}); nothing more was sent. {str(e)[:160]}")


def advance(d: str) -> bool:
    """Next overnight step once the queue is empty. True when new (free) work was queued."""
    from .golden import status as gs
    from .library import approve_keyframes, pending_keyframes
    from .render import ACTIVE, Store, enqueue
    o = (_read(os.path.join(d, "project.json"), {}) or {}).get("overnight") or {}
    if not o.get("active"):
        return False
    if o.get("cloud") and not _armed(d, o):                                   # a cloud record this computer did not make (copied, moved or edited) does nothing at all
        _set(d, active=False, stopped="blocked", finished=int(time.time()), message="This project's Make my film settings were not made on this computer, or were changed, so nothing more was done. Start Make my film again and set the limit.")
        return False
    if o.get("cloud"):
        try:
            _jobs(d)                                                              # if what has been spent cannot be read, nothing is sent (and nothing is exported on a guess)
        except LedgerUnreadable as e:
            _set(d, active=False, stopped="blocked", finished=int(time.time()), message=str(e) + " Nothing more was sent.")
            return False
    if any(j["state"] in ACTIVE for j in Store(d).jobs):
        return False
    if pending_keyframes(d):   # the best still of each shot (ones that passed the keyframe check first)
        approve_keyframes(d)
    g = gs(d)
    todo = [s["id"] for s in g["shots"] if s["keyframe"] and s["take"] == "none" and not s["locked"]]
    tried = set(o.get("video_tried") or [])
    todo = [t for t in todo if t not in tried]   # one attempt per shot overnight: a failure waits for you
    if todo and o.get("cloud"):
        return _advance_cloud(d, o, todo, tried)
    if todo:
        enqueue(d, todo, "comfyui", o["video"], {}, [], kind="video")
        _set(d, video_tried=sorted(tried | set(todo)))
        return True
    from .export import build
    p = _read(os.path.join(d, "project.json"), {})
    from .export import preset_for
    preset = preset_for(p.get("aspect_ratio"))
    try:
        out = build(d, preset)["path"]
    except Exception as e:   # the renders are safe; only the final cut failed
        out = None
        _set(d, error=f"The export failed: {e}")
    left = [s["id"] for s in gs(d)["shots"] if s["take"] == "none" and s["described"] and not s["locked"]]
    _set(d, active=False, finished=int(time.time()), export=out, stopped="done" if not left else "partial",
         message="" if not left else f"{len(left)} shot{'s' if len(left) != 1 else ''} could not be made ({', '.join(left[:6])}); the film shows them as title slates. Make them again from the Studio.")
    return False


def main(argv: list[str]) -> int:
    try:
        cap = argv[argv.index("--cap") + 1] if "--cap" in argv and argv.index("--cap") + 1 < len(argv) else None
        res = start(argv[1], confirmed="--confirmed" in argv, cloud="--cloud" in argv, cap_usd=cap) if argv[0] == "start" else {"stop": stop, "status": status}[argv[0]](argv[1])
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
