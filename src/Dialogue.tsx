import { t as tr, pluralS } from "./i18n";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "./Sheet";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type ShowItem, type ShowStatus, type VoiceEntry } from "./api";
import * as I from "./icons";
import { ask } from "./ask";
import { VoiceCast, type ElevenVoice } from "./VoiceCast";

type Line = { id?: string; character: string; text: string; emotion: string | null; pause: number; recording?: string; recording_name?: string };
type Dlg = { setting: string; lines: Line[]; timings?: { character: string; text: string; start: number; end: number; recording?: string | null }[]; stale?: boolean; native?: boolean };
type VoiceInfo = { voices: ShowStatus["voices"]; presets: { id: string; label: string }[]; emotions: string[]; model: string; eleven_models: { id: string; label: string }[]; eleven_key: boolean };
type Est = { lines: number; characters: number; usd: number | null; basis: string };

const blank = (character = ""): Line => ({ character, text: "", emotion: null, pause: 0.45 });

/** A spoken scene's dialogue: who says what, how, and the pause after. Voicing it makes the scene's track. */
export function DialogueEditor({ item, characters, voices, onVoices, onClose, onOpen }: {
  item: ShowItem; characters: string[]; voices: ShowStatus["voices"];
  onVoices: () => void; onClose: () => void; onOpen: (path: string) => void;
}) {
  const [d, setD] = useState<Dlg | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [progress, setProgress] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    api.voices<Dlg>("dialogue", item.path).then((x) => setD({ ...x, lines: x.lines.length ? x.lines : [blank(characters[0])] })).catch((e) => setErr(errorText(e)));
  }, [item.path]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const un = api.onEngine((e) => { if (e.task === "voices" && e.stage) setProgress(String(e.stage)); });
    return () => { un.then((f) => f()); };
  }, []);

  const names = useMemo(() => Array.from(new Set([...characters, ...(d?.lines.map((l) => l.character).filter(Boolean) ?? [])])), [characters, d]);
  const unvoiced = d?.native ? [] : names.filter((n) => d?.lines.some((l) => l.character === n && l.text.trim() && !l.recording) && !voices[n]);   // a recorded line needs no voice
  const allRecorded = !!d && d.lines.length > 0 && d.lines.every((l) => l.recording);
  const edit = (i: number, patch: Partial<Line>) => { setDirty(true); setD((x) => x && { ...x, lines: x.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) }); };
  const moveLine = (i: number, delta: number) => setD((x) => {
    if (!x) return x;
    const j = i + delta;
    if (j < 0 || j >= x.lines.length) return x;
    const lines = [...x.lines];
    [lines[i], lines[j]] = [lines[j], lines[i]];
    setDirty(true);
    return { ...x, lines };
  });
  const save = async () => {
    if (!d) return null;
    const r = await api.voices<Dlg>("set_dialogue", item.path, { setting: d.setting, native: !!d.native, lines: d.lines.filter((l) => l.text.trim() || l.character.trim()) });
    setD({ ...r, lines: r.lines.length ? r.lines : [blank(characters[0])] });
    setDirty(false);
    return r;
  };
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label); setErr("");
    try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); setProgress(""); }
  };
  const recordLine = (i: number) => run("rec", async () => {
    if (!d) return;
    const f = await open({ filters: [{ name: tr("Your recording of this line"), extensions: ["wav", "mp3", "m4a", "flac", "aac", "ogg"] }] });
    if (typeof f !== "string") return;
    const saved = await save();                                   // the line needs an id before a recording can be attached
    const nth = d.lines.slice(0, i).filter((l) => l.text.trim() || l.character.trim()).length;
    const id = saved?.lines[nth]?.id;
    if (!id) throw new Error(tr("Write the line's words and character first."));
    const x = await api.voices<Dlg>("set_recording", item.path, { line: id, file: f });
    setD({ ...x, lines: x.lines.length ? x.lines : [blank()] });
  });
  const clearRecording = (l: Line) => run("rec", async () => {
    if (!l.id) return;
    const x = await api.voices<Dlg>("clear_recording", item.path, { line: l.id });
    setD({ ...x, lines: x.lines.length ? x.lines : [blank()] });
  });
  const hearRecording = (l: Line) => { if (l.recording) new Audio(api.mediaUrl(`${item.path}/${l.recording}`)).play().catch(() => {}); };
  const voiceScene = () => run("voice", async () => {
    await save();
    const e = await api.voices<Est>("estimate", item.path);
    if (e.lines > 0) {
      const cost = e.usd != null ? `≈ $${e.usd.toFixed(3)}` : tr("price not known in advance (MiniMax on fal)");
      if (!await ask(tr("Voice {lines} line{n} ({n2} characters) with MiniMax Speech.\n\nCost: {cost}.\nLines already voiced with the same words and voice are reused for free. Start?", { lines: e.lines, n: e.lines === 1 ? "" : "s", n2: e.characters.toLocaleString(), cost: cost }))) return;
    }
    await api.voices("generate", item.path);
    const x = await api.voices<Dlg>("dialogue", item.path);
    setD({ ...x, lines: x.lines.length ? x.lines : [blank()] });
  });

  if (!d) return null;
  const native = !!d.native;
  const hasRecording = d.lines.some((l) => l.recording);
  const voiced = !!d.timings?.length && !d.stale && !dirty;
  const audio = api.mediaUrl(`${item.path}/song.wav`) + `?v=${d.timings?.length ?? 0}-${d.lines.length}`;
  return (
    <Sheet onDismiss={onClose} label={tr("Dialogue for {title}", { title: item.title })} className="dlg-sheet">
        <div className="vs-head"><h2>{tr("{title}: dialogue", { title: item.title })}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={async () => { if (dirty) await save().catch(() => {}); onClose(); }} aria-label={tr("Close")}><I.Close size={18} /></button></div>
        <label className="field"><span>{tr("Where and when")}</span>
          <textarea className="text-input" rows={2} value={d.setting} placeholder={tr("e.g. A rooftop at dusk, after the market closes")}
                    onChange={(e) => { setDirty(true); setD({ ...d, setting: e.target.value }); }} /></label>
        <datalist id="dlg-characters">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <label className="ov-check" title={hasRecording ? tr("Your own recordings can't be mixed with a scene the video model speaks") : tr("The video model says the lines itself, with matching lips and its own sound. No voice is generated or paid for here.")}>
          <input type="checkbox" checked={native} disabled={hasRecording || !!busy} onChange={(e) => { setDirty(true); setD({ ...d, native: e.target.checked }); }} />
          {" "}{tr("Let the video model speak this scene (no generated voice)")}</label>
        {native && <p className="fr-note">{tr("Each shot is rendered with sound on and told what to say, so the scene needs a video model that makes sound (for example Veo 3.1 or Kling 2.6). Timing is estimated from the words until the shots exist, then the export uses each shot's own sound. Voices vary between shots, and renders with sound can cost more.")}</p>}
        <ol className="dlg-lines">
          {d.lines.map((l, i) => (
            <li key={l.id ?? `n${i}`} className="dlg-line">
              <input className="text-input dlg-who" list="dlg-characters" value={l.character} placeholder={tr("Character")} aria-label={tr("Line {n} character", { n: i + 1 })}
                     onChange={(e) => edit(i, { character: e.target.value })} />
              <textarea className="text-input dlg-text" rows={1} value={l.text} placeholder={tr("What they say")} aria-label={tr("Line {n} words", { n: i + 1 })}
                        onChange={(e) => edit(i, { text: e.target.value })} />
              <select value={l.emotion ?? ""} aria-label={tr("Line {n} emotion", { n: i + 1 })} onChange={(e) => edit(i, { emotion: e.target.value || null })}>
                <option value="">{tr("Voice default")}</option>
                {["neutral", "happy", "sad", "angry", "fearful", "surprised", "disgusted"].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <label className="dlg-pause" title={tr("Silence after this line")}><input type="number" min={0} max={5} step={0.1} value={l.pause}
                     aria-label={tr("Pause after line {n}", { n: i + 1 })} onChange={(e) => edit(i, { pause: Number(e.target.value) })} /><span className="dim">s</span></label>
              <div className="dlg-line-actions">
                <button className="icon-btn" aria-label={tr("Move line up")} disabled={i === 0} onClick={() => moveLine(i, -1)}>↑</button>
                <button className="icon-btn" aria-label={tr("Move line down")} disabled={i === d.lines.length - 1} onClick={() => moveLine(i, 1)}>↓</button>
                <button className="icon-btn" aria-label={tr("Remove line")} onClick={() => { setDirty(true); setD({ ...d, lines: d.lines.filter((_, k) => k !== i) }); }}><I.Close size={13} /></button>
              </div>
              {!native && <div className="dlg-rec">
                {l.recording
                  ? <><span className="chip">{tr("Your recording")}</span>
                      <button className="link" onClick={() => hearRecording(l)} title={tr("Play it")}>▶ {l.recording_name || tr("recording")}</button>
                      <button className="link" disabled={!!busy} onClick={() => recordLine(i)}>{tr("Change…")}</button>
                      <button className="link" disabled={!!busy} onClick={() => clearRecording(l)} title={tr("Go back to a generated voice for this line")}>{tr("Use a generated voice")}</button></>
                  : <button className="link" disabled={!!busy || !(l.text.trim() && l.character.trim())} onClick={() => recordLine(i)}
                            title={tr("Use your own recording of this line (an actor's take) instead of a generated voice. Free.")}>{tr("Use my own recording…")}</button>}
              </div>}
            </li>))}
        </ol>
        <button className="btn ghost sm" onClick={() => { setDirty(true); setD({ ...d, lines: [...d.lines, blank(d.lines[d.lines.length - 2]?.character ?? names[0] ?? "")] }); }}>{tr("+ Line")}</button>

        {unvoiced.length > 0 && <p className="fr-note warn">{tr("No voice yet for")}{" "}{unvoiced.join(", ")}. <button className="link" onClick={onVoices}>{tr("Cast voices")}</button></p>}
        {voiced && native && <p className="dim">{d.timings!.length}{" "}{tr("line")}{d.timings!.length === 1 ? "" : pluralS}{" "}{tr("ready, timed from the words.")}</p>}
        {voiced && !native && <div className="dlg-audio"><audio controls src={audio} /><span className="dim">{d.timings!.length}{" "}{tr("line")}{d.timings!.length === 1 ? "" : pluralS}{d.timings!.some((t) => t.recording) ? tr(", {n} from your recordings", { n: d.timings!.filter((t) => t.recording).length }) : tr(" voiced")}</span></div>}
        {d.stale && d.timings?.length ? <p className="fr-note warn">{native ? tr("The lines or the way they are spoken changed: prepare the scene again.") : tr("The lines changed since the scene was voiced: voice it again (unchanged lines are reused for free).")}</p> : null}
        {(progress || err) && <p className={err ? "error-text" : "dim"} role={err ? "alert" : "status"}>{err || progress}</p>}
        <div className="sheet-actions">
          <button className="btn ghost" disabled={!!busy || !dirty} onClick={() => run("save", save)}>{busy === "save" ? tr("Saving…") : tr("Save")}</button>
          <button className="btn" disabled={!!busy || unvoiced.length > 0} onClick={voiceScene}>{native ? (busy === "voice" ? tr("Preparing…") : voiced ? tr("Prepare again") : tr("Prepare the scene")) : busy === "voice" ? (allRecorded ? tr("Putting it together…") : tr("Voicing…")) : allRecorded ? (voiced ? tr("Put it together again") : tr("Put the scene together")) : voiced ? tr("Voice again") : tr("Voice the scene")}</button>
          <button className="btn primary" disabled={!!busy || !voiced} title={voiced ? tr("Analyse the scene, then direct and render it like a song") : tr("Voice the scene first")}
                  onClick={() => onOpen(item.path)}>{tr("Open in the Studio")}</button>
        </div>
      </Sheet>
  );
}

