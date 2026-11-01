"""The preset thumbnail script: crops to 16:9, fits the size limit, makes the four delivery cards from one picture, skips what it cannot place and says so."""
import importlib.util
import os

import pytest
from PIL import Image

pytestmark = pytest.mark.unit
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
spec = importlib.util.spec_from_file_location("make_preset_thumbs", os.path.join(REPO, "scripts", "make_preset_thumbs.py"))
MT = importlib.util.module_from_spec(spec)
spec.loader.exec_module(MT)


def picture(path, size=(1920, 1080), noisy=False):
    im = Image.new("RGB", size, (30, 60, 90))
    if noisy:
        import random
        random.seed(1)
        px = im.load()
        for x in range(0, size[0], 3):
            for y in range(0, size[1], 3):
                px[x, y] = (random.randrange(256), random.randrange(256), random.randrange(256))
    im.save(path)


def test_a_preset_picture_becomes_a_small_16_9_webp(tmp_path):
    src, out = tmp_path / "in", tmp_path / "out"
    src.mkdir()
    picture(src / "ballad.png", (3000, 1000), noisy=True)                  # wider than 16:9, and noisy so it is hard to compress
    r = MT.run(str(src), str(out), REPO)
    assert r["made"] == ["ballad"] and r["skipped"] == [] and r["too_big"] == []
    f = out / "ballad.webp"
    assert Image.open(f).size == (640, 360) and f.stat().st_size <= MT.MAX_BYTES


def test_the_four_delivery_cards_come_from_one_base_and_show_their_own_shape(tmp_path):
    src, out = tmp_path / "in", tmp_path / "out"
    src.mkdir()
    picture(src / "delivery_base.jpg", (2560, 1440))
    r = MT.run(str(src), str(out), REPO)
    assert sorted(r["made"]) == sorted(MT.DELIVERY)
    for pid in MT.DELIVERY:
        assert Image.open(out / f"{pid}.webp").size == (640, 360)
    vertical = Image.open(out / "vertical_9_16.webp").convert("RGB")
    assert vertical.getpixel((5, 180)) != vertical.getpixel((320, 180))      # a dark side margin and a picture in the middle: a tall frame on a wide card


def test_a_wrong_name_or_a_broken_file_is_skipped_and_said_so(tmp_path):
    src, out = tmp_path / "in", tmp_path / "out"
    src.mkdir()
    picture(src / "balad.png")                                               # a typo
    (src / "pop.png").write_bytes(b"not a picture")
    (src / "notes.txt").write_text("ignored")
    r = MT.run(str(src), str(out), REPO)
    assert r["made"] == [] and any("balad" in s and "not a preset id" in s for s in r["skipped"]) and any("pop.png" in s and "not a readable" in s for s in r["skipped"])
    assert "ballad" in r["missing"] and not os.listdir(out)


def test_crop_keeps_the_centre_and_never_stretches():
    im = Image.new("RGB", (400, 100), (0, 0, 0))
    for x in range(150, 250):
        for y in range(100):
            im.putpixel((x, y), (255, 0, 0))
    c = MT.crop_to(im, 1.0)
    assert c.size == (100, 100) and c.getpixel((50, 50)) == (255, 0, 0)
    assert MT.crop_to(Image.new("RGB", (100, 400)), 1.0).size == (100, 100)


def test_every_built_in_preset_id_is_a_valid_file_name():
    ids = MT.preset_ids(REPO)
    assert len(ids) >= 30 and all(i.replace("_", "").replace("-", "").isalnum() for i in ids)
