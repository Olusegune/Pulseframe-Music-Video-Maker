"""Seedream 5.0 Pro: payloads, prices, Auto routing and the adapters, against MOCKED provider replies.

These prove PULSEFRAME's code. They do not prove Kie.ai, fal.ai or ByteDance behave this way: no real render has been made, so nothing here marks a route verified.
"""
import json

import pytest

from pulseframe_analysis import budget, modelblurbs, render as R, router, seedream_pro as S

pytestmark = pytest.mark.unit
URL = "https://x/a.png"


# ---------------------------------------------------------------- what is offered

def test_pro_is_a_picture_family_on_fal_and_kie_and_never_on_video():
    f = router.FAMILIES["seedream-pro"]
    assert f["kind"] == "image" and f["fal"] == "bytedance/seedream/v5/pro/edit" and f["kie"] == "seedream/5-pro-image-to-image"
    assert "seedream-pro" in modelblurbs.BLURBS
    assert router.find_family("make the keyframe with seedream 5 pro") == "seedream-pro"
    assert router.find_family("use seedream") == "seedream"                    # the older alias is untouched
    assert not any(f["kind"] == "video" and "seedream" in k for k, f in router.FAMILIES.items())


def test_only_a_route_a_real_render_has_proved_is_marked_verified():
    proved = {(p, m) for (p, m) in router.VERIFIED if S.is_pro(m)}
    assert proved == {("kie", "seedream/5-pro-image-to-image")}                     # one real keyframe, Exit Plan S05-01; nothing else has been rendered for real
    routes = {r["provider"]: r for r in S.status(configured=["fal", "kie"])["routes"]}
    assert routes["kie"]["verified"] is True and routes["kie"]["proven"] == {"text": False, "edit": True}
    assert routes["fal"]["verified"] is False and routes["fal"]["proven"] == {"text": False, "edit": False}


def test_the_listed_price_matches_what_the_real_keyframe_was_charged():
    """The real job: 10 reference pictures at 1K on Kie charged 11.5 credits (7, plus 0.5 for each of the 9 after the first)."""
    refs = [f"https://x/{i}.png" for i in range(10)]
    b = S.build_payload("kie", "a keyframe", resolution="1K", image_urls=refs)
    assert S.estimate("kie", b["model"], b["payload"])["credits"] == 11.5


def test_direct_is_reported_unavailable_with_the_reason_and_never_chosen():
    s = S.status(configured=["fal", "kie"])
    assert s["direct"]["available"] is False and s["direct"]["state"] == "unverified" and "could not be verified" in s["direct"]["reason"]
    assert [r["provider"] for r in s["routes"]] == ["kie", "fal"] and all(r["source"] == "docs" for r in s["routes"])
    assert s["video"] is False and s["auto"]["recommended"]
    assert S.auto(configured=["fal", "kie"])["provider"] in ("fal", "kie")


def test_status_says_what_to_add_when_a_key_is_missing():
    s = S.status(configured=["kie"])
    fal = next(r for r in s["routes"] if r["provider"] == "fal")
    assert fal["available"] is False and "fal.ai key" in fal["why_not"]


def test_kie_rate_matches_the_budget_guard():
    assert S.KIE_USD_PER_CREDIT == budget.KIE_USD_PER_CREDIT


# ---------------------------------------------------------------- payloads follow each provider's page

def test_kie_text_and_edit_payloads():
    t = S.build_payload("kie", "a lighthouse at dawn", resolution="1K", aspect="16:9")
    assert t["model"] == "seedream/5-pro-text-to-image" and t["mode"] == "text"
    assert t["payload"] == {"prompt": "a lighthouse at dawn", "aspect_ratio": "16:9", "quality": "basic", "output_format": "png"}
    e = S.build_payload("kie", "same man, wiping a tear", resolution="2K", aspect="1:1", image_urls=[URL], output_format="jpeg")
    assert e["model"] == "seedream/5-pro-image-to-image" and e["payload"]["quality"] == "high" and e["payload"]["image_urls"] == [URL]
    assert "nsfw_checker" not in e["payload"]                                  # the provider's default stays; it is never loosened here


