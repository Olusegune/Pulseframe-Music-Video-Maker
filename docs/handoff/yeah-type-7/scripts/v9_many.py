import os, shutil, sys
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import export, timeline
BASE = r"C:\Users\YOU\Documents\PULSEFRAME"
V8, D = os.path.join(BASE, "Yeah type 7 v8"), os.path.join(BASE, "Yeah type 7 v9")
OUT = r"C:\Users\YOU\Desktop\Yeah Type 7 - music video\final"
if not os.path.exists(D):
    shutil.copytree(V8, D, ignore=shutil.ignore_patterns("exports", ".autonomy.lock"))
    for cid, at, length in (("C0006", 266.0, 3.0), ("C0007", 269.0, 3.0), ("C0008", 272.0, 2.5)):
        r = timeline.duplicate_placement(D, cid, at)
        new = r.get("clip") or r.get("id") or r
        new = new["id"] if isinstance(new, dict) else new
        c = next(x for x in timeline.load(D)["clips"] if x["id"] == new)
        extra = (c["src_out"] - c["src_in"]) / 24 - length
        if abs(extra) > 0.02:
            timeline.trim(D, new, tail_s=extra)
for c in timeline.load(D)["clips"]:
    if c["at"] / 24 > 260:
        print(c["id"], c["source"], c["at"] / 24, (c["at"] + c["src_out"] - c["src_in"]) / 24)
r = export.build(D, "ultrawide", window=(262.0, 279.0), tag="many", folder=OUT, name="Yeah type 7 v9 - the many now one", force=True)
print("PREVIEW", r["path"])
