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
  { id: "emotion", label: "Emotion map", hint: "What the song feels, moment by moment" },
  { id: "characters", label: "Characters", hint: "What each person feels inside and shows outside" },
  { id: "beats", label: "Acting beats", hint: "What they do, timed on the song" },
  { id: "rehearsal", label: "Rehearsal", hint: "Hear and see the performance before paying for video" },
  { id: "shots", label: "Shots & controls", hint: "The kind of moment each shot is, and the dials that shape it" },
  { id: "pictures", label: "Picture model", hint: "Which model makes the pictures, and what it costs" },
];

/** What each creative control does, in a few plain words (shown on hover and to screen readers). */
export const PRESET_HINTS: Record<string, string> = {
  more_restrained: "Plays smaller, with less body movement and quieter expressions",
  more_vulnerable: "Lets the guard slip and avoids direct eye contact",
  more_tension: "Holds tension in the shoulders and jaw, with a longer pause before acting",
  less_exaggerated: "Smaller, more understated expressions",
  longer_hesitation: "A visible pause before the first action",
  reduce_body_movement: "Keeps the body still; the feeling stays in the face and eyes",
  stronger_eye_contact: "Holds eye contact",
  less_dancing: "Marks these shots as never dancing",
  more_intimate_framing: "Suggests a closer, more intimate frame",
  more_expressive: "Plays bigger, with clearer expressions and more open movement",
};

/** Pure: m:ss for a time in the song. */
export const clock = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/** Pure: where a row came from, so a guess never passes for a decision. */
export function sourceLabel(src: PdSource): { text: string; weak: boolean } {
  return src === "you" ? { text: "yours", weak: false } : src === "ai" ? { text: "AI draft", weak: false } : { text: "word guess, weak", weak: true };
}

/** Pure: "about $0.04" or "free (your local model)", the way every AI step says what it costs before it does anything. */
export const priceLine = (e: PdPrice): string => e.local ? "free (your local model)" : `about $${e.usd < 0.01 ? "0.01" : e.usd.toFixed(2)}`;

/** Pure: whether a character is played both ways (feels one thing, shows another). */
export const isContradiction = (p: Pick<PdProfile, "inner" | "outer">): boolean => !!p.inner.trim() && !!p.outer.trim() && p.inner.trim().toLowerCase() !== p.outer.trim().toLowerCase();

/** Pure: where a person is emotionally in a shot, in words. */
export function stateLine(p: { felt: string; shown: string; size: number | null; turning_point: boolean }): string {
  const bits = [p.felt && `feels ${p.felt}`, p.shown && `shows ${p.shown}`, p.size != null && `played at ${p.size}/10`].filter(Boolean).join(", ");
  return (bits || "nothing known yet") + (p.turning_point ? " · a turning point" : "");
}

/** Pure: where each moment sits on the song's timeline strip (left and width in percent, height from how strong the feeling is, and how tense it is, 0 to 1). */
export function stripGeometry(rows: Pick<PdSegment, "id" | "start" | "end" | "intensity" | "tension" | "turning_point">[], duration: number) {
  const total = Math.max(1, duration);
  return rows.map((r) => ({ id: r.id, left: Math.max(0, Math.min(100, (r.start / total) * 100)), width: Math.max(0.6, Math.min(100, ((r.end - r.start) / total) * 100)),
    height: 12 + Math.max(0, Math.min(10, r.intensity)) * 8.8, tension: Math.max(0, Math.min(10, r.tension)) / 10, turning: r.turning_point }));
}

/** Pure: a moment in one line, for the collapsed list. */
export const momentLine = (r: Pick<PdSegment, "felt" | "shown">): string =>
  r.felt && r.shown ? `${r.felt} → ${r.shown}` : r.felt || r.shown || "nothing written yet";

/** Pure: a list kept as one line per item in a text box. */
export const toLines = (v: string): string[] => v.split("\n").map((x) => x.trim()).filter(Boolean);

/** Pure: the lyric words a moment covers, shortened. */
export function wordsOf(lines: number[], all: { index: number; text: string }[]): string {
  const t = lines.map((i) => all.find((l) => l.index === i)?.text).filter(Boolean).join(" / ");
  return t.length > 90 ? `${t.slice(0, 87)}…` : t;
}

const EMPTY_PROFILE: PdProfile = { inner: "", outer: "", motivation: "", history: "", movement: "", voice: "", style: "", fears: [], vulnerabilities: [], triggers: [], defenses: [], mannerisms: [], changes: [], source: "you" };

