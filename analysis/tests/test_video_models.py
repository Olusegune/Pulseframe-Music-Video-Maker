"""Video models that failed on real renders (Kie): a field name with a stray space, limits only written in words, frame fields given a character sheet."""
import pytest

from pulseframe_analysis import model_audit as A, render as R


def f(name, type="string", **kw):
    return {"name": name, "type": type, "items": kw.get("items"), "enum": kw.get("enum"), "default": kw.get("default"), "minimum": kw.get("minimum"),
            "maximum": kw.get("maximum"), "max_items": kw.get("max_items"), "max_length": kw.get("max_length"), "description": kw.get("description", ""),
            "required": kw.get("required", False)}


def kie(model, *fields):
    return R._finish("kie", model, "Test", "image-to-video", list(fields))


SHEETY = [{"label": "approved keyframe", "url": "https://x/keyframe.png", "keyframe": True}, {"label": "cast sheet", "url": "https://x/char_sheet.png"}]
SHOT = {"id": "S01-01", "start": 0, "end": 3, "beats": ["She rings the bell."], "performers": ["Beatrice"]}


def build(m, refs):
    p = R.compile_request(SHOT, None, {"meta": {}}, {"look": {"style": "auto"}}, m, refs)
    return R.exclusive_inputs(m["provider"], m["model"], R.fill_required(m, p, refs))


def test_a_field_name_with_a_stray_space_is_read_and_sent_without_it():
    m = kie("happyhorse/image-to-video", f("prompt", required=True, max_length=5000), f("image_urls ", "array", items="string", max_items=1, required=True,
            description="First-frame image URL list. Exactly one image is required."), f("duration", "integer", minimum=3, maximum=15))
    assert m["roles"]["ref_images"] == "image_urls" and "image_urls " not in [i["name"] for i in m["inputs"]]
    p = build(m, SHEETY)
    assert p["image_urls"] == ["https://x/keyframe.png"] and "image_urls " not in p
    assert R.validate_request(m, p) == []


def test_limits_written_only_in_the_description_are_honoured():
    m = kie("grok-imagine/image-to-video", f("prompt", description="Optional.\n- Maximum length: 5000 characters\n- English"),
            f("duration", "string", description="The duration (in seconds) (6-30). (Minimum: 6, Maximum: 30, Step: 1)"), f("image_urls", "array", items="string", max_items=7))
    prompt = next(i for i in m["inputs"] if i["name"] == "prompt")
    dur = next(i for i in m["inputs"] if i["name"] == "duration")
    assert prompt["max_length"] == 5000 and (dur["minimum"], dur["maximum"]) == (6, 30)
    shot = dict(SHOT, beats=["A very long beat. " * 400])
    p = R.compile_request(shot, None, {"meta": {}}, {"look": {"style": "auto"}}, m, SHEETY)
    assert len(p["prompt"].encode()) <= 5000
    assert int(p["duration"]) >= 6                                         # a 3-second shot is asked for at least the model's 6


def test_seedance_15_gets_only_the_keyframe_and_an_end_frame_never_a_character_sheet():
    m = kie("bytedance/seedance-1.5-pro", f("prompt", required=True, max_length=20000), f("input_urls", "array", items="string", max_items=2, description="Accepts 0-2 images"),
            f("aspect_ratio", enum=["16:9", "9:16"], required=True), f("duration", "number", required=True, minimum=4, maximum=12))
    assert R.frames_only(m)
    assert build(m, SHEETY)["input_urls"] == ["https://x/keyframe.png"]
    both = build(m, SHEETY + [{"label": "end frame", "url": "https://x/end.png", "endframe": True}])
    assert both["input_urls"] == ["https://x/keyframe.png", "https://x/end.png"]
    no_kf = build(m, [{"label": "cast sheet", "url": "https://x/char_sheet.png"}])
    assert "input_urls" not in no_kf                                       # no keyframe and nothing required: text-to-video, not a video of a sheet


