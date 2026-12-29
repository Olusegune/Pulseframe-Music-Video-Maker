import { t } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { api, errorText, type LinePeaks, type VoiceGroups, type VoiceLine, type VoiceList } from "./api";
import { LineWave, useLinePlayer } from "./LineWave";
import * as I from "./icons";

export const MODE_LABEL: Record<string, string> = { sung: "sung", spoken: "spoken", rap: "rapped", adlib: "ad-lib", both: "together" };

/** The one line under a lyric that says what the audio suggests. Pure. */
export function guessNote(l: Pick<VoiceLine, "guess" | "mode">): string {
  if (!l.guess) return "";
  const word = l.guess.mode === "spoken" ? "spoken" : "sung";
  if (l.mode && l.mode === l.guess.mode) return "";
  return t("The audio sounds {n}{word}.", { n: l.guess.sure ? "" : t("a little like "), word });
}

/** What the pitch of the voices says, in words. Pure. */
export function voiceGroupsText(v: VoiceGroups | undefined): string {
  if (!v || v.groups.length < 2) return "";
  if (!v.separable) return t("The voices sound alike in pitch, so they cannot be told apart from the audio. Say who sings each line yourself.");
  const [lo, hi] = [v.groups[0], v.groups[v.groups.length - 1]];
  return t("Two voices can be told apart: a lower one (about {n} Hz, {lines} {n2}) and a higher one (about {n3} Hz, {lines2} {n4}).", { n: Math.round(lo.hz), lines: lo.lines, n2: lo.lines === 1 ? t("line") : t("lines"), n3: Math.round(hi.hz), lines2: hi.lines, n4: hi.lines === 1 ? t("line") : t("lines") });
}

/** What the sheet says about how much is named. Pure. */
export function voiceSummary(lines: Pick<VoiceLine, "singers" | "mode">[]): string {
  const named = lines.filter((l) => l.singers.length || l.mode).length;
  if (!lines.length) return t("The song has no lyrics yet.");
  return named ? `${named} of ${lines.length} lines say who voices them. The rest are taken to be the lead's.` : t("No line says who voices it yet, so every line is taken to be the lead's.");
}

