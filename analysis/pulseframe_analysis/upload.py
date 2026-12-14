"""Getting a file to a provider before a render is sent: a streamed upload that cannot hang for ever, a bounded number of tries, a smaller copy of a take
for lip-sync, and the heartbeat that says in the Render queue what is happening. Nothing here is billed."""
from __future__ import annotations

import os
import re
import subprocess
import threading
import time
import uuid

import requests

from .safe import sha1 as _sha1

STREAM_FROM = 10 * 1024 * 1024      # Kie advises its streamed upload above 10 MB (base64 adds a third and has to arrive within one timeout)
IDLE_S = 60                         # no bytes moving for this long ends a try
REPLY_S = 180                       # and this long for the answer once everything is sent
SLOWEST_BPS = 50_000                # a try that averages less than this (and has run 15 minutes) is given up
TRIES = 3
WAITS = (5, 20)                     # seconds between tries

PROXY_MODELS = ("volcengine/video-to-video-lip-sync",)     # this one compresses anything over 1080p to 1080p and takes at most 500 MB, so a bigger copy buys nothing
PROXY_SHORT, PROXY_LONG, PROXY_BYTES = 1080, 2560, 50 * 1024 * 1024
MAX_LIPSYNC_BYTES = 500 * 1024 * 1024


class UploadFailed(Exception):
    """The file never reached the provider: nothing was sent to a model, nothing is billed."""


class Stopped(Exception):
    """The render stopped waiting while it was being made ready (cancelled, or another renderer has it): it must not be sent."""


# ---------------------------------------------------------------- what is happening to the one render being made ready

_CURRENT: "Preparing | None" = None


def stage(name: str, what: str | None = None) -> None:
    if _CURRENT:
        _CURRENT.say(name, what)


def progress(sent: int, total: int) -> None:
    if _CURRENT:
        _CURRENT.moved(sent, total)


class Preparing:
    """While a waiting render is prepared (copies, uploads), keep its claim and render.lock fresh, so that neither the app nor a second renderer
    takes it for stuck, and write what is happening for the Render queue. `beat(info) -> bool` is False once the job is no longer ours to send."""

    def __init__(self, beat, lock: str, every: float = 3.0, silent_limit: float = 1200.0):
        self.beat, self.lock, self.every, self.silent_limit = beat, lock, every, silent_limit
        self.info: dict = {"stage": "preparing", "name": None, "pct": None, "since": int(time.time())}
        self.stopped = False
        self.active = time.time()
        self._done = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def __enter__(self):
        global _CURRENT
        _CURRENT = self
        self._thread.start()
        return self

    def __exit__(self, *exc):
        global _CURRENT
        self._done.set()
        self._thread.join(timeout=30)
        _CURRENT = None
        self._safely(None)          # nothing is being uploaded any more
        return False

    def say(self, name: str, what: str | None) -> None:
        self.info.update(stage=name, name=what, pct=None)
        self.active = time.time()
        self._safely(dict(self.info))
        if self.stopped:
            raise Stopped()

    def moved(self, sent: int, total: int) -> None:
        self.info.update(stage="uploading", pct=int(sent * 100 / total) if total else None)
        self.active = time.time()
        if self.stopped:
            raise Stopped()

    def _safely(self, info: dict | None) -> None:
        try:
            if not self.beat(None if info is None else {**info, "t": int(time.time())}):
                self.stopped = True
        except (Exception, SystemExit):     # the heartbeat is a courtesy: a busy job list must never break the send (begin_send checks again)
            pass

    def _run(self) -> None:
        while not self._done.wait(self.every):
            if time.time() - self.active > self.silent_limit:     # nothing has moved for a long time: let the app see a stuck renderer
                return
            try:
                os.utime(self.lock)
            except OSError:
                pass
            self._safely(dict(self.info))


# ---------------------------------------------------------------- the upload itself

class MultipartFile:
    """A multipart/form-data body read from disk a block at a time. requests sends it block by block, so the socket timeout means
    "no progress for this long" instead of a limit on the whole file, and progress can be shown."""

    def __init__(self, path: str, fields: dict[str, str], filename: str, mime: str, deadline_s: float | None = None):
        boundary = uuid.uuid4().hex
        clean = lambda s: re.sub(r'[\r\n"\\]+', "_", str(s))
        head = "".join(f'--{boundary}\r\nContent-Disposition: form-data; name="{clean(k)}"\r\n\r\n{clean(v)}\r\n' for k, v in fields.items())
        head += f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{clean(filename)}"\r\nContent-Type: {clean(mime)}\r\n\r\n'
        self.content_type = f"multipart/form-data; boundary={boundary}"
        self._head, self._tail = head.encode("utf-8"), f"\r\n--{boundary}--\r\n".encode("ascii")
        self._size = os.path.getsize(path)
        self._file = open(path, "rb")
        self._total = len(self._head) + self._size + len(self._tail)
        self._sent = 0
        self._deadline_s = deadline_s if deadline_s is not None else max(900.0, self._total / SLOWEST_BPS)
        self._start: float | None = None

    def __len__(self) -> int:
        return self._total

    def read(self, n: int = -1) -> bytes:
        self._start = self._start or time.time()
        if time.time() - self._start > self._deadline_s:
            raise requests.exceptions.Timeout("The upload timed out: it was too slow.")
        n = self._total if n is None or n < 0 else n
        out, at, head, body = b"", self._sent, len(self._head), len(self._head) + self._size
        while n > len(out) and at < self._total:
            want = n - len(out)
            if at < head:
                piece = self._head[at:at + want]
            elif at < body:
                self._file.seek(at - head)
                piece = self._file.read(min(want, body - at))
                if not piece:
                    raise UploadFailed("The file changed while it was being uploaded. Nothing was sent or charged: try again.")
            else:
                piece = self._tail[at - body:at - body + want]
            out += piece
            at += len(piece)
        self._sent = at
        if out:
            progress(at, self._total)
        return out

    def close(self) -> None:
        self._file.close()


