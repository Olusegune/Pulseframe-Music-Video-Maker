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
import os
import sys
import threading
import time

WAIT_S = 20.0
_held: dict[str, list] = {}          # lock file path -> [depth, file]
_guard = threading.RLock()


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
def locked(d: str, wait: float = WAIT_S):
    """Hold the project's write lock for the block."""
    path = os.path.abspath(_path(d))
    with _guard:
        held = _held.get(path)
        if held:
            held[0] += 1
        else:
            try:
                if not os.path.isdir(d):
                    raise OSError("no project folder")    # never make one just to lock it
                os.makedirs(os.path.dirname(path), exist_ok=True)
                f = open(path, "a+b")
            except (OSError, ValueError):         # a read-only or missing folder: there is nothing to protect, and the write itself will say what is wrong
                f = None
            if f is not None:
                if os.path.getsize(path) == 0:       # a byte to hold the lock on
                    f.write(b"0")
                    f.flush()
                deadline = time.monotonic() + wait
                while not _try(f):
                    if time.monotonic() > deadline:
                        f.close()
                        raise SystemExit("Another PULSEFRAME action is still changing this project. Wait a moment and try again.")
                    time.sleep(0.02)
            _held[path] = held = [1, f]
    try:
        yield
    finally:
        with _guard:
            held[0] -= 1
            if held[0] == 0:
                _held.pop(path, None)
                if held[1] is not None:
                    _release(held[1])
