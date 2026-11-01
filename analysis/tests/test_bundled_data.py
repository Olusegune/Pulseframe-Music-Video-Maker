"""Every data file the engine reads from its own folder must be packaged with the app. The installed app once shipped without presets_builtin.json (only the .py files and styles.json were listed),
so the preset library showed a file-not-found error on a clean install while every test, which runs from the source folder, passed."""
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENGINE = os.path.join(ROOT, "analysis", "pulseframe_analysis")


def test_every_non_python_file_in_the_engine_folder_is_listed_in_the_app_bundle():
    conf = json.load(open(os.path.join(ROOT, "src-tauri", "tauri.conf.json"), encoding="utf-8"))
    bundled = set(conf["bundle"]["resources"].keys())
    data = [f for f in os.listdir(ENGINE) if os.path.isfile(os.path.join(ENGINE, f)) and not f.endswith((".py", ".pyc"))]
    missing = [f for f in data if f"../analysis/pulseframe_analysis/{f}" not in bundled]
    assert not missing, f"not packaged with the app: {missing}. Add them to bundle.resources in src-tauri/tauri.conf.json."