def test_a_model_that_says_first_frame_is_treated_as_frames_even_if_unlisted():
    m = kie("some/new-model", f("prompt", required=True), f("image_urls", "array", items="string", max_items=1, description="First-frame image."), f("duration", "integer"))
    assert R.frames_only(m)
    assert build(m, SHEETY)["image_urls"] == ["https://x/keyframe.png"]
    refs_model = kie("some/ref-model", f("prompt", required=True), f("image_urls", "array", items="string", max_items=4, description="Reference images."), f("duration", "integer"))
    assert not R.frames_only(refs_model)
    assert len(build(refs_model, SHEETY)["image_urls"]) == 2               # a real reference model still gets the cast sheet


def test_a_model_that_must_have_a_first_frame_still_gets_one():
    m = kie("some/needs-image", f("prompt", required=True), f("image_urls", "array", items="string", max_items=1, required=True, description="First-frame image."), f("duration", "integer"))
    assert build(m, [{"label": "cast sheet", "url": "https://x/char_sheet.png"}])["image_urls"] == ["https://x/char_sheet.png"]


def test_kie_refusing_a_request_is_reported_as_nothing_charged(monkeypatch):
    class Resp:
        status_code = 200
        def json(self): return {"code": 422, "msg": "image_urls is required"}
    monkeypatch.setenv("KIE_KEY", "k")
    monkeypatch.setattr(R.requests, "post", lambda *a, **k: Resp())
    with pytest.raises(R.RequestProblem, match="nothing was charged.*image_urls is required"):
        R.Kie().submit("x/y", {"prompt": "p"})


def test_the_audit_flags_a_sheet_in_a_frame_field_and_passes_a_good_model():
    good = kie("bytedance/seedance-1.5-pro", f("prompt", required=True, max_length=20000), f("input_urls", "array", items="string", max_items=2),
               f("aspect_ratio", enum=["16:9", "9:16"], required=True), f("duration", "number", required=True, minimum=4, maximum=12))
    assert A.audit_one(good) == [] and A.audit_one(good, with_end=True) == []
    bad = R._finish("kie", "x/y", "t", "image-to-video", [f("prompt", required=True, max_length=10), f("image_urls", "array", items="string", max_items=1, description="First-frame image."),
                                                           f("duration", "integer")])
    assert not [p for p in A.audit_one(bad) if "first/last frame" in p]    # frames-only handling keeps sheets out
    assert A.audit_one(bad) == [] or all("prompt" in p for p in A.audit_one(bad))


def test_multi_reference_models_keep_their_references_and_single_picture_models_get_the_keyframe():
    wan3 = kie("wan/3-0-video", f("prompt", required=True), f("image_urls", "array", items="string", max_items=10,
               description="Reference images for the all-purpose reference mode, with up to 10 images. Correspond to Image1... If you want a first frame, use first_frame instead."),
               f("duration", "integer"))
    assert not R.frames_only(wan3) and len(build(wan3, SHEETY)["image_urls"]) == 2
    kling = kie("kling-2.6/image-to-video", f("prompt", required=True), f("image_urls", "array", items="string", max_items=1, required=True,
                description="Image URLs for video generation."), f("duration", "integer"))
    assert R.frames_only(kling) and build(kling, SHEETY)["image_urls"] == ["https://x/keyframe.png"]


def test_tools_that_are_not_video_generators_stay_out_of_the_video_picker():
    gone = ["grok-imagine/upscale", "grok-imagine/extend", "kling/motion-control", "kling/ai-avatar-pro", "wan/2-7-videoedit", "happyhorse/video-edit", "wan/2-6-video-to-video",
            "omnihuman-1-5/human-identification", "omnihuman-1-5/subject-detection", "topaz/video-upscale", "pixverse/extend", "infinitalk/from-audio", "wan/2-2-animate-move",
            "kling/v3-omni-transformation", "gemini-omni-audio", "pixverse/transition", "volcengine/video-to-video-lip-sync"]
    kept = ["bytedance/seedance-1-5-pro", "kling/v3-turbo-image-to-video", "happyhorse/image-to-video", "grok-imagine/image-to-video", "wan/2-6-image-to-video", "hailuo/02-image-to-video-standard",
            "kling/v3-omni-reference-to-video", "omnihuman-1-5", "wan/2-2-a14b-speech-to-video-turbo", "bytedance/seedance-2"]
    assert not [m for m in gone if R.kie_makes_video(m)]
    assert all(R.kie_makes_video(m) for m in kept)


