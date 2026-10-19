import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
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
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState<Record<string, string>>({});
  const load = useCallback(() => { api.instruments(dir, "read").then(setR).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const run = (p: Promise<InstrumentsRead>) => { setErr(""); p.then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const listen = () => { setBusy(true); setErr(""); api.instruments(dir, "listen").then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))).finally(() => setBusy(false)); };
  const save = (list: InstrumentsRead["declared"]) => run(api.instruments(dir, "set", { instruments: list }));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  return (
    <Sheet onDismiss={onClose} label="Instruments" className="in-sheet">
        <div className="rv-head">
          <div><h2>Instruments</h2><p className="sub">So the picture follows the music: where the piano plays, a shot can show the piano being played.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {r && <>
          <div className="in-listen">
            {r.listened
              ? <p className="dim">PULSEFRAME has listened to the song{r.heard.length > 0 ? <>: it hears <b>{r.heard.join(", ")}</b></> : ""}. A shot is only recommended where its instrument is really playing.</p>
              : <>
                <p className="dim">PULSEFRAME can listen to the song, find which instruments play in which shot, and spot ones you did not list. It happens on this computer, is free, and takes a minute or two
                  (the first time it also downloads a small model).</p>
                <button className="btn" disabled={busy} onClick={listen}>{busy ? "Listening…" : "Listen to the song"}</button>
              </>}
          </div>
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
          {r.unnamed.length > 0 && <div className="in-unnamed" role="group" aria-label="An instrument to name">
            <p>Something besides drums, bass, guitar and piano plays in {r.unnamed.length === 1 ? "shot" : "shots"} <b>{r.unnamed.map((u) => `${u.shot} (${u.start}–${u.end} s)`).join(", ")}</b>.
              It could be a wind or brass instrument, strings, an organ or a synth. Which is it?</p>
            <p className="in-sug">{r.name_candidates.map((n) => <button key={n} className="pr-idea" onClick={() => save([...r.declared, { name: n }])}>+ {n}{r.to_confirm.includes(n) ? " (in your screenplay)" : ""}</button>)}</p>
          </div>}
          <h3 className="in-h">Recommended shots</h3>
          <div className="in-recs">
            {r.shots.map((s) => {
              const k = `${s.shot}|${s.instrument}`, ins = s.insert, player = who[k] ?? ins?.player ?? "";
              return <article key={k} className="in-rec in-rec-col">
                <div className="in-rec-top">
                  <div><b>{s.shot}</b> <span className="dim">· {s.start}–{s.end} s · {s.instrument} · {s.source === "heard" ? "heard in the song" : "you listed it"}</span>
                    <p className="dim in-cue">{s.reason}</p></div>
                  {s.applied ? <button className="btn small ghost" onClick={() => run(api.instruments(dir, "clear", { shots: [s.shot] }))}>Take the line off</button>
                    : !ins || ins.state === "rejected" ? <button className="btn small" onClick={() => run(api.instruments(dir, "apply", { shots: [s.shot] }))}>Add to this shot</button> : null}
                </div>
                {ins && ins.state === "suggested" && <div className="in-cut">
                  <p><b>Suggested cutaway:</b> a {ins.length} s close-up of {ins.player ? <>{ins.players.length > 1 ? <select aria-label={`Who plays the ${s.instrument} in ${s.shot}`} value={player} onChange={(e) => setWho({ ...who, [k]: e.target.value })}>
                    {ins.players.map((n) => <option key={n}>{n}</option>)}</select> : ins.player}'s</> : "the player's"} hands playing the {s.instrument}, put right after this shot.</p>
                  <details><summary className="dim">What it shows</summary><p className="dim in-cue">{ins.prompt}</p></details>
                  <div className="in-cut-actions">
                    <button className="btn small primary" onClick={() => run(api.instruments(dir, "insert_add", { shot: s.shot, instrument: s.instrument, ...(ins.player ? { player } : {}) }))}>Add the close-up</button>
                    <button className="btn small ghost" onClick={() => run(api.instruments(dir, "insert_reject", { shot: s.shot, instrument: s.instrument }))}>Not this one</button>
                    <span className="dim">Adding it only makes the frame; it is made like any frame, with the price shown first.</span>
                  </div>
                </div>}
                {ins && ins.state === "added" && <div className="in-cut"><p>Close-up added as frame <b>{ins.frame}</b>. Make its picture and video from the timeline like any frame.</p>
                  <button className="btn small ghost" onClick={() => run(api.instruments(dir, "insert_remove", { shot: s.shot, instrument: s.instrument }))}>Remove the close-up</button></div>}
                {ins && ins.state === "rejected" && <div className="in-cut"><p className="dim">You said no to a cutaway here.</p>
                  <button className="link" onClick={() => run(api.instruments(dir, "insert_undo", { shot: s.shot, instrument: s.instrument }))}>Undo</button></div>}
              </article>;
            })}
            {(r.declared.length > 0 || r.listened) && r.shots.length === 0 && <p className="dim">Every shot where an instrument plays already shows it, or is a quiet story moment.</p>}
          </div>
          {r.skipped.length > 0 && <p className="dim in-sug">Left alone, quiet story moments: {r.skipped.map((s) => s.shot).join(", ")}.</p>}
        </>}
        <div className="rv-foot"><div style={{ flex: 1 }} />
          {r && r.shots.some((s) => !s.applied) && <button className="btn" onClick={() => run(api.instruments(dir, "apply", {}))}>Add the line to all recommended shots</button>}
          <button className="btn primary" onClick={onClose}>Close</button></div>
      </Sheet>
  );
}
