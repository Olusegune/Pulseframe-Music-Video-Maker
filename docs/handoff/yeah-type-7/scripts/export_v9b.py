import os, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-hardening\analysis")
from pulseframe_analysis import export
D = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v9"
OUT = r"C:\Users\YOU\Desktop\Yeah Type 7 - music video\final"
HERE = os.path.dirname(os.path.abspath(__file__))
r = export.build(D, "ultrawide", folder=OUT, name="Yeah type 7 v9 - final 21x9 (moving B-roll)", force=True)
full = r["path"]
print("FULL", full, r["duration"])
ff = export.ffmpeg()
phone = os.path.join(OUT, "Yeah type 7 v9 - phone 21x9 (moving B-roll).mp4")
subprocess.run([ff, "-y", "-loglevel", "error", "-i", full, "-vf", "scale=1280:-2", "-c:v", "libx264", "-b:v", "550k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", phone], check=True)
print("PHONE", phone, os.path.getsize(phone))
parts = []
for n, (a, b) in enumerate(((8.08, 12.08), (19.75, 23.75), (34.04, 38.04), (58.75, 61.75), (87.33, 91.33), (95.17, 98.17), (115.96, 122.83), (125.0, 128.0), (157.54, 161.54), (170.54, 173.54), (274.5, 279.5))):
    f = os.path.join(HERE, "cut%d.mp4" % n)
    subprocess.run([ff, "-y", "-loglevel", "error", "-ss", str(a), "-i", full, "-t", str(b - a), "-vf", "scale=1280:-2", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", f], check=True)
    parts.append(f)
lst = os.path.join(HERE, "cuts.txt")
open(lst, "w", encoding="utf-8").write("".join("file '%s'\n" % x.replace("\\", "/") for x in parts))
reel = os.path.join(OUT, "Yeah type 7 v9 - the moving B-roll.mp4")
subprocess.run([ff, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-movflags", "+faststart", reel], check=True)
print("REEL", reel, os.path.getsize(reel))
