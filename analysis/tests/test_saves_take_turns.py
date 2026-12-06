"""Each app action is its own process. A change that reads a file and saves it must not undo another made at the same moment."""
import json
import subprocess
import sys
from pathlib import Path

from pulseframe_analysis import overlays
from pulseframe_analysis.projectlock import locked
from tests.test_producer_import import _project

def _together(d: str, call: str, n: int = 10) -> list[int]:
    code = "import sys; d, n = sys.argv[1], int(sys.argv[2]); " + call
    ps = [subprocess.Popen([sys.executable, "-c", code, d, str(i)], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE) for i in range(n)]
    return [p.wait(timeout=120) for p in ps]


def test_layers_added_at_the_same_moment_are_all_kept(tmp_path):
    d = _project(tmp_path)
    before = len(overlays.load(d))
    assert _together(d, "from pulseframe_analysis import overlays as m; m.add(d, {'type': 'text', 'text': f'T{n}', 'start': n, 'end': n + 1})") == [0] * 10
    assert len(overlays.load(d)) == before + 10


def test_shot_looks_chosen_at_the_same_moment_are_all_kept(tmp_path):
    d = _project(tmp_path)
    name = next(iter(__import__("pulseframe_analysis.render", fromlist=["styles"]).styles()))
    assert _together(d, "from pulseframe_analysis import stylebible as m; m.set_shot(d, 'S01-%02d' % (n + 1), " + repr(name) + ")") == [0] * 10
    assert len(json.loads((Path(d) / "project.json").read_text(encoding="utf-8"))["look"]["shots"]) == 10


def test_locking_a_folder_that_is_not_there_does_not_make_it(tmp_path):
    with locked(str(tmp_path / "gone")):
        pass
    assert not (tmp_path / "gone").exists()
