"""The shared set code (worldlock) for the app to run. The code is in `setkit/worldlock.py`; here a change also waits for any other action that is changing the project."""
import sys

from .setkit import worldlock as _shared

READS = ("list", "get", "render", "check", "check_move", "collisions", "occupancy", "views3d", "versions", "preview", "ask")


def main(argv: list[str]) -> int:
    from . import projectlock
    if len(argv) < 2 or argv[0] in READS:
        return _shared.main(argv)
    try:
        with projectlock.locked(argv[1]):
            return _shared.main(argv)
    except SystemExit as e:
        if isinstance(e.code, str):               # the project is busy or damaged: said on screen, not as a crash
            _shared.C.emit(event="error", message=e.code)
            return 1
        raise


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
