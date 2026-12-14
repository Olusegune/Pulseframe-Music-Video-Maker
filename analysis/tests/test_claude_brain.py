"""Claude as the AI brain: the app's one call, translated to Anthropic's SDK. No network, no key."""
import importlib
import inspect
import json
import pkgutil

import pytest

anthropic = pytest.importorskip("anthropic", reason="needs the anthropic package (analysis/requirements-engine.txt)")
httpx2 = pytest.importorskip("httpx2")

import pulseframe_analysis
from pulseframe_analysis import claude, llm
from pulseframe_analysis.director import openai_error

SCHEMA = {"type": "object", "additionalProperties": False, "required": ["shot"], "properties": {"shot": {"type": "string", "maxLength": 80}}}
FORMAT = {"format": {"type": "json_schema", "name": "x", "schema": SCHEMA, "strict": True}}


class Block:
    def __init__(self, text, type="text"):
        self.text, self.type = text, type


class Answer:
    def __init__(self, text='{"shot": "wide"}', stop="end_turn"):
        self.content, self.stop_reason = [Block("", "thinking"), Block(text)], stop


class Stream:
    def __init__(self, out):
        self.out = out

    def __enter__(self):
        if isinstance(self.out, Exception):
            raise self.out
        return self

    def __exit__(self, *a):
        return False

    def get_final_message(self):
        return self.out


class Fake:
    """Records what would have been sent; answers with the next queued reply."""

    def __init__(self, *replies):
        self.replies, self.sent = list(replies) or [Answer()], []
        outer = self

        class Messages:
            def __init__(self, beta):
                self.beta = beta

            def stream(self, **kw):
                outer.sent.append({**kw, "_beta": self.beta})
                return Stream(outer.replies.pop(0))

        self.messages = Messages(False)
        self.beta = type("B", (), {"messages": Messages(True)})()
        self.models = None


def brain(fake, model="claude-opus-5-5"):
    return claude.Claude({"provider": "anthropic", "model": model, "vision_model": model}, client=fake)


def status_error(cls, code, message="nope"):
    r = httpx2.Response(code, request=httpx2.Request("POST", "https://api.anthropic.com/v1/messages"))
    return cls(message, response=r, body=None)


def test_a_structured_request_goes_out_in_claudes_shape():
    f = Fake()
    out = brain(f).responses.create(model="claude-opus-5-5", input=[{"role": "system", "content": "You direct."}, {"role": "user", "content": "One shot."}], text=FORMAT)
    assert json.loads(out.output_text) == {"shot": "wide"}
    sent = f.sent[0]
    assert sent["system"] == "You direct." and sent["messages"] == [{"role": "user", "content": "One shot."}]
    assert sent["output_config"]["format"]["type"] == "json_schema"
    assert "maxLength" not in sent["output_config"]["format"]["schema"]["properties"]["shot"]
    assert sent["_beta"] and sent["fallbacks"] == "default"
    assert not {"temperature", "thinking", "tool_choice"} & set(sent)


def test_haiku_is_sent_without_the_fallback_it_does_not_have():
    f = Fake()
    brain(f, "claude-haiku-5-5").responses.create(model="claude-haiku-5-5", input=[{"role": "user", "content": "Hi"}])
    assert not f.sent[0]["_beta"] and "fallbacks" not in f.sent[0] and "output_config" not in f.sent[0]


