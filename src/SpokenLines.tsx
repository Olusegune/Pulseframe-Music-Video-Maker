import { t } from "./i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Sheet } from "./Sheet";
import { api, errorText, type SpokenEstimate, type SpokenLine, type SpokenRead } from "./api";
import { ask } from "./ask";
import { VoiceCast } from "./VoiceCast";
import * as I from "./icons";

export const STATE_LABEL: Record<NonNullable<SpokenLine["state"]>, string> = {
  voiced: "Voiced", recorded: t("Your recording"), "to voice": t("Not voiced yet"), "no voice": t("Needs a voice"), stale: t("Words changed"),
};

/** The one sentence under the lines that says what is left to do. Pure. */
export function spokenSummary(r: Pick<SpokenRead, "lines" | "to_make" | "missing_voice">): string {
  if (!r.lines.length) return t("No spoken lines yet. Add one where someone talks, or a narrator speaks.");
  if (r.missing_voice.length) return `${r.missing_voice.join(", ")} ${r.missing_voice.length === 1 ? "needs" : "need"} a voice before their lines can be voiced.`;
  if (r.to_make) return `${r.to_make} ${r.to_make === 1 ? "line is" : "lines are"} not voiced yet.`;
  return t("All {n} {n2} voiced and on the soundtrack.", { n: r.lines.length, n2: r.lines.length === 1 ? "line is" : "lines are" });
}

/** A line's price, in words the person can weigh. Pure. */
export function priceText(e: Pick<SpokenEstimate, "usd" | "eleven_credits" | "eleven_characters" | "basis">): string {
  const parts: string[] = [];
  if (e.usd) parts.push(t("about ${n} on fal", { n: e.usd.toFixed(2) }));
  if (e.eleven_credits) parts.push(t("about {n} ElevenLabs credits ({n2} characters of your plan)", { n: e.eleven_credits.toLocaleString(), n2: (e.eleven_characters ?? 0).toLocaleString() }));
  return parts.length ? parts.join(" and ") : e.usd === null ? t("a price the voice service doesn't publish") : "nothing";
}

const blank = (start: number, character: string): SpokenLine => ({ id: "", character, text: "", start, emotion: null, onscreen: false, duck: true });

/**
 * Spoken lines in a music video: characters who talk, and a narrator. Each line has a speaker, the words and the second it starts; each speaker has a voice (a MiniMax preset or one of your
 * ElevenLabs voices) or you record the line yourself. Lines are voiced once (the price shown and confirmed first) and laid on the soundtrack at their second, with the song turned down
 * while they speak. A line marked "shown speaking" moves that character's mouth with the words; a voice-over does not.
 */
