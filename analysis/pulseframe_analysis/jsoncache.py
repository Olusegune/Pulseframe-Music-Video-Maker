"""A project file parsed once for as long as it does not change, for questions asked once per shot ("is someone singing here?").

On a long film those questions parsed the song map and project file thousands of times. Everyone who asks gets the SAME object, so only code that reads and never changes it may use this;
anything that edits and saves reads the file itself."""
from __future__ import annotations

import json
import os

_seen: dict[str, tuple] = {}


def read_only(path: str, default=None):
    try:
        st = os.stat(path)
        stamp = (st.st_mtime_ns, st.st_size, st.st_ino)
        hit = _seen.get(path)
        if hit and hit[0] == stamp:
            return hit[1]
        with open(path, encoding="utf-8") as f:
            value = json.load(f)
    except (OSError, ValueError):
        return default
    if len(_seen) > 64:                      # a long-lived process that has been through many projects
        _seen.clear()
    _seen[path] = (stamp, value)
    return value