def test_pictures_for_take_review_are_sent_as_pictures():
    _, messages = claude.to_messages([{"role": "user", "content": [{"type": "input_text", "text": "Look"},
                                                                 {"type": "input_image", "image_url": "data:image/jpeg;base64,QUJD"}]}])
    assert messages[0]["content"][1] == {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": "QUJD"}}


def test_the_real_sdk_accepts_what_is_sent():
    client = anthropic.Anthropic(api_key="not-a-real-key")
    inspect.signature(client.beta.messages.stream).bind(model="m", max_tokens=1, messages=[], system="s", output_config={}, betas=[], fallbacks="default")
    inspect.signature(client.messages.stream).bind(model="m", max_tokens=1, messages=[], system="s", output_config={})


def test_every_answer_shape_the_app_asks_for_can_be_converted():
    shapes = []
    for m in pkgutil.iter_modules(pulseframe_analysis.__path__):
        try:
            mod = importlib.import_module(f"pulseframe_analysis.{m.name}")
        except BaseException:                       # noqa: BLE001  a module that needs a heavy package or runs on import
            continue
        shapes += [(f"{m.name}.{n}", v) for n, v in vars(mod).items() if n.endswith("SCHEMA") and isinstance(v, dict) and v.get("type") == "object"]
    assert len(shapes) > 5
    for name, s in shapes:
        assert anthropic.transform_schema(claude.spread_types(s))["type"] == "object", name


def test_a_shape_claude_refuses_is_spelled_out_in_words_instead():
    f = Fake(status_error(anthropic.BadRequestError, 400, "output schema is too complex"), Answer('Here: {"shot": "close"}'))
    out = brain(f).responses.create(model="claude-opus-5-5", input=[{"role": "user", "content": "One shot."}], text=FORMAT)
    assert json.loads(out.output_text) == {"shot": "close"}
    assert "JSON Schema" in f.sent[1]["system"] and "output_config" not in f.sent[1]


@pytest.mark.parametrize("error, words", [
    (status_error(anthropic.AuthenticationError, 401), "rejected the key"),
    (status_error(anthropic.RateLimitError, 429), "limiting requests"),
    (status_error(anthropic.NotFoundError, 404), "doesn't offer the model"),
    (status_error(anthropic.BadRequestError, 400, "Your credit balance is too low"), "out of credits"),
])
def test_failures_are_one_plain_sentence_about_claude(error, words):
    with pytest.raises(claude.ClaudeError) as e:
        brain(Fake(error)).responses.create(model="claude-opus-5-5", input=[{"role": "user", "content": "Hi"}])
    said = openai_error(e.value)
    assert words in said and "OpenAI" not in said


def test_a_declined_request_says_so():
    with pytest.raises(claude.ClaudeError, match="declined"):
        brain(Fake(Answer("", "refusal"))).responses.create(model="claude-opus-5-5", input=[{"role": "user", "content": "Hi"}])


def test_choosing_claude_is_saved_and_used(tmp_path, monkeypatch):
    monkeypatch.setattr(llm, "CONFIG", str(tmp_path / "llm.json"))
    monkeypatch.setenv("PULSEFRAME_ANTHROPIC_KEY", "test-key")
    c = llm.save({"provider": "anthropic", "model": "claude-sonnet-5-5", "vision_model": "claude-sonnet-5-5"})
    assert c["provider"] == "anthropic" and c["base_url"] == "" and not llm.is_local() and llm.visual_ready()
    assert llm.price_per_mtok() == (2.0, 10.0)
    cl = llm.client()
    assert isinstance(cl, claude.Claude) and llm.local_model(cl) == "claude-sonnet-5-5" and llm.local_model(cl, vision=True) == "claude-sonnet-5-5"


def test_without_a_key_it_asks_for_one(monkeypatch):
    monkeypatch.delenv("PULSEFRAME_ANTHROPIC_KEY", raising=False)
    import keyring
    monkeypatch.setattr(keyring, "get_password", lambda *a: None)
    with pytest.raises(SystemExit, match="Claude key"):
        claude.key()


def test_the_model_list_puts_the_best_first():
    class Models:
        def list(self, **_):
            return [type("M", (), {"id": i})() for i in ("claude-old-1", "claude-haiku-5-5", "claude-opus-5-5")]

    r = claude.list_models(type("C", (), {"models": Models()})())
    assert r["models"] == ["claude-opus-5-5", "claude-haiku-5-5", "claude-old-1"] and r["prices"]["claude-opus-5-5"] == {"in": 4.0, "out": 20.0}
