import json, os, sys
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import library, render, routing

D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v8"
KEEP = " Start exactly on the keyframe picture. His face, hair, beard and dragon coat stay exactly the same in every frame. Painterly stylized 3D animation, never photographic. Real speed, never slow motion. One continuous take, no cuts, no text or watermark."
VIDEO = {
    "S09-01": "He raps to the camera with huge energy at 92 BPM: bouncing on the beat, hands slicing the air, then thrusting toward the lantern, mouth opening wide and clearly on every word, face lit with fierce joy. "
              "The lantern flame erupts and whirls into a blazing quasar, firing a beam into the sky, sparks flying. Rain whips past, waterfalls pour, the pipa player and ensemble play hard behind him. The camera pushes in fast.",
    "S16-01": "He wrenches space-time with both fists: yanks it toward him, twists it, throws a ripple through it. The whole starfield stretches and spirals into his hands, giant waves of space roll outward on every beat, "
              "the Andromeda galaxy is dragged closer and spins faster, the mountains below bend. He raps hard straight into the camera, mouth wide and clear on every word. The camera surges and rolls with the vortex.",
    "S16-02": "He rockets along the galaxy arm toward the camera, banking left then right through the star canyon, grinning, coat ribbons streaming, star clouds rushing past at great speed; near the end he sweeps close past the camera. "
              "He stays facing the camera the whole time and never turns his back. Mouth closed, not singing.",
}
for sid, job in {"S09-01": "30581d23348b", "S16-01": "0d8032c98ad0", "S16-02": "714b877a82be"}.items():
    library.choose_keyframe(D, sid, job)
c = os.path.join(D, "compose.json")
comp = json.load(open(c, encoding="utf-8-sig"))
for sid, words in VIDEO.items():
    comp.setdefault(sid, {}).setdefault("final", {})["video"] = words + KEEP
json.dump(comp, open(c, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
library.assign(D, "shot", "S09-01", "s09layout", False)
pj = os.path.join(D, "project.json")
p = json.load(open(pj, encoding="utf-8-sig"))
p["quality"] = "standard"
json.dump(p, open(pj, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
routing.set_(D, {"pin": {"kind": "video", "provider": "kie", "model": "happywan/video"}})
for sid in VIDEO:
    pl = render.preview(D, sid, "kie", "happywan/video", {}, kind="video")["payload"]
    print(sid, {k: v for k, v in pl.items() if k != "prompt"}, len(pl["prompt"]))
