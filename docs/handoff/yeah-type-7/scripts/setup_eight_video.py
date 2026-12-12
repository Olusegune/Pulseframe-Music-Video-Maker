import json, os, sys
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import library, media, render, routing, timeline

D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
KEEP = " Start exactly on the keyframe picture. Faces, hair and clothing stay exactly the same in every frame. Painterly stylized 3D animation, never photographic. Real speed, never slow motion. One continuous take, no cuts, no text or watermark."
VIDEO = {
    "S03-01": "The man walks forward through the moon gate with a confident bounce on the beat, glances at the pipa player with a warm smile, then sings straight into the camera, his mouth shaping every word of the audio clearly and exactly in time, "
              "eyebrows and eyes expressive, hands gesturing with the rhythm. His mouth is closed whenever there is no singing in the audio. The woman plucks her pipa in time and nods to the music. The camera pushes in toward him.",
    "S01-01": "Her hand strums the pipa strings very fast and rhythmically, fingers flicking one after another in a lively tremolo, the strings blur with vibration, bursts of golden sparks and rings of light fly off on every stroke. The camera pushes in with the beat. Completely dry, no water.",
    "S04-01": "He shoots upward into the sky in a huge burst of pure white light, white robes rippling, arms spreading wide, joy on his face, petals of light exploding outward. The mountains and clouds fall away fast below him as the camera rises with him and the Earth curves. Mouth closed.",
    "S08-01": "Water rushes fast down the furrow toward the camera, splashing, green shoots spring up on both sides. He scoops the water, laughs with delight and looks up. Musicians play in the distance. The camera glides low and quickly forward.",
    "S11-03": "He raps straight into the camera with explosive energy to the beat: head nodding hard, shoulders bouncing, hands punching and sweeping toward the lens, eyebrows and eyes alive with fierce joy, mouth shaping every word of the audio clearly. Ribbons of star light whirl around his hands. The camera shakes and pushes in on the beats.",
    "S17-02": "He performs with huge energy in the centre of the courtyard, dancing, stepping and bouncing to the beat, arms sweeping wide, spinning once with his coat flaring. Overhead the roofs and bridge curl and rotate, the galaxy spins fast. The musicians play hard. The camera sweeps in a wide arc toward him.",
    "S18-01": "He lifts off and soars quickly up into the clouds, singing, coat streaming, raindrops rising around him, golden light bursting through. The woman keeps her face turned up, watching him in wonder as he rises. The camera tilts up to follow him.",
    "S28-03": "Her slender fingers pluck the glowing string again and again, graceful and rhythmic; each pluck sends bright rings of golden light rippling outward and the string vibrates visibly. The camera slowly circles closer.",
}
KEYS = {"S01-01": "26488ec0fa00", "S04-01": "213444d3f52c", "S08-01": "a011938b6926", "S11-03": "d4ae00d1ae46", "S17-02": "5751a0450db5", "S18-01": "89d43898e148", "S28-03": "03972a11a764", "S03-01": "52d950ef8bbd"}
for sid, job in KEYS.items():
    library.choose_keyframe(D, sid, job)
media.import_media(D, "S28-03c1", os.path.join(D, "generations", "S28-03__a8e869342123.png"))
c = os.path.join(D, "compose.json")
comp = json.load(open(c, encoding="utf-8-sig"))
for sid, words in VIDEO.items():
    comp.setdefault(sid, {}).setdefault("final", {})["video"] = words + KEEP
json.dump(comp, open(c, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
pj = os.path.join(D, "project.json")
p = json.load(open(pj, encoding="utf-8-sig"))
p["quality"] = "standard"
json.dump(p, open(pj, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
routing.set_(D, {"pin": {"kind": "video", "provider": "kie", "model": "happywan/video"}})
total = 0
for sid in VIDEO:
    pl = render.preview(D, sid, "kie", "happywan/video", {}, kind="video")["payload"]
    total += pl.get("duration", 0)
    print(sid, pl.get("duration"), pl.get("resolution"), "audio" if pl.get("reference_audio_urls") else "silent", "first" if pl.get("first_frame_url") else len(pl.get("reference_image_urls", [])))
print("seconds", total, "about $", round(total * 0.10, 2))
