"""The AI "brain" behind the Director, Director Command, creative directions, the Choreography Engine and take
review: OpenAI (cloud) or a local model served by Ollama or LM Studio (both speak the OpenAI chat API).

Settings live in ~/.pulseframe/llm.json (no secrets):
  {"provider": "openai" | "ollama" | "lmstudio", "base_url": "...", "model": "...", "vision_model": "..."}

Every module calls `client()` and `client.responses.create(model=…, input=[…], text={"format": json_schema})`.
For local servers that call is translated to chat completions with a JSON-schema response format, falling back to
plain JSON mode (schema in the prompt) for models/servers without schema support, and reasoning traces
(<think>…</think>, as DeepSeek-R1 prints) are stripped before parsing.

  python -m pulseframe_analysis.llm get | set '<json>' | models '<json>' | test '<json>'
"""
from __future__ import annotations

import json
import os
import re
import sys
import types

CONFIG = os.path.join(os.path.expanduser("~"), ".pulseframe", "llm.json")
DEFAULT_URLS = {"ollama": "http://127.0.0.1:11434/v1", "lmstudio": "http://127.0.0.1:1234/v1"}
NAMES = {"openai": "OpenAI", "ollama": "Ollama", "lmstudio": "LM Studio"}


def config() -> dict:
    try:
        with open(CONFIG, encoding="utf-8") as f:
            c = json.load(f)
    except (OSError, ValueError):
        c = {}
    prov = c.get("provider") if c.get("provider") in NAMES else "openai"
    return {"provider": prov, "base_url": (c.get("base_url") or DEFAULT_URLS.get(prov, "")).rstrip("/"),
            "model": c.get("model") or "", "vision_model": c.get("vision_model") or ""}


