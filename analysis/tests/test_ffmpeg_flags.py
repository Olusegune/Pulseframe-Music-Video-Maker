"""FFmpeg 8 removed -filter_complex_script; the layer export reads its graph with -/filter_complex (FFmpeg 7.0 and newer)."""
import os
import subprocess

from pulseframe_analysis.export import ffmpeg


def test_the_ffmpeg_in_use_reads_a_filter_graph_from_a_file(tmp_path):
    graph = tmp_path / "graph.txt"
    graph.write_text("[0:v]hflip[out]", encoding="utf-8")
    r = subprocess.run([ffmpeg(), "-v", "error", "-f", "lavfi", "-i", "color=d=0.1:s=32x32", "-/filter_complex", os.fspath(graph), "-map", "[out]", "-f", "null", "-"],
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
