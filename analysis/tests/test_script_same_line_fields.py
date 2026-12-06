from pulseframe_analysis.script_flex import EXAMPLE, parse_flexible


def test_several_labels_on_one_line_are_read_apart_as_the_example_shows():
    _, _, scenes = parse_flexible(EXAMPLE)
    sh = scenes[0].shots[0]
    assert sh.camera_movement == "slow push in"
    assert sh.performance == "calm, assured"
    assert sh.expression == "eyes closed"
    assert sh.lyric_cue == "I no wan break"


def test_a_colon_in_ordinary_action_is_left_alone():
    _, _, scenes = parse_flexible("SCENE 1\nSHOT 1: She reads the sign: CAMERA SHOP, and smiles.\n")
    assert "CAMERA SHOP" in scenes[0].shots[0].description
