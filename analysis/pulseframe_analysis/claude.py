"""Claude (Anthropic) as the AI brain, through Anthropic's own SDK, behind the same `responses.create(...)` call every
other module already makes. So the Director, Director chat, creative directions, choreography, prompt writing and take
review all work on Claude without knowing it.

The key is handed over by the app (PULSEFRAME_ANTHROPIC_KEY) or read from the OS keychain (account "anthropic").
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import types

DEFAULT_MODEL = "claude-opus-5-5"
SDK_PIN = "anthropic==2.19.0"
# (name shown, US dollars per million tokens in, out), best first
MODELS = {
    "claude-opus-5-5": ("Claude Opus 5.5", 4.0, 20.0),
    "claude-sonnet-5-5": ("Claude Sonnet 5.5", 2.0, 10.0),
    "claude-haiku-5-5": ("Claude Haiku 5.5", 0.10, 0.50),
    "claude-fable-5-2": ("Claude Fable 5.2", 8.0, 40.0),
}
FALLBACK_MODELS = ("claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2")   # these can hand a declined request to another Claude model; Haiku can't
MAX_TOKENS = 32000


class ClaudeError(RuntimeError):
    """A failure already written as a sentence for the person using the app."""


def sdk(install=None):
    """The `anthropic` package. An engine set up before Claude was offered doesn't have it, so fetch it once, the first time it is needed."""
    try:
        import anthropic
        return anthropic
    except ImportError:
        pass
    run = install or (lambda: subprocess.run([sys.executable, "-m", "pip", "install", "--no-warn-script-location", "--retries", "4", "--timeout", "60", SDK_PIN],
                                             capture_output=True, text=True, timeout=300, check=True))
    try:
        run()
        import importlib
        importlib.invalidate_caches()
        import anthropic
        return anthropic
    except Exception as e:                                    # noqa: BLE001
        raise SystemExit(f"PULSEFRAME couldn't download the Claude component ({type(e).__name__}). Check your internet connection and try again.")


def key() -> str:
    k = os.environ.get("PULSEFRAME_ANTHROPIC_KEY")
    if not k:
        try:
            import keyring
            k = keyring.get_password("pulseframe", "anthropic")
        except Exception:                                     # noqa: BLE001
            k = None
    if not k:
        raise SystemExit("Add your Claude key in Settings, or choose another AI brain.")
    return k


def _block(part: dict) -> dict | None:
    if part.get("type") in ("input_text", "text"):
        return {"type": "text", "text": part["text"]}
    if part.get("type") in ("input_image", "image_url"):
        url = part["image_url"] if isinstance(part["image_url"], str) else part["image_url"]["url"]
        m = re.match(r"^data:(image/[a-z+.-]+);base64,(.*)$", url, re.S)
        source = {"type": "base64", "media_type": m.group(1), "data": m.group(2)} if m else {"type": "url", "url": url}
        return {"type": "image", "source": source}
    return None


def to_messages(inp) -> tuple[str, list[dict]]:
    """The app's OpenAI-shaped input as Claude's (system text, messages)."""
    if isinstance(inp, str):
        return "", [{"role": "user", "content": inp}]
    system, messages = [], []
    for m in inp:
        c = m["content"]
        if m["role"] in ("system", "developer"):
            system.append(c if isinstance(c, str) else "\n".join(p.get("text", "") for p in c))
            continue
        if isinstance(c, list):
            c = [b for b in (_block(p) for p in c) if b]
        messages.append({"role": "assistant" if m["role"] == "assistant" else "user", "content": c})
    if not messages:                                          # a request that was all instructions
        messages, system = [{"role": "user", "content": "\n\n".join(system)}], []
    elif messages[-1]["role"] == "assistant":                 # Claude answers a user turn; it can't continue its own
        messages.append({"role": "user", "content": "Continue."})
    return "\n\n".join(system), messages


def spread_types(node):
    """"type": ["integer", "null"] (how the app writes "a number or nothing") as the anyOf form Claude's converter reads."""
    if isinstance(node, list):
        return [spread_types(x) for x in node]
    if not isinstance(node, dict):
        return node
    node = {k: spread_types(v) for k, v in node.items()}
    kinds = node.get("type")
    if not isinstance(kinds, list):
        return node
    rest = {k: v for k, v in node.items() if k not in ("type", "enum", "description")}
    branches = []
    for kind in kinds:
        branch = {"type": kind} if kind == "null" else {"type": kind, **rest}
        if "enum" in node and kind != "null":
            branch["enum"] = [v for v in node["enum"] if v is not None]
        branches.append(branch)
    return {"anyOf": branches, **({"description": node["description"]} if "description" in node else {})}