def with_retries(send, path: str, say=lambda text: None, sleep=None):
    """Run one upload. A lost connection, a timeout or a server error is tried TRIES times, then UploadFailed: it used to be retried for ever,
    leaving the render "waiting" with no reason shown. Refusals (bad key, no credit, rate limit) pass through as they are."""
    name = os.path.basename(path)
    for attempt in range(1, TRIES + 1):
        try:
            return send(path)
        except Exception as e:
            status = getattr(e, "status", None)
            if not (isinstance(e, requests.RequestException) or status in (408, 500, 502, 503, 504)):
                raise
            why = "it timed out" if isinstance(e, requests.Timeout) or "timed out" in str(e).lower() else f"the service answered {status}" if status else "the connection was lost"
            if attempt == TRIES:
                mb = os.path.getsize(path) / 1024 / 1024 if os.path.exists(path) else 0
                raise UploadFailed(f"Not sent (nothing was charged). {name} ({mb:.0f} MB) couldn't be uploaded after {TRIES} tries: {why}. "
                                   "Check your internet connection, then press Try again.") from e
            say(f"uploading {name} again (try {attempt + 1} of {TRIES}): {why}")
            (sleep or time.sleep)(WAITS[min(attempt - 1, len(WAITS) - 1)])


# ---------------------------------------------------------------- a smaller copy of a take for lip-sync

def video_size(path: str) -> tuple[int, int] | None:
    from .export import NO_WINDOW, ffmpeg
    err = subprocess.run([ffmpeg(), "-hide_banner", "-protocol_whitelist", "file", "-i", path], capture_output=True, text=True, errors="replace",
                         creationflags=NO_WINDOW, timeout=60).stderr
    line = next((x for x in err.splitlines() if " Video: " in x), "")
    m = re.search(r", (\d{2,5})x(\d{2,5})[ ,\[]", line + " ")
    return (int(m.group(1)), int(m.group(2))) if m else None


def lipsync_video(d: str, model: str, rel: str) -> str:
    """The project-relative video to upload for this lip-sync: the take itself, or a copy at 1080p when the take is larger than the model
    will use anyway. The take is never changed. Falls back to the take if no copy can be made."""
    path = os.path.join(d, rel)
    if model not in PROXY_MODELS or not os.path.isfile(path):
        return rel
    from .export import NO_WINDOW, ffmpeg
    size = os.path.getsize(path)
    try:
        wh = video_size(path)
    except (OSError, subprocess.SubprocessError):
        wh = None
    big = wh is not None and (min(wh) > PROXY_SHORT or max(wh) > PROXY_LONG)
    if big or size > PROXY_BYTES:
        key = _sha1(f"{rel}|{os.path.getmtime(path)}|{size}".encode()).hexdigest()[:12]
        out_rel = f"cache/lipsync-proxy/{key}.mp4"
        out = os.path.join(d, out_rel)
        if not os.path.exists(out):
            stage("shrinking", os.path.basename(path))
            os.makedirs(os.path.dirname(out), exist_ok=True)
            part = out + ".part.mp4"
            factor = f"min(1\\,min({PROXY_SHORT}/min(iw\\,ih)\\,{PROXY_LONG}/max(iw\\,ih)))"
            try:
                p = subprocess.run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-protocol_whitelist", "file", "-i", path, "-an",
                                    "-vf", f"scale=w=trunc(iw*{factor}/2)*2:h=trunc(ih*{factor}/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
                                    "-maxrate", "20M", "-bufsize", "40M", "-pix_fmt", "yuv420p", "-movflags", "+faststart", part],
                                   capture_output=True, text=True, errors="replace", creationflags=NO_WINDOW, timeout=900)
                if p.returncode == 0 and os.path.getsize(part) > 0:
                    os.replace(part, out)
            except (OSError, subprocess.SubprocessError):
                pass
            finally:
                if os.path.exists(part):
                    os.remove(part)
        if os.path.exists(out) and (big or os.path.getsize(out) < size):
            return out_rel
    if size > MAX_LIPSYNC_BYTES:
        raise UploadFailed(f"Not sent (nothing was charged). This take is {size / 1024 / 1024:.0f} MB and the lip-sync model takes at most 500 MB, "
                           "and a smaller copy couldn't be made. Lip-sync the take before upscaling it.")
    return rel