def save(c: dict) -> dict:
    prov = c.get("provider")
    if prov not in NAMES:
        raise SystemExit("Choose OpenAI, Ollama or LM Studio.")
    url = (c.get("base_url") or DEFAULT_URLS.get(prov, "")).strip().rstrip("/")
    if prov != "openai":
        if not re.match(r"^https?://[^\s/]+(:\d+)?(/.*)?$", url):
            raise SystemExit("Enter the server address, e.g. http://127.0.0.1:11434/v1")
        if not url.endswith("/v1"):
            url += "/v1"   # both servers expose the OpenAI API under /v1
        if not (c.get("model") or "").strip():
            raise SystemExit("Choose which local model to use.")
    out = {"provider": prov, "base_url": url if prov != "openai" else "", "model": (c.get("model") or "").strip(),
           "vision_model": (c.get("vision_model") or "").strip()}
    os.makedirs(os.path.dirname(CONFIG), exist_ok=True)
    with open(CONFIG, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    return config()


def is_local() -> bool:
    return config()["provider"] != "openai"


# ---------------------------------------------------------------- client

class _LocalResponses:
    """responses.create(...) → chat.completions on an OpenAI-compatible local server."""

    def __init__(self, chat):
        self.chat = chat

    @staticmethod
    def _messages(inp) -> list[dict]:
        msgs = []
        for m in inp:
            c = m["content"]
            if isinstance(c, list):  # multimodal parts (review)
                parts = []
                for p in c:
                    if p.get("type") in ("input_text", "text"):
                        parts.append({"type": "text", "text": p["text"]})
                    elif p.get("type") in ("input_image", "image_url"):
                        url = p["image_url"] if isinstance(p["image_url"], str) else p["image_url"]["url"]
                        parts.append({"type": "image_url", "image_url": {"url": url}})
                c = parts
            msgs.append({"role": m["role"], "content": c})
        return msgs

    def create(self, model: str, input, text: dict | None = None, **_):
        msgs = self._messages(input)
        fmt = (text or {}).get("format") or {}
        schema = fmt.get("schema")
        raw = None
        if schema:
            try:  # 1) native JSON-schema structured output (LM Studio, recent Ollama)
                r = self.chat.completions.create(model=model, messages=msgs, response_format={
                    "type": "json_schema", "json_schema": {"name": fmt.get("name", "result"), "schema": schema, "strict": True}})
                raw = _json_text(r.choices[0].message.content or "")
                json.loads(raw)
            except Exception:
                raw = None
            if raw is None:  # 2) JSON mode with the schema spelled out
                hint = {"role": "system", "content": "Reply with ONLY a JSON object (no prose, no code fences) that matches "
                                                     "this JSON Schema exactly:\n" + json.dumps(schema)}
                try:
                    r = self.chat.completions.create(model=model, messages=[hint] + msgs, response_format={"type": "json_object"})
                except Exception:
                    r = self.chat.completions.create(model=model, messages=[hint] + msgs)
                raw = _json_text(r.choices[0].message.content or "")
                try:
                    json.loads(raw)
                except ValueError as e:
                    raise RuntimeError(f"The local model didn't return valid JSON ({e}). Try a larger or instruction-tuned model.")
        else:
            r = self.chat.completions.create(model=model, messages=msgs)
            raw = _json_text(r.choices[0].message.content or "")
        return types.SimpleNamespace(output_text=raw)


def _json_text(s: str) -> str:
    """Strip reasoning traces and code fences; return the outermost JSON object text."""
    s = re.sub(r"<think>.*?</think>", "", s, flags=re.S).strip()
    s = re.sub(r"^```(?:json)?\s*|\s*```$", "", s.strip(), flags=re.S)
    a, b = s.find("{"), s.rfind("}")
    return s[a:b + 1] if a >= 0 and b > a else s


class _Local:
    def __init__(self, cfg: dict):
        from openai import OpenAI
        self.cfg = cfg
        self._oa = OpenAI(base_url=cfg["base_url"], api_key=os.environ.get("PULSEFRAME_LOCAL_KEY") or "local")
        self.responses = _LocalResponses(self._oa.chat)
        self.models = self._oa.models
        self.local = True


def client():
    """The configured brain: an OpenAI client, or a local server behind the same interface."""
    cfg = config()
    if cfg["provider"] != "openai":
        return _Local(cfg)
    import keyring
    from openai import OpenAI
    key = os.environ.get("PULSEFRAME_OPENAI_KEY") or keyring.get_password("pulseframe", "openai")
    if not key:
        raise SystemExit("Add your OpenAI key in Settings, or choose a local model (Ollama or LM Studio).")
    return OpenAI(api_key=key)


def local_model(c, vision: bool = False) -> str | None:
    """For local brains: the configured model (vision model for review). None for OpenAI."""
    if not getattr(c, "local", False):
        return None
    cfg = c.cfg
    if vision:
        if not cfg["vision_model"]:
            raise SystemExit(f"Visual review needs a {NAMES[cfg['provider']]} model that can see images "
                             "(e.g. llava, qwen2.5-vl, gemma3). Choose one in Settings, or use OpenAI.")
        return cfg["vision_model"]
    return cfg["model"]


# ---------------------------------------------------------------- settings helpers

def list_models(c: dict) -> dict:
    """Models the chosen local server has (for the Settings picker)."""
    import requests
    prov = c.get("provider")
    url = (c.get("base_url") or DEFAULT_URLS.get(prov, "")).rstrip("/")
    if not url.endswith("/v1"):
        url += "/v1"
    try:
        r = requests.get(url + "/models", timeout=4)
        r.raise_for_status()
        ids = sorted(m["id"] for m in r.json().get("data", []))
    except Exception as e:
        raise SystemExit(f"No {NAMES.get(prov, 'server')} at {url} ({type(e).__name__}). Start it"
                         f"{' (ollama serve)' if prov == 'ollama' else ' and turn on its local server (Developer tab)' if prov == 'lmstudio' else ''}, then try again.")
    vision_hint = re.compile(r"llava|vision|-vl|vl-|qwen2\.5vl|gemma3|minicpm-v|moondream|pixtral|llama3\.2-vision|bakllava", re.I)
    return {"base_url": url, "models": ids, "vision_capable": [m for m in ids if vision_hint.search(m)]}


def test(c: dict) -> dict:
    """A tiny structured request through exactly the path the app uses."""
    import time
    cfg = {**config(), **{k: v for k, v in c.items() if v}}
    if cfg["provider"] == "openai":
        cl = client()
        model = "gpt-5"
        from .director import resolve_model
        model = resolve_model(cl, model)
    else:
        if not cfg["base_url"].endswith("/v1"):
            cfg["base_url"] = cfg["base_url"].rstrip("/") + "/v1"
        cl = _Local(cfg)
        model = cfg["model"]
    schema = {"type": "object", "additionalProperties": False, "required": ["shot", "energy"],
              "properties": {"shot": {"type": "string"}, "energy": {"type": "integer"}}}
    t = time.time()
    r = cl.responses.create(model=model, input=[{"role": "system", "content": "You direct music videos. Be brief."},
                                                {"role": "user", "content": "Describe one opening shot for a hopeful Afrobeats song in one sentence, and rate its energy 1-10."}],
                            text={"format": {"type": "json_schema", "name": "probe", "schema": schema, "strict": True}})
    out = json.loads(r.output_text)
    return {"ok": True, "model": model, "seconds": round(time.time() - t, 1), "sample": out}


def main(argv: list[str]) -> int:
    action = argv[0] if argv else "get"
    data = json.loads(argv[1]) if len(argv) > 1 else {}
    try:
        res = {"get": lambda: config(), "set": lambda: save(data), "models": lambda: list_models(data),
               "test": lambda: test(data)}[action]()
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:
        from .director import openai_error
        print(json.dumps({"event": "error", "message": openai_error(e)}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