def test_fal_payload_uses_pixels_inside_its_limits_and_the_right_endpoints():
    for aspect in S.ASPECTS:
        for res in S.RESOLUTIONS:
            b = S.build_payload("fal", "a street at night", resolution=res, aspect=aspect)
            w, h = b["payload"]["image_size"]["width"], b["payload"]["image_size"]["height"]
            assert S.FAL_MIN_PIXELS <= w * h <= S.FAL_MAX_PIXELS and w % 16 == 0 and h % 16 == 0
            if res == "2K":
                assert w * h <= 2048 * 2048                                    # never above the price line
    assert S.build_payload("fal", "a street at night")["model"] == "bytedance/seedream/v5/pro/text-to-image"
    assert S.build_payload("fal", "make it rain", image_urls=[URL])["model"] == "bytedance/seedream/v5/pro/edit"


@pytest.mark.parametrize("kw,why", [
    ({"prompt": "abc"}, "4 to 5000"),
    ({"prompt": "x" * 5001}, "4 to 5000"),
    ({"prompt": "a fine prompt", "aspect": "7:5"}, "Shape"),
    ({"prompt": "a fine prompt", "resolution": "4K"}, "1K or 2K"),
    ({"prompt": "a fine prompt", "output_format": "gif"}, "png or jpeg"),
    ({"prompt": "a fine prompt", "image_urls": [URL] * 11}, "at most 10"),
])
@pytest.mark.parametrize("provider", ["kie", "fal"])
def test_a_request_the_provider_would_refuse_is_refused_before_anything_is_sent(provider, kw, why):
    with pytest.raises(ValueError, match=why):
        S.build_payload(provider, **kw)


def test_providers_with_other_limits_are_checked_on_their_own_terms():
    with pytest.raises(ValueError, match="one picture"):
        S.build_payload("kie", "a fine prompt", num_images=2)
    with pytest.raises(ValueError, match="1 to 6"):
        S.build_payload("fal", "a fine prompt", num_images=7)
    assert S.build_payload("fal", "a fine prompt", num_images=6)["payload"]["num_images"] == 6
    with pytest.raises(ValueError, match="does not carry"):
        S.build_payload("google", "a fine prompt")


# ---------------------------------------------------------------- prices are the listed ones, and say so

def test_kie_listed_prices():
    one = S.build_payload("kie", "a fine prompt")
    assert S.estimate("kie", one["model"], one["payload"])["credits"] == 7
    two_k = S.build_payload("kie", "a fine prompt", resolution="2K", image_urls=[URL, URL, URL])
    e = S.estimate("kie", two_k["model"], two_k["payload"])
    assert e["credits"] == 15 and e["usd"] == pytest.approx(0.075)               # 14 + 2 extra references x 0.5


def test_fal_listed_prices():
    lo = S.build_payload("fal", "a fine prompt", resolution="1K")
    assert S.estimate("fal", lo["model"], lo["payload"])["usd"] == pytest.approx(0.0675)
    hi = S.build_payload("fal", "a fine prompt", resolution="2K", image_urls=[URL, URL], num_images=2)
    e = S.estimate("fal", hi["model"], hi["payload"])
    assert e["usd"] == pytest.approx(2 * (0.135 + 0.0045)) and "not final" in e["basis"]


def test_an_unknown_fal_size_is_priced_at_the_higher_tier_so_it_is_never_low():
    e = S.estimate("fal", "bytedance/seedream/v5/pro/text-to-image", {"prompt": "p", "image_size": "landscape_16_9"})
    assert e["usd"] == pytest.approx(0.135) and "higher size tier" in e["basis"]
    assert S.estimate("fal", "bytedance/seedream/v5/pro/text-to-image", {"image_size": "auto_1K"})["usd"] == pytest.approx(0.0675)


def test_the_cost_estimator_uses_these_prices_not_a_guess():
    man = {"roles": {}}
    b = S.build_payload("kie", "a fine prompt")
    assert R.estimate_payload("kie", b["model"], man, b["payload"])["usd"] == pytest.approx(0.035)
    f = S.build_payload("fal", "a fine prompt")
    assert R.estimate_payload("fal", f["model"], man, f["payload"])["usd"] == pytest.approx(0.0675)


