"""Sound lanes: the song, its beats and sections, the words, each shot's own sound and the on-screen layers, on one clock.

This is the data for one view that answers "does what I hear line up with what I see?": the song's waveform with its beats, the sections, the sung or spoken lines, which shots bring
their own sound into the film (and at what level), and where the text and picture layers are. It reads what the project already knows and changes nothing; the shot sound it reports
is only what has already been measured (opening Sound for a shot measures it), so it never decodes a take.

  python -m pulseframe_analysis.soundlanes <project>
"""
from __future__ import annotations

import json
import os
import sys

BUCKETS = 600


def _read(path: str, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _squash(peaks: list[float], n: int = BUCKETS) -> list[float]:
    """The song's loudness drawn in n steps (the largest value in each step), 0..1."""
    vals = [abs(float(p)) for p in peaks if isinstance(p, (int, float))]
    if not vals:
        return []
    top = max(vals) or 1.0
    step = len(vals) / n if len(vals) > n else 1.0
    out = []
    i = 0.0
    while int(i) < len(vals) and len(out) < n:
        chunk = vals[int(i):max(int(i) + 1, int(i + step))]
        out.append(round(max(chunk) / top, 3))
        i += step
    return out


def spoken_lanes(d: str) -> dict:
    """The spoken lines for the timeline: {speakers: [{name, muted}], lines: [{id, speaker, text, start, end, state, onscreen}]}. Free, reads the project only."""
    try:
        from . import spoken
        r = spoken.read(d)
    except Exception:                       # noqa: BLE001  (a project with a damaged file still shows its other lanes)
        return {"speakers": [], "lines": []}
    names = sorted({ln["character"] for ln in r["lines"]})
    return {"speakers": [{"name": n, "muted": n in r["muted"]} for n in names],
            "lines": [{"id": ln["id"], "speaker": ln["character"], "text": ln["text"][:120], "start": float(ln.get("start") or 0), "end": ln.get("end"),
                       "state": ln["state"], "onscreen": bool(ln.get("onscreen"))} for ln in r["lines"]]}


def lanes(d: str) -> dict:
    from . import fit
    sm = _read(os.path.join(d, "songmap.json"), {}) or {}
    dur = float(sm.get("duration") or 0)
    ss = _read(os.path.join(d, "sound.json"), {}) or {}
    probe = ss.get("probe") if isinstance(ss.get("probe"), dict) else {}
    saved = ss.get("shots") if isinstance(ss.get("shots"), dict) else {}
    rows = fit.analyze(d)["rows"]
    from . import shotsound
    shots = []
    for r in rows:
        own = None
        gain = None
        if r["take"] and r["take"]["kind"] in ("video", "lipsync"):
            take = {"output": r["take"]["output"]}
            key = None
            try:
                key = shotsound.take_key(d, take)
            except OSError:
                pass
            p = probe.get(key) if key else None
            if isinstance(p, dict):
                own = bool(p.get("has_audio"))
            lay = ((saved.get(r["shot"]) or {}).get("layers") or {})
            gain = (lay.get("all") or lay.get("voice") or {}).get("gain") if isinstance(lay.get("all") or lay.get("voice"), dict) else None
        shots.append({"shot": r["shot"], "start": r["start"], "end": r["end"], "take": bool(r["take"]), "own_sound": own, "own_gain": gain})
    ov = (_read(os.path.join(d, "overlays.json"), {}) or {}).get("overlays") or []
    layers = [{"id": str(o.get("id", "")), "kind": str(o.get("kind", "text")), "label": str(o.get("text") or o.get("kind") or "")[:40], "start": float(o.get("start") or 0), "end": float(o.get("end") or 0),
               "enabled": o.get("enabled", True) is not False} for o in ov if isinstance(o, dict)][:200]
    return {"duration": dur, "bpm": sm.get("bpm"), "wave": _squash(sm.get("peaks") or []), "beats": [round(float(b), 3) for b in (sm.get("beats") or [])][:3000],
            "downbeats": [round(float(b), 3) for b in (sm.get("downbeats") or [])][:1000],
            "sections": [{"start": s["start"], "end": s["end"], "label": s.get("group") or s.get("label"), "energy": s.get("energy")} for s in sm.get("sections") or [] if "start" in s and "end" in s],
            "words": [{"start": ln["start"], "end": ln["end"], "text": str(ln.get("text", ""))[:80]} for ln in sm.get("lyrics") or [] if ln.get("start") is not None and ln.get("end") is not None][:1000],
            "shots": shots, "layers": layers, "spoken": spoken_lanes(d),
            "own_sound_shots": sum(1 for s in shots if s["own_sound"])}


def main(argv: list[str]) -> int:
    try:
        if len(argv) < 1:
            raise SystemExit("Give the project folder.")
        print(json.dumps({"event": "result", "data": lanes(argv[0])}), flush=True)
        return 0
    except SystemExit as e:
        print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        return 1
    except Exception as e:
        print(json.dumps({"event": "error", "message": f"{type(e).__name__}: {e}"}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
