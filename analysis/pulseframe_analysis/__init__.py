"""PULSEFRAME analysis engine."""
import os as _os
import time as _time

_replace = _os.replace


def _replace_with_retry(src, dst, *a, **kw):
    """Every save writes a temp file and renames it over the real one. On Windows, a sync client, a virus scanner or the search indexer
    can hold the target open for a moment and the rename fails with WinError 32/5; trying again for a couple of seconds almost always works."""
    delay = 0.05
    for attempt in range(12):
        try:
            return _replace(src, dst, *a, **kw)
        except PermissionError:
            if attempt == 11:
                raise
            _time.sleep(delay)
            delay = min(delay * 1.6, 0.4)


if _os.name == "nt":
    _os.replace = _replace_with_retry
