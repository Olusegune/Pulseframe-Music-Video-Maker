import { t as tr, pluralS } from "./i18n";
import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type PdBeat, type PdFit, type PdOverview, type PdPrice, type PdProfile, type PdSegment, type PdSource, type PdState } from "./api";
import { ask } from "./ask";
import { Fold } from "./Fold";
import { ModelChoice } from "./ModelChoice";
import { RehearsalPanel } from "./Rehearsal";
import * as I from "./icons";
import "./pd.css";

export type PdTab = "emotion" | "characters" | "beats" | "rehearsal" | "shots" | "pictures";
export const PD_TABS: { id: PdTab; label: string; hint: string }[] = [
  { id: "emotion", label: tr("Emotion map"), hint: tr("What the song feels, moment by moment") },
  { id: "characters", label: tr("Characters"), hint: tr("What each person feels inside and shows outside") },
  { id: "beats", label: tr("Acting beats"), hint: tr("What they do, timed on the song") },
  { id: "rehearsal", label: tr("Rehearsal"), hint: tr("Hear and see the performance before paying for video") },
  { id: "shots", label: tr("Shots & controls"), hint: tr("The kind of moment each shot is, and the dials that shape it") },
  { id: "pictures", label: tr("Picture model"), hint: tr("Which model makes the pictures, and what it costs") },
];

/** What each creative control does, in a few plain words (shown on hover and to screen readers). */
export const PRESET_HINTS: Record<string, string> = {
  more_restrained: tr("Plays smaller, with less body movement and quieter expressions"),
  more_vulnerable: tr("Lets the guard slip and avoids direct eye contact"),
  more_tension: tr("Holds tension in the shoulders and jaw, with a longer pause before acting"),
  less_exaggerated: tr("Smaller, more understated expressions"),
  longer_hesitation: tr("A visible pause before the first action"),
  reduce_body_movement: tr("Keeps the body still; the feeling stays in the face and eyes"),
  stronger_eye_contact: tr("Holds eye contact"),
  less_dancing: tr("Marks these shots as never dancing"),
  more_intimate_framing: tr("Suggests a closer, more intimate frame"),
  more_expressive: tr("Plays bigger, with clearer expressions and more open movement"),
};

/** Pure: m:ss for a time in the song. */
export const clock = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/** Pure: where a row came from, so a guess never passes for a decision. */
export function sourceLabel(src: PdSource): { text: string; weak: boolean } {
  return src === "you" ? { text: "yours", weak: false } : src === "ai" ? { text: tr("AI draft"), weak: false } : { text: tr("word guess, weak"), weak: true };
}

/** Pure: "about $0.04" or "free (your local model)", the way every AI step says what it costs before it does anything. */
export const priceLine = (e: PdPrice): string => e.local ? tr("free (your local model)") : `about $${e.usd < 0.01 ? "0.01" : e.usd.toFixed(2)}`;

/** Pure: whether a character is played both ways (feels one thing, shows another). */
export const isContradiction = (p: Pick<PdProfile, "inner" | "outer">): boolean => !!p.inner.trim() && !!p.outer.trim() && p.inner.trim().toLowerCase() !== p.outer.trim().toLowerCase();

/** Pure: where a person is emotionally in a shot, in words. */
export function stateLine(p: { felt: string; shown: string; size: number | null; turning_point: boolean }): string {
  const bits = [p.felt && `feels ${p.felt}`, p.shown && `shows ${p.shown}`, p.size != null && tr("played at {size}/10", { size: p.size })].filter(Boolean).join(", ");
  return (bits || tr("nothing known yet")) + (p.turning_point ? tr(" · a turning point") : "");
}

/** Pure: where each moment sits on the song's timeline strip (left and width in percent, height from how strong the feeling is, and how tense it is, 0 to 1). */
export function stripGeometry(rows: Pick<PdSegment, "id" | "start" | "end" | "intensity" | "tension" | "turning_point">[], duration: number) {
  const total = Math.max(1, duration);
  return rows.map((r) => ({ id: r.id, left: Math.max(0, Math.min(100, (r.start / total) * 100)), width: Math.max(0.6, Math.min(100, ((r.end - r.start) / total) * 100)),
    height: 12 + Math.max(0, Math.min(10, r.intensity)) * 8.8, tension: Math.max(0, Math.min(10, r.tension)) / 10, turning: r.turning_point }));
}