def _explain(anthropic, e: Exception, model: str) -> str:
    if isinstance(e, anthropic.AuthenticationError):
        return "Claude rejected the key. Check it in Settings."
    if isinstance(e, anthropic.PermissionDeniedError):
        return f"Your Claude key isn't allowed to use {model}. Pick another Claude model in Settings."
    if isinstance(e, anthropic.NotFoundError):
        return f"Claude doesn't offer the model “{model}” to this key. Pick another in Settings."
    if isinstance(e, anthropic.RateLimitError):
        return "Claude is limiting requests right now. Wait a minute and try again."
    if isinstance(e, anthropic.APIStatusError):
        if "credit balance" in str(e).lower() or "billing" in str(e).lower():
            return "Your Claude account is out of credits. Add credits at platform.claude.com → Billing, then try again (the key itself is fine)."
        if e.status_code >= 500:
            return "Claude is having trouble on its side right now. Try again in a minute."
        return f"Claude couldn't take that request: {e.message}"[:400]
    if isinstance(e, anthropic.APIConnectionError):
        return "PULSEFRAME couldn't reach Claude. Check your internet connection."
    return f"{type(e).__name__}: {e}"


class _Responses:
    def __init__(self, anthropic, client):
        self.anthropic, self.client = anthropic, client

    def _send(self, request: dict):
        """Streamed, so a long plan never times out."""
        if request["model"] in FALLBACK_MODELS:               # a declined request is re-run by Anthropic on another Claude model
            with self.client.beta.messages.stream(**request, betas=["server-side-fallback-2026-07-01"], fallbacks="default") as s:
                return s.get_final_message()
        with self.client.messages.stream(**request) as s:
            return s.get_final_message()

    def create(self, model: str, input, text: dict | None = None, **_):
        system, messages = to_messages(input)
        schema = ((text or {}).get("format") or {}).get("schema")
        request = {"model": model, "max_tokens": MAX_TOKENS, "messages": messages}
        if system:
            request["system"] = system
        try:
            if schema:
                try:
                    shaped = self.anthropic.transform_schema(spread_types(schema))    # drops the limits (minimum, maxLength…) Claude doesn't enforce
                    r = self._send({**request, "output_config": {"format": {"type": "json_schema", "schema": shaped}}})
                except (self.anthropic.BadRequestError, ValueError, TypeError, AssertionError) as e:
                    if isinstance(e, self.anthropic.BadRequestError) and "schema" not in str(e).lower():
                        raise
                    # a shape too intricate for Claude's strict mode: spell it out in the instructions instead
                    hint = "Reply with ONLY a JSON object (no prose, no code fences) that matches this JSON Schema exactly:\n" + json.dumps(schema)
                    r = self._send({**request, "system": f"{system}\n\n{hint}".strip()})
            else:
                r = self._send(request)
        except self.anthropic.APIError as e:
            raise ClaudeError(_explain(self.anthropic, e, model)) from e
        if r.stop_reason == "refusal":
            raise ClaudeError("Claude declined this request. Reword the scene or shot, or switch the AI brain in Settings.")
        if r.stop_reason == "max_tokens":
            raise ClaudeError("Claude's answer was too long and got cut off. Try again with fewer shots at once.")
        out = "".join(b.text for b in r.content if b.type == "text")
        if schema:
            from .llm import _json_text
            out = _json_text(out)
            try:
                json.loads(out)
            except ValueError:
                raise ClaudeError("Claude's answer wasn't in the shape PULSEFRAME needs. Try again.")
        return types.SimpleNamespace(output_text=out)


class Claude:
    """The same interface as the other brains: .responses.create(...), .models, .cfg."""

    def __init__(self, cfg: dict, client=None):
        anthropic = sdk()
        self.cfg = cfg
        self._client = client or anthropic.Anthropic(api_key=key())
        self.responses = _Responses(anthropic, self._client)
        self.models = self._client.models
        self.local = False
        self.routed = False


def list_models(client=None) -> dict:
    """The Claude models this key can use, with prices where PULSEFRAME knows them."""
    anthropic = sdk()
    c = client or anthropic.Anthropic(api_key=key())
    try:
        found = [m.id for m in c.models.list(limit=100)]
    except anthropic.APIError as e:
        raise SystemExit(_explain(anthropic, e, "that model"))
    ids = [m for m in MODELS if m in found] + [m for m in found if m not in MODELS]
    ids = ids or list(MODELS)
    return {"base_url": "", "models": ids, "vision_capable": ids,
            "prices": {m: {"in": MODELS[m][1], "out": MODELS[m][2]} for m in ids if m in MODELS}}