# ---------------------------------------------------------------- Auto never hides a cost

def test_auto_picks_the_cheaper_connected_route_and_says_why():
    a = S.auto(configured=["fal", "kie"])
    assert a["provider"] == "kie" and a["usd"] == pytest.approx(0.035) and a["alternatives"] == [{"provider": "fal", "usd": pytest.approx(0.0675)}]
    assert "cheapest" in a["reason"] and a["needs_confirmation"] is False


def test_auto_only_considers_providers_that_are_configured():
    assert S.auto(configured=["fal"])["provider"] == "fal"
    assert "only connected" in S.auto(configured=["fal"])["reason"]
    with pytest.raises(SystemExit, match="fal.ai or Kie.ai key"):
        S.auto(configured=[])
    with pytest.raises(SystemExit):
        S.auto(configured=["google", "openai", "comfyui"])


def test_auto_reads_the_real_keys(monkeypatch):
    monkeypatch.delenv("FAL_KEY", raising=False)
    monkeypatch.setenv("KIE_KEY", "k")
    assert S.auto()["provider"] == "kie"


def test_auto_compares_the_actual_request_with_references():
    a = S.auto(configured=["fal", "kie"], resolution="2K", image_urls=[URL] * 4)
    assert a["provider"] == "kie" and a["usd"] == pytest.approx((14 + 1.5) * 0.005)


def test_falling_back_to_a_dearer_route_needs_the_users_ok():
    f = S.fallback("kie", configured=["fal", "kie"])
    assert f["provider"] == "fal" and f["needs_confirmation"] is True and "needs your OK" in f["reason"]
    g = S.fallback("fal", configured=["fal", "kie"])
    assert g["provider"] == "kie" and g["needs_confirmation"] is False            # cheaper: fine without asking


def test_with_no_other_route_the_fallback_says_what_to_add():
    with pytest.raises(SystemExit):
        S.fallback("kie", configured=["kie"])


# ---------------------------------------------------------------- the existing adapters, against mocked replies

class Resp:
    status_code = 200
    headers: dict = {}

    def __init__(self, body):
        self.body, self.text = body, json.dumps(body)

    def json(self):
        return self.body

    def raise_for_status(self):
        pass


def test_kie_createtask_and_recordinfo_round_trip(monkeypatch):
    monkeypatch.setenv("KIE_KEY", "k")
    seen = {}

    def post(url, json=None, headers=None, timeout=None):
        seen.update(url=url, body=json, auth=headers["Authorization"])
        return Resp({"code": 200, "msg": "success", "data": {"taskId": "task_1"}})
    monkeypatch.setattr(R.requests, "post", post)
    b = S.build_payload("kie", "a lighthouse at dawn", image_urls=[URL])
    k = R.Kie()
    assert k.submit(b["model"], b["payload"]) == {"id": "task_1"}
    assert seen["url"] == "https://api.kie.ai/api/v1/jobs/createTask" and seen["auth"] == "Bearer k"
    assert seen["body"] == {"model": "seedream/5-pro-image-to-image", "input": b["payload"]}
    done = {"code": 200, "data": {"state": "success", "resultJson": json.dumps({"resultUrls": ["https://x/o.png"]}), "creditsConsumed": 7}}
    monkeypatch.setattr(R, "http_get", lambda *a, **kw: Resp(done))
    assert k.poll(b["model"], "task_1") == {"state": "done", "url": "https://x/o.png", "cost": 7, "cost_unit": "credits"}
    monkeypatch.setattr(R, "http_get", lambda *a, **kw: Resp({"code": 200, "data": {"state": "fail", "failMsg": "blocked"}}))
    assert k.poll(b["model"], "task_1") == {"state": "failed", "error": "blocked"}
    monkeypatch.setattr(R, "http_get", lambda *a, **kw: Resp({"code": 200, "data": {"state": "generating"}}))
    assert k.poll(b["model"], "task_1")["state"] == "running"