/** Pure: a moment in one line, for the collapsed list. */
export const momentLine = (r: Pick<PdSegment, "felt" | "shown">): string =>
  r.felt && r.shown ? `${r.felt} → ${r.shown}` : r.felt || r.shown || tr("nothing written yet");

/** Pure: a list kept as one line per item in a text box. */
export const toLines = (v: string): string[] => v.split("\n").map((x) => x.trim()).filter(Boolean);

/** Pure: the lyric words a moment covers, shortened. */
export function wordsOf(lines: number[], all: { index: number; text: string }[]): string {
  const t = lines.map((i) => all.find((l) => l.index === i)?.text).filter(Boolean).join(" / ");
  return t.length > 90 ? `${t.slice(0, 87)}…` : t;
}

const EMPTY_PROFILE: PdProfile = { inner: "", outer: "", motivation: "", history: "", movement: "", voice: "", style: "", fears: [], vulnerabilities: [], triggers: [], defenses: [], mannerisms: [], changes: [], source: "you" };

const confirmAi = (what: string, e: PdPrice) =>
  `${what}\n\nPrice: ${priceLine(e)}${e.local ? "" : tr(" (a rough estimate: {note})", { note: e.note })}.\nNothing is sent until you press the button below.`;

/**
 * The Performance Director: what the song feels, what each person carries inside and shows outside, and the acting laid on the song's own clock, with the dials that shape it. Everything
 * here is yours to edit; the AI only drafts, shows its price first, and never replaces what you wrote. Dancing happens only where it was asked for.
 */
