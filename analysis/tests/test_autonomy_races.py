"""Two `step` callers at once, and a person pressing Halt or Pause while a step is in the middle. Disposable project, fake queue and fake price: nothing is sent or charged."""
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

from pulseframe_analysis import autonomy, controller
from tests.test_autonomy import Q, _on, price
from tests.test_timeline import proj  # noqa: F401

pytestmark = pytest.mark.integration


def test_a_second_caller_during_the_price_check_does_not_queue_the_same_batch(proj):
    _on(proj)
    q = Q(proj)
    second = []

    def slow_price(batch):
        t = threading.Thread(target=lambda: second.append(autonomy.step(proj, q, price(2.0), now=1001.0)))
        t.start()
        t.join(60)
        return 2.0

    first = autonomy.step(proj, q, slow_price, now=1001.0)
    assert first["did"] == "queued"
    assert second and second[0]["did"] == "nothing", second
    assert q.calls == 1
    assert len(autonomy.load(proj)["spent"]) == 1


def test_many_threads_at_once_queue_one_batch(proj):
    _on(proj)
    q = Q(proj)
    start = threading.Barrier(8)
    out = []

    def go():
        start.wait()
        out.append(autonomy.step(proj, q, lambda b: (time.sleep(0.3), 2.0)[1], now=1001.0))

    threads = [threading.Thread(target=go) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(120)
    assert len(out) == 8
    assert q.calls == 1, [o["why"] for o in out]


CHILD = """
import sys, time
from pulseframe_analysis import autonomy
from tests.test_autonomy import Q
d, go = sys.argv[1], float(sys.argv[2])
q = Q(d)
while time.time() < go:
    time.sleep(0.01)
autonomy.step(d, q, lambda b: (time.sleep(1.5), 2.0)[1], now=1001.0)
print(q.calls)
"""


def test_several_processes_at_once_queue_one_batch(proj):
    _on(proj)
    analysis = str(Path(__file__).resolve().parents[1])
    go = str(time.time() + 6)
    procs = [subprocess.Popen([sys.executable, "-c", CHILD, proj, go], cwd=analysis, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for _ in range(4)]
    results = [p.communicate(timeout=180) for p in procs]
    assert all(p.returncode == 0 for p in procs), [r[1][-800:] for r in results]
    assert sum(int(r[0].strip().splitlines()[-1]) for r in results) == 1


@pytest.mark.parametrize("act", [lambda d: autonomy.halt(d, now=1001.0), controller.pause, controller.stop], ids=["halt", "pause", "stop"])
def test_halt_pause_or_stop_during_the_price_check_means_nothing_is_queued(proj, act):
    _on(proj)
    q = Q(proj)

    def price_while_the_person_says_no(batch):
        act(proj)
        return 2.0

    out = autonomy.step(proj, q, price_while_the_person_says_no, now=1001.0)
    assert out["did"] == "nothing", out
    assert q.calls == 0
    assert autonomy.load(proj)["spent"] == []


def test_a_crash_after_queueing_does_not_queue_again(proj):
    _on(proj)
    q = Q(proj)

    def queue_then_crash(batch):
        q(batch)
        raise RuntimeError("power cut")

    with pytest.raises(RuntimeError):
        autonomy.step(proj, queue_then_crash, price(2.0), now=1001.0)
    queued_batch_shots = q.calls
    autonomy.step(proj, q, price(2.0), now=1002.0)
    import json, os
    jobs = json.load(open(os.path.join(proj, "jobs.json"), encoding="utf-8"))["jobs"]
    shots = [j["shot_id"] for j in jobs]
    assert len(shots) == len(set(shots)), "a shot was queued twice"
    assert queued_batch_shots == 1
