"""The JSON Schemas a Producer plugin is given: one for what the app ACCEPTS and a stricter one for what a plugin SHOULD write. They are checked against the importer itself, the real
plugin's example, and the provisional manifest a plugin wrote when it did not have the schema (which the app could not read)."""
import json
import os
import zipfile

import pytest

jsonschema = pytest.importorskip("jsonschema")

from pulseframe_analysis import producer_import as PI
from tests.test_producer_import import PLUGIN_ZIP, _minimal_package

pytestmark = pytest.mark.unit
DOCS = os.path.join(os.path.dirname(__file__), "..", "..", "docs")


def load(name):
    with open(os.path.join(DOCS, name), encoding="utf-8") as f:
        return json.load(f)


BASE, STRICT, OVERLAY = load("pulseframe_production_manifest.schema.json"), load("pulseframe_production_manifest.strict.schema.json"), load("pulseframe_overlay_map.schema.json")
PROVISIONAL = {"manifest_version": "1.0", "package_type": "pulseframe-production", "title": "Exit Plan", "production_id": "x", "assets": [{"asset_id": "A", "name": "a"}],
               "media_files": ["a.png"], "schema_verification": "UNVERIFIED", "import_readiness": "NOT_CONFIRMED"}


def errors(schema, doc):
    return sorted(e.message for e in jsonschema.Draft202012Validator(schema).iter_errors(doc))


def good_manifest():
    """A package written to every rule of the plugin instructions."""
    asset = lambda i, kind, f: {"id": i, "name": i, "kind": kind, "canonical": True, "files": [f], "locked_rules": ["a short rule"], "flexible_rules": [], "description": "d"}
    return {"schema_version": "1.0", "project": {"id": "p", "title": "T", "aspect_ratio": "16:9", "visual_style": "painterly 3D"},
            "song": {"source": "media/AUDIO_MASTER.wav", "duration_seconds": 190.0, "lyrics_file": "sources/lyrics.txt"},
            "assets": {"characters": [asset("char_a", "character", "assets/characters/a.png")], "wardrobe": [], "props": [], "environments": [asset("env_a", "environment", "assets/environments/a.png")], "references": []},
            "choreography": [], "continuity": {"production_bible": "docs/PRODUCTION_BIBLE.md", "rules": ["r"], "known_exceptions": []}, "qa": {"readiness": "READY", "report": "docs/QA_REPORT.md"},
            "shots": [{"id": "s1", "song_section": "Verse 1", "environment_id": "env_a", "character_ids": ["char_a"], "action": "A walks.", "performance": "calm", "expression": "soft",
                       "framing": "wide", "camera": "push in", "lighting": "warm"}]}


def test_the_schemas_are_valid_json_schemas():
    for s in (BASE, STRICT, OVERLAY):
        jsonschema.Draft202012Validator.check_schema(s)


def test_everything_the_importer_opens_is_accepted(tmp_path):
    root, manifest, m = PI.open_package(_minimal_package(tmp_path))
    assert errors(BASE, m) == []
    with zipfile.ZipFile(PLUGIN_ZIP) as z:
        name = next(n for n in z.namelist() if n.endswith("example_manifest.json"))
        assert errors(BASE, json.load(z.open(name))) == []                        # the real plugin's own example


def test_what_the_plugin_wrote_without_the_schema_is_not_accepted_and_the_app_says_why(tmp_path):
    assert any("schema_version" in e for e in errors(BASE, PROVISIONAL))
    pk = tmp_path / "pkg"
    pk.mkdir()
    (pk / "pulseframe_manifest.json").write_text(json.dumps(PROVISIONAL))
    with pytest.raises(SystemExit) as e:
        PI.open_package(str(pk))
    msg = str(e.value)
    assert "pulseframe_manifest.json was found" in msg and "schema_version, project" in msg and "manifest_version" in msg and "pulseframe_production_manifest.schema.json" in msg
    with pytest.raises(SystemExit, match="needs schema_version, project"):
        PI.open_package(str(pk / "pulseframe_manifest.json"))
    with pytest.raises(SystemExit, match="schema.json"):
        PI.open_package(str(tmp_path))                                              # nothing at all: the message still points to the format


def test_a_package_written_to_the_rules_passes_both_and_a_sloppy_one_passes_only_the_first():
    good = good_manifest()
    assert errors(BASE, good) == [] and errors(STRICT, good) == []
    sloppy = json.loads(json.dumps(good))
    sloppy["shots"][0].pop("song_section")                                           # no lyric cue and no section: it cannot be placed
    sloppy["assets"]["characters"][0]["files"] = ["assets/characters/a.md"]            # a written spec is not a picture
    sloppy["song"]["lyrics_file"] = None
    assert errors(BASE, sloppy) == []                                                # the app still opens it
    bad = errors(STRICT, sloppy)
    assert any("not valid under any of the given schemas" in e for e in bad) and any(".md" in e or "does not match" in e for e in bad)


def test_the_strict_rules_are_the_instructions():
    good = good_manifest()
    cases = {
        "a path with a space": lambda m: m["assets"]["characters"][0].update(files=["assets/my file.png"]),
        "a parent folder in a path": lambda m: m["assets"]["characters"][0].update(files=["../a.png"]),
        "three pictures for one asset": lambda m: m["assets"]["characters"][0].update(files=["a.png", "b.png", "c.png"]),
        "a locked rule over 250 characters": lambda m: m["assets"]["characters"][0].update(locked_rules=["x" * 251]),
        "nine continuity rules": lambda m: m["continuity"].update(rules=["r"] * 9),
        "an empty shot list": lambda m: m.update(shots=[]),
        "no action": lambda m: m["shots"][0].pop("action"),
        "a video as the song": lambda m: m["song"].update(source=None),
        "an unknown readiness": lambda m: m["qa"].update(readiness="MAYBE"),
        "an unknown aspect ratio": lambda m: m["project"].update(aspect_ratio="5:3"),
    }
    for what, mutate in cases.items():
        m = json.loads(json.dumps(good))
        mutate(m)
        assert errors(STRICT, m), what


def test_the_accepting_schema_is_not_stricter_than_the_app():
    """Whatever it rejects, the importer really cannot use; whatever it allows, the importer does not refuse for being the wrong shape."""
    assert errors(BASE, {"schema_version": "1.0", "project": {"title": "T"}, "assets": {}}) == []
    assert errors(BASE, {"schema_version": "2.0", "project": {"title": "T"}, "assets": {}})
    assert errors(BASE, {"schema_version": "1.0", "project": "T", "assets": {}})
    assert errors(BASE, {"schema_version": "1.0", "project": {"title": "T"}, "assets": {"gadgets": []}})        # an unknown asset group is ignored by the app: the schema says so


def test_the_overlay_map_schema():
    ok = [{"id": "o1", "text": "I AM YOUR MOTHER!", "section": "chorus1", "file": "assets/overlays/t.svg"}]
    assert errors(OVERLAY, ok) == []
    assert errors(OVERLAY, [{"id": "o1", "text": "x", "section": "chorus 1", "file": "t.svg"}])