const confirmAi = (what: string, e: PdPrice) =>
  `${what}\n\nPrice: ${priceLine(e)}${e.local ? "" : ` (a rough estimate: ${e.note})`}.\nNothing is sent until you press the button below.`;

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
    <Sheet onDismiss={onClose} label="Performance Director" className="pd-sheet">
      <div className="rv-head">
        <div><h2>Performance Director</h2><p className="sub">{cur.hint}. Everything here is yours to change; nothing is sent or spent without showing the price first.</p></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
      </div>
      <div className="settings-tabs" role="tablist" aria-label="Performance Director sections" onKeyDown={onTabKey}>
        {PD_TABS.map((t) => (
          <button key={t.id} id={`pd-tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`pd-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.label}</button>))}
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      <div id={`pd-panel-${tab}`} role="tabpanel" aria-labelledby={`pd-tab-${tab}`} className="pd-body">
        {!s && !err && <p className="dim">Loading…</p>}
        {s && tab === "emotion" && <EmotionTab dir={dir} s={s} busy={busy} run={run} />}
        {s && tab === "characters" && <CharactersTab dir={dir} s={s} busy={busy} run={run} />}
        {s && tab === "beats" && <BeatsTab dir={dir} s={s} busy={busy} run={run} />}
        {tab === "rehearsal" && <RehearsalPanel dir={dir} songPath={songPath} />}
        {s && tab === "shots" && <ShotsTab dir={dir} presets={s.presets} modeLabels={s.mode_labels} run={run} busy={busy} />}
        {tab === "pictures" && <div><p className="dim">Seedream 5.0 Pro makes pictures only (never video). Each route shows its price and whether it has been proven with a real picture here.</p><ModelChoice dir={dir} kind="image" onChanged={onChanged} /></div>}
      </div>
      <div className="rv-foot"><span className="dim">{busy ? `${busy}…` : "Saved as you go."}</span><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>Close</button></div>
    </Sheet>
  );
}

type RunFn = (what: string, fn: () => Promise<unknown>, done?: string) => Promise<void>;
type TabProps = { dir: string; s: PdState; busy: string; run: RunFn };

// ---------------------------------------------------------------- emotion map

