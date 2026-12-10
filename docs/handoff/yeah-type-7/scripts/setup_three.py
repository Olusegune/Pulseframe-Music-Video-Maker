import json, os, sys, shutil
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import library, render

D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v8"
HIM = ("The man is exactly the one in his character reference: same face, same short neat flat-topped hair, same trimmed beard, same tall elongated build, and the same charcoal high-collar coat "
       "with the large copper dragon embroidered across the chest and back and a long split hem. ")
STYLE = " Painterly stylized 3D animation with Chinese ink-wash scenery, never photographic. 21:9 cinematic frame. One single picture, no text, no letters."
PICTURES = {
    "S09-01": "Cinematic wide-medium shot in a rainy Chinese courtyard at dusk. On the left a stone lantern whose flame erupts into a swirling quasar, a spear of fire shooting into the sky. "
              "Centre right, the man raps straight to the camera with big energy, body leaning in, one hand thrust toward the quasar, mouth open mid-word. " + HIM +
              "Behind him a pipa player in ink-blue silk and a small Chinese ensemble play under the covered walkway, waterfalls and misty peaks beyond.",
    "S16-01": "Epic low-angle shot in deep space. The man floats and grabs the fabric of space-time itself with both bare fists and wrenches it into a vortex: the whole starfield stretches into long streaks "
              "spiralling into his hands, a glowing spacetime grid buckles and rolls like a giant wave around him, a tear of white light rips open and the Andromeda galaxy is dragged out of it toward him, "
              "mountain peaks far below bend upward into the curve. Teeth bared, rapping to the camera. Psychedelic violet, electric teal and hot gold light. He holds no paper, no sheet, no object. " + HIM,
    "S16-02": "Wide shot: the man flies along a spiral arm of a galaxy TOWARD the camera, seen from the front at a slight angle, his face clearly visible and large enough to read, an exhilarated grin with mouth closed, "
              "arms swept back, the coat's split hem streaming behind into ribbons. Star clouds tower like canyon cliffs on both sides, the galaxy core blazing behind him. Indigo and silver starlight with a gold rim. " + HIM,
}

p = os.path.join(D, "production.json")
shutil.copy2(p, os.path.join(D, "production.before-three-fixes.json"))
plan = json.load(open(p, encoding="utf-8-sig"))
for c in plan["characters"]:
    if c["name"] == "Vocalist":
        c["appearance"] = ("Black adult man, the sole singer and rapper. Consistent face, skin tone and tall elongated build, short neat flat-topped hair, trimmed beard. "
                           "Charcoal Chinese-inspired coat with a high collar, asymmetrical fastening, a large copper dragon embroidered across chest and back, and a long split hem.")
for sc in plan["scenes"]:
    for s in sc["shots"]:
        if s["id"] == "S09-01":
            s["performers"] = ["Vocalist"]
        if s["id"] == "S16-01":
            s["description"] = "He grabs space-time itself with both fists and wrenches it: the starfield stretches and spirals, and Andromeda is dragged through a tear of light toward him. (Vocalist in frame.)"
            s["beats"] = [s["description"]]
json.dump(plan, open(p, "w", encoding="utf-8"), indent=1, ensure_ascii=False)

c = os.path.join(D, "compose.json")
comp = json.load(open(c, encoding="utf-8-sig"))
for sid, words in PICTURES.items():
    comp.setdefault(sid, {}).setdefault("final", {})["image"] = words + STYLE
json.dump(comp, open(c, "w", encoding="utf-8"), indent=1, ensure_ascii=False)

old = "generations/S09-01__a507a8a74eb1.png"
library.upsert(D, {"id": "s09layout", "kind": "prop", "name": "Courtyard lantern layout", "files": [old]})
library.assign(D, "project", None, "s09layout", False)
library.set_role(D, "s09layout", old, "composition")
library.assign(D, "shot", "S09-01", "s09layout", True)

for sid in PICTURES:
    pl = render.preview(D, sid, "kie", "seedream/5-pro-image-to-image", {}, kind="image")["payload"]
    print(sid, pl["image_urls"], pl["aspect_ratio"], len(pl["prompt"]))
    print(pl["prompt"][:200])
