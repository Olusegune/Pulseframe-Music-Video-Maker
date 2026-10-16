import { useEffect, useState } from "react";
import { api, errorText, type PacingReport, type PacingShot } from "./api";

const FIRST = 4;
const clip = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Shots whose story holds more than their time can carry. The video model spreads everything over its whole clip and the film keeps only the shot's length, so the last
 * thing in a crowded shot is often paced into the part that is cut away. Choose the beat that matters; the next take of that shot is asked for that alone. */
export function PacingPanel({ dir }: { dir: string }) {
  const [rep, setRep] = useState<PacingReport | null>(null);
  const [all, setAll] = useState(false);
  const [done, setDone] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api.pacing(dir, "report").then(setRep).catch(() => {}); }, [dir]);
  const crowded: PacingShot[] = (rep?.shots ?? []).filter((s) => s.issues.includes("too_many_beats"));
  if (!rep || !crowded.length) return null;
  const shown = all ? crowded : crowded.slice(0, FIRST);
  const focus = async (s: PacingShot, i: number) => {
    setBusy(`${s.shot}:${i}`); setError("");
    try { await api.pacing(dir, "focus", { shot: s.shot, beat: i }); setDone({ ...done, [s.shot]: s.beats[i] }); } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  return (
    <div className="pacing">
      <div><b>{crowded.length} shot{crowded.length === 1 ? "" : "s"} hold{crowded.length === 1 ? "s" : ""} more than {crowded.length === 1 ? "its" : "their"} time can carry.</b>{" "}
        <span className="dim">A shot needs about 1.5 s for each thing that happens in it. Choose the one that matters and the next take of that shot is asked for that alone (nothing is rendered or charged until you render).</span></div>
      {shown.map((s) => (
        <div key={s.shot} className="pc-row">
          <div><b className="num">{s.shot}</b> <span className="dim">{s.beats.length} things in {s.seconds.toFixed(1)} s; about {s.needs_s.toFixed(1)} s would let each read</span></div>
          {done[s.shot] ? <div className="status-ok">Next take of {s.shot} will show only: {clip(done[s.shot])}</div> : (
            <div className="pc-beats">{s.beats.map((b, i) => (
              <button key={i} className={`btn small ${s.advice?.focus_beat === i ? "primary" : ""}`} disabled={!!busy} onClick={() => focus(s, i)}
                      title={b}>{busy === `${s.shot}:${i}` ? "Saving…" : `Only: ${clip(b, 46)}`}{s.advice?.focus_beat === i ? " (suggested)" : ""}</button>))}</div>)}
        </div>))}
      {!all && crowded.length > FIRST && <button className="link" onClick={() => setAll(true)}>Show all {crowded.length}</button>}
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}
