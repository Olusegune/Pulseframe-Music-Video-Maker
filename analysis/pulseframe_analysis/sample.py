"""A free sample project: try the whole path before connecting any key or spending anything.

It makes a 24-second song on this computer (a drum-and-bass loop with a chime in the chorus), lets the app listen to it for real, cuts a shot plan on the bars (no AI), gives two people some
words to sing, and puts a coloured picture on every shot as its keyframe. From there everything free works: Voices, Dance Studio, Check my video, the free moving-still preview and a draft
export. No picture or video is ever generated, so nothing is charged and nothing is sent anywhere. The pictures are plain colour cards, and the song is a loop: it is for learning the app, not
for showing anyone.

  python -m pulseframe_analysis.sample song <wav path>
  python -m pulseframe_analysis.sample finish <project folder>
"""
from __future__ import annotations

import argparse
import json
import os
import sys

BPM = 100.0
BAR = 4 * 60.0 / BPM                  # 2.4 s
SECONDS = 24.0
LYRICS = """[Verse 1]
Mira: The morning hums a quiet tune
Mira: Footsteps dancing through the room
Joel: I hear it too, I hear it too
Joel: Let's turn the quiet into something new

[Chorus]
Mira + Joel: Hands up, here we go
Mira + Joel: Let the whole world know
Mira: One more time
Joel: Shining bright
"""
# (start bar, end bar, section label, group, energy 1..10)
SECTIONS = [(0, 4, "VERSE", "Verse", 4), (4, 8, "CHORUS", "Chorus", 8), (8, 10, "OUTRO", "Outro", 3)]
# line text, start bar, end bar (the lines above, in order)
LINES = [("The morning hums a quiet tune", 0, 1), ("Footsteps dancing through the room", 1, 2), ("I hear it too, I hear it too", 2, 3), ("Let's turn the quiet into something new", 3, 4),
         ("Hands up, here we go", 4, 5), ("Let the whole world know", 5, 6), ("One more time", 6, 7), ("Shining bright", 7, 8)]
CAST = [{"name": "Mira", "appearance": "A young woman in a yellow jacket."}, {"name": "Joel", "appearance": "A young man in a blue shirt."}]
COLOURS = {"VERSE": ((40, 70, 120), (120, 170, 220)), "CHORUS": ((150, 50, 90), (250, 190, 90)), "OUTRO": ((30, 40, 60), (90, 100, 130))}


def make_song(path: str) -> str:
    import numpy as np
    import soundfile as sf
    sr = 22050
    t = np.arange(int(sr * SECONDS)) / sr
    y = np.zeros_like(t)
    beat = 60.0 / BPM
    for k in range(int(SECONDS / beat)):
        i = int(k * beat * sr)
        n = min(len(t) - i, int(0.18 * sr))
        tt = t[:n]
        y[i:i + n] += (1.0 if k % 4 == 0 else 0.7) * np.sin(2 * np.pi * (110 - 55 * tt * 4) * tt) * np.exp(-tt * 18)           # kick
        j = i + int(beat * sr / 2)
        m = min(len(t) - j, int(0.05 * sr))
        if m > 0:
            y[j:j + m] += 0.18 * np.random.default_rng(k).normal(size=m) * np.exp(-t[:m] * 90)                                 # hat
    notes = [110.0, 110.0, 130.8, 98.0]
    for bar in range(int(SECONDS / BAR)):
        i = int(bar * BAR * sr)
        n = min(len(t) - i, int(BAR * sr))
        y[i:i + n] += 0.25 * np.sin(2 * np.pi * notes[bar % 4] * t[:n]) * np.exp(-t[:n] * 0.8)                                   # bass
    for bar in range(4, 8):                                                                                                      # a chime in the chorus
        for q, f in enumerate([523.3, 659.3, 784.0, 659.3]):
            i = int((bar * BAR + q * beat) * sr)
            n = min(len(t) - i, int(0.4 * sr))
            y[i:i + n] += 0.15 * np.sin(2 * np.pi * f * t[:n]) * np.exp(-t[:n] * 6)
    y = 0.8 * y / max(1.0, float(np.abs(y).max()))
    sf.write(path, y.astype("float32"), sr)
    return path