/** A line's time as minutes and seconds. Pure. */
export const clock = (s: number | null) => (s == null ? "–" : `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

type Choice = { singers: string[]; mode: string };

/** Voices: who sings, speaks or raps each lyric line. Say it once here (or in the lyrics themselves with [Chorus: Amara + Sege], (Sege, spoken) and so on) and the Director shows the right
 *  person, lip-sync moves the right mouths and speaks what is spoken, and the dance planner does not dance over speech. The audio can suggest sung or spoken; it never decides. */
export function VoicesSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<VoiceList | null>(null);
  const [edits, setEdits] = useState<Record<number, Choice>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [find, setFind] = useState("");
  const [section, setSection] = useState("");
  const [show, setShow] = useState<"all" | "unnamed">("all");
  const [person, setPerson] = useState("");
  const [ticked, setTicked] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [bulkWho, setBulkWho] = useState("");
  const [bulkMode, setBulkMode] = useState("");

  const [wave, setWave] = useState<LinePeaks | null>(null);
  const load = useCallback(() => { api.singers(dir, "list").then(setData).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  useEffect(() => { api.singers<LinePeaks>(dir, "peaks").then((r) => setWave(r && typeof r.bars === "object" && r.bars ? r : null)).catch(() => setWave(null)); }, [dir]);        // the shapes are a help: without a song file the sheet works as before
  const player = useLinePlayer(wave ? api.mediaUrl(`${dir}/${wave.audio}`) : null);

  const cur = (l: VoiceLine): Choice => edits[l.index] ?? { singers: l.singers, mode: l.mode };
  const change = (l: VoiceLine, patch: Partial<Choice>) => setEdits((e) => ({ ...e, [l.index]: { ...(e[l.index] ?? { singers: l.singers, mode: l.mode }), ...patch } }));
  const toggle = (l: VoiceLine, who: string) => { const s = cur(l).singers; change(l, { singers: s.includes(who) ? s.filter((x) => x !== who) : [...s, who] }); };
  const save = () => {
    setBusy("save"); setErr(""); setNote("");
    api.singers(dir, "set", { edits: Object.entries(edits).map(([index, v]) => ({ index: +index, ...v })) })
      .then((r) => { setData(r); setEdits({}); setNote(t("Saved. {n} {n2} changed.", { n: r.changed ?? 0, n2: r.changed === 1 ? t("line") : t("lines") })); onChanged?.(); })
      .catch((e) => setErr(errorText(e))).finally(() => setBusy(""));
  };
  const listen = () => {
    setBusy("guess"); setErr(""); setNote("");
    api.singers(dir, "guess").then((r) => { setData(r); setNote(t("Listened to {n} lines. Suggestions show under the lines; nothing was changed.", { n: r.guessed ?? 0 })); })
      .catch((e) => setErr(errorText(e))).finally(() => setBusy(""));
  };
  const accept = () => {
    if (!data) return;
    const sure = data.lines.filter((l) => l.guess?.sure && !cur(l).mode);
    setEdits((e) => ({ ...e, ...Object.fromEntries(sure.map((l) => [l.index, { singers: cur(l).singers, mode: l.guess!.mode }])) }));
    setNote(t("{n} confident {n2} filled in. Press Save to keep them.", { n: sure.length, n2: sure.length === 1 ? t("suggestion") : t("suggestions") }));
  };
  const [who, setWho] = useState<Record<number, string>>({});
  const applyVoices = () => {
    if (!data) return;
    const next: Record<number, Choice> = {};
    for (const l of data.lines) {
      const g = l.guess?.voice;
      const name = g === undefined ? "" : who[g];
      if (name && !cur(l).singers.length) next[l.index] = { singers: [name], mode: cur(l).mode };
    }
    setEdits((e) => ({ ...e, ...next }));
    setNote(t("{n} lines given a singer from their voice. Press Save to keep them.", { n: Object.keys(next).length }));
  };
  const dirty = Object.keys(edits).length > 0;
  const canLeave = useUnsavedChanges(dirty, !!busy, t("voice assignments"));
  const close = async () => { if (await canLeave()) onClose(); };

  const all = data?.lines ?? [];
  const cast = data?.cast ?? [];
  const modes = data?.modes ?? [];
  const sections = [...new Set(all.map((l) => l.section).filter(Boolean))];
  const rows = all.filter((l) => (!section || l.section === section) && (show === "all" || (!cur(l).singers.length && !cur(l).mode))
    && (!person || cur(l).singers.includes(person)) && l.text.toLowerCase().includes(find.trim().toLowerCase()));
  const line = rows.find((l) => l.index === selected) ?? rows[0];
  const marked = rows.filter((l) => ticked.includes(l.index));               // only lines on screen are ever changed together
  const assign = () => {
    for (const l of marked) change(l, { ...(bulkWho ? { singers: bulkWho === "-" ? [] : [bulkWho] } : {}), ...(bulkMode ? { mode: bulkMode === "-" ? "" : bulkMode } : {}) });
    setNote(t("{n} {n2} filled in. Press Save to keep them.", { n: marked.length, n2: marked.length === 1 ? t("line") : t("lines") })); setTicked([]);
  };
  const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const modeOptions = <><option value="">{t("sung (default)")}</option>{modes.map((m) => <option key={m} value={m}>{MODE_LABEL[m] ?? m}</option>)}</>;

  return (
    <Sheet onDismiss={() => { void close(); }} label={t("Voices")} className="wb vo-sheet">
      <div className="wb-head">
        <div><h2>{t("Voices")}</h2><p className="sub" role="status">{data ? voiceSummary(all) : t("Loading…")}</p></div>
        <div style={{ flex: 1 }} />
        {all.some((l) => l.guess) && <button className="btn" disabled={!!busy} onClick={accept}>{t("Fill in the confident suggestions")}</button>}
        <button className="btn" disabled={!!busy || !data?.has_vocals} onClick={listen} title={data?.has_vocals ? t("Listen to the singing voice and suggest sung or spoken for each line") : t("Needs the song to be listened to with its lyrics first")}><I.Sparkle size={14} /> {busy === "guess" ? t("Listening…") : t("Suggest from the audio")}</button>
        <button className="icon-btn" disabled={!!busy} onClick={() => { void close(); }} aria-label={t("Close")}><I.Close /></button>
      </div>
      <p className="dim wb-help">{t("Who sings, speaks or raps each line. It decides whose mouth moves, what the Director shows, and that spoken parts are acted and not danced. You can also write it in the lyrics:")}
        <code> [Chorus: Amara + Sege]</code>, <code>(Sege, spoken) Yes, we know</code>.</p>
      <fieldset disabled={!!busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, minHeight: 0, flex: 1, display: "flex", flexDirection: "column" }}>
      <div className="wb-bar">
        <input type="search" className="text-input" aria-label={t("Search lyrics")} placeholder={t("Search lyrics…")} value={find} onChange={(e) => setFind(e.target.value)} />
        <select className="text-input" aria-label={t("Section")} value={section} onChange={(e) => setSection(e.target.value)}><option value="">{t("All sections")}</option>{sections.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select className="text-input" aria-label={t("Show lines")} value={show} onChange={(e) => setShow(e.target.value as "all" | "unnamed")}><option value="all">{t("All lines")}</option><option value="unnamed">{t("Not yet said")}</option></select>
        <div style={{ flex: 1 }} />
        {marked.length > 0 && <>
          <select className="text-input" aria-label={t("Performer for the ticked lines")} value={bulkWho} onChange={(e) => setBulkWho(e.target.value)}>
            <option value="">{t("Performer: keep")}</option><option value="-">{t("Lead (default)")}</option>{cast.map((n) => <option key={n} value={n}>{n}</option>)}</select>
          <select className="text-input" aria-label={t("Delivery for the ticked lines")} value={bulkMode} onChange={(e) => setBulkMode(e.target.value)}>
            <option value="">{t("Delivery: keep")}</option><option value="-">{t("sung (default)")}</option>{modes.map((m) => <option key={m} value={m}>{MODE_LABEL[m] ?? m}</option>)}</select>
        </>}
        <button className="btn primary" disabled={!marked.length || (!bulkWho && !bulkMode)} onClick={assign} title={t("Tick lines, then choose a performer or delivery")}>{t("Assign selected")}{marked.length ? ` (${marked.length})` : ""}</button>
      </div>
      {data?.voices && voiceGroupsText(data.voices) && <p className="dim" role="status">{voiceGroupsText(data.voices)}</p>}
      {data?.voices?.separable && (
        <div className="vo-voices" role="group" aria-label={t("Who is each voice")}>
          {data.voices.groups.map((g) => (
            <label key={g.id} className="vo-voice">{g.id === 0 ? t("The lower voice is") : t("The higher voice is")}
              <select value={who[g.id] ?? ""} onChange={(e) => setWho({ ...who, [g.id]: e.target.value })}>
                <option value="">{t("choose…")}</option>{cast.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>))}
          <button className="btn small" disabled={!Object.values(who).some(Boolean)} onClick={applyVoices}>{t("Give these lines their singer")}</button>
        </div>)}
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {data && all.length === 0 && <p className="dim">{t("Add the lyrics and let PULSEFRAME listen to the song, then come back.")}</p>}
      <div className="wb-body vo-body">
        <nav className="vo-cast" aria-label={t("Cast")}>
          <b>{t("Cast ({n})", { n: cast.length })}</b>
          <button aria-pressed={!person} onClick={() => setPerson("")}>{t("Everyone")}</button>
          {cast.map((n) => <button key={n} aria-pressed={person === n} onClick={() => setPerson(person === n ? "" : n)} title={t("Show only the lines given to {n}", { n: n })}>
            <span className="vo-face" aria-hidden="true">{initials(n)}</span><span>{n}</span><small className="num">{all.filter((l) => cur(l).singers.includes(n)).length}</small></button>)}
        </nav>
        <div className="wb-table" tabIndex={0}>
          <table>
            <thead><tr>
              <th><input type="checkbox" aria-label={t("Tick every line shown")} checked={!!rows.length && marked.length === rows.length} onChange={(e) => setTicked(e.target.checked ? rows.map((l) => l.index) : [])} /></th>
              <th>{t("Time")}</th><th>{t("Sound")}</th><th>{t("Lyric")}</th><th>{t("Performer")}</th><th>{t("Delivery")}</th></tr></thead>
            <tbody>
              {rows.map((l) => {
                const c = cur(l);
                return (
                  <tr key={l.index} className={line?.index === l.index ? "on" : ""} onClick={() => setSelected(l.index)}>
                    <td><input type="checkbox" aria-label={t("Tick line {n}", { n: l.index + 1 })} checked={ticked.includes(l.index)} onChange={(e) => setTicked(e.target.checked ? [...ticked, l.index] : ticked.filter((x) => x !== l.index))} /></td>
                    <td className="num">{clock(l.start)}</td>
                    <td>{wave?.bars[String(l.index)] && l.start != null && l.end != null ? <div className="vo-sound">
                      <button type="button" className="icon-btn" aria-label={player.playing === l.index ? t("Stop line {n}", { n: l.index + 1 }) : t("Hear line {n}", { n: l.index + 1 })} onClick={(e) => { e.stopPropagation(); setSelected(l.index); player.play(l.index, l.start, l.end); }}>{player.playing === l.index ? <I.Pause size={14} /> : <I.Play size={14} />}</button>
                      <LineWave bars={wave.bars[String(l.index)]} progress={player.playing === l.index ? player.progress : 0} label={t("Loudness of line {n}", { n: l.index + 1 })} /></div> : null}</td>
                    <td><button className="wb-pick" aria-current={line?.index === l.index} onClick={() => setSelected(l.index)}>{l.text}</button>
                      <small className="dim">{l.section}{guessNote({ guess: l.guess, mode: c.mode }) ? ` · ${guessNote({ guess: l.guess, mode: c.mode })}` : ""}</small></td>
                    <td><select className="text-input" aria-label={t("Who voices line {n}", { n: l.index + 1 })} value={c.singers.length > 1 ? "+" : c.singers[0] ?? ""} onChange={(e) => change(l, { singers: e.target.value ? [e.target.value] : [] })}>
                      <option value="">{t("Lead (default)")}</option>{c.singers.length > 1 && <option value="+">{c.singers.join(" + ")}</option>}{cast.map((n) => <option key={n} value={n}>{n}</option>)}</select></td>
                    <td><select className="text-input" aria-label={t("How line {n} is voiced", { n: l.index + 1 })} value={c.mode} onChange={(e) => change(l, { mode: e.target.value })}>{modeOptions}</select></td>
                  </tr>);
              })}
            </tbody>
          </table>
          {data && all.length > 0 && rows.length === 0 && <p className="dim">{t("No line matches.")}</p>}
        </div>
        {line && <aside className="wb-side" aria-label={t("Selected line")}>
          <h3>{t("Selected line")}</h3>
          <p className="num dim">{clock(line.start)} · {line.section}</p>
          <p className="vo-quote">{line.text}</p>
          {wave?.bars[String(line.index)] && line.start != null && line.end != null && <div className="vo-hear">
            <LineWave bars={wave.bars[String(line.index)]} progress={player.playing === line.index ? player.progress : 0} width={236} height={48} label={t("Loudness of the selected line")} />
            <button className="btn small" onClick={() => player.play(line.index, line.start, line.end)}>{player.playing === line.index ? <><I.Pause size={14} />{" "}{t("Stop")}</> : <><I.Play size={14} />{" "}{t("Hear this line")}</>}</button>
            <span className="dim">{wave.source === "voice" ? t("Only the singing voice, taken out of the song.") : t("The whole song: the voice has not been separated from it yet.")}</span></div>}
          <b>{t("Performers")}</b>
          <div className="vo-ctl" role="group" aria-label={t("Performers of the selected line")}>
            {cast.map((n) => <button key={n} className={`chip ${cur(line).singers.includes(n) ? "on" : ""}`} aria-pressed={cur(line).singers.includes(n)} onClick={() => toggle(line, n)}>{n}</button>)}
          </div>
          <p className="dim">{t("Choose more than one for a duet. With none chosen, the line is the lead's.")}</p>
          <b>{t("Delivery")}</b>
          <select className="text-input" aria-label={t("Delivery of the selected line")} value={cur(line).mode} onChange={(e) => change(line, { mode: e.target.value })}>{modeOptions}</select>
          {guessNote({ guess: line.guess, mode: cur(line).mode }) && <p className="dim">{guessNote({ guess: line.guess, mode: cur(line).mode })}</p>}
          <p className="dim"><I.Info size={14} />{" "}{t("This guides who is seen performing. It does not separate or replace the song's audio.")}</p>
        </aside>}
      </div>
      </fieldset>
      <div className="wb-foot">
        <span className="dim">{rows.length} {rows.length === 1 ? t("line") : t("lines")}{" "}{t("in view. The words and their timing are never changed here.")}</span>
        <div style={{ flex: 1 }} />
        <button className="btn primary" disabled={!dirty || !!busy} onClick={save}>{busy === "save" ? t("Saving…") : dirty ? t("Save") : t("Saved")}</button>
        <button className="btn" disabled={!!busy} onClick={() => { void close(); }}>{t("Close")}</button>
      </div>
    </Sheet>
  );
}