export function PerformanceDirectorSheet({ dir, songPath = null, onClose, onChanged }: { dir: string; songPath?: string | null; onClose: () => void; onChanged?: () => void }) {
  const [tab, setTab] = useState<PdTab>("emotion");
  const [s, setS] = useState<PdState | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(() => api.performanceDirector<PdState>(dir, "get").then(setS).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);
  const run = async (what: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(what); setErr(""); setNote("");
    try { await fn(); await load(); if (done) setNote(done); onChanged?.(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const onTabKey = (e: KeyboardEvent) => {
    const i = PD_TABS.findIndex((t) => t.id === tab);
    const to = e.key === "ArrowRight" ? (i + 1) % PD_TABS.length : e.key === "ArrowLeft" ? (i + PD_TABS.length - 1) % PD_TABS.length : e.key === "Home" ? 0 : e.key === "End" ? PD_TABS.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); setTab(PD_TABS[to].id);
    document.getElementById(`pd-tab-${PD_TABS[to].id}`)?.focus();
  };
  const cur = PD_TABS.find((t) => t.id === tab)!;
  return (
    <Sheet onDismiss={onClose} label={tr("Performance Director")} className="pd-sheet">
      <div className="rv-head">
        <div><h2>{tr("Performance Director")}</h2><p className="sub">{tr("{hint}. Everything here is yours to change; nothing is sent or spent without showing the price first.", { hint: cur.hint })}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </div>
      <div className="settings-tabs" role="tablist" aria-label={tr("Performance Director sections")} onKeyDown={onTabKey}>
        {PD_TABS.map((t) => (
          <button key={t.id} id={`pd-tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`pd-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.label}</button>))}
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      <div id={`pd-panel-${tab}`} role="tabpanel" aria-labelledby={`pd-tab-${tab}`} className="pd-body">
        {!s && !err && <p className="dim">{tr("Loading…")}</p>}
        {s && tab === "emotion" && <EmotionTab dir={dir} s={s} busy={busy} run={run} />}
        {s && tab === "characters" && <CharactersTab dir={dir} s={s} busy={busy} run={run} />}
        {s && tab === "beats" && <BeatsTab dir={dir} s={s} busy={busy} run={run} />}
        {tab === "rehearsal" && <RehearsalPanel dir={dir} songPath={songPath} />}
        {s && tab === "shots" && <ShotsTab dir={dir} presets={s.presets} modeLabels={s.mode_labels} run={run} busy={busy} />}
        {tab === "pictures" && <div><p className="dim">{tr("Seedream 5.0 Pro makes pictures only (never video). Each route shows its price and whether it has been proven with a real picture here.")}</p><ModelChoice dir={dir} kind="image" onChanged={onChanged} /></div>}
      </div>
      <div className="rv-foot"><span className="dim">{busy ? `${busy}…` : tr("Saved as you go.")}</span><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>{tr("Close")}</button></div>
    </Sheet>
  );
}

type RunFn = (what: string, fn: () => Promise<unknown>, done?: string) => Promise<void>;
type TabProps = { dir: string; s: PdState; busy: string; run: RunFn };

// ---------------------------------------------------------------- emotion map

function EmotionStrip({ rows, duration, open, onPick }: { rows: PdSegment[]; duration: number; open: string | null; onPick: (id: string) => void }) {
  const g = stripGeometry(rows, duration);
  return (
    <div className="pd-strip" role="group" aria-label={tr("The song's emotions along its length. Each bar is a moment: taller is a stronger feeling, redder is more tense. A diamond marks a turning point.")}>
      {g.map((b) => {
        const r = rows.find((x) => x.id === b.id)!;
        return <button key={b.id} className={`pd-bar ${open === b.id ? "on" : ""}`} style={{ left: `${b.left}%`, width: `${b.width}%`, height: `${b.height}%`, ["--tension" as string]: b.tension }}
                       onClick={() => onPick(b.id)} title={`${clock(r.start)}–${clock(r.end)} · ${momentLine(r)}`} aria-label={tr("{n} to {n2}: {n3}. Open it.", { n: clock(r.start), n2: clock(r.end), n3: momentLine(r) })}>{b.turning && <i aria-hidden="true" />}</button>;
      })}
    </div>);
}

function EmotionTab({ dir, s, busy, run }: TabProps) {
  const [rows, setRows] = useState<PdSegment[]>(s.emotion_map);
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { setRows(s.emotion_map); setDirty(false); }, [s.emotion_map]);
  const edit = (i: number, patch: Partial<PdSegment>) => { setRows(rows.map((r, k) => k === i ? { ...r, ...patch, source: "you" } : r)); setDirty(true); };
  const save = () => run("saving", () => api.performanceDirector(dir, "emotion_set", { segments: rows }), "Saved.");
  const write = async () => {
    const e = await api.performanceDirector<PdPrice>(dir, "emotion_estimate");
    if (!await ask(confirmAi(tr("The Director will read the lyrics and story and draft the song's emotion map. Rows you wrote are kept."), e), { ok: tr("Read the emotions") })) return;
    await run(tr("reading the song"), () => api.performanceDirector(dir, "emotion_write"), tr("The emotion map is drafted. Edit anything that is not how you feel the song."));
  };
  const add = () => { const last = rows[rows.length - 1]; const a = last ? last.end : 0; const id = `e${Date.now() % 100000}`; setRows([...rows, { id, start: a, end: Math.min(s.duration, a + 15), section: "", lines: [], felt: "", shown: "", meaning: "", intensity: 5, tension: 3, turning_point: false, note: "", source: "you" }]); setOpen(id); setDirty(true); };
  const pick = (id: string) => { setOpen(id); document.getElementById(`pd-moment-${id}`)?.scrollIntoView({ block: "nearest" }); };
  return (
    <section aria-label={tr("Emotion map")}>
      <p className="dim">{tr("Read from the words and the story, not the tempo: a fast, danceable song can be about grief, fear or tenderness. What is felt underneath can differ from what is shown.")}</p>
      <div className="pd-actions">
        <button className="btn primary" disabled={!!busy} onClick={() => write().catch((e) => run("", () => Promise.reject(e)))}><I.Sparkle size={15} />{" "}{tr("Read the emotions with AI")}</button>
        <button className="btn" disabled={!!busy} onClick={() => run("guessing", () => api.performanceDirector(dir, "emotion_guess"), tr("A quick guess from the words alone. It cannot tell irony or subtext, so check it."))} title={tr("Free, on this computer. Looks for emotion words only.")}>{tr("Quick free guess")}</button>
        <button className="btn" disabled={!!busy} onClick={add}>{tr("Add a moment")}</button>
        {dirty && <button className="btn primary" disabled={!!busy} onClick={save}>{tr("Save changes")}</button>}
      </div>
      {rows.length === 0 && <div className="pd-empty"><b>{tr("No emotion map yet.")}</b><p className="dim">{tr("Press “Read the emotions with AI” for a draft you can edit, or add a moment yourself.")}</p></div>}
      {rows.length > 0 && <>
        <EmotionStrip rows={rows} duration={s.duration} open={open} onPick={pick} />
        <div className="pd-axis dim" aria-hidden="true"><span>0:00</span><span>{tr("Taller = a stronger feeling · warmer = more tense · ◆ a turning point · click a bar to edit it")}</span><span>{clock(s.duration)}</span></div>
      </>}
      <ol className="pd-list">
        {rows.map((r, i) => {
          const src = sourceLabel(r.source);
          const isOpen = open === r.id;
          return (
            <li key={r.id} id={`pd-moment-${r.id}`} className="pd-card">
              <div className="pd-cardtop"><b>{clock(r.start)}–{clock(r.end)}</b><span className="dim">{r.section}</span>
                <span className="pd-summary">{momentLine(r)}</span>
                <span className={`pd-src ${src.weak ? "weak" : ""}`}>{src.text}</span>{r.turning_point && <span className="pd-tp">{tr("turning point")}</span>}
                <button className="link" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>{isOpen ? tr("Close") : tr("Edit")}</button>
                <button className="icon-btn" aria-label={tr("Remove the moment at {n}", { n: clock(r.start) })} onClick={() => { setRows(rows.filter((_, k) => k !== i)); setDirty(true); }}><I.Trash size={15} /></button></div>
              {isOpen && <div className="pd-edit">
                {r.lines.length > 0 && <p className="pd-words dim">“{wordsOf(r.lines, s.lines)}”</p>}
                <div className="pd-grid">
                  <label>{tr("Felt underneath")}<input value={r.felt} onChange={(e) => edit(i, { felt: e.target.value })} /></label>
                  <label>{tr("Shown on the surface")}<input value={r.shown} onChange={(e) => edit(i, { shown: e.target.value })} /></label>
                </div>
                <label>{tr("What it means")}<textarea rows={2} value={r.meaning} onChange={(e) => edit(i, { meaning: e.target.value })} /></label>
                <div className="pd-grid">
                  <label>{tr("Feeling")}{" "}{r.intensity}/10<input type="range" min={0} max={10} value={r.intensity} onChange={(e) => edit(i, { intensity: Number(e.target.value) })} /></label>
                  <label>{tr("Tension")}{" "}{r.tension}/10<input type="range" min={0} max={10} value={r.tension} onChange={(e) => edit(i, { tension: Number(e.target.value) })} /></label>
                </div>
                <label className="pd-check"><input type="checkbox" checked={r.turning_point} onChange={(e) => edit(i, { turning_point: e.target.checked })} />{" "}{tr("A turning point: something changes here")}</label>
                {r.note && <p className="dim pd-note">{r.note}</p>}
              </div>}
            </li>);
        })}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------- characters

function CharactersTab({ dir, s, busy, run }: TabProps) {
  const [who, setWho] = useState(s.cast[0] ?? "");
  const [p, setP] = useState<PdProfile>(s.profiles[who] ?? EMPTY_PROFILE);
  useEffect(() => { setP(s.profiles[who] ?? EMPTY_PROFILE); }, [who, s.profiles]);
  const text = (k: "inner" | "outer" | "motivation" | "history" | "movement" | "voice" | "style", label: string, rows = 2) => (
    <label>{label}<textarea rows={rows} value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value, source: "you" })} /></label>);
  const list = (k: "fears" | "vulnerabilities" | "triggers" | "defenses" | "mannerisms", label: string) => (
    <label>{label} <span className="dim">{tr("(one per line)")}</span><textarea rows={2} value={p[k].join("\n")} onChange={(e) => setP({ ...p, [k]: toLines(e.target.value), source: "you" })} /></label>);
  const write = async () => {
    const e = await api.performanceDirector<PdPrice>(dir, "profile_estimate");
    if (!await ask(confirmAi(tr("The Director will draft a performance profile for each character from the story and lyrics. Profiles you wrote are kept."), e), { ok: tr("Write profiles") })) return;
    await run(tr("writing profiles"), () => api.performanceDirector(dir, "profile_write"), tr("Profiles drafted. Edit anything that is not the person you imagine."));
  };
  if (s.cast.length === 0) return <div className="pd-empty"><b>{tr("No characters yet.")}</b><p className="dim">{tr("Direct your video first; the people in it will appear here.")}</p></div>;
  return (
    <section aria-label={tr("Character performance")}>
      <p className="dim">{tr("A person can feel one thing and show another: confident on the outside, terrified inside. Both are played, in what the body does.")}</p>
      <div className="pd-actions">
        <label className="pd-inline">{tr("Character")}{" "}<select value={who} onChange={(e) => setWho(e.target.value)}>{s.cast.map((c) => <option key={c}>{c}</option>)}</select></label>
        <button className="btn" disabled={!!busy} onClick={() => write().catch((e) => run("", () => Promise.reject(e)))}><I.Sparkle size={15} />{" "}{tr("Draft profiles with AI")}</button>
      </div>
      {isContradiction(p) && <p className="pd-contra" role="status">{tr("Played both ways: {who} feels “{inner}” but shows “{outer}”.", { who: who, inner: p.inner, outer: p.outer })}</p>}
      <div className="pd-grid">{text("inner", tr("Feels inside"))}{text("outer", tr("Shows outside"))}</div>
      {text("motivation", tr("What they want"))}
      <div className="pd-grid">{list("fears", "Fears")}{list("triggers", "Triggers")}{list("defenses", tr("How they protect themselves"))}{list("vulnerabilities", "Vulnerabilities")}</div>
      <Fold id="pd-more-profile" title={tr("More: history, movement, face, voice, change across the song")}>
        {text("history", tr("Relevant history"))}{text("movement", tr("How they move"))}{list("mannerisms", tr("Face and body habits"))}{text("voice", tr("How they speak or sing"))}{text("style", tr("Performance style"))}
        <label>{tr("How they change")}{" "}<span className="dim">{tr("(one per line, “Section: what shifts”)")}</span>
          <textarea rows={3} value={p.changes.map((c) => `${c.section}: ${c.shift}`).join("\n")} onChange={(e) => setP({ ...p, source: "you", changes: toLines(e.target.value).map((l) => { const [a, ...b] = l.split(":"); return b.length ? { section: a.trim(), shift: b.join(":").trim() } : { section: "", shift: l }; }) })} /></label>
      </Fold>
      <div className="pd-actions"><button className="btn primary" disabled={!!busy} onClick={() => run("saving", () => api.performanceDirector(dir, "profile_set", { character: who, profile: p }), "Saved.")}>{tr("Save {who}", { who: who })}</button>
        <button className="btn" disabled={!!busy || !s.profiles[who]} onClick={() => run("clearing", () => api.performanceDirector(dir, "profile_clear", { character: who }), "Cleared.")}>{tr("Clear")}</button></div>
    </section>
  );
}

