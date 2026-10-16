"""Two engine processes changing the same project at once must not undo each other (projectlock.py)."""
import json
import os
import subprocess
import sys
import textwrap
import time

import pytest

from pulseframe_analysis import projectlock, library

ROOT = os.path.dirname(os.path.dirname(__file__))
WORKER = textwrap.dedent("""
    import sys
    from pulseframe_analysis import library
    d, prefix, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
    for i in range(n):
        library.set_shot(d, f"{prefix}{i}", note=i)
""")


def _project(tmp_path):
    d = tmp_path / "p"
    d.mkdir()
    (d / "shots.json").write_text("{}")
    return str(d)


def test_two_processes_writing_different_shots_lose_nothing(tmp_path):
    d = _project(tmp_path)
    procs = [subprocess.Popen([sys.executable, "-c", WORKER, d, pre, "60"], cwd=ROOT) for pre in ("A", "B", "C")]
    assert all(p.wait(timeout=180) == 0 for p in procs)
    got = json.load(open(os.path.join(d, "shots.json")))
    assert len(got) == 180, f"{180 - len(got)} changes were lost"


def test_the_same_process_can_take_the_lock_again(tmp_path):
    d = _project(tmp_path)
    with projectlock.locked(d):
        with projectlock.locked(d):
            library.set_shot(d, "S01-01", locked=True)
    assert json.load(open(os.path.join(d, "shots.json")))["S01-01"]["locked"] is True


def test_a_crashed_holder_leaves_nothing_stale(tmp_path):
    d = _project(tmp_path)
    code = "import sys, os; from pulseframe_analysis import projectlock as P; c = P.locked(sys.argv[1]); c.__enter__(); os._exit(1)"
    subprocess.run([sys.executable, "-c", code, d], cwd=ROOT)
    t = time.time()
    with projectlock.locked(d, wait=5):
        pass
    assert time.time() - t < 3


def test_a_held_lock_makes_the_other_wait_then_say_so(tmp_path):
    d = _project(tmp_path)
    holder = subprocess.Popen([sys.executable, "-c", "import sys, time; from pulseframe_analysis import projectlock as P\nwith P.locked(sys.argv[1]):\n    print('held', flush=True); time.sleep(4)", d],
                              cwd=ROOT, stdout=subprocess.PIPE, text=True)
    assert holder.stdout.readline().strip() == "held"
    with pytest.raises(SystemExit, match="still changing"):
        with projectlock.locked(d, wait=0.5):
            pass
    with projectlock.locked(d, wait=15):                          # and once the holder is done, it gets its turn
        pass
    holder.wait(timeout=10)


def test_an_unwritable_project_is_left_to_report_its_own_error(tmp_path):
    with projectlock.locked(str(tmp_path / "does" / "not" / "exist" / "\0bad")):      # no folder to lock in: the block still runs
        pass