/** Cast a voice for every character once; every spoken scene in the show uses it. */
export function VoicesSheet({ show, characters, onClose }: { show: string; characters: string[]; onClose: () => void }) {
  const [info, setInfo] = useState<VoiceInfo | null>(null);
  const [extra, setExtra] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { api.voices<VoiceInfo>("voices", show).then(setInfo).catch((e) => setErr(errorText(e))); }, [show]);
  const names = useMemo(() => Array.from(new Set([...characters, ...Object.keys(info?.voices ?? {})])), [characters, info]);
  const setVoice = async (who: string, patch: Record<string, unknown>) => {
    const cur: VoiceEntry = info?.voices[who] ?? { voice_id: info?.presets[0].id ?? "", speed: 1, pitch: 0, emotion: null };
    if (patch.provider === undefined && cur.provider === "elevenlabs") patch = { provider: "elevenlabs", ...patch };
    setErr("");
    try { setInfo(await api.voices<VoiceInfo>("set_voice", show, { ...cur, ...patch, character: who })); } catch (e) { setErr(errorText(e)); }
  };
  if (!info) return null;
  return (
    <Sheet onDismiss={onClose} label={tr("Voices")} style={{ width: "min(720px, calc(100vw - 48px))" }}>
        <div className="vs-head"><h2>{tr("Voices")}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button></div>
        <p className="sub">{tr("One voice per character, used in every spoken scene of the show: a MiniMax preset voice (on fal) or any voice from your ElevenLabs library. Songs keep the singers' recordings, and any line can use your own recording instead.")}</p>
        <VoiceCast info={info} names={names} setVoice={setVoice} onError={setErr}
                   eleven={(query, page) => api.voices<{ voices: ElevenVoice[]; next: string | null }>("eleven_voices", show, { query, page })}
                   hear={async (who) => {
                     const el = info.voices[who]?.provider === "elevenlabs";
                     if (!await ask(tr("Play a short sample of {who}'s voice? {n}; the same sample is free afterwards.", { who, n: el ? tr("It uses a few credits from your ElevenLabs plan") : tr("It costs a fraction of a cent on fal (MiniMax)") }))) return null;
                     const r = await api.voices<{ path: string }>("preview", show, { character: who });
                     return api.mediaUrl(r.path);
                   }} />
        <form className="voice-add" onSubmit={(e) => { e.preventDefault(); if (extra.trim()) { setVoice(extra.trim(), {}); setExtra(""); } }}>
          <input className="text-input" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={tr("Another speaking character (e.g. Narrator)")} aria-label={tr("Add a character")} />
          <button className="btn ghost sm" type="submit">{tr("Add")}</button>
        </form>
        {err && <p className="error-text" role="alert">{err}</p>}
      </Sheet>
  );
}
