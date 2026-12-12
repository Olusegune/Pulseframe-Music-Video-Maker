import os, subprocess, sys
sys.path.insert(0, r"C:\Users\YOU\Desktop\Pulseframe-qa5\analysis")
from pulseframe_analysis import export

G = r"C:\Users\YOU\Documents\PULSEFRAME\Yeah type 7 v8\generations"
OUT = os.path.join(os.path.dirname(__file__), "multiverse_S26-01.mp4")
INK, ENERGY, QUANTUM = "B26-01__67a46064e221.mp4", "B27-01__178ce5201d6d.mp4", "B28-01__f94e5f1029f8.mp4"
NORMAL = "S26-01__ecf69d6c8e74.mp4"
files = [INK, ENERGY, QUANTUM, NORMAL]
FPS = 24
# (clip, first source frame, how many frames, white flash on the cut). Cuts sit on the song's beats; the shot starts at 245.911 s.
EDL = [(0, 6, 47, False),            # ink            245.911 - 247.86
       (1, 24, 47, True),            # energy         247.86  - 249.81
       (2, 72, 31, True),            # quantum        249.81  - 251.11
       (0, 96, 4, False), (1, 100, 4, False), (2, 104, 4, False), (1, 76, 3, False),      # flicker through them all
       (3, 140, 32, True)]           # back to him    251.759 - 253.059, taken at the same moment of his original take
parts, labels = [], []
for n, (c, start, count, flash) in enumerate(EDL):
    f = (f"[{c}:v]fps={FPS},trim=start_frame={start}:end_frame={start + count},setpts=PTS-STARTPTS,"
         "scale=1470:630:force_original_aspect_ratio=increase:flags=lanczos,crop=1470:630,setsar=1,format=yuv420p")
    if flash:
        f += ",fade=t=in:s=0:n=4:color=white"
    parts.append(f + f"[s{n}]")
    labels.append(f"[s{n}]")
graph = ";".join(parts) + ";" + "".join(labels) + f"concat=n={len(EDL)}:v=1:a=0[v]"
cmd = [export.ffmpeg(), "-y", "-loglevel", "error"]
for f in files:
    cmd += ["-i", os.path.join(G, f)]
cmd += ["-filter_complex", graph, "-map", "[v]", "-r", str(FPS), "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", OUT]
subprocess.run(cmd, check=True)
print(OUT, sum(e[2] for e in EDL) / FPS)
subprocess.run([export.ffmpeg(), "-y", "-loglevel", "error", "-i", OUT, "-vf", "fps=2,scale=320:-2,tile=5x3", "-frames:v", "1", OUT[:-4] + ".png"], check=True)