def _cards(d: str, plan_name: str, plan: dict) -> int:
    from PIL import Image
    os.makedirs(os.path.join(d, "assets", "refs"), exist_ok=True)
    kfs = {}
    for sc in plan["scenes"]:
        label = (sc.get("heading") or "").split()[0].upper()
        a, b = COLOURS.get(label, COLOURS["VERSE"])
        for sh in sc["shots"]:
            col = Image.new("RGB", (1, 2), a)
            col.putpixel((0, 1), b)
            rel = f"assets/refs/sample-{sh['id']}.png"
            col.resize((1280, 720), Image.BILINEAR).save(os.path.join(d, rel))
            kfs[sh["id"]] = "project:" + rel
    with open(os.path.join(d, "keyframes.json"), "w", encoding="utf-8") as f:
        json.dump({plan_name: kfs}, f, indent=1)
    return len(kfs)


def finish(d: str) -> dict:
    from . import analyze, media
    song = os.path.join(d, "song.wav")
    if not os.path.exists(song):
        raise SystemExit("The sample's song is missing.")
    if analyze.main([song, "--out", os.path.join(d, "songmap.json")]) != 0:
        raise SystemExit("The sample's song could not be listened to.")
    with open(os.path.join(d, "songmap.json"), encoding="utf-8") as f:
        sm = json.load(f)
    sm["bpm"] = BPM
    sm["sections"] = [{"start": round(a * BAR, 2), "end": round(b * BAR, 2), "label": lab, "group": grp, "energy": en, "mood": "Calm" if en < 5 else "Joyful"} for a, b, lab, grp, en in SECTIONS]
    sm["lyrics"] = [{"section": "Verse 1" if i < 4 else "Chorus", "text": t, "start": round(a * BAR + 0.1, 2), "end": round(b * BAR - 0.1, 2)} for i, (t, a, b) in enumerate(LINES)]
    with open(os.path.join(d, "songmap.json"), "w", encoding="utf-8") as f:
        json.dump(sm, f, indent=1)
    with open(os.path.join(d, "lyrics.txt"), "w", encoding="utf-8") as f:
        f.write(LYRICS)
    pj = os.path.join(d, "project.json")
    p = json.load(open(pj, encoding="utf-8"))
    p["lyrics"] = "lyrics.txt"
    p["sample"] = True
    p["state"] = "analyzed"          # it has just been listened to; opening it must not start again
    json.dump(p, open(pj, "w", encoding="utf-8"), indent=2)
    media.plan_from_song(d, bars=1)
    path = os.path.join(d, "production.json")
    plan = json.load(open(path, encoding="utf-8"))
    plan["meta"] = {"source": "the free sample (no AI)", "TITLE": "Try PULSEFRAME", "LOGLINE": "Two friends turn a quiet morning into a dance."}
    plan["characters"] = CAST
    for sc in plan["scenes"]:
        chorus = sc["heading"].upper().startswith("CHORUS")
        sc["characters"] = [c["name"] for c in CAST]
        for k, sh in enumerate(sc["shots"]):
            who = [c["name"] for c in CAST] if chorus else [CAST[k % 2]["name"]]
            sh["performers"] = who
            sh["framing"] = "Wide" if chorus else "Medium"
            sh["beats"] = [f"{' and '.join(who)} {'dance and sing to the camera' if chorus else 'move gently with the song'}."]
            sh["description"] = sh["beats"][0]
    json.dump(plan, open(path, "w", encoding="utf-8"), indent=1)
    n = _cards(d, "production", plan)
    return {"project": d, "shots": n, "scenes": len(plan["scenes"])}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="pulseframe-sample")
    ap.add_argument("action", choices=["song", "finish"])
    ap.add_argument("path")
    a = ap.parse_args(argv)
    try:
        res = {"path": make_song(a.path)} if a.action == "song" else finish(a.path)
        print(json.dumps({"event": "result", "data": res}, ensure_ascii=False), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
    except Exception as e:                       # noqa: BLE001
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