// ---------------------------------------------------------------- beats

const CUE: [PdBeat["cue"], string][] = [["lyric", tr("A lyric")], ["instrumental", "Instrumental"], ["silence", "Silence"]];
const ANCHOR: [PdBeat["anchor"], string][] = [["before", tr("Just before the line")], ["on", tr("On the line")], ["after", tr("After the line")]];

function BeatsTab({ dir, s, busy, run }: TabProps) {
  const [rows, setRows] = useState<PdBeat[]>(s.beats);
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setRows(s.beats); setDirty(false); }, [s.beats]);
  const edit = (id: string, patch: Partial<PdBeat>) => { setRows(rows.map((b) => b.id === id ? { ...b, ...patch, source: "you" } : b)); setDirty(true); };
  const add = () => { const id = `b${Date.now() % 100000}`; setRows([...rows, { id, t: rows.length ? rows[rows.length - 1].t + rows[rows.length - 1].duration : 0, duration: 2, cue: "instrumental", anchor: "on", lyric: null, character: s.cast[0] ?? "", intention: "", obstacle: "", tactic: "", action: "", face: "", eyes: "", posture: "", gesture: "", intensity: 4, camera: "", continuity: "", hold: false, source: "you" }]); setOpen(id); setDirty(true); };
  const write = async () => {
    const e = await api.performanceDirector<PdPrice>(dir, "beats_estimate");
    if (!await ask(confirmAi(tr("The Director will draft acting beats for the song from the emotion map and the character profiles. Beats you wrote are kept, and no dancing is added unless a character or the story asks for it."), e), { ok: tr("Write beats") })) return;
    await run(tr("writing beats"), async () => { const r = await api.performanceDirector<{ dropped_dance?: string[] }>(dir, "beats_write"); if (r.dropped_dance?.length) setNoteDropped(r.dropped_dance.length); }, tr("Beats drafted. Check each one: they are suggestions."));
  };
  const [dropped, setNoteDropped] = useState(0);
  if (s.emotion_map.length === 0 && s.beats.length === 0) return <div className="pd-empty"><b>{tr("Start with the emotion map.")}</b><p className="dim">{tr("The beats follow it. Read the song’s emotions first, or write your own beats from scratch.")}</p><button className="btn" onClick={add}>{tr("Add a beat")}</button></div>;
  return (
    <section aria-label={tr("Acting beats")}>
      <p className="dim">{tr("Beats sit on the song, not on a shot. A realisation can come before or after its line, a character can hold still, and a silence is a beat. Lines without a beat are left alone on purpose.")}</p>
      <div className="pd-actions">
        <button className="btn primary" disabled={!!busy} onClick={() => write().catch((e) => run("", () => Promise.reject(e)))}><I.Sparkle size={15} />{" "}{tr("Draft beats with AI")}</button>
        <button className="btn" disabled={!!busy} onClick={add}>{tr("Add a beat")}</button>
        {dirty && <button className="btn primary" disabled={!!busy} onClick={() => run("saving", () => api.performanceDirector(dir, "beats_set", { beats: rows }), "Saved.")}>{tr("Save changes")}</button>}
      </div>
      {dropped > 0 && <p className="dim" role="status">{dropped === 1 ? tr("{n} drafted beat was left out because they added dancing nobody asked for.", { n: dropped }) : tr("{n} drafted beats were left out because they added dancing nobody asked for.", { n: dropped })}</p>}
      <ol className="pd-list">
        {rows.map((b) => (
          <li key={b.id} className="pd-card">
            <div className="pd-cardtop"><b>{clock(b.t)}</b><span>{b.character || tr("Everyone")}</span><span className="dim">{b.action || (b.hold ? tr("holds still") : tr("(no action yet)"))}</span>{b.hold && b.action && <span className="pd-tp">{tr("held")}</span>}
              <span className={`pd-src ${sourceLabel(b.source).weak ? "weak" : ""}`}>{sourceLabel(b.source).text}</span>
              <button className="link" aria-expanded={open === b.id} onClick={() => setOpen(open === b.id ? null : b.id)}>{open === b.id ? tr("Close") : tr("Edit")}</button>
              <button className="icon-btn" aria-label={tr("Remove the beat at {n}", { n: clock(b.t) })} onClick={() => { setRows(rows.filter((x) => x.id !== b.id)); setDirty(true); }}><I.Trash size={15} /></button></div>
            {open === b.id && (
              <div className="pd-edit">
                <div className="pd-grid">
                  <label>{tr("Starts (seconds)")}<input type="number" min={0} max={s.duration} step={0.1} value={b.t} onChange={(e) => edit(b.id, { t: Number(e.target.value) })} /></label>
                  <label>{tr("Lasts (seconds)")}<input type="number" min={0.2} max={30} step={0.1} value={b.duration} onChange={(e) => edit(b.id, { duration: Number(e.target.value) })} /></label>
                  <label>{tr("Who")}<select value={b.character} onChange={(e) => edit(b.id, { character: e.target.value })}><option value="">{tr("Everyone")}</option>{s.cast.map((c) => <option key={c}>{c}</option>)}</select></label>
                  <label>{tr("Cue")}<select value={b.cue} onChange={(e) => edit(b.id, { cue: e.target.value as PdBeat["cue"] })}>{CUE.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                  {b.cue === "lyric" && <label>{tr("Relative to its line")}<select value={b.anchor} onChange={(e) => edit(b.id, { anchor: e.target.value as PdBeat["anchor"] })}>{ANCHOR.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
                </div>
                <label>{tr("What they want in this moment")}<input value={b.intention} onChange={(e) => edit(b.id, { intention: e.target.value })} /></label>
                <div className="pd-grid">
                  <label>{tr("What stops them")}<input value={b.obstacle} onChange={(e) => edit(b.id, { obstacle: e.target.value })} /></label>
                  <label>{tr("How they work around it")}{" "}<span className="dim">{tr("(what we see)")}</span><input value={b.tactic} onChange={(e) => edit(b.id, { tactic: e.target.value })} /></label>
                </div>
                <label>{tr("What we see them do")}{" "}<span className="dim">{tr("(one action you could film)")}</span><input value={b.action} onChange={(e) => edit(b.id, { action: e.target.value })} /></label>
                <div className="pd-grid">
                  <label>{tr("Eyes")}<input value={b.eyes} onChange={(e) => edit(b.id, { eyes: e.target.value })} /></label>
                  <label>{tr("Face")}<input value={b.face} onChange={(e) => edit(b.id, { face: e.target.value })} /></label>
                  <label>{tr("Posture")}<input value={b.posture} onChange={(e) => edit(b.id, { posture: e.target.value })} /></label>
                  <label>{tr("Gesture")}<input value={b.gesture} onChange={(e) => edit(b.id, { gesture: e.target.value })} /></label>
                </div>
                <div className="pd-grid">
                  <label>{tr("How big")}{" "}{b.intensity}/10<input type="range" min={0} max={10} value={b.intensity} onChange={(e) => edit(b.id, { intensity: Number(e.target.value) })} /></label>
                  <label>{tr("Camera suggestion")}<input value={b.camera} onChange={(e) => edit(b.id, { camera: e.target.value })} /></label>
                </div>
                <label className="pd-check"><input type="checkbox" checked={b.hold} onChange={(e) => edit(b.id, { hold: e.target.checked })} />{" "}{tr("Hold still here (stillness is the performance)")}</label>
              </div>)}
          </li>))}
      </ol>
    </section>
  );
}

/** Which video models can carry this shot, from what each one's own schema accepts: fits and gaps are facts; how well it acts is listed as unknown. */
function VideoFit({ dir, shot }: { dir: string; shot: string }) {
  const [r, setR] = useState<PdFit | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = () => { setBusy(true); setErr(""); api.performanceDirector<PdFit>(dir, "video_fit", { shot }).then(setR).catch((e) => setErr(errorText(e))).finally(() => setBusy(false)); };
  return (
    <div className="pd-fit">
      <button className="btn" disabled={busy} onClick={go}>{busy ? tr("Looking…") : tr("Which video models suit this shot?")}</button>
      {err && <div className="error-text" role="alert">{err}</div>}
      {r && <>
        <p className="dim">{tr("Fits and gaps are what each model's own schema accepts. How well it acts is not measured here.")}</p>
        <ul className="pd-fitlist">
          {r.models.map((m) => (
            <li key={m.provider + m.model}><b>{m.label}</b> <span className="dim">· {m.provider}{" "}{tr("· about $")}{m.price_usd.toFixed(2)}{" "}{tr("a shot")}{m.proven ? tr(" · proven here") : ""}</span>
              {m.fits.map((f) => <span key={f} className="pd-tag ok">{f}</span>)}{m.gaps.map((g) => <span key={g} className="pd-tag gap">{g}</span>)}
              {m.note && <span className="dim pd-note">{m.note}</span>}</li>))}
          {r.models.length === 0 && <li className="dim">{tr("No priced video model is connected. Add a fal.ai or Kie.ai key in Settings.")}</li>}
        </ul>
        <Fold id="pd-cannot-tell" title={tr("What this cannot tell you")} hint={tr("how well it acts is not measured")}><p className="dim">{r.honest}</p><ul>{r.unknown.map((u) => <li key={u} className="dim">{u}</li>)}</ul></Fold>
      </>}
    </div>);
}

// ---------------------------------------------------------------- shots and the creative controls

export function ShotsTab({ dir, presets, modeLabels, run, busy }: { dir: string; presets: Record<string, string>; modeLabels: Record<string, string>; run: RunFn; busy: string }) {
  const [o, setO] = useState<PdOverview | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api.performanceDirector<PdOverview>(dir, "overview").then(setO).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);
  const act = (what: string, action: "preset" | "reset" | "mode_set", data: Record<string, unknown>, done?: string) => run(what, async () => { await api.performanceDirector(dir, action, data); await load(); }, done);
  const chips = (scope: "project" | "shots", key?: string) => (
    <div className="pd-chips" role="group" aria-label={scope === "project" ? tr("Creative controls for the whole video") : tr("Creative controls for shot {key}", { key: key })}>
      {Object.entries(presets).map(([id, label]) => <button key={id} className="chip" title={PRESET_HINTS[id]} aria-label={PRESET_HINTS[id] ? `${label}: ${PRESET_HINTS[id]}` : label} disabled={!!busy} onClick={() => act(label, "preset", { preset: id, scope, key }, `${label}: applied${scope === "project" ? tr(" to the whole video") : ` to ${key}`}.`)}>{label}</button>)}
      <button className="chip ghost" disabled={!!busy} onClick={() => act("resetting", "reset", { scope, key }, tr("Back to how it was."))}>{tr("Reset")}</button>
    </div>);
  return (
    <section aria-label={tr("Shots and creative controls")}>
      <p className="dim">{tr("Each control changes real settings (how big the acting is, how long a character hesitates, whether they look at each other, whether the shot dances), not just the words of a prompt. Apply one to the whole video or to a single shot.")}</p>
      <h3 className="pd-h">{tr("The whole video")}</h3>
      {chips("project")}
      {err && <div className="error-text" role="alert">{err}</div>}
      <h3 className="pd-h">{tr("Shots")}</h3>
      {o && o.shots.length === 0 && <div className="pd-empty"><b>{tr("No shots yet.")}</b><p className="dim">{tr("Direct your video first.")}</p></div>}
      <ol className="pd-list">
        {(o?.shots ?? []).map((sh) => (
          <li key={sh.shot} className="pd-card">
            <div className="pd-cardtop"><b>{sh.shot}</b><span className="dim">{clock(sh.start)}–{clock(sh.end)} · {sh.performers.join(", ") || tr("no one named")}</span>
              <label className="pd-inline">{tr("Kind of moment")}
                <select value={sh.mode.source === "you" ? sh.mode.mode : "auto"} onChange={(e) => act("setting", "mode_set", { shot: sh.shot, mode: e.target.value === "auto" ? null : e.target.value })} aria-label={tr("Kind of moment for {shot}", { shot: sh.shot })}>
                  <option value="auto">{tr("Automatic: {label}", { label: sh.mode.label })}</option>{Object.entries(modeLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
              <button className="link" aria-expanded={open === sh.shot} onClick={() => setOpen(open === sh.shot ? null : sh.shot)}>{open === sh.shot ? tr("Less") : tr("Controls & why")}</button></div>
            {open === sh.shot && <div className="pd-edit"><p className="dim">{sh.mode.why}</p>{(sh.state ?? []).length > 0 && <ul className="pd-state" aria-label={tr("Where each person is emotionally")}>{sh.state!.map((p) => <li key={p.name}><b>{p.name}</b> {stateLine(p)}</li>)}</ul>}{Object.keys(sh.settings).length > 0 && <p className="dim">{tr("In force here:")}{" "}{Object.entries(sh.settings).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(" · ")}</p>}
              {chips("shots", sh.shot)}{sh.text && <><p className="dim pd-words">{tr("What the model is told for this shot:")}</p><p className="pd-words">{sh.text}</p></>}<VideoFit dir={dir} shot={sh.shot} /><p className="dim">{sh.beats}{" "}{tr("beat")}{sh.beats === 1 ? "" : pluralS}{" "}{tr("in this shot.")}</p></div>}
          </li>))}
      </ol>
    </section>
  );
}
