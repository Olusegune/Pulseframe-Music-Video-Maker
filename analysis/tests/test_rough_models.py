"""Which models can be sent a rough animation, and how each is told about it."""
from pulseframe_analysis import previs, render as R


def _f(name, description="", type="array"):
    return {"name": name, "type": type, "description": description, "required": False}


def test_a_first_frame_documented_as_not_going_with_references_is_exclusive():
    man = R._finish("kie", "wan/3-0-video", "Wan 3.0", "video", [_f("prompt", type="string"), _f("first_frame_url", "Cannot be provided together with `reference_*_urls`.", "string"),
                                                                  _f("reference_video_urls", "Correspond to Video1")])
    assert R.exclusive_by_docs(man)


def test_other_spellings_of_the_video_input_count():
    wan = R._finish("kie", "wan/2-7-r2v", "Wan", "video", [_f("reference_video")])
    kling = R._finish("fal", "fal-ai/kling-video/o3/pro/video-to-video/reference", "Kling", "video", [_f("video_url", type="string")])
    edit = R._finish("fal", "fal-ai/kling-video/o3/pro/video-to-video/edit", "Kling", "video", [_f("video_url", type="string")])
    assert wan["roles"]["ref_videos"] == "reference_video" and kling["roles"]["ref_videos"] == "video_url"
    assert "ref_videos" not in edit["roles"]


def test_a_model_without_a_video_input_names_the_one_in_its_family_that_has():
    assert previs._sibling({"provider": "kie", "model": "kling/v3-turbo-image-to-video"}) == "kling/v4-flash-reference-to-video"
    assert previs._sibling({"provider": "fal", "model": "bytedance/seedance-2.0/image-to-video"}) == "bytedance/seedance-2.0/reference-to-video"
    assert previs._sibling({"provider": "kie", "model": "hailuo/02"}) == ""
