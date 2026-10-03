import { useCallback, useEffect, useState } from "react";
import { api, errorText, type DirectorAudit } from "./api";
import * as I from "./icons";
import { ask } from "./ask";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** What the Director changed from your plan: merged beats (with the reasons to look twice, and a way to undo one), dropped beats, gaps. */
export function DirectorChanges({ dir, onChanged }: { dir: string; onChanged: () => void }) {
  const [a, setA] = useState<DirectorAudit | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => { setA(await api.directorAudit<DirectorAudit>(dir, "audit")); }, [dir]);
  useEffect(() => { load().catch(() => setA(null)); }, [load]);        // no directed plan yet: nothing to show

  if (!a) return null;
  const split = async (shot: string) => {
    if (!await ask(`Split ${shot} back into its separate beats?\n\n${shot} keeps the keyframe or take already made for it (made for the merged action), and the new shot starts without one. `
      + "No other shot is renumbered, and the old plan is kept as a backup.")) return;
    setBusy(shot); setErr(""); setNote("");
    try { const r = await api.directorAudit<{ split: string[]; note: string }>(dir, "split", { shot }); setNote(r.note); await load(); onChanged(); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const check = a.merges.filter((m) => m.check).length;
  return (
    <details className="dir-changes" open={check > 0 || a.drops.length > 0 || a.uncovered.length > 0}>
      <summary>
        <b>Director changes</b>{" "}
        <span className="dim">{a.planned} planned → {a.directed} directed · {a.merges.length} merged{check ? ` (${check} to check)` : ""} · {a.drops.length} dropped · {a.uncovered.length} not covered</span>
      </summary>
      {a.ok && <p className="dim"><I.Check size={14} /> The Director kept every beat as its own shot.</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
      {note && <p className="dim" role="status">{note}</p>}
      {a.merges.map((m) => (
        <div key={m.shot} className={`dc-merge ${m.check ? "check" : ""}`}>
          <div className="dc-head"><b>{m.shot}</b> <span className="dim num">{clock(m.start)}–{clock(m.end)} · {m.duration.toFixed(1)}s</span>
            <div style={{ flex: 1 }} />
            <button className="btn sm" disabled={!!busy} onClick={() => split(m.shot)}>{busy === m.shot ? "Splitting…" : "Split back into separate shots"}</button></div>
          <ul className="dc-sources">
            {m.sources.map((s) => <li key={s.id}><b>{s.id}</b> <span className="dim">{s.people.join(", ") || "no one named"}{s.cue.length ? ` · “${s.cue.join(" / ")}”` : ""}</span><br />{s.description}</li>)}
          </ul>
          {m.risks.length > 0 && <ul className="si-problems">{m.risks.map((r) => <li key={r}>{r}</li>)}</ul>}
          {m.note && <p className="dim">Director's note: {m.note}</p>}
        </div>
      ))}
      {a.drops.map((x) => <p key={x.shot} className="si-problems"><span>{x.shot} dropped: {x.beats.join("; ")}</span></p>)}
      {a.uncovered.map((x) => <p key={x.id} className="si-problems"><span>{x.id} is not in any directed shot: {x.description}</span></p>)}
    </details>
  );
}
