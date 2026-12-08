"""Stop an API key that ended up in a prompt or note from being sent to a provider as part of the words."""
from __future__ import annotations

import os
import re

KEY_VARS = ("PULSEFRAME_OPENAI_KEY", "OPENAI_API_KEY", "FAL_KEY", "KIE_KEY", "KIE_API_KEY", "GEMINI_API_KEY", "ELEVENLABS_API_KEY", "OPENROUTER_API_KEY")
SHAPES = re.compile(r"(?<![0-9a-f])[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}:[0-9a-f]{32}"          # fal
                    r"|(?<![A-Za-z0-9])sk-(?:[A-Za-z0-9]+-)?[A-Za-z0-9_]{24,}"                          # OpenAI, OpenRouter
                    r"|(?<![A-Za-z0-9])AIza[0-9A-Za-z_-]{35}")                                          # Google
MESSAGE = ("Not sent (nothing was charged): the words for this render contain what looks like an API key. "
           "Remove it from the prompt or notes and render again. If it was ever sent before, replace that key.")


def _words(value):
    if isinstance(value, str):
        if not value.startswith(("http://", "https://", "data:", "file:")):
            yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from _words(v)
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from _words(v)


def has_secret(payload) -> bool:
    saved = [k for k in (os.environ.get(v, "").strip() for v in KEY_VARS) if len(k) >= 16]
    return any(SHAPES.search(text) or any(k in text for k in saved) for text in _words(payload))
