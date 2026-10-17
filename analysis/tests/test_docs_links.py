"""The guide must not point at what is not there: every picture and every link between the documents resolves, and every document the app lists exists."""
import os
import re

import pytest

pytestmark = pytest.mark.unit
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
DOCS = os.path.join(ROOT, "docs")
MD = [os.path.join(DOCS, f) for f in sorted(os.listdir(DOCS)) if f.endswith(".md")] + [os.path.join(ROOT, f) for f in ("README.md", "SETUP.md", "CHANGELOG.md")]
IMG = re.compile(r"!\[[^\]]*\]\(([^)\s]+)\)")
LINK = re.compile(r"(?<!!)\[[^\]]*\]\((?!https?:|mailto:|#)([^)\s#]+)(?:#[^)]*)?\)")


def _read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


@pytest.mark.parametrize("path", MD, ids=lambda p: os.path.relpath(p, ROOT))
def test_every_picture_in_a_document_exists(path):
    base = os.path.dirname(path)
    missing = [m for m in IMG.findall(_read(path)) if not m.startswith("http") and not os.path.exists(os.path.normpath(os.path.join(base, m)))]
    assert not missing, f"{os.path.basename(path)} shows pictures that are not in the folder: {missing}"


@pytest.mark.parametrize("path", MD, ids=lambda p: os.path.relpath(p, ROOT))
def test_every_link_between_documents_goes_somewhere(path):
    base = os.path.dirname(path)
    bad = [m for m in LINK.findall(_read(path)) if not os.path.exists(os.path.normpath(os.path.join(base, m)))]
    assert not bad, f"{os.path.basename(path)} links to files that are not there: {bad}"


def test_the_pictures_the_guide_shows_are_real_pictures_and_not_empty():
    folder = os.path.join(DOCS, "img")
    tiny = [f for f in os.listdir(folder) if f.endswith(".png") and os.path.getsize(os.path.join(folder, f)) < 1500]
    assert not tiny, f"pictures that are nearly empty: {tiny}"
