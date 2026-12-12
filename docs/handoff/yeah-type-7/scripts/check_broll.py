import json, os, subprocess, sys
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import export, library, routing, timeline
D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
HERE = os.path.dirname(os.path.abspath(__file__))
jobs = json.load(open(os.path.join(D, "jobs.json"), encoding="utf-8-sig"))["jobs"]
new = sorted((j for j in jobs if j.get("kind") == "video" and j["shot_id"].startswith("B") and j.get("created", 0) > 1796939500 and j["state"] == "ready"), key=lambda j: j["shot_id"])
ff = export.ffmpeg()
for n, j in enumerate(new):
    library.approve(D, j["shot_id"], j["id"])
    d = j["payload"]["duration"]
    subprocess.run([ff, "-y", "-loglevel", "error", "-i", os.path.join(D, j["output"]), "-vf", "fps=4/%s,scale=384:164:force_original_aspect_ratio=increase,crop=384:164,tile=4x1" % d,
                    "-frames:v", "1", os.path.join(HERE, "bv_%02d.png" % n)], check=True)
    print(j["shot_id"], timeline._take_for(D, j["shot_id"])["output"])
for name, first, count in (("bv_a.png", 0, 7), ("bv_b.png", 7, 6)):
    subprocess.run([ff, "-y", "-loglevel", "error", "-start_number", str(first), "-i", os.path.join(HERE, "bv_%02d.png"), "-vf", "tile=1x%d" % count, "-frames:v", "1", os.path.join(HERE, name)], check=True)
pj = os.path.join(D, "project.json")
p = json.load(open(pj, encoding="utf-8-sig"))
p["quality"] = "high"
json.dump(p, open(pj, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
routing.set_(D, {"pin": {"kind": "video", "provider": "kie", "model": "kling-2.6/image-to-video"}})
