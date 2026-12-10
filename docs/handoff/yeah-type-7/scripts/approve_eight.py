import json, os, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import export, library, lipsync_check, routing, timeline
D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
HERE = os.path.dirname(os.path.abspath(__file__))
TAKES = {"S01-01": "c86bc345af69", "S04-01": "e4329b5701f7", "S08-01": "a5f4ab2ec72f", "S11-03": "5b8a98dca3a5", "S17-02": "8e5b0ee51413", "S18-01": "6c1cf1d9a49a", "S28-03": "63e509a2abd4", "S03-01": "a09befe7ff18"}
for sid, job in TAKES.items():
    library.approve(D, sid, job)
    print(sid, timeline._take_for(D, sid)["output"])
pj = os.path.join(D, "project.json")
p = json.load(open(pj, encoding="utf-8-sig"))
p["quality"] = "high"
json.dump(p, open(pj, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
routing.set_(D, {"pin": {"kind": "video", "provider": "kie", "model": "kling-2.6/image-to-video"}})
r = lipsync_check.timing(D, ["S03-01", "S11-03", "S18-01"])
for row in r.get("rows", []):
    print("TIMING", row["shot"], row.get("correlation"), row.get("lag_ms"), row.get("verdict"))
subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-i", os.path.join(D, "generations", "S03-01__a09befe7ff18.mp4"), "-vf", "fps=10/11,scale=480:-2,tile=5x2", "-frames:v", "1", os.path.join(HERE, "s03.png")], check=True)