export function SpokenLinesSheet({ dir, time, onClose, onChanged }: { dir: string; time?: number; onClose: () => void; onChanged?: () => void }) {
  const [r, setR] = useState<SpokenRead | null>(null);
  const [lines, setLines] = useState<SpokenLine[]>([]);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [est, setEst] = useState<SpokenEstimate | null>(null);
  const [extra, setExtra] = useState("");
  const [showVoices, setShowVoices] = useState(false);

  const take = useCallback((x: SpokenRead, keepEdits = false) => { setR(x); if (!keepEdits) { setLines(x.lines); setDirty(false); } }, []);
  const load = useCallback(() => { api.spoken(dir, "read").then((x) => take(x)).catch((e) => setErr(errorText(e))); }, [dir, take]);
  useEffect(load, [load]);
  const speakers = useMemo(() => Array.from(new Set([...(r?.speakers ?? []), ...lines.map((l) => l.character).filter(Boolean)])).sort(), [r, lines]);

  useEffect(() => {                                      // what the voicing would cost, whenever the saved lines change
    setEst(null);
    if (!r || dirty || !r.to_make || r.missing_voice.length) return;
    let live = true;
    api.spoken<SpokenEstimate>(dir, "estimate").then((e) => live && setEst(e)).catch(() => {});
    return () => { live = false; };
  }, [dir, r, dirty]);

  const edit = (i: number, patch: Partial<SpokenLine>) => { setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l))); setDirty(true); };
  const add = () => { setLines((ls) => [...ls, blank(Math.round((time ?? 0) * 10) / 10, speakers[0] ?? "")]); setDirty(true); };
  const remove = (i: number) => { setLines((ls) => ls.filter((_, k) => k !== i)); setDirty(true); };
  const payload = () => lines.map(({ id, character, text, start, emotion, onscreen, duck, gain_db, recording, recording_name }) =>
    ({ id: id || undefined, character, text, start: Number(start) || 0, emotion, onscreen, duck, gain_db, recording, recording_name }));

  const guard = async (what: string, fn: () => Promise<void>) => {
    setBusy(what); setErr("");
    try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const save = () => guard("save", async () => { take(await api.spoken(dir, "set_lines", { lines: payload(), muted: r?.muted ?? [] })); onChanged?.(); });
  const setVoice = async (who: string, patch: Record<string, unknown>) => {
    const cur = r?.voices[who] ?? { voice_id: r?.presets[0].id ?? "", speed: 1, pitch: 0, emotion: null };
    if (patch.provider === undefined && cur.provider === "elevenlabs") patch = { provider: "elevenlabs", ...patch };
    setErr("");
    try { take(await api.spoken(dir, "set_voice", { ...cur, ...patch, character: who }), true); } catch (e) { setErr(errorText(e)); }
  };
  const mute = (who: string, on: boolean) => guard("mute", async () => {
    const muted = on ? [...(r?.muted ?? []), who] : (r?.muted ?? []).filter((n) => n !== who);
    take(await api.spoken(dir, "set_lines", { lines: payload(), muted }), dirty); onChanged?.();
  });
  const recordWith = (i: number) => guard("record", async () => {
    const file = await open({ multiple: false, filters: [{ name: "Audio", extensions: ["wav", "mp3", "m4a", "flac", "aac", "ogg"] }] });
    if (typeof file !== "string") return;
    const saved = await api.spoken(dir, "set_lines", { lines: payload(), muted: r?.muted ?? [] });
    const id = saved.lines.find((l) => l.start === Number(lines[i].start) && l.character === lines[i].character && l.text === lines[i].text)?.id;
    if (!id) throw new Error(t("Save the line first, then add its recording."));
    take(await api.spoken(dir, "set_recording", { line: id, file })); onChanged?.();
  });
  const unrecord = (i: number) => guard("record", async () => {
    take(await api.spoken(dir, "clear_recording", { line: lines[i].id })); onChanged?.();
  });
  const voice = () => guard("voice", async () => {
    let cur: SpokenRead | null = r;
    if (dirty) { const saved: SpokenRead = await api.spoken(dir, "set_lines", { lines: payload(), muted: r?.muted ?? [] }); take(saved); cur = saved; }
    if (!cur || !cur.to_make) { setErr(t("Nothing needs voicing.")); return; }
    const e = await api.spoken<SpokenEstimate>(dir, "estimate");
    const needs = e.lines > 0;
    if (needs && !await ask(t("Voice {lines} line{n}?\n\nCost: {n2}.\n{basis}\n\nNothing is sent until you press Voice them. Lines already voiced with the same voice and words, and your own recordings, cost nothing.", { lines: e.lines, n: e.lines === 1 ? "" : "s", n2: priceText(e), basis: e.basis }), { ok: t("Voice them") })) return;
    take(await api.spoken(dir, "generate", { confirmed: needs })); onChanged?.();
  });
  const hear = async (who: string) => {
    const el = r?.voices[who]?.provider === "elevenlabs";
    if (!await ask(t("Play a short sample of {who}'s voice? {n}; the same sample is free afterwards.", { who, n: el ? t("It uses a few credits from your ElevenLabs plan") : t("It costs a fraction of a cent on fal (MiniMax)") }))) return null;
    const x = await api.spoken<{ path: string }>(dir, "preview", { character: who, confirmed: true });
    return api.mediaUrl(x.path);
  };

  if (!r) return err ? <Sheet onDismiss={onClose} label={t("Spoken lines")}><p className="error-text" role="alert">{err}</p></Sheet> : null;
  return (
    <Sheet onDismiss={onClose} label={t("Spoken lines")} className="sp-sheet">
      <div className="vs-head"><h2>{t("Spoken lines")}</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
      <p className="sub">{t("Characters who talk, and a narrator. Each line is voiced once and laid over the song at its second; the song turns down while it plays. A line marked")}
        <b>{" "}{t("shown speaking")}</b>{" "}{t("moves that character's mouth with the words; without it, it is a voice-over.")}</p>
      {err && <p className="error-text" role="alert">{err}</p>}

      <h3 className="sp-h">{t("Lines")}</h3>
      <ol className="sp-lines">
        {lines.map((l, i) => (
          <li key={l.id || `new-${i}`} className="sp-line">
            <label className="sp-start"><span className="dim">{t("Starts at")}</span>
              <input className="text-input" type="number" min={0} step={0.1} value={l.start} aria-label={t("Line {n} starts at (seconds)", { n: i + 1 })} onChange={(e) => edit(i, { start: Number(e.target.value) })} />
              {time !== undefined && <button className="link" type="button" onClick={() => edit(i, { start: Math.round(time * 10) / 10 })} title={t("Use the playhead's time")}>{t("playhead")}</button>}</label>
            <select value={l.character} aria-label={t("Speaker of line {n}", { n: i + 1 })} onChange={(e) => edit(i, { character: e.target.value })}>
              <option value="">{t("Who speaks…")}</option>
              {speakers.map((n) => <option key={n}>{n}</option>)}
            </select>
            <input className="text-input sp-text" value={l.text} placeholder={t("What they say")} aria-label={t("Words of line {n}", { n: i + 1 })} onChange={(e) => edit(i, { text: e.target.value })} />
            <select value={l.emotion ?? ""} aria-label={t("Feeling of line {n}", { n: i + 1 })} onChange={(e) => edit(i, { emotion: e.target.value || null })}>
              <option value="">{t("Feeling: natural")}</option>
              {r.emotions.filter((x) => x !== "neutral").map((x) => <option key={x}>{x}</option>)}
            </select>
            <label className="sp-check" title={t("Their mouth moves with the words in the shots they are in")}><input type="checkbox" checked={!!l.onscreen} onChange={(e) => edit(i, { onscreen: e.target.checked })} />{" "}{t("shown speaking")}</label>
            <label className="sp-check" title={t("The song turns down while this line plays")}><input type="checkbox" checked={l.duck !== false} onChange={(e) => edit(i, { duck: e.target.checked })} />{" "}{t("song down")}</label>
            <span className={`chip sp-state st-${(l.state ?? "to voice").replace(" ", "-")}`}>{l.state && !dirty ? STATE_LABEL[l.state] : t("Not saved")}{l.end && !dirty ? t(" · to {n} s", { n: l.end.toFixed(1) }) : ""}</span>
            {l.recording ? <button className="link" onClick={() => unrecord(i)} title={l.recording_name}>{t("Use a generated voice")}</button>
              : <button className="link" onClick={() => recordWith(i)}>{t("Use my recording…")}</button>}
            <button className="icon-btn" onClick={() => remove(i)} aria-label={t("Remove line {n}", { n: i + 1 })}><I.Close size={14} /></button>
          </li>
        ))}
      </ol>
      <div className="sp-add"><button className="btn sm" onClick={add}>{t("+ Add a line")}{time !== undefined ? t(" at {n} s", { n: (Math.round(time * 10) / 10) }) : ""}</button>
        <span className="dim">{spokenSummary({ lines: dirty ? [] : r.lines, to_make: r.to_make, missing_voice: r.missing_voice })}{dirty ? t(" Save to see what is left.") : ""}</span></div>

      <h3 className="sp-h">{t("Voices")}{" "}<button className="link" onClick={() => setShowVoices((v) => !v)} aria-expanded={showVoices}>{showVoices ? t("Hide") : speakers.some((s) => !r.voices[s]) ? t("Choose voices") : t("Show")}</button></h3>
      {speakers.length > 0 && <ul className="sp-mutes" aria-label={t("Mute a speaker")}>
        {speakers.filter((s) => lines.some((l) => l.character === s)).map((s) => (
          <li key={s}><label><input type="checkbox" checked={r.muted.includes(s)} disabled={!!busy} onChange={(e) => mute(s, e.target.checked)} />{" "}{t("mute")}{" "}{s}</label></li>))}
      </ul>}
      {showVoices && <>
        <VoiceCast info={r} names={speakers} setVoice={setVoice} onError={setErr} hear={hear}
                   eleven={(query, page) => api.spoken(dir, "eleven_voices", { query, page })} />
        <form className="voice-add" onSubmit={(e) => { e.preventDefault(); if (extra.trim()) { setVoice(extra.trim(), { voice_id: r.presets[0].id }); setExtra(""); } }}>
          <input className="text-input" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={t("Another speaker (e.g. Narrator)")} aria-label={t("Add a speaker")} />
          <button className="btn ghost sm" type="submit">{t("Add")}</button>
        </form></>}

      <div className="sheet-actions">
        <span className="dim">{est ? t("Voicing the rest: {n}.", { n: priceText(est) }) : ""}</span>
        <div style={{ flex: 1 }} />
        <button className="btn ghost" disabled={!!busy || !dirty} onClick={save}>{busy === "save" ? t("Saving…") : t("Save")}</button>
        <button className="btn primary" disabled={!!busy || (!dirty && (!r.to_make || r.missing_voice.length > 0)) || lines.length === 0} onClick={voice}>
          {busy === "voice" ? t("Voicing…") : dirty ? t("Save and voice") : r.to_make ? t("Voice {to_make} line{n}…", { to_make: r.to_make, n: r.to_make === 1 ? "" : "s" }) : t("Voice")}</button>
      </div>
    </Sheet>
  );
}