function EmotionStrip({ rows, duration, open, onPick }: { rows: PdSegment[]; duration: number; open: string | null; onPick: (id: string) => void }) {
  const g = stripGeometry(rows, duration);
  return (
    <div className="pd-strip" role="group" aria-label="The song's emotions along its length. Each bar is a moment: taller is a stronger feeling, redder is more tense. A diamond marks a turning point.">
      {g.map((b) => {
        const r = rows.find((x) => x.id === b.id)!;
        return <button key={b.id} className={`pd-bar ${open === b.id ? "on" : ""}`} style={{ left: `${b.left}%`, width: `${b.width}%`, height: `${b.height}%`, ["--tension" as string]: b.tension }}
                       onClick={() => onPick(b.id)} title={`${clock(r.start)}–${clock(r.end)} · ${momentLine(r)}`} aria-label={`${clock(r.start)} to ${clock(r.end)}: ${momentLine(r)}. Open it.`}>{b.turning && <i aria-hidden="true" />}</button>;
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
    if (!await ask(confirmAi("The Director will read the lyrics and story and draft the song's emotion map. Rows you wrote are kept.", e), { ok: "Read the emotions" })) return;
    await run("reading the song", () => api.performanceDirector(dir, "emotion_write"), "The emotion map is drafted. Edit anything that is not how you feel the song.");
  };
  const add = () => { const last = rows[rows.length - 1]; const a = last ? last.end : 0; const id = `e${Date.now() % 100000}`; setRows([...rows, { id, start: a, end: Math.min(s.duration, a + 15), section: "", lines: [], felt: "", shown: "", meaning: "", intensity: 5, tension: 3, turning_point: false, note: "", source: "you" }]); setOpen(id); setDirty(true); };
  const pick = (id: string) => { setOpen(id); document.getElementById(`pd-moment-${id}`)?.scrollIntoView({ block: "nearest" }); };
  return (
    <section aria-label="Emotion map">
      <p className="dim">Read from the words and the story, not the tempo: a fast, danceable song can be about grief, fear or tenderness. What is felt underneath can differ from what is shown.</p>
      <div className="pd-actions">
        <button className="btn primary" disabled={!!busy} onClick={() => write().catch((e) => run("", () => Promise.reject(e)))}><I.Sparkle size={15} /> Read the emotions with AI</button>
        <button className="btn" disabled={!!busy} onClick={() => run("guessing", () => api.performanceDirector(dir, "emotion_guess"), "A quick guess from the words alone. It cannot tell irony or subtext, so check it.")} title="Free, on this computer. Looks for emotion words only.">Quick free guess</button>
        <button className="btn" disabled={!!busy} onClick={add}>Add a moment</button>
        {dirty && <button className="btn primary" disabled={!!busy} onClick={save}>Save changes</button>}
      </div>
      {rows.length === 0 && <div className="pd-empty"><b>No emotion map yet.</b><p className="dim">Press “Read the emotions with AI” for a draft you can edit, or add a moment yourself.</p></div>}
      {rows.length > 0 && <>
        <EmotionStrip rows={rows} duration={s.duration} open={open} onPick={pick} />
        <div className="pd-axis dim" aria-hidden="true"><span>0:00</span><span>Taller = a stronger feeling · warmer = more tense · ◆ a turning point · click a bar to edit it</span><span>{clock(s.duration)}</span></div>
      </>}
      <ol className="pd-list">
        {rows.map((r, i) => {
          const src = sourceLabel(r.source);
          const isOpen = open === r.id;
          return (
            <li key={r.id} id={`pd-moment-${r.id}`} className="pd-card">
              <div className="pd-cardtop"><b>{clock(r.start)}–{clock(r.end)}</b><span className="dim">{r.section}</span>
                <span className="pd-summary">{momentLine(r)}</span>
                <span className={`pd-src ${src.weak ? "weak" : ""}`}>{src.text}</span>{r.turning_point && <span className="pd-tp">turning point</span>}
                <button className="link" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>{isOpen ? "Close" : "Edit"}</button>
                <button className="icon-btn" aria-label={`Remove the moment at ${clock(r.start)}`} onClick={() => { setRows(rows.filter((_, k) => k !== i)); setDirty(true); }}><I.Trash size={15} /></button></div>
              {isOpen && <div className="pd-edit">
                {r.lines.length > 0 && <p className="pd-words dim">“{wordsOf(r.lines, s.lines)}”</p>}
                <div className="pd-grid">
                  <label>Felt underneath<input value={r.felt} onChange={(e) => edit(i, { felt: e.target.value })} /></label>
                  <label>Shown on the surface<input value={r.shown} onChange={(e) => edit(i, { shown: e.target.value })} /></label>
                </div>
                <label>What it means<textarea rows={2} value={r.meaning} onChange={(e) => edit(i, { meaning: e.target.value })} /></label>
                <div className="pd-grid">
                  <label>Feeling {r.intensity}/10<input type="range" min={0} max={10} value={r.intensity} onChange={(e) => edit(i, { intensity: Number(e.target.value) })} /></label>
                  <label>Tension {r.tension}/10<input type="range" min={0} max={10} value={r.tension} onChange={(e) => edit(i, { tension: Number(e.target.value) })} /></label>
                </div>
                <label className="pd-check"><input type="checkbox" checked={r.turning_point} onChange={(e) => edit(i, { turning_point: e.target.checked })} /> A turning point: something changes here</label>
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
    <label>{label} <span className="dim">(one per line)</span><textarea rows={2} value={p[k].join("\n")} onChange={(e) => setP({ ...p, [k]: toLines(e.target.value), source: "you" })} /></label>);
  const write = async () => {
    const e = await api.performanceDirector<PdPrice>(dir, "profile_estimate");
    if (!await ask(confirmAi("The Director will draft a performance profile for each character from the story and lyrics. Profiles you wrote are kept.", e), { ok: "Write profiles" })) return;
    await run("writing profiles", () => api.performanceDirector(dir, "profile_write"), "Profiles drafted. Edit anything that is not the person you imagine.");
  };
  if (s.cast.length === 0) return <div className="pd-empty"><b>No characters yet.</b><p className="dim">Direct your video first; the people in it will appear here.</p></div>;
  return (
    <section aria-label="Character performance">
      <p className="dim">A person can feel one thing and show another: confident on the outside, terrified inside. Both are played, in what the body does.</p>
      <div className="pd-actions">
        <label className="pd-inline">Character <select value={who} onChange={(e) => setWho(e.target.value)}>{s.cast.map((c) => <option key={c}>{c}</option>)}</select></label>
        <button className="btn" disabled={!!busy} onClick={() => write().catch((e) => run("", () => Promise.reject(e)))}><I.Sparkle size={15} /> Draft profiles with AI</button>
      </div>
      {isContradiction(p) && <p className="pd-contra" role="status">Played both ways: {who} feels “{p.inner}” but shows “{p.outer}”.</p>}
      <div className="pd-grid">{text("inner", "Feels inside")}{text("outer", "Shows outside")}</div>
      {text("motivation", "What they want")}
      <div className="pd-grid">{list("fears", "Fears")}{list("triggers", "Triggers")}{list("defenses", "How they protect themselves")}{list("vulnerabilities", "Vulnerabilities")}</div>
      <Fold id="pd-more-profile" title="More: history, movement, face, voice, change across the song">
        {text("history", "Relevant history")}{text("movement", "How they move")}{list("mannerisms", "Face and body habits")}{text("voice", "How they speak or sing")}{text("style", "Performance style")}
        <label>How they change <span className="dim">(one per line, “Section: what shifts”)</span>
          <textarea rows={3} value={p.changes.map((c) => `${c.section}: ${c.shift}`).join("\n")} onChange={(e) => setP({ ...p, source: "you", changes: toLines(e.target.value).map((l) => { const [a, ...b] = l.split(":"); return b.length ? { section: a.trim(), shift: b.join(":").trim() } : { section: "", shift: l }; }) })} /></label>
      </Fold>
      <div className="pd-actions"><button className="btn primary" disabled={!!busy} onClick={() => run("saving", () => api.performanceDirector(dir, "profile_set", { character: who, profile: p }), "Saved.")}>Save {who}</button>
        <button className="btn" disabled={!!busy || !s.profiles[who]} onClick={() => run("clearing", () => api.performanceDirector(dir, "profile_clear", { character: who }), "Cleared.")}>Clear</button></div>
    </section>
  );
}

// ---------------------------------------------------------------- beats

const CUE: [PdBeat["cue"], string][] = [["lyric", "A lyric"], ["instrumental", "Instrumental"], ["silence", "Silence"]];
const ANCHOR: [PdBeat["anchor"], string][] = [["before", "Just before the line"], ["on", "On the line"], ["after", "After the line"]];

function BeatsTab({ dir, s, busy, run }: TabProps) {
  const [rows, setRows] = useState<PdBeat[]>(s.beats);
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setRows(s.beats); setDirty(false); }, [s.beats]);
  const edit = (id: string, patch: Partial<PdBeat>) => { setRows(rows.map((b) => b.id === id ? { ...b, ...patch, source: "you" } : b)); setDirty(true); };
  const add = () => { const id = `b${Date.now() % 100000}`; setRows([...rows, { id, t: rows.length ? rows[rows.length - 1].t + rows[rows.length - 1].duration : 0, duration: 2, cue: "instrumental", anchor: "on", lyric: null, character: s.cast[0] ?? "", intention: "", obstacle: "", tactic: "", action: "", face: "", eyes: "", posture: "", gesture: "", intensity: 4, camera: "", continuity: "", hold: false, source: "you" }]); setOpen(id); setDirty(true); };
  const write = async () => {
    const e = await api.performanceDirector<PdPrice>(dir, "beats_estimate");
    if (!await ask(confirmAi("The Director will draft acting beats for the song from the emotion map and the character profiles. Beats you wrote are kept, and no dancing is added unless a character or the story asks for it.", e), { ok: "Write beats" })) return;
    await run("writing beats", async () => { const r = await api.performanceDirector<{ dropped_dance?: string[] }>(dir, "beats_write"); if (r.dropped_dance?.length) setNoteDropped(r.dropped_dance.length); }, "Beats drafted. Check each one: they are suggestions.");
  };
  const [dropped, setNoteDropped] = useState(0);
  if (s.emotion_map.length === 0 && s.beats.length === 0) return <div className="pd-empty"><b>Start with the emotion map.</b><p className="dim">The beats follow it. Read the song’s emotions first, or write your own beats from scratch.</p><button className="btn" onClick={add}>Add a beat</button></div>;
  return (
    <section aria-label="Acting beats">
      <p className="dim">Beats sit on the song, not on a shot. A realisation can come before or after its line, a character can hold still, and a silence is a beat. Lines without a beat are left alone on purpose.</p>
      <div className="pd-actions">
        <button className="btn primary" disabled={!!busy} onClick={() => write().catch((e) => run("", () => Promise.reject(e)))}><I.Sparkle size={15} /> Draft beats with AI</button>
        <button className="btn" disabled={!!busy} onClick={add}>Add a beat</button>
        {dirty && <button className="btn primary" disabled={!!busy} onClick={() => run("saving", () => api.performanceDirector(dir, "beats_set", { beats: rows }), "Saved.")}>Save changes</button>}
      </div>
      {dropped > 0 && <p className="dim" role="status">{dropped} drafted beat{dropped === 1 ? " was" : "s were"} left out because they added dancing nobody asked for.</p>}
      <ol className="pd-list">
        {rows.map((b) => (
          <li key={b.id} className="pd-card">
            <div className="pd-cardtop"><b>{clock(b.t)}</b><span>{b.character || "Everyone"}</span><span className="dim">{b.action || (b.hold ? "holds still" : "(no action yet)")}</span>{b.hold && b.action && <span className="pd-tp">held</span>}
              <span className={`pd-src ${sourceLabel(b.source).weak ? "weak" : ""}`}>{sourceLabel(b.source).text}</span>
              <button className="link" aria-expanded={open === b.id} onClick={() => setOpen(open === b.id ? null : b.id)}>{open === b.id ? "Close" : "Edit"}</button>
              <button className="icon-btn" aria-label={`Remove the beat at ${clock(b.t)}`} onClick={() => { setRows(rows.filter((x) => x.id !== b.id)); setDirty(true); }}><I.Trash size={15} /></button></div>
            {open === b.id && (
              <div className="pd-edit">
                <div className="pd-grid">
                  <label>Starts (seconds)<input type="number" min={0} max={s.duration} step={0.1} value={b.t} onChange={(e) => edit(b.id, { t: Number(e.target.value) })} /></label>
                  <label>Lasts (seconds)<input type="number" min={0.2} max={30} step={0.1} value={b.duration} onChange={(e) => edit(b.id, { duration: Number(e.target.value) })} /></label>
                  <label>Who<select value={b.character} onChange={(e) => edit(b.id, { character: e.target.value })}><option value="">Everyone</option>{s.cast.map((c) => <option key={c}>{c}</option>)}</select></label>
                  <label>Cue<select value={b.cue} onChange={(e) => edit(b.id, { cue: e.target.value as PdBeat["cue"] })}>{CUE.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                  {b.cue === "lyric" && <label>Relative to its line<select value={b.anchor} onChange={(e) => edit(b.id, { anchor: e.target.value as PdBeat["anchor"] })}>{ANCHOR.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
                </div>
                <label>What they want in this moment<input value={b.intention} onChange={(e) => edit(b.id, { intention: e.target.value })} /></label>
                <div className="pd-grid">
                  <label>What stops them<input value={b.obstacle} onChange={(e) => edit(b.id, { obstacle: e.target.value })} /></label>
                  <label>How they work around it <span className="dim">(what we see)</span><input value={b.tactic} onChange={(e) => edit(b.id, { tactic: e.target.value })} /></label>
                </div>
                <label>What we see them do <span className="dim">(one action you could film)</span><input value={b.action} onChange={(e) => edit(b.id, { action: e.target.value })} /></label>
                <div className="pd-grid">
                  <label>Eyes<input value={b.eyes} onChange={(e) => edit(b.id, { eyes: e.target.value })} /></label>
                  <label>Face<input value={b.face} onChange={(e) => edit(b.id, { face: e.target.value })} /></label>
                  <label>Posture<input value={b.posture} onChange={(e) => edit(b.id, { posture: e.target.value })} /></label>
                  <label>Gesture<input value={b.gesture} onChange={(e) => edit(b.id, { gesture: e.target.value })} /></label>
                </div>
                <div className="pd-grid">
                  <label>How big {b.intensity}/10<input type="range" min={0} max={10} value={b.intensity} onChange={(e) => edit(b.id, { intensity: Number(e.target.value) })} /></label>
                  <label>Camera suggestion<input value={b.camera} onChange={(e) => edit(b.id, { camera: e.target.value })} /></label>
                </div>
                <label className="pd-check"><input type="checkbox" checked={b.hold} onChange={(e) => edit(b.id, { hold: e.target.checked })} /> Hold still here (stillness is the performance)</label>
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
      <button className="btn" disabled={busy} onClick={go}>{busy ? "Looking…" : "Which video models suit this shot?"}</button>
      {err && <div className="error-text" role="alert">{err}</div>}
      {r && <>
        <p className="dim">Fits and gaps are what each model's own schema accepts. How well it acts is not measured here.</p>
        <ul className="pd-fitlist">
          {r.models.map((m) => (
            <li key={m.provider + m.model}><b>{m.label}</b> <span className="dim">· {m.provider} · about ${m.price_usd.toFixed(2)} a shot{m.proven ? " · proven here" : ""}</span>
              {m.fits.map((f) => <span key={f} className="pd-tag ok">{f}</span>)}{m.gaps.map((g) => <span key={g} className="pd-tag gap">{g}</span>)}
              {m.note && <span className="dim pd-note">{m.note}</span>}</li>))}
          {r.models.length === 0 && <li className="dim">No priced video model is connected. Add a fal.ai or Kie.ai key in Settings.</li>}
        </ul>
        <Fold id="pd-cannot-tell" title="What this cannot tell you" hint="how well it acts is not measured"><p className="dim">{r.honest}</p><ul>{r.unknown.map((u) => <li key={u} className="dim">{u}</li>)}</ul></Fold>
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
    <div className="pd-chips" role="group" aria-label={scope === "project" ? "Creative controls for the whole video" : `Creative controls for shot ${key}`}>
      {Object.entries(presets).map(([id, label]) => <button key={id} className="chip" title={PRESET_HINTS[id]} aria-label={PRESET_HINTS[id] ? `${label}: ${PRESET_HINTS[id]}` : label} disabled={!!busy} onClick={() => act(label, "preset", { preset: id, scope, key }, `${label}: applied${scope === "project" ? " to the whole video" : ` to ${key}`}.`)}>{label}</button>)}
      <button className="chip ghost" disabled={!!busy} onClick={() => act("resetting", "reset", { scope, key }, "Back to how it was.")}>Reset</button>
    </div>);
  return (
    <section aria-label="Shots and creative controls">
      <p className="dim">Each control changes real settings (how big the acting is, how long a character hesitates, whether they look at each other, whether the shot dances), not just the words of a prompt. Apply one to the whole video or to a single shot.</p>
      <h3 className="pd-h">The whole video</h3>
      {chips("project")}
      {err && <div className="error-text" role="alert">{err}</div>}
      <h3 className="pd-h">Shots</h3>
      {o && o.shots.length === 0 && <div className="pd-empty"><b>No shots yet.</b><p className="dim">Direct your video first.</p></div>}
      <ol className="pd-list">
        {(o?.shots ?? []).map((sh) => (
          <li key={sh.shot} className="pd-card">
            <div className="pd-cardtop"><b>{sh.shot}</b><span className="dim">{clock(sh.start)}–{clock(sh.end)} · {sh.performers.join(", ") || "no one named"}</span>
              <label className="pd-inline">Kind of moment
                <select value={sh.mode.source === "you" ? sh.mode.mode : "auto"} onChange={(e) => act("setting", "mode_set", { shot: sh.shot, mode: e.target.value === "auto" ? null : e.target.value })} aria-label={`Kind of moment for ${sh.shot}`}>
                  <option value="auto">Automatic: {sh.mode.label}</option>{Object.entries(modeLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
              <button className="link" aria-expanded={open === sh.shot} onClick={() => setOpen(open === sh.shot ? null : sh.shot)}>{open === sh.shot ? "Less" : "Controls & why"}</button></div>
            {open === sh.shot && <div className="pd-edit"><p className="dim">{sh.mode.why}</p>{(sh.state ?? []).length > 0 && <ul className="pd-state" aria-label="Where each person is emotionally">{sh.state!.map((p) => <li key={p.name}><b>{p.name}</b> {stateLine(p)}</li>)}</ul>}{Object.keys(sh.settings).length > 0 && <p className="dim">In force here: {Object.entries(sh.settings).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(" · ")}</p>}
              {chips("shots", sh.shot)}{sh.text && <><p className="dim pd-words">What the model is told for this shot:</p><p className="pd-words">{sh.text}</p></>}<VideoFit dir={dir} shot={sh.shot} /><p className="dim">{sh.beats} beat{sh.beats === 1 ? "" : "s"} in this shot.</p></div>}
          </li>))}
      </ol>
    </section>
  );
}
