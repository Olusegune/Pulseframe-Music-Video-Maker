"""Topaz Labs with your own key: sharper, larger pictures, straight from Topaz (developer.topazlabs.com, read 2026-12-10).

Kie and fal also sell Topaz and need no extra account; this is for people who already hold Topaz credits. The shape matches the other services `upscale` uses
(submit, then poll until a download link), except that the file itself is sent with the request instead of a link to it.
"""
from __future__ import annotations

import os

BASE = "https://api.topazlabs.com/image/v1"
MODEL = "Standard MAX"
_PROBLEM = {401: "Topaz did not accept the key. Check it in Settings.", 402: "Your Topaz account has no credits left.", 403: "Topaz refused this request for your account.",
            413: "That picture is too large for Topaz.", 415: "Topaz takes JPEG, PNG or TIFF pictures.", 429: "Topaz is busy. Try again in a minute."}


class Topaz:
    def __init__(self, session=None):
        self.key = os.environ.get("TOPAZ_KEY", "")
        if not self.key:
            raise SystemExit("Add your Topaz Labs API key in Settings to upscale with Topaz directly.")
        if session is None:
            import requests
            session = requests.Session()
        self.http = session

    def _headers(self) -> dict:
        return {"X-API-Key": self.key, "accept": "application/json"}

    def _check(self, r) -> dict:
        if r.status_code >= 400:
            from .render import RequestProblem
            raise RequestProblem(_PROBLEM.get(r.status_code, f"Topaz answered with an error ({r.status_code})."))
        return r.json()

    def submit_file(self, path: str, width: int, height: int) -> dict:
        """Send one picture. Returns {'id': the process id}. This is the call that spends Topaz credits."""
        with open(path, "rb") as f:
            r = self.http.post(f"{BASE}/enhance-gen/async", headers=self._headers(), files={"image": (os.path.basename(path), f)},
                               data={"model": MODEL, "output_width": str(width), "output_height": str(height), "output_format": "png"}, timeout=300)
        out = self._check(r)
        pid = out.get("process_id")
        if not pid:
            from .render import RequestProblem
            raise RequestProblem("Topaz accepted the picture but sent back no job number. Check your Topaz dashboard before trying again.")
        return {"id": str(pid)}

    def poll(self, model: str, task: str, meta=None) -> dict:
        s = self._check(self.http.get(f"{BASE}/status/{task}", headers=self._headers(), timeout=60))
        status = str(s.get("status", ""))
        if status in ("Failed", "Cancelled"):
            return {"state": "failed", "error": f"Topaz reports the upscale as {status.lower()}."}
        if status != "Completed":
            return {"state": "running", "detail": f"{s.get('progress', 0)}%"}
        d = self._check(self.http.get(f"{BASE}/download/{task}", headers=self._headers(), timeout=60))
        if not d.get("download_url"):
            return {"state": "running", "detail": "waiting for the download link"}
        return {"state": "done", "url": d["download_url"], "cost": s.get("credits"), "cost_unit": "topaz credits"}
