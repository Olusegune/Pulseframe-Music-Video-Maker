import json, os, sys
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import library, render, routing, timeline

D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
KEEP = " Start exactly on the picture. Faces, clothing and objects stay exactly the same. Painterly stylized 3D animation, never photographic. Lively real speed, never slow motion. One continuous take, no cuts, no text or watermark."
VIDEO = {
    "B10-01": "The glowing sun surges brighter and flares, rays sweeping over the mountains; clouds rush through the valleys and waterfalls pour. The camera flies fast forward between the peaks toward the sun.",
    "B11-01": "Pulses of golden light race up the ladder rung by rung into the stars, sparks scattering, mist swirling around the peaks. The camera tilts and rushes upward along the ladder.",
    "B12-01": "The beam of light blazes from the mountain into the galaxy, which spins fast and bursts brighter; clouds churn, the two flames flicker. The camera pushes quickly along the beam.",
    "B13-01": "The golden rings of light spin and travel one after another along the path into the distance, each flashing as it goes, clouds swirling. The camera rushes along with them.",
    "B14-01": "The solar panels fly in and lock into a rotating ring around the sun, which flares brilliantly; loose panels tumble past the camera. The camera orbits and pushes in.",
    "B15-01": "The spiral galaxy rotates and pulses with light while energy races along the glowing filaments of the cosmic web and stars twinkle. The camera pulls back fast, revealing more of the web.",
    "B16-01": "The man stands tall as the stars wheel fast overhead and golden stardust streams around him; his coat ripples in a strong wind and he lifts his chin with a proud look. Mouth closed. The camera circles upward around him.",
    "B17-01": "Her fingers fly rapidly across the pipa strings, plucking in a fast rhythm, the strings shimmering and sparks of lantern light drifting up. The camera pushes in toward her hands.",
    "B18-01": "Her eye flares with starlight, she turns her head toward the galaxy, loose hair and earring swaying; the galaxy spins and mist rushes past. The camera pushes in.",
    "B19-01": "The golden light in his eyes ignites and flares, his brows lower with intense determination, mist and waterfalls rushing behind. Mouth closed. The camera zooms quickly toward his eyes.",
    "B20-01": "The ring of golden light around him spins and pulses outward in waves; he raises his arms and looks up as his coat billows. Mouth closed. The camera spirals down toward him from above.",
    "B21-01": "She plays the pipa with fast energetic strokes, shoulders moving, while he sings passionately across from her with big hand gestures; mist and lantern lights swirl. The camera arcs around her shoulder toward him.",
    "B22-01": "He sprints fast along the stone wall toward the camera, coat streaming, ribbons of golden light trailing behind him, mountains racing past. The camera tracks backward at speed.",
}
for sid in VIDEO:
    pic = timeline._picture_for(D, sid)
    if not pic:
        raise SystemExit(sid + " has no picture")
    library.choose_keyframe(D, sid, pic.rsplit("__", 1)[1].split(".")[0])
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
    pic = timeline._picture_for(D, sid)
    print(sid, pl.get("duration"), "audio" if pl.get("reference_audio_urls") else "silent", "first" if pl.get("first_frame_url") else "refs", pic, pl["prompt"][:50])
print("seconds", total, "about $", round(total * 0.10, 2))
