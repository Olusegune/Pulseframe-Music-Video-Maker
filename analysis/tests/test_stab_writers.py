"""STAB-10: no writer, locked or not, saves over a project file that cannot be read."""
import ast
import glob
import importlib
import os

import pytest

import pulseframe_analysis
from pulseframe_analysis.projectlock import STATE_FILES

PKG = os.path.dirname(pulseframe_analysis.__file__)


def _path_writers():
    """Every module's `_write(path, data)` helper."""
    for f in sorted(glob.glob(os.path.join(PKG, "*.py"))):
        for n in ast.parse(open(f, encoding="utf-8").read()).body:
            if isinstance(n, ast.FunctionDef) and n.name == "_write" and [a.arg for a in n.args.args] == ["path", "data"]:
                yield os.path.basename(f)[:-3]


@pytest.mark.parametrize("module", list(_path_writers()))
def test_a_damaged_file_survives_every_write_helper(module, tmp_path):
    write = importlib.import_module(f"pulseframe_analysis.{module}")._write
    for name in STATE_FILES:
        p = tmp_path / name
        p.write_bytes(b'{"work": "half')
        with pytest.raises(SystemExit, match="damaged"):
            write(str(p), {})
        assert p.read_bytes() == b'{"work": "half'
    assert not list(tmp_path.glob("*.tmp"))


def test_no_json_writer_swaps_a_file_in_by_itself():
    """A new writer must use replace_keeping_damaged. packer is the exception: restoring is how a damaged project is put right."""
    bare = []
    for f in glob.glob(os.path.join(PKG, "*.py")):
        if os.path.basename(f) in ("packer.py", "projectlock.py"):
            continue
        src = open(f, encoding="utf-8").read()
        for n in ast.walk(ast.parse(src)):
            if isinstance(n, ast.FunctionDef):
                body = ast.get_source_segment(src, n)
                if "json.dump" in body and "os.replace(" in body:
                    bare.append(f"{os.path.basename(f)}:{n.name}")
    assert bare == []
