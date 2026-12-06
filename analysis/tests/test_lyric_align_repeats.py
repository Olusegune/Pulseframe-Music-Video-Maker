"""A repeated chorus must not pull the first chorus onto the second one and leave the verse between them with no time."""
from pulseframe_analysis import lyrics as L

CHORUS = "it was not a bomb it was space opening wide\nturning energy and time into a cosmic ride\n"
TEXT = ("[Verse 1]\ni got a cat inside the cockpit\nback past the galaxies and distance\n"
        "[Chorus]\n" + CHORUS +
        "[Verse 2]\nfirst came the fire pressure heat\nquarks found partners protons appeared\n"
        "[Chorus]\n" + CHORUS)


def _heard(misheard_first_chorus: bool):
    """One word a second. The first chorus is slightly misheard, so the second is the longest exact block."""
    words, t = [], 0.0
    n = 0
    for sec in L.parse_lyrics(TEXT):
        if sec.label == "CHORUS":
            n += 1
        for line in sec.lines:
            for i, w in enumerate(line.text.split()):
                if misheard_first_chorus and sec.label == "CHORUS" and n == 1 and i % 4 == 2:
                    w = "mumble"
                if misheard_first_chorus and sec.tag == "Verse 2" and i == len(line.text.split()) - 1:
                    w = "mumble"
                words.append((w, t, t + 0.8))
                t += 1.0
    return words


def test_every_repeat_keeps_its_own_time():
    secs = L.parse_lyrics(TEXT)
    L.align(secs, _heard(True))
    lines = [ln for s in secs for ln in s.lines]
    starts = [ln.start for ln in lines]
    assert starts == sorted(starts)
    assert all(ln.end > ln.start for ln in lines)
    assert secs[2].lines[0].start < secs[3].lines[0].start - 5          # verse 2 really sits between the two choruses
    assert secs[1].lines[0].start < secs[2].lines[0].start


def test_lines_nobody_heard_share_the_gap_instead_of_piling_up():
    secs = L.parse_lyrics("[Verse]\nalpha bravo charlie\ndelta echo foxtrot\ngolf hotel india\njuliet kilo lima\n")
    heard = [("alpha", 0, 1), ("bravo", 1, 2), ("charlie", 2, 3), ("juliet", 30, 31), ("kilo", 31, 32), ("lima", 32, 33)]
    L.align(secs, heard)
    a, b = secs[0].lines[1], secs[0].lines[2]
    assert a.start == 3 and b.end == 30 and a.end <= b.start and a.end > a.start and b.end > b.start


def test_a_huge_paste_is_matched_without_the_big_table(monkeypatch):
    monkeypatch.setattr(L, "MAX_ALIGN_CELLS", 4)
    assert L._ordered_matches(["a", "b", "c"], ["a", "x", "c"]) == [(0, 0), (2, 2)]
