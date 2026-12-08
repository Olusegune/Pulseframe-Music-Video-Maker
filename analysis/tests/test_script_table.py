"""A shot list written as a Markdown table is read, one shot a row."""
from pulseframe_analysis.script_import import preview, read_script

DOC = """# NIGHT SONG
## Direction
A mountain courtyard at night. A woman plays beside a lamp.

| Asset | Direction |
|---|---|
| Singer | A calm man in a long coat |

| Shot | Lyric cue | Picture and performance |
|---|---|---|
| 01 | Opening instrumental | Macro on her fingers plucking the first phrase. |
| 02 | \u201cHold the light\u201d | The singer steps through the round gate. |

## Edit notes
Keep the early song grounded in wood and stone.
"""


def _write(tmp_path, text):
    p = tmp_path / "direction.md"
    p.write_text(text, encoding="utf-8")
    return str(p)


def test_each_row_is_a_shot_and_nothing_else_is(tmp_path):
    _, _, scenes, how = read_script(_write(tmp_path, DOC))
    shots = [s for sc in scenes for s in sc.shots]
    assert how == "flexible" and len(shots) == 2
    assert shots[0].description.startswith("Macro on her fingers") and not shots[0].lyric_cue
    assert shots[1].lyric_cue == "Hold the light" and "wood and stone" not in shots[1].description


def test_the_preview_accepts_it(tmp_path):
    out = preview(_write(tmp_path, DOC))
    assert out["ok"] and out["shots"] == 2


def test_a_table_without_a_shot_column_is_not_read_as_shots(tmp_path):
    out = preview(_write(tmp_path, "| Asset | Direction |\n|---|---|\n| Singer | A calm man |\n"))
    assert not out["ok"] and "found no scene text" in out["reason"]
