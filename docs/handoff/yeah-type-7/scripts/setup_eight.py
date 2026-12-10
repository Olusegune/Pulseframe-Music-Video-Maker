import json, os, sys, shutil
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import render

D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
HIM = ("The man is exactly the one in his character reference: a grown adult man about thirty with a full trimmed beard, same face, same short neat flat-topped hair, same tall elongated build, "
       "and the same charcoal high-collar coat with the large copper dragon embroidered across the chest and back and a long split hem. ")
HER = "The woman is exactly the Pipa Player in her character reference: elegant adult Chinese woman, black hair in a bun, ink-blue silk robe with pale embroidered cuffs. "
STYLE = " Painterly stylized 3D animation with Chinese ink-wash scenery, never photographic. 21:9 cinematic frame. One single picture, no text, no letters."
PICTURES = {
    "S01-01": "Dynamic extreme close-up of the woman's slender feminine right hand mid-strum across the four silk strings of a pale wooden pipa, fingers fanned wide and blurred with speed, the strings vibrating hard "
              "and throwing off bright golden sparks and ripples of light like sound made visible. Ink-blue silk sleeve cuff, warm lantern glow behind, dark background. Completely dry: no water, no drops, no liquid, no rain. No face.",
    "S04-01": "Epic low-angle wide shot: the man rises off a stone courtyard wall into the sky inside a vertical burst of pure white light. His clothes have transformed into flowing radiant glowing white robes with a white embroidered dragon, "
              "arms spread wide, head tilted up, face lit and joyful, white light rays and petals of light exploding outward, mountain peaks and a sea of clouds below, the curve of the Earth and stars above. "
              "He is the same man as in his character reference (same face, same short flat-topped hair, same beard) but dressed all in glowing white, not charcoal. He is large enough in the frame to recognise.",
    "S08-01": "Low wide-medium shot of a cracked dry field as clear water rushes down the first irrigation furrow, green shoots springing up where it passes. The man crouches beside it, trailing his fingers in the water, looking up with a moved, proud smile. "
              + HIM + "Behind him small figures of musicians and misty karst peaks in warm morning light.",
    "S11-03": "Dynamic medium close-up, low angle: the man raps straight into the camera with fierce joy, mouth wide open mid-word, eyebrows raised, eyes blazing, leaning into the lens, one hand thrust toward the viewer in the foreground, "
              "the other raised, coat swinging. " + HIM + "Behind him misty waterfall mountains with bronze and solar gold light, streaks of stars swirling toward his open hand.",
    "S17-02": "Wide shot of a Chinese courtyard where space folds: the tiled roofs and a bridge curl overhead into the sky around a swirling galaxy. Centre foreground, large enough to read his face clearly (about half the frame height), "
              "the man performs with both arms thrown wide, rapping, coat swirling. " + HIM + "To one side a small ensemble of Chinese musicians plays under the eaves.",
    "S18-01": "Wide low-angle shot in a rainy Chinese courtyard: the man soars upward off the ground into the parting storm clouds, body arched, one arm reaching to the sky, mouth open mid-word, coat streaming downward, raindrops hanging frozen around him, "
              "golden light breaking through the clouds above. " + HIM + "In the lower right the woman sits with her pipa, face turned up, watching him in wonder. " + HER,
    "S28-03": "Extreme close-up of the woman's slender graceful feminine hand with a long smooth nail pick plucking one glowing silk string of a pale wooden pipa, warm golden light pouring from the string where she touches it and spreading in fine rings. "
              "Ink-blue silk sleeve cuff with pale embroidery. It is clearly a woman's hand, delicate and slim, not a man's. No dark coat sleeve. No face.",
}
p = os.path.join(D, "production.json")
if not os.path.exists(os.path.join(D, "production.before-eight.json")):
    shutil.copy2(p, os.path.join(D, "production.before-eight.json"))
plan = json.load(open(p, encoding="utf-8-sig"))
for sc in plan["scenes"]:
    for s in sc["shots"]:
        i = s["id"]
        if i == "S04-01":
            s["description"] = "Dressed in glowing white, the Vocalist ascends into the sky in a burst of white light."
            s["lighting"] = "pure radiant white light bursting upward, deep blue sky"
        if i == "S08-01":
            s["performers"] = ["Vocalist"]
        if i == "S17-02":
            s["performers"] = ["Vocalist"]
            s["description"] = "Wide on the courtyard as the roof bends overhead in the spatial fold; the Vocalist performs in the centre with arms thrown wide."
        if i == "S18-01":
            s["description"] = "The Vocalist levitates and soars into the clouds while the Pipa Player watches. (Vocalist, Pipa Player in frame.)"
        if i == "S28-03":
            s["performers"] = ["Pipa Player"]
            s["description"] = "Close on the Pipa Player's hand plucking a glowing string."
        if i == "S28-03c1":
            s["performers"] = ["Pipa Player"]
json.dump(plan, open(p, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
c = os.path.join(D, "compose.json")
comp = json.load(open(c, encoding="utf-8-sig"))
for sid, words in PICTURES.items():
    comp.setdefault(sid, {}).setdefault("final", {})["image"] = words + STYLE
json.dump(comp, open(c, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
for sid in PICTURES:
    pl = render.preview(D, sid, "kie", "seedream/5-pro-image-to-image", {}, kind="image")["payload"]
    print(sid, [u.split("/")[-1][:40] for u in pl.get("image_urls", [])], pl.get("aspect_ratio"), len(pl["prompt"]))
