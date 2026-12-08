"""The Blender add-on, run in a real headless Blender: what it writes must pass the app's own checker and attach. Skipped where Blender is not installed."""
import glob
import json
import os
import shutil
import subprocess
import textwrap

import pytest

from pulseframe_analysis import shotbridge

ADDON = os.path.join(os.path.dirname(__file__), "..", "..", "blender")
FOUND = sorted(set(glob.glob(r"C:\Program Files\Blender Foundation\Blender *\blender.exe") + glob.glob("/Applications/Blender*.app/Contents/MacOS/Blender") + ([shutil.which("blender")] if shutil.which("blender") else [])))

pytestmark = pytest.mark.skipif(not FOUND, reason="Blender is not installed")

SCENE = """
import sys, json, bpy
sys.path.insert(0, {addon!r})
import pulseframe_shotbridge as pf
pf.register()
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, 6
scene.render.fps, scene.render.fps_base = 24, 1.001
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
cam = scene.camera
cam.keyframe_insert("location", frame=1)
cam.location.x += 2
cam.keyframe_insert("location", frame=6)
cube = bpy.data.objects["Cube"]
cube["pf_asset_id"], cube["pf_role"] = "c_sege", "character"
scene.timeline_markers.new("Hand reaches the handle", frame=3)
before = (scene.render.engine, scene.render.resolution_x, scene.render.filepath, scene.frame_current)
out = {{}}
pf.export(scene, {package!r}, "S01-04", "Door", 12.5, "Exit Plan")
out["restored"] = before == (scene.render.engine, scene.render.resolution_x, scene.render.filepath, scene.frame_current)
other = bpy.data.objects.new("B", bpy.data.cameras.new("B"))
scene.collection.objects.link(other)
lone = scene.timeline_markers.new("lone", frame=5)
lone.camera = other
out["lone"] = [pf.camera_of(scene).name, pf.cuts(scene)]
scene.timeline_markers.remove(lone)
scene.timeline_markers.new("first", frame=1).camera = cam
scene.timeline_markers.new("cut", frame=4).camera = other
out["cut"] = pf.check(scene, "S01-04")
try:
    pf.export(scene, {refused!r}, "S01-04")
except ValueError as e:
    out["refused"] = str(e)
out["bad_id"] = pf.check(scene, "../x")
print("PFRESULT " + json.dumps(out))
"""


@pytest.mark.parametrize("blender", FOUND, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_package_from_blender_passes_the_checker_and_a_cut_is_refused(blender, tmp_path):
    package, refused = str(tmp_path / "shot.shotbridge"), str(tmp_path / "cut.shotbridge")
    script = tmp_path / "scene.py"
    script.write_text(textwrap.dedent(SCENE).format(addon=os.path.abspath(ADDON), package=package, refused=refused), encoding="utf-8")
    run = subprocess.run([blender, "--background", "--factory-startup", "--python-exit-code", "1", "--python", str(script)],
                         capture_output=True, text=True, timeout=300)
    assert run.returncode == 0, run.stdout[-3000:] + run.stderr[-3000:]
    out = json.loads(next(line for line in run.stdout.splitlines() if line.startswith("PFRESULT ")).split(" ", 1)[1])
    assert out["restored"]
    assert out["lone"] == ["B", []]          # before the first camera marker Blender already looks through its camera
    assert "camera cut at frame 4" in out["refused"] and not os.path.exists(refused)
    assert any("shot id" in p for p in out["bad_id"])

    res = shotbridge.check(package)
    m = res["manifest"]
    assert res["warnings"] == [] or all("Blender" in w for w in res["warnings"])
    assert m["frames"] == {"start": 1, "end": 6} and (m["resolution"]["width"], m["resolution"]["height"]) == (1280, 720)
    assert m["frameRate"] == {"num": 24000, "den": 1001}
    rows = m["camera"]["frames"]
    assert len(rows) == 6 and rows[-1]["matrix"][3] - rows[0]["matrix"][3] == pytest.approx(2, abs=1e-4)          # the camera moved along x
    assert m["assignments"] == [{"objectName": "Cube", "assetId": "c_sege", "role": "character"}]
    assert m["cues"] == [{"frame": 3, "text": "Hand reaches the handle"}]
    assert [s["frame"] for s in m["stills"]] == [1, 6]

    ffprobe = shutil.which("ffprobe")
    if ffprobe:
        import zipfile
        video = tmp_path / "preview.mp4"
        video.write_bytes(zipfile.ZipFile(package).read("preview.mp4"))
        info = subprocess.run([ffprobe, "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                               "stream=width,height,nb_read_frames", "-of", "csv=p=0", str(video)], capture_output=True, text=True, timeout=60)
        assert info.stdout.strip() == "1280,720,6"

    # Prove the real package can be ingested by the same app path, not only parsed.
    from pulseframe_analysis import previs
    project = tmp_path / "film"
    project.mkdir()
    (project / "project.json").write_text(json.dumps({"library": {"items": [{"id": "c_sege", "kind": "character", "name": "Sege"}]}}))
    (project / "production.json").write_text(json.dumps({"scenes": [{"number": 1, "shots": [{"id": "S01-04", "start": 12.5, "end": 12.75025}]}]}))
    attached = previs.attach(str(project), "S01-04", package)
    assert attached["current"] == 1 and attached["route"] == "planning"
    assert attached["versions"][0]["assignments"][0]["item"] == "c_sege"
