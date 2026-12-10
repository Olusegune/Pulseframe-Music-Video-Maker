import json, os, shutil, sys
D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
p, keep = os.path.join(D, "broll.json"), os.path.join(D, "broll.before-motion.json")
if sys.argv[1] == "restore":
    shutil.copy2(keep, p)
    print("restored")
    raise SystemExit
if not os.path.exists(keep):
    shutil.copy2(p, keep)
t = json.load(open(os.path.join(D, "timeline.json"), encoding="utf-8-sig"))
used = {}
for c in t["clips"]:
    used[c["source"]] = max(used.get(c["source"], 0), c["src_out"] / 24)
b = json.load(open(p, encoding="utf-8-sig"))
for sc in b["scenes"]:
    for s in sc["shots"]:
        if "B10-01" <= s["id"] <= "B22-01":
            s["end"] = s["start"] + used[s["id"]] - 0.1
            s["duration_seconds"] = used[s["id"]] - 0.1
json.dump(b, open(p, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