def seedance2(model):
    return kie(model, f("prompt", required=True), f("first_frame_url", description="First frame image url. Cannot be used simultaneously with reference_image_urls, reference_video_urls, or reference_audio_urls."),
               f("last_frame_url"), f("reference_image_urls", "array", items="string", max_items=9), f("reference_video_urls", "array", items="string", max_items=3),
               f("reference_audio_urls", "array", items="string", max_items=3), f("duration", "integer", minimum=4, maximum=15), f("generate_audio", "boolean"))


@pytest.mark.parametrize("model", ["bytedance/seedance-2", "bytedance/seedance-2-fast", "bytedance/seedance-2-mini", "bytedance/seedance-2-5"])
def test_the_whole_seedance_2_family_sends_the_first_frame_or_the_references_never_both(model):
    m = seedance2(model)
    refs = SHEETY + [{"label": "end frame", "url": "https://x/end.png", "endframe": True}]
    p = build(m, refs)
    assert p["first_frame_url"] == "https://x/keyframe.png"
    assert not any(k in p for k in ("reference_image_urls", "reference_video_urls", "reference_audio_urls", "last_frame_url"))
    assert A.audit_one(m) == [] and A.audit_one(m, True) == []


def test_a_model_not_on_the_list_is_still_caught_when_its_docs_say_the_first_frame_excludes_references():
    m = seedance2("new/family-model")
    p = {"prompt": "x", "first_frame_url": "k.png", "reference_image_urls": ["a.png"], "reference_audio_urls": ["s.mp3"], "last_frame_url": "e.png"}
    out = R.exclusive_inputs("kie", "new/family-model", dict(p), m)
    assert out == {"prompt": "x", "first_frame_url": "k.png", "last_frame_url": "e.png"}       # references go; an end frame is left to the model
    assert R.exclusive_inputs("kie", "new/family-model", {"prompt": "x", "reference_image_urls": ["a.png"]}, m) == {"prompt": "x", "reference_image_urls": ["a.png"]}


# ---------------------------------------------------------------- prices
@pytest.mark.parametrize("unit,expected", [("1m tokens", 1_000_000), ("1M_tokens", 1_000_000), ("million tokens", 1_000_000), ("1k tokens", 1_000), ("1000 tokens", 1_000),
                                           ("1,000 tokens", 1_000), ("token", 1), ("tokens", 1), ("seconds", None), ("", None)])
def test_token_units_are_read_as_what_they_are(unit, expected):
    assert R.token_unit(unit) == expected


def test_a_per_million_token_price_is_cents_per_shot_not_thousands_of_dollars(monkeypatch):
    """fal's Seedance 1.5 Pro showed $103,680 for a 4-second shot: 86,400 tokens priced as if each token cost the per-million price."""
    m = R._finish("fal", "fal-ai/bytedance/seedance/v1.5/pro/image-to-video", "t", "image-to-video",
                  [f("prompt", required=True), f("duration", "integer"), f("resolution", enum=["720p", "1080p"]), f("aspect_ratio", enum=["16:9"])])
    monkeypatch.setattr(R, "_fal_price", lambda model: {"unit": "1m tokens", "unit_price": 1.2})
    e = R.estimate_payload("fal", m["model"], m, {"duration": 4, "resolution": "720p", "aspect_ratio": "16:9"})
    assert 0.05 < e["usd"] < 0.2, e
    monkeypatch.setattr(R, "_fal_price", lambda model: {"unit": "weird unit", "unit_price": 9999.0})
    assert R.estimate_payload("fal", m["model"], m, {"duration": 4})["usd"] is None             # an unknown unit is not guessed
    monkeypatch.setattr(R, "_fal_price", lambda model: {"unit": "second", "unit_price": 500.0})
    e = R.estimate_payload("fal", m["model"], m, {"duration": 4})
    assert e["usd"] is None and "could not be worked out" in e["basis"]                           # an absurd total is never shown
