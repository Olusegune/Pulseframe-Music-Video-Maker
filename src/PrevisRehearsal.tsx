import { t as tr } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { api, errorText, fmtTime, type PrevisRehearsal as Plan } from "./api";
import { Sheet } from "./Sheet";

/** Pure: where the rough video should be when the song is at `t`, or null when it has no picture for that moment. */
export function videoTime(t: number, from: number, seconds: number): number | null {
  const into = t - from;
  return into >= 0 && into < seconds ? into : null;
}

/** The rough video on the song's clock. The song leads: the picture is muted and follows it, and the song is never stretched. Free, and nothing is sent. */
export function PrevisRehearsal({ dir, shotId, onClose }: { dir: string; shotId: string; onClose: () => void }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState("");
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [asPlanned, setAsPlanned] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const song = useRef<HTMLAudioElement | null>(null);

  const from = plan ? (asPlanned ? plan.planned : plan.start) : 0;
  const low = plan ? Math.min(plan.start, from) : 0;
  const high = plan ? Math.max(plan.end, from + plan.seconds) : 0;
  const inside = plan ? videoTime(t, from, plan.seconds) : null;

  useEffect(() => {
    let live = true;
    api.previs<Plan>(dir, "rehearse", { shot: shotId }).then((p) => { if (live) { setPlan(p); setT(p.start); } }).catch((e) => { if (live) setErr(errorText(e)); });
    return () => { live = false; };
  }, [dir, shotId]);
  useEffect(() => {
    if (!plan?.song) return;
    const a = new Audio(api.mediaUrl(plan.song));
    a.preload = "auto";
    const volume = Number(localStorage.getItem("pf-volume") ?? 1);
    a.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
    a.onerror = () => setErr(tr("The song file can't be played."));
    song.current = a;
    return () => { a.pause(); song.current = null; };
  }, [plan?.song]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const a = song.current;
      if (!a) return;
      if (a.currentTime >= high) { a.pause(); setPlaying(false); setT(high); return; }
      setT(a.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, high]);
  // the picture follows the song: moved when it has drifted, held when the song is stopped or it has nothing for this moment
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (inside === null) { v.pause(); return; }
    if (Math.abs(v.currentTime - inside) > (playing ? 0.15 : 0.02)) v.currentTime = inside;
    if (playing && v.paused) v.play()?.catch(() => setErr(tr("This video can't be played here.")));
    if (!playing && !v.paused) v.pause();
  }, [inside, playing]);

  const seek = (to: number) => { setT(to); if (song.current) song.current.currentTime = to; };
  const toggle = () => {
    const a = song.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); return; }
    a.currentTime = t >= high - 0.05 || t < low ? low : t;
    a.play().then(() => setPlaying(true)).catch((e) => setErr(errorText(e)));
  };
  const lyric = plan?.lyrics.find((l) => t >= l.start && t < Math.max(l.end, l.start + 0.5))?.text;
  const cue = plan && inside !== null ? [...plan.cues].sort((a, b) => a.t - b.t).filter((c) => c.t <= inside + 0.001).pop()?.text : undefined;

  return (
    <Sheet label={tr("Rehearse the rough animation")} className="pv-rehearse" onDismiss={onClose}>
      <h2>{tr("Shot {shotId} with the song", { shotId: shotId })}</h2>
      {!plan && !err && <p className="dim" role="status">{tr("Loading…")}</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
      {plan && <>
        <div className="pv-stage">
          <video ref={video} src={api.mediaUrl(`${dir}/${plan.video}`)} muted playsInline preload="auto" aria-label={tr("Rough animation")} style={{ visibility: inside === null ? "hidden" : "visible" }} />
          {inside === null && <p className="pv-gap">{tr("No rough picture here")}</p>}
        </div>
        <p className="pv-lyric" aria-live="off">{lyric ?? " "}</p>
        {cue && <p className="dim">{tr("Cue: {cue}", { cue: cue })}</p>}
        <div className="wiz-row">
          <button className="btn primary" onClick={toggle} disabled={!plan.song}>{playing ? tr("Pause") : tr("Play")}</button>
          <span className="dim num">{fmtTime(t)} / {fmtTime(high)}</span>
          {!plan.song && <span className="dim" role="status">{tr("This project has no song file to play.")}</span>}
        </div>
        <input type="range" className="rh-scrub" min={low} max={high} step={0.01} value={Math.min(high, Math.max(low, t))} onChange={(e) => seek(Number(e.target.value))} aria-label={tr("Position in the song")} aria-valuetext={fmtTime(t)} />
        {!!plan.stills.length && <div className="pv-stills">{plan.stills.map((s) => (
          <button key={s.file} onClick={() => seek(from + s.t)} aria-label={tr("Go to the chosen frame at {n} seconds", { n: (from + s.t).toFixed(2) })}><img src={api.mediaUrl(`${dir}/${s.file}`)} alt="" /></button>))}</div>}
        {plan.notes.map((n) => <p className="warn-text" key={n}>{n}</p>)}
        {Math.abs(plan.planned - plan.start) > 0.1 && <label><input type="checkbox" checked={asPlanned} onChange={(e) => { setAsPlanned(e.target.checked); seek(e.target.checked ? plan.planned : plan.start); }} />{" "}{tr("Place it where the package planned it")}</label>}
        <p className="dim">{tr("This changes nothing in the project: the song, the shot and the edit stay as they are.")}</p>
      </>}
      <div className="wiz-row"><button className="btn ghost" onClick={onClose}>{tr("Close")}</button></div>
    </Sheet>
  );
}
