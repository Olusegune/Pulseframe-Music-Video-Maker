"""A key pasted into a prompt or note is not sent. All values here are made up."""
import re

import pytest

from pulseframe_analysis import render, secretguard

FAL = "0a1b2c3d-1111-2222-3333-444455556666:" + "ab12" * 8


@pytest.mark.parametrize("key", [FAL, "sk-proj-" + "A1b2" * 10, "AIza" + "x" * 35])
def test_key_shapes_are_found_in_words(key):
    assert secretguard.has_secret({"prompt": f"warmer light {key} please"})
    assert secretguard.has_secret({"input": [{"type": "text", "text": key}]})


def test_a_saved_key_of_any_shape_is_found(monkeypatch):
    monkeypatch.setenv("KIE_KEY", "made-up-saved-value-123456")
    assert secretguard.has_secret({"prompt": "note: made-up-saved-value-123456"})


def test_ordinary_words_and_links_pass():
    assert not secretguard.has_secret({"prompt": "ink-wash mountains, a risk-taking camera, sk-8 board", "image_url": "https://x/" + FAL, "seed": 4})


def test_the_refusal_never_repeats_the_key():
    with pytest.raises(render.RequestProblem) as e:
        render._no_secrets({"prompt": FAL})
    assert FAL not in str(e.value) and "nothing was charged" in str(e.value)


def test_every_billable_send_is_checked_first():
    source = open(render.__file__, encoding="utf-8").read()
    sends = re.findall(r'_no_secrets\(payload\)\s+store\.update\(j, state="submitting"', source)
    assert len(sends) == source.count('store.update(j, state="submitting"') == 3
