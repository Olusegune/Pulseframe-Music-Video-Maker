import { useCallback, useEffect, useState } from "react";
import { api, errorText, type InstrumentsRead } from "./api";
import * as I from "./icons";

export const KNOWN = ["piano", "guitar", "bass", "drums", "saxophone", "trumpet", "violin", "cello", "flute", "talking drum", "organ", "harp", "accordion"];

/** When an instrument plays, in words. Pure. */
export function span(e: { from?: number | null; to?: number | null }): string {
  const a = e.from ?? null, b = e.to ?? null;
  if (a === null && b === null) return "the whole song";
  return `${a === null ? "the start" : `${a} s`} to ${b === null ? "the end" : `${b} s`}`;
}

/**
 * Instruments: say which instruments the song plays and when, and PULSEFRAME recommends, shot by shot, showing the instrument being played where the shot is a performance shot and does not
 * show it yet. Nothing changes until you accept; quiet story scenes are left alone.
 */
export function InstrumentsSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [r, setR] = useState<InstrumentsRead | null>(null);
  const [err, setErr] = useState("");
  const [add, setAdd] = useState({ name: "piano", from: "", to: "" });
  const load = useCallback(() => { api.instruments(dir, "read").then(setR).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const run = (p: Promise<InstrumentsRead>) => { setErr(""); p.then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const save = (list: InstrumentsRead["declared"]) => run(api.instruments(dir, "set", { instruments: list }));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass in-sheet" role="dialog" aria-label="Instruments" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div><h2>Instruments</h2><p className="sub">So the picture follows the music: where the piano plays, a shot can show the piano being played.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {r && <>
          <ul className="in-list" aria-label="Instruments in the song">
            {r.declared.map((e, i) => <li key={i}><span><b>{e.name}</b> <span className="dim">· {span(e)}</span></span>
              <button className="link" onClick={() => save(r.declared.filter((_, k) => k !== i))}>Remove</button></li>)}
            {r.declared.length === 0 && <li className="dim">No instruments yet. Add the ones you can hear in the song.</li>}
          </ul>
          {(r.to_confirm.length > 0 || r.heard.length > 0) && <p className="dim in-sug">Found in your screenplay, lyrics or music, not added yet: {[...new Set([...r.to_confirm, ...r.heard])].filter((n) => !r.declared.some((e) => e.name === n)).map((n) =>
            <button key={n} className="pr-idea" onClick={() => save([...r.declared, { name: n }])}>+ {n}</button>)}</p>}
          <div className="in-add">
            <select aria-label="Instrument" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })}>{KNOWN.map((k) => <option key={k}>{k}</option>)}</select>
            <input className="text-input" inputMode="decimal" aria-label="Plays from (seconds)" placeholder="from s (optional)" value={add.from} onChange={(e) => setAdd({ ...add, from: e.target.value })} />
            <input className="text-input" inputMode="decimal" aria-label="Plays until (seconds)" placeholder="until s (optional)" value={add.to} onChange={(e) => setAdd({ ...add, to: e.target.value })} />
            <button className="btn" onClick={() => save([...r.declared, { name: add.name, from: num(add.from), to: num(add.to) }])}>Add</button>
          </div>
          <h3 className="in-h">Recommended shots</h3>
          <div className="in-recs">
            {r.shots.map((s) => <article key={`${s.shot}-${s.instrument}`} className="in-rec">
              <div><b>{s.shot}</b> <span className="dim">· {s.start}–{s.end} s · {s.instrument}</span><p className="dim in-cue">{s.cue}</p></div>
              {s.applied ? <button className="btn small ghost" onClick={() => run(api.instruments(dir, "clear", { shots: [s.shot] }))}>Take it off</button>
                : <button className="btn small primary" onClick={() => run(api.instruments(dir, "apply", { shots: [s.shot] }))}>Add to this shot</button>}
            </article>)}
            {r.declared.length > 0 && r.shots.length === 0 && <p className="dim">Every shot where an instrument plays already shows it, or is a quiet story moment.</p>}
          </div>
          {r.skipped.length > 0 && <p className="dim in-sug">Left alone, quiet story moments: {r.skipped.map((s) => s.shot).join(", ")}.</p>}
        </>}
        <div className="rv-foot"><div style={{ flex: 1 }} />
          {r && r.shots.some((s) => !s.applied) && <button className="btn" onClick={() => run(api.instruments(dir, "apply", {}))}>Add to all recommended shots</button>}
          <button className="btn primary" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
