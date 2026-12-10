"""Topaz Labs with your own key: upscale, sharpen and clean up pictures, and upscale videos, straight from Topaz (developer.topazlabs.com, read 2026-12-10).

Kie and fal also sell some of Topaz and need no extra account; this is for people who hold Topaz credits and want to choose the model. The shape matches the
other services `upscale` uses (submit, then poll until a download link), except that the file itself is sent instead of a link to it.

Pictures:  POST /image/v1/{enhance|enhance-gen|sharpen|denoise}/async, then /status/{id} and /download/{id}.
Videos:    POST /video/ (free: answers with the price), PATCH accept, PUT the file, PATCH complete-upload, then /video/{id}/status.
"""
from __future__ import annotations

import os

API = "https://api.topazlabs.com"
IMAGE = f"{API}/image/v1"
VIDEO = f"{API}/video"

# What can be picked, per job: (the name Topaz knows, the name shown, what it is good for, endpoint). The first is the default.
MODELS = {
    "upscale": [
        ("Standard MAX", "Standard Max", "The best all-round choice", "enhance-gen"),
        ("Wonder", "Wonder", "Generative: rebuilds fine detail", "enhance-gen"),
        ("Recovery V2", "Recovery", "Brings back detail in very small or soft pictures", "enhance-gen"),
        ("Redefine", "Redefine", "Creative: adds new detail, may change small things", "enhance-gen"),
        ("Standard V2", "Standard", "Faithful and quick", "enhance"),
        ("High Fidelity V2", "High fidelity", "Keeps an already good picture true", "enhance"),
        ("Low Resolution V2", "Low resolution", "Small or heavily compressed pictures", "enhance"),
        ("CGI", "Art and CGI", "Animation, 3D renders and illustration", "enhance"),
        ("Text Refine", "Text and shapes", "Lettering, logos and graphics", "enhance"),
    ],
    "sharpen": [(m, m, note, "sharpen") for m, note in (
        ("Standard", "General softness"), ("Strong", "Heavier blur"), ("Natural", "A gentle touch"), ("Portrait", "Faces"), ("Refocus", "Missed focus"),
        ("Lens Blur V2", "Blur from the lens"), ("Motion Blur", "Blur from movement"), ("Wildlife", "Fur and feathers"))],
    "denoise": [(m, m, note, "denoise") for m, note in (("Normal", "Light grain"), ("Strong", "Clear noise"), ("Extreme", "Very noisy pictures"))],
    "video": [(m, name, note, "video") for m, name, note in (
        ("prob-4", "Proteus", "The best all-round choice"), ("iris-3", "Iris", "Faces"), ("rhea-1", "Rhea", "The finest detail, made for 4×"),
        ("gcg-5", "Gaia CG", "Animation and 3D renders"), ("ghq-5", "Gaia HQ", "Footage that is already clean"), ("ahq-12", "Artemis HQ", "Good footage with a little noise"),
        ("amq-13", "Artemis Medium", "Medium quality footage"), ("alq-13", "Artemis Low", "Poor, compressed footage"), ("thd-3", "Theia Detail", "Pushes detail harder"),
        ("thf-4", "Theia Fidelity", "Detail with fewer artefacts"), ("nyx-3", "Nyx", "Removes noise and keeps texture"))],
}
SMOOTH_MODEL = "apo-8"          # Apollo: makes the in-between frames when a smoother frame rate is asked for
_PROBLEM = {401: "Topaz did not accept the key. Check it in Settings.", 402: "Your Topaz account has no credits left.", 403: "Topaz refused this request for your account.",
            413: "That file is too large for Topaz.", 415: "Topaz can't read that kind of file.", 429: "Topaz is busy. Try again in a minute.",
            503: "Topaz is down for maintenance. Try again later."}


def models(job: str) -> list[dict]:
    return [{"id": m, "name": name, "note": note} for m, name, note, _ in MODELS[job]]


def pick(job: str, model: str | None) -> str:
    """The model asked for if Topaz has it for this job, else the job's default."""
    ids = [m[0] for m in MODELS[job]]
    return model if model in ids else ids[0]


def _problem(text: str):
    from .render import RequestProblem
    return RequestProblem(text)


