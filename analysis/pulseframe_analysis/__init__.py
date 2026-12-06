"""PULSEFRAME analysis engine."""
import json as _json
import os as _os
import time as _time

_replace = _os.replace


def _keep_damaged(dst) -> None:
    """A settings file that cannot be read looks empty to the code that opens it, and the next save would write that emptiness over it. Copy it aside first, so nothing is lost."""
    path = _os.fsdecode(dst)
    if not path.lower().endswith(".json"):
        return
    try:
        with open(path, "rb") as f:
            old = f.read()
    except OSError:
        return                                      # not there yet
    if not old.strip():
        return
    try:
        _json.loads(old.decode("utf-8-sig"))
    except (ValueError, RecursionError):
        try:
            with open(f"{path}.damaged-{_time.time_ns()}", "xb") as f:
                f.write(old)
        except OSError:
            pass


def _replace_with_retry(src, dst, *a, **kw):
    """Every save writes a temp file and renames it over the real one. On Windows, a sync client, a virus scanner or the search indexer
    can hold the target open for a moment and the rename fails with WinError 32/5; trying again for a couple of seconds almost always works."""
    _keep_damaged(dst)
    delay = 0.05
    for attempt in range(12):
        try:
            return _replace(src, dst, *a, **kw)
        except PermissionError:
            if attempt == 11:
                raise
            _time.sleep(delay)
            delay = min(delay * 1.6, 0.4)


_os.replace = _replace_with_retry


def _friendly_crash(exc_type, exc, tb):
    """Any engine command that dies on something unexpected reports ONE readable line the app can show, and keeps the full trace on stderr."""
    import json as _json
    import sys as _sys
    import traceback as _tb
    _tb.print_exception(exc_type, exc, tb)
    try:
        print(_json.dumps({"event": "error", "message": f"The engine hit an unexpected problem ({exc_type.__name__}: {str(exc)[:240]}). Nothing was lost; try again, and if it keeps happening, send me this line."}), flush=True)
    except Exception:
        pass
    _sys.exit(1)


import sys as _sys0  # noqa: E402
if _sys0.excepthook is _sys0.__excepthook__:
    _sys0.excepthook = _friendly_crash
