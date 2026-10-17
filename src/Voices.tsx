import { useCallback, useEffect, useState } from "react";
import { api, errorText, type VoiceLine, type VoiceList } from "./api";
import * as I from "./icons";

export const MODE_LABEL: Record<string, string> = { sung: "sung", spoken: "spoken", rap: "rapped", adlib: "ad-lib", both: "together" };

/** The one line under a lyric that says what the audio suggests. Pure. */
export function guessNote(l: Pick<VoiceLine, "guess" | "mode">): string {
  if (!l.guess) return "";
  const word = l.guess.mode === "spoken" ? "spoken" : "sung";
  if (l.mode && l.mode === l.guess.mode) return "";
  return `The audio sounds ${l.guess.sure ? "" : "a little like "}${word}.`;
}

/** What the sheet says about how much is named. Pure. */
export function voiceSummary(lines: Pick<VoiceLine, "singers" | "mode">[]): string {
  const named = lines.filter((l) => l.singers.length || l.mode).length;
  if (!lines.length) return "The song has no lyrics yet.";
  return named ? `${named} of ${lines.length} lines say who voices them. The rest are taken to be the lead's.` : "No line says who voices it yet, so every line is taken to be the lead's.";
}

/** Voices: who sings, speaks or raps each lyric line. Say it once here (or in the lyrics themselves with [Chorus: Amara + Sege], (Sege, spoken) and so on) and the Director shows the right
 *  person, lip-sync moves the right mouths and speaks what is spoken, and the dance planner does not dance over speech. The audio can suggest sung or spoken; it never decides. */
export function VoicesSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<VoiceList | null>(null);
  const [edits, setEdits] = useState<Record<number, { singers: string[]; mode: string }>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(() => { api.singers(dir, "list").then(setData).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);

  const cur = (l: VoiceLine) => edits[l.index] ?? { singers: l.singers, mode: l.mode };
  const change = (l: VoiceLine, patch: Partial<{ singers: string[]; mode: string }>) => setEdits((e) => ({ ...e, [l.index]: { ...cur(l), ...patch } }));
  const toggle = (l: VoiceLine, who: string) => { const s = cur(l).singers; change(l, { singers: s.includes(who) ? s.filter((x) => x !== who) : [...s, who] }); };
  const save = () => {
    setBusy("save"); setErr(""); setNote("");
    api.singers(dir, "set", { edits: Object.entries(edits).map(([index, v]) => ({ index: +index, ...v })) })
      .then((r) => { setData(r); setEdits({}); setNote(`Saved. ${r.changed ?? 0} ${r.changed === 1 ? "line" : "lines"} changed.`); onChanged?.(); })
      .catch((e) => setErr(errorText(e))).finally(() => setBusy(""));
  };
  const listen = () => {
    setBusy("guess"); setErr(""); setNote("");
    api.singers(dir, "guess").then((r) => { setData(r); setNote(`Listened to ${r.guessed ?? 0} lines. Suggestions show under the lines; nothing was changed.`); })
      .catch((e) => setErr(errorText(e))).finally(() => setBusy(""));
  };
  const accept = () => {
    if (!data) return;
    const sure = data.lines.filter((l) => l.guess?.sure && !cur(l).mode);
    setEdits((e) => ({ ...e, ...Object.fromEntries(sure.map((l) => [l.index, { singers: cur(l).singers, mode: l.guess!.mode }])) }));
    setNote(`${sure.length} confident ${sure.length === 1 ? "suggestion" : "suggestions"} filled in. Press Save to keep them.`);
  };
  const dirty = Object.keys(edits).length > 0;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass vo-sheet" role="dialog" aria-label="Voices" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div><h2>Voices</h2><p className="sub" role="status">{data ? voiceSummary(data.lines) : "Loading…"}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        <p className="dim">Who sings, speaks or raps each line. It decides whose mouth moves, what the Director shows, and that spoken parts are acted and not danced. You can also write it in the lyrics:
          <code> [Chorus: Amara + Sege]</code>, <code>[Bridge: spoken]</code>, <code>(Sege, spoken) Yes, we know</code>.</p>
        <div className="ds-actions">
          <button className="btn" disabled={!!busy || !data?.has_vocals} onClick={listen} title={data?.has_vocals ? "Listen to the singing voice and suggest sung or spoken for each line" : "Needs the song to be listened to with its lyrics first"}>{busy === "guess" ? "Listening…" : "Suggest from the audio"}</button>
          {data?.lines.some((l) => l.guess) && <button className="btn" onClick={accept}>Fill in the confident suggestions</button>}
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
        <div className="vo-list">
          {(data?.lines ?? []).map((l) => (
            <div key={l.index} className="vo-row">
              <div className="vo-text"><b>{l.text}</b><span className="dim">{l.section}{l.start != null ? ` · ${l.start.toFixed(1)} s` : ""}</span>
                {guessNote({ guess: l.guess, mode: cur(l).mode }) && <div className="dim vo-guess">{guessNote({ guess: l.guess, mode: cur(l).mode })}</div>}</div>
              <div className="vo-ctl">
                {(data?.cast ?? []).map((n) => (
                  <button key={n} className={`chip ${cur(l).singers.includes(n) ? "on" : ""}`} aria-pressed={cur(l).singers.includes(n)} onClick={() => toggle(l, n)}>{n}</button>))}
                <select aria-label={`How line ${l.index + 1} is voiced`} value={cur(l).mode} onChange={(e) => change(l, { mode: e.target.value })}>
                  <option value="">sung (default)</option>
                  {(data?.modes ?? []).map((m) => <option key={m} value={m}>{MODE_LABEL[m] ?? m}</option>)}
                </select>
              </div>
            </div>))}
          {data && data.lines.length === 0 && <p className="dim">Add the lyrics and let PULSEFRAME listen to the song, then come back.</p>}
        </div>
        <div className="rv-foot">
          <span className="dim">The words and their timing are never changed here.</span>
          <div style={{ flex: 1 }} />
          <button className="btn primary" disabled={!dirty || !!busy} onClick={save}>{busy === "save" ? "Saving…" : dirty ? "Save" : "Saved"}</button>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