class Topaz:
    def __init__(self, session=None):
        self.key = os.environ.get("TOPAZ_KEY", "")
        if not self.key:
            raise SystemExit("Add your Topaz Labs API key in Settings to use Topaz directly.")
        if session is None:
            import requests
            session = requests.Session()
        self.http = session

    def _headers(self) -> dict:
        return {"X-API-Key": self.key, "accept": "application/json"}

    def _check(self, r) -> dict:
        if r.status_code >= 400:
            try:
                body = r.json()
            except ValueError:
                body = {}
            if body.get("errorCode") == "INSUFFICIENT_CREDITS":
                raise _problem(_PROBLEM[402])
            said = str(body.get("message") or "")[:200]
            raise _problem(_PROBLEM.get(r.status_code, f"Topaz answered with an error ({r.status_code}){': ' + said if said else '.'}"))
        return r.json()

    # ------------------------------------------------------------ pictures
    def submit_image(self, path: str, job: str, model: str | None = None, size: tuple[int, int] | None = None) -> dict:
        """Send one picture to be upscaled, sharpened or denoised. Returns {'id': the process id}. This is the call that spends Topaz credits."""
        model = pick(job, model)
        endpoint = next(m[3] for m in MODELS[job] if m[0] == model)
        data = {"model": model, "output_format": "png"}
        if job == "upscale" and size:
            data.update(output_width=str(size[0]), output_height=str(size[1]))
        with open(path, "rb") as f:
            r = self.http.post(f"{IMAGE}/{endpoint}/async", headers=self._headers(), files={"image": (os.path.basename(path), f)}, data=data, timeout=300)
        pid = self._check(r).get("process_id")
        if not pid:
            raise _problem("Topaz accepted the picture but sent back no job number. Check your Topaz dashboard before trying again.")
        return {"id": str(pid)}

    # ------------------------------------------------------------ videos
    def quote_video(self, path: str, info: dict, factor: int, model: str | None = None, fps: int | None = None) -> dict:
        """Describe the video to Topaz and get its price. Costs nothing and starts nothing. info: {duration, fps, w, h, audio}."""
        if not info.get("w") or not info.get("duration"):
            raise _problem("That take can't be read as a video.")
        source_fps = round(float(info.get("fps") or 24), 3)
        smoother = fps if fps and fps > source_fps + 1 else None
        ext = os.path.splitext(path)[1].lstrip(".").lower() or "mp4"
        output = {"resolution": {"width": info["w"] * factor // 2 * 2, "height": info["h"] * factor // 2 * 2}, "frameRate": smoother or source_fps,
                  "audioTransfer": "Copy" if info.get("audio") else "None", "videoEncoder": "H264", "videoProfile": "High", "container": "mp4"}
        if info.get("audio"):
            output["audioCodec"] = "AAC"
        filters = [{"model": pick("video", model)}]
        if smoother:
            filters.append({"model": SMOOTH_MODEL, "fps": smoother})
        body = {"source": {"container": ext, "size": os.path.getsize(path), "duration": round(info["duration"], 3), "frameCount": max(1, round(info["duration"] * source_fps)),
                           "frameRate": source_fps, "resolution": {"width": info["w"], "height": info["h"]}},
                "filters": filters, "output": output}
        out = self._check(self.http.post(f"{VIDEO}/", headers=self._headers(), json=body, timeout=60))
        if not out.get("requestId"):
            raise _problem("Topaz sent back no job number for this video.")
        return {"id": str(out["requestId"]), "credits": (out.get("estimates") or {}).get("cost"), "seconds": (out.get("estimates") or {}).get("time")}

    def submit_video(self, path: str, info: dict, factor: int, model: str | None = None, fps: int | None = None) -> dict:
        """Price it, accept the price, send the file. Accepting is what spends Topaz credits."""
        rid = self.quote_video(path, info, factor, model, fps)["id"]
        accepted = self._check(self.http.patch(f"{VIDEO}/{rid}/accept", headers=self._headers(), timeout=60))
        urls = accepted.get("urls") or []
        if not urls:
            raise _problem("Topaz accepted the video but gave nowhere to send it. Check your Topaz dashboard before trying again.")
        size = os.path.getsize(path)
        part = -(-size // len(urls))
        results = []
        with open(path, "rb") as f:
            for n, url in enumerate(urls, 1):
                r = self.http.put(url, data=f.read(part), timeout=900)          # the upload link carries its own permission: no key goes with it
                if r.status_code >= 400:
                    raise _problem(f"The video couldn't be uploaded to Topaz (part {n} of {len(urls)}). Topaz refunds a job whose video never arrives.")
                results.append({"partNum": n, "eTag": r.headers.get("ETag", "unused")})
        self._check(self.http.patch(f"{VIDEO}/{rid}/complete-upload/", headers=self._headers(), json={"uploadResults": results}, timeout=120))
        return {"id": rid, "video": True}

    # ------------------------------------------------------------ following a job
    def poll(self, model: str, task: str, meta=None) -> dict:
        if (meta or {}).get("video"):
            return self._poll_video(task)
        s = self._check(self.http.get(f"{IMAGE}/status/{task}", headers=self._headers(), timeout=60))
        status = str(s.get("status", ""))
        if status in ("Failed", "Cancelled"):
            return {"state": "failed", "error": f"Topaz reports the job as {status.lower()}."}
        if status != "Completed":
            return {"state": "running", "detail": f"{s.get('progress', 0)}%"}
        d = self._check(self.http.get(f"{IMAGE}/download/{task}", headers=self._headers(), timeout=60))
        if not d.get("download_url"):
            return {"state": "running", "detail": "waiting for the download link"}
        return {"state": "done", "url": d["download_url"], "cost": s.get("credits"), "cost_unit": "topaz credits"}

    def _poll_video(self, task: str) -> dict:
        s = self._check(self.http.get(f"{VIDEO}/{task}/status", headers=self._headers(), timeout=60))
        status = str(s.get("status", ""))
        if status in ("failed", "canceled"):
            return {"state": "failed", "error": s.get("message") or f"Topaz reports the video as {status}."}
        url = (s.get("download") or {}).get("url")
        if status != "complete" or not url:
            return {"state": "running", "detail": f"{round(s.get('progress') or 0)}%"}
        cost = (s.get("estimates") or {}).get("cost") or []
        return {"state": "done", "url": url, "cost": cost[0] if cost else None, "cost_unit": "topaz credits"}