def test_kie_refusal_charges_nothing_and_says_so(monkeypatch):
    monkeypatch.setenv("KIE_KEY", "k")
    monkeypatch.setattr(R.requests, "post", lambda *a, **kw: Resp({"code": 422, "msg": "prompt too short"}))
    with pytest.raises(R.RequestProblem, match="nothing was charged"):
        R.Kie().submit("seedream/5-pro-text-to-image", {"prompt": "x"})


def test_fal_queue_submit_and_poll(monkeypatch):
    monkeypatch.setenv("FAL_KEY", "f")
    seen = {}

    def post(url, json=None, headers=None, timeout=None):
        seen.update(url=url, body=json)
        return Resp({"request_id": "r1"})
    monkeypatch.setattr(R.requests, "post", post)
    b = S.build_payload("fal", "a street at night")
    f = R.Fal()
    assert f.submit(b["model"], b["payload"])["id"] == "r1"
    assert seen["url"] == "https://queue.fal.run/bytedance/seedream/v5/pro/text-to-image"
    calls = []

    def get(url, **kw):
        calls.append(url)
        return Resp({"status": "COMPLETED"} if url.endswith("/status") else {"images": [{"url": "https://v3b.fal.media/f.png"}]})
    monkeypatch.setattr(R, "http_get", get)
    assert f.poll(b["model"], "r1") == {"state": "done", "url": "https://v3b.fal.media/f.png"}
    assert calls[0] == "https://queue.fal.run/bytedance/seedream/requests/r1/status"          # no address given back: the app id is the first two segments (existing rule)
    meta = {"status_url": "https://queue.fal.run/bytedance/seedream/requests/r1/status?logs=0", "response_url": "https://queue.fal.run/bytedance/seedream/requests/r1"}
    calls.clear()
    monkeypatch.setattr(R, "http_get", lambda url, **kw: (calls.append(url), Resp({"status": "IN_QUEUE", "queue_position": 2}))[1])
    assert f.poll(b["model"], "r1", meta)["state"] == "running" and calls == [meta["status_url"]]    # the addresses fal returned are the ones used


# ---------------------------------------------------------------- hostile input (from the security review)

@pytest.mark.security
@pytest.mark.parametrize("bad", ["file:///C:/secrets.txt", r"C:\Users\x\a.png", "data:image/png;base64,AAAA", "http://169.254.169.254/x", "../a.png"])
def test_reference_addresses_must_be_https(bad):
    with pytest.raises(ValueError, match="https://"):
        S.build_payload("kie", "a fine prompt", image_urls=[bad])


@pytest.mark.security
def test_odd_types_are_refused_in_plain_words():
    with pytest.raises(ValueError, match="list"):
        S.build_payload("fal", "a fine prompt", image_urls=5)
    with pytest.raises(ValueError, match="whole number"):
        S.build_payload("fal", "a fine prompt", num_images="3")
    with pytest.raises(ValueError, match="JSON object"):
        S.auto_for_app([1])


@pytest.mark.security
def test_the_app_can_never_widen_the_providers_beyond_stored_keys(monkeypatch):
    monkeypatch.delenv("FAL_KEY", raising=False)
    monkeypatch.setenv("KIE_KEY", "k")
    assert S.auto_for_app({"configured": ["fal", "kie"]})["provider"] == "kie"
    with pytest.raises(SystemExit, match="key"):
        S.auto_for_app({"configured": ["fal"]})                                 # fal has no key: it cannot be chosen by asking for it
    assert S.auto_for_app({"exclude": ["kie"], "configured": ["kie"]})["provider"] == "kie"   # the caller cannot steer with `exclude`


def test_each_route_shows_its_listed_price_so_they_can_be_compared_before_choosing():
    routes = {r["provider"]: r for r in S.status(configured=["fal", "kie"])["routes"]}
    assert routes["kie"]["listed_usd"] == pytest.approx(0.035) and routes["fal"]["listed_usd"] == pytest.approx(0.0675)
    assert routes["fal"]["available"] and S.status(configured=[])["routes"][0]["listed_usd"] == pytest.approx(0.035)       # shown even when not connected
