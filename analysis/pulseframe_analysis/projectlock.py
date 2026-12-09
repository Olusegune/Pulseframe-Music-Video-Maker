"""One writer at a time per project, across processes.

PULSEFRAME runs each action as its own engine process (and renders in another one), and an AI agent or a script can run beside the app. Every settings file is written whole
and atomically, so a file is never torn; but two processes that each read a file, change one thing and write it back can still undo each other (the later write carries the
earlier one's old copy). `locked(project)` makes a read-change-write a single step: while one process holds it, another waits its turn.

  with projectlock.locked(d):          # read shots.json, change it, write it back
      ...

The lock is held through the operating system on a small file in the project's cache folder, so it is released the moment a process ends, even if it crashes (nothing stale is
ever left behind). It can be taken again by the same process while held (a change that calls another change), and it gives up with a plain message after a while instead of
waiting forever.
"""
from __future__ import annotations

import contextlib
import functools
import json
import os
import sys
import threading
import time

WAIT_S = 20.0
_held: dict[str, list] = {}          # lock file path -> [depth, file]
_guard = threading.RLock()
_threads: dict[str, threading.RLock] = {}  # same-thread nesting only; another thread waits


# the files that hold a filmmaker's work and what was paid for (the song map is not here: nothing writes it back without first reading its lyrics)
STATE_FILES = ("project.json", "shots.json", "keyframes.json", "jobs.json", "directed.json", "production.json", "overlays.json", "timeline.json", "broll.json", "coverage.json", "agreement.json", "ledger.json", "production_run.json")


def keep_damaged(path: str) -> None:
    """Stop before writing over a project file that cannot be read: it may still hold work that can be recovered."""
    name = os.path.basename(path)
    if name not in STATE_FILES:
        return
    try:
        with open(path, "rb") as f:
            raw = f.read()
    except (OSError, ValueError):
        return                                         # not there (or not readable just now): the writer reports that itself
    if not raw:
        return
    try:
        json.loads(raw.decode("utf-8-sig"))
    except (ValueError, RecursionError):
        raise SystemExit(f"This project's file {name} is damaged, so nothing was changed. Restore the project from a backup (or from a copy of it) and try again.")


def replace_keeping_damaged(tmp: str, path: str) -> None:
    """`os.replace` for saved JSON. Every writer goes through here, whether or not it holds the project lock (a test checks that)."""
    try:
        keep_damaged(path)
    except SystemExit:
        with contextlib.suppress(OSError):
            os.remove(tmp)
        raise
    os.replace(tmp, path)


def refuse_damaged(d: str) -> None:
    """Writers read a file, change it and write it back, and a file they cannot read looks empty to them. So nothing is changed while one is damaged."""
    for name in STATE_FILES:
        keep_damaged(os.path.join(d, name))


def _path(d: str) -> str:
    return os.path.join(d, "cache", ".project.lock")


def _try(f) -> bool:
    try:
        if sys.platform == "win32":
            import msvcrt
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except OSError:
        return False


def _release(f) -> None:
    try:
        if sys.platform == "win32":
            import msvcrt
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl
            fcntl.flock(f.fileno(), fcntl.LOCK_UN)
    finally:
        f.close()


def writes(fn):
    """For a function whose first argument is the project folder and which reads a file, changes it and saves it: the whole call holds the lock."""
    @functools.wraps(fn)
    def held(d, *args, **kwargs):
        with locked(d):
            return fn(d, *args, **kwargs)
    return held


@contextlib.contextmanager
def locked(d: str, wait: float = WAIT_S, check: bool = True):
    """Hold the project's write lock for the block. `check=False` is for putting a damaged project right."""
    try:
        path = os.path.normcase(os.path.realpath(_path(d)))
    except ValueError:  # an invalid path is left to the write to report, as before
        path = os.path.abspath(_path(d))
    deadline = time.monotonic() + max(0.0, wait)
    with _guard:
        thread_lock = _threads.setdefault(path, threading.RLock())
    message = "Another PULSEFRAME action is still changing this project. Wait a moment and try again."
    if not thread_lock.acquire(timeout=max(0.0, deadline - time.monotonic())):
        raise SystemExit(message)
    try:
        held = _held.get(path)
        if held:
            held[0] += 1
        else:
            try:
                if not os.path.isdir(d):
                    raise OSError("no project folder")
                os.makedirs(os.path.dirname(path), exist_ok=True)
                f = open(path, "a+b")
            except (OSError, ValueError):
                f = None
            if f is not None:
                try:
                    if os.path.getsize(path) == 0:
                        f.write(b"0")
                        f.flush()
                    while not _try(f):
                        if time.monotonic() >= deadline:
                            raise SystemExit(message)
                        time.sleep(0.02)
                except BaseException:
                    f.close()
                    raise
            if check:
                try:
                    refuse_damaged(d)
                except BaseException:
                    if f is not None:
                        _release(f)
                    raise
            _held[path] = held = [1, f]
        try:
            yield
        finally:
            held[0] -= 1
            if held[0] == 0:
                _held.pop(path, None)
                if held[1] is not None:
                    _release(held[1])
    finally:
        thread_lock.release()
