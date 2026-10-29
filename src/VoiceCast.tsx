import { useState } from "react";
import type { VoiceEntry } from "./api";
import { errorText } from "./api";

export type ElevenVoice = { voice_id: string; name: string; category: string; description: string; labels: Record<string, string> };
export type VoiceCastInfo = { voices: Record<string, VoiceEntry>; presets: { id: string; label: string }[]; eleven_models: { id: string; label: string }[]; eleven_key: boolean };

/**
 * One voice per speaker: a MiniMax preset (on fal) or any voice from your ElevenLabs library, with its settings and a sample button. It knows nothing about where the voices are kept:
 * the caller saves a change (`setVoice`), plays a sample (`hear`, which returns an address to play or null) and searches ElevenLabs (`eleven`).
 */
export function VoiceCast({ info, names, setVoice, hear, eleven, onError }: {
  info: VoiceCastInfo; names: string[];
  setVoice: (who: string, patch: Record<string, unknown>) => Promise<void>;
  hear: (who: string) => Promise<string | null>;
  eleven: (query: string, page?: string | null) => Promise<{ voices: ElevenVoice[]; next: string | null }>;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState("");
  const [playing, setPlaying] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<null | { who: string; query: string; results: ElevenVoice[]; next: string | null; busy: boolean }>(null);
  const search = async (who: string, query: string, page?: string | null) => {
    setPick((p) => ({ who, query, results: page ? p?.results ?? [] : [], next: null, busy: true }));
    onError("");
    try {
      const r = await eleven(query, page);
      setPick((p) => ({ who, query, results: [...(page ? p?.results ?? [] : []), ...r.voices], next: r.next, busy: false }));
    } catch (e) { onError(errorText(e)); setPick((p) => (p ? { ...p, busy: false } : p)); }
  };
  const sample = async (who: string) => {
    setBusy(who); onError("");
    try { const url = await hear(who); if (url) setPlaying((p) => ({ ...p, [who]: url })); }
    catch (e) { onError(errorText(e)); } finally { setBusy(""); }
  };
  return (
    <ul className="voice-list">
      {names.map((who) => {
        const v = info.voices[who];
        return (
          <li key={who} className="voice-row">
            <b>{who}</b>
            <select value={v?.provider === "elevenlabs" ? "elevenlabs" : "minimax"} aria-label={`Voice source for ${who}`}
                    onChange={(e) => e.target.value === "elevenlabs" ? search(who, "") : v?.provider === "elevenlabs" && setVoice(who, { provider: "minimax", voice_id: info.presets[0].id })}>
              <option value="minimax">MiniMax (fal)</option>
              <option value="elevenlabs">ElevenLabs</option>
            </select>
            {v?.provider !== "elevenlabs" ? (
              <select value={v?.voice_id ?? ""} aria-label={`Voice for ${who}`} onChange={(e) => setVoice(who, { voice_id: e.target.value })}>
                {!v && <option value="">Choose a voice…</option>}
                {info.presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            ) : <button className="btn ghost sm" onClick={() => search(who, "")} title="Search your ElevenLabs voice library">{v.voice_name || "Choose a voice"}…</button>}
            {v && v.provider !== "elevenlabs" && <>
              <label className="dim">Speed <input type="number" min={0.5} max={2} step={0.05} value={v.speed} aria-label={`Speed for ${who}`}
                                                  onChange={(e) => setVoice(who, { speed: Number(e.target.value) })} /></label>
              <label className="dim">Pitch <input type="number" min={-12} max={12} step={1} value={v.pitch ?? 0} aria-label={`Pitch for ${who}`}
                                                  onChange={(e) => setVoice(who, { pitch: Number(e.target.value) })} /></label>
            </>}
            {v?.provider === "elevenlabs" && <>
              <select value={v.model} aria-label={`ElevenLabs model for ${who}`} onChange={(e) => setVoice(who, { model: e.target.value })}>
                {info.eleven_models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
              <label className="dim" title="Lower = more varied, higher = steadier">Steady <input type="number" min={0} max={1} step={0.05} value={v.stability} onChange={(e) => setVoice(who, { stability: Number(e.target.value) })} /></label>
              <label className="dim" title="How closely it keeps to the original voice">Match <input type="number" min={0} max={1} step={0.05} value={v.similarity} onChange={(e) => setVoice(who, { similarity: Number(e.target.value) })} /></label>
              <label className="dim" title="Exaggeration of the speaking style">Style <input type="number" min={0} max={1} step={0.05} value={v.style} onChange={(e) => setVoice(who, { style: Number(e.target.value) })} /></label>
              <label className="dim">Speed <input type="number" min={0.7} max={1.2} step={0.05} value={v.speed} onChange={(e) => setVoice(who, { speed: Number(e.target.value) })} /></label>
            </>}
            {v && <button className="btn ghost sm" disabled={!!busy} onClick={() => sample(who)}>{busy === who ? "…" : "Hear"}</button>}
            {playing[who] && <audio src={playing[who]} autoPlay controls />}
            {pick?.who === who && (
              <div className="eleven-pick">
                {!info.eleven_key ? <p className="dim">Add your ElevenLabs key in Settings first.</p> : <>
                  <form onSubmit={(e) => { e.preventDefault(); search(who, pick.query); }} className="voice-add">
                    <input className="text-input" autoFocus value={pick.query} placeholder="Search your voices (calm, British, narrator…)" aria-label="Search ElevenLabs voices"
                           onChange={(e) => setPick({ ...pick, query: e.target.value })} />
                    <button className="btn sm" type="submit" disabled={pick.busy}>{pick.busy ? "…" : "Search"}</button>
                    <button className="btn ghost sm" type="button" onClick={() => setPick(null)}>Close</button>
                  </form>
                  <ul className="eleven-results">
                    {pick.results.map((r) => (
                      <li key={r.voice_id}><b>{r.name}</b> <span className="dim">{[r.category, ...Object.values(r.labels)].filter(Boolean).join(" · ")}</span>
                        {r.description && <div className="dim">{r.description}</div>}
                        <button className="btn sm" onClick={async () => {
                          await setVoice(who, { provider: "elevenlabs", voice_id: r.voice_id, voice_name: r.name, model: v?.model, stability: v?.stability, similarity: v?.similarity, style: v?.style, speed: v?.provider === "elevenlabs" ? v.speed : 1 });
                          setPick(null);
                        }}>Use</button></li>))}
                    {!pick.busy && pick.results.length === 0 && <li className="dim">No voices found.</li>}
                  </ul>
                  {pick.next && <button className="link" onClick={() => search(who, pick.query, pick.next)}>More…</button>}
                </>}
              </div>)}
          </li>);
      })}
    </ul>
  );
}
