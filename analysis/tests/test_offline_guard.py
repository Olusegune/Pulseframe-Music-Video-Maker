"""The suite itself must not reach a provider or read a saved key (see conftest.py)."""
import socket

import keyring
import pytest


@pytest.mark.security
@pytest.mark.parametrize("host", ["api.fal.ai", "api.kie.ai", "93.184.216.34"])
def test_outside_connections_are_refused(host):
    with pytest.raises(OSError, match="tests are offline"):
        socket.create_connection((host, 443), timeout=1)


@pytest.mark.security
def test_no_saved_key_is_readable():
    assert keyring.get_password("pulseframe", "openai") is None
