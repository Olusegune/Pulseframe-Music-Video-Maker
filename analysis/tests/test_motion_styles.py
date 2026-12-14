"""Video takes are asked to move the way their art style moves. Pure wording: no provider, no money."""
from pulseframe_analysis import performance_craft as craft
from pulseframe_analysis import render


def test_each_family_of_look_has_its_own_movement():
    assert "stop motion" in craft.motion_rule("claymation") and "stop motion" in craft.motion_rule("cutout")
    assert "motion capture" in craft.motion_rule("feature-3d")
    assert "anime" in craft.motion_rule("anime") and "on twos" in craft.motion_rule("hand-drawn-2d")
    assert "rubber-hose" in craft.motion_rule("rubber-hose")


def test_live_action_photoreal_and_auto_are_left_alone():
    for look in ("auto", "live-action", "photoreal-cgi"):
        assert craft.motion_rule(look) is None


def test_every_rule_belongs_to_a_look_that_exists():
    assert set(craft.MOTION_OF_LOOK) <= set(render.styles())
