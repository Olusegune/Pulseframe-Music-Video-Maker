"""Test types. Every test carries at least one of: unit, integration, e2e, regression, acceptance, security (see docs/TESTING.md).
Run one kind with `python -m pytest -m security` (or unit, integration, e2e, regression, acceptance). A module can also mark tests itself (pytestmark or
@pytest.mark.x); the lists below only add the type for the older modules, by what the module does."""
import ipaddress
import os
import socket

import pytest

os.environ.setdefault("PULSEFRAME_NO_AUTODETECT", "1")      # tests never pick up a model server that happens to run on the machine


# No test may reach the internet or read a saved key (a unit run once tried to call fal.ai). Loopback stays open for the fake local servers.
# This covers the test process; child processes get a dead proxy, which stops ordinary HTTP clients.
def strip_keys(env):
    """Take every key out of the environment, whoever it belongs to: a list of providers missed ElevenLabs once."""
    for name in list(env):
        if name.upper().endswith("_KEY"):
            del env[name]


strip_keys(os.environ)
for _name in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"):
    os.environ[_name] = "http://127.0.0.1:9"
os.environ["NO_PROXY"] = os.environ["no_proxy"] = "localhost,127.0.0.1,::1"
os.environ["PYTHON_KEYRING_BACKEND"] = "keyring.backends.null.Keyring"


def _local(host) -> bool:
    host = host.decode() if isinstance(host, bytes) else host
    if host in (None, "", "localhost"):
        return True
    try:
        ip = ipaddress.ip_address(host.split("%")[0])
    except ValueError:
        return host == socket.gethostname()
    return ip.is_loopback or ip.is_unspecified


def _refuse(host):
    if not _local(host):
        raise OSError(f"tests are offline: refused a connection to {host}")


_getaddrinfo, _connect, _connect_ex = socket.getaddrinfo, socket.socket.connect, socket.socket.connect_ex


def _guarded_getaddrinfo(host, *a, **k):
    _refuse(host)
    return _getaddrinfo(host, *a, **k)


def _guarded_connect(self, address):
    if isinstance(address, tuple):
        _refuse(address[0])
    return _connect(self, address)


def _guarded_connect_ex(self, address):
    if isinstance(address, tuple):
        _refuse(address[0])
    return _connect_ex(self, address)


socket.getaddrinfo, socket.socket.connect, socket.socket.connect_ex = _guarded_getaddrinfo, _guarded_connect, _guarded_connect_ex


# several parts together: real ffmpeg, files on disk, fake providers and local servers
INTEGRATION = {
    "test_captions", "test_cleanup", "test_comfy", "test_comfy_setup", "test_local_ai", "test_chaining", "test_promptwriter", "test_compose", "test_comfy_install", "test_midjourney", "test_lighting", "test_extend", "test_render_queue", "test_customframe", "test_editor_export", "test_keyframes", "test_layerkit", "test_llm", "test_media",
    "test_native_dialogue", "test_overlays", "test_overnight", "test_pipeline", "test_producer_import", "test_producer_plan", "test_recorded_dialogue", "test_refgen",
    "test_refgen_cards", "test_render", "test_review", "test_shapes", "test_show", "test_show_finish", "test_stills", "test_supervisor", "test_title_motion",
    "test_titlecard", "test_ffmpeg_flags", "test_charpack", "test_library", "test_e2e_journey", "test_create_from_song_flow", "test_transitions", "test_lipsync_timing", "test_changes", "test_track",
}
E2E = {"test_e2e_journey", "test_create_from_song_flow"}
# bugs that really happened (real renders, real crashes), kept from coming back
REGRESSION = {"test_video_models", "test_render", "test_replace_retry", "test_tmp_names", "test_crash_report", "test_doc_text", "test_stills", "test_regressions_sound", "test_choreography_scope", "test_offscreen_names", "test_prompt_dedupe", "test_acting_defaults", "test_lipsync_mode", "test_packer_nested", "test_sing_setting", "test_styleguard", "test_review_fix", "test_modelinfo"}
# promises the product makes to the user
ACCEPTANCE = {"test_golden", "test_acceptance", "test_create_from_song_flow", "test_e2e_journey", "test_transitions"}
# hostile input, paths and secrets
SECURITY = {"test_security", "test_previs", "test_shotbridge", "test_fonts", "test_updates", "test_security_sound", "test_security_timeline", "test_packer_nested", "test_upscale", "test_openrouter"}


def pytest_collection_modifyitems(items):
    for item in items:
        name = item.module.__name__.rsplit(".", 1)[-1]
        have = {m.name for m in item.iter_markers()}
        for marker, group in (("integration", INTEGRATION), ("e2e", E2E), ("regression", REGRESSION), ("acceptance", ACCEPTANCE), ("security", SECURITY)):
            if name in group and marker not in have:
                item.add_marker(getattr(pytest.mark, marker))
        have = {m.name for m in item.iter_markers()}
        if not have & {"integration", "e2e"}:
            item.add_marker(pytest.mark.unit)
