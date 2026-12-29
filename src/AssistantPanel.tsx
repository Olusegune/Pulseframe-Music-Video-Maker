import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { open as pickFiles } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, errorText, type ChatStep, type ChatTurn, type ChatWho } from "./api";
import { historyFor, stepLine } from "./chatView";
import { SuggestionCard, useSuggestions } from "./Suggestions";
import { EditPassSheet } from "./EditPassSheet";
import { DirectorsCutSheet } from "./DirectorsCutSheet";
import * as I from "./icons";
import "./directorchat.css";

const STARTERS = ["Direct it like Ryan Coogler", "What should I fix before I export?", "Make the second chorus more energetic", "What styles from Nigeria and South Korea can I use?"];
type Row = ChatTurn & { steps?: ChatStep[]; files?: string[] };
type Attached = { path: string; name: string; cut: boolean; thumb?: string };
const MAX_FILES = 4;
const TEXT_EXT = ["txt", "md", "lrc"];
const PICTURE_EXT = ["png", "jpg", "jpeg", "webp"];

/** Pure: where a message goes, in words. */
export const recipientLine = (w: ChatWho | null): string =>
  !w ? t("Goes to the AI brain chosen in Settings.") : w.local ? t("Stays on this computer ({name}).", { name: w.name }) : t("Goes to {name}, with the project details it needs (a few cents).", { name: w.name });

type Props = { next?: React.ReactNode; dir: string; open: boolean; overlay?: boolean; focusAsk?: number; onOpen: () => void; onFold: () => void; onChanged?: () => void };

/**
 * The assistant, docked beside the film: type, read what it did, and answer its suggestions in the same place. A change is only a suggestion unless "make changes straight away" is on;
 * a render is ALWAYS a suggestion with its price. Suggestions from a connected program (which is talked to in its own window) appear here too. Folded, it stays mounted, so a reply
 * on the way is not lost.
 */
export function AssistantPanel({ next, dir, open, overlay, focusAsk, onOpen, onFold, onChanged }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [direct, setDirect] = useState(false);
  const [err, setErr] = useState("");
  const [who, setWho] = useState<ChatWho | null>(null);
  const [clearing, setClearing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [files, setFiles] = useState<Attached[]>([]);
  const [over, setOver] = useState(false);
  const [edit, setEdit] = useState<{ style?: string; scene?: number; proposal?: string } | null>(null);
  const [cutOpen, setCutOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const asked = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const sug = useSuggestions(dir, onChanged);
  const lookWho = () => { api.chatWho(dir).then((w) => setWho(w?.name ? w : null)).catch(() => setWho(null)); };

  useEffect(() => {
    if (!open) return;
    lookWho(); sug.load();
    if (asked.current) return;
    asked.current = true;
    api.chatHistory(dir).then((r) => setRows((cur) => [...(r?.messages ?? []), ...cur])).catch((e) => setErr(errorText(e))).finally(() => setLoaded(true));
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && focusAsk) box.current?.focus(); }, [open, focusAsk]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [rows, busy, open, sug.list]);

  const pending = (sug.list ?? []).filter((p) => p.status === "pending");
  // once a file has been read, its words may live on in the replies: changes keep waiting for Apply until the conversation is cleared
  const fileRead = rows.slice(-10).some((r) => r.files?.length);
  const mustAsk = files.length > 0 || fileRead;
  const inChat = new Set(rows.flatMap((r) => (r.steps ?? []).map((s) => s.proposal)));
  const others = pending.filter((p) => !inChat.has(p.id));

  // a chosen file is only checked here; it is read and sent when Send is pressed
  const add = async (paths: string[]) => {
    setErr("");
    const have = new Set(files.map((f) => f.path));
    const got: Attached[] = [];
    for (const path of paths.filter((p) => !have.has(p))) {
      if (files.length + got.length >= MAX_FILES) { setErr(t("Add at most {MAX_FILES} files to one message.", { MAX_FILES: MAX_FILES })); break; }
      try { const f = await api.chatAttach(dir, path); got.push({ path, name: f.name, cut: f.cut, thumb: f.thumb?.startsWith("data:image/jpeg;base64,") ? f.thumb : undefined }); } catch (e) { setErr(errorText(e)); }
    }
    if (got.length) setFiles((cur) => [...cur, ...got.filter((g) => !cur.some((c) => c.path === g.path))].slice(0, MAX_FILES));
  };
  const addRef = useRef(add);
  addRef.current = add;
  const pick = async () => {
    const f = await pickFiles({ multiple: true, filters: [{ name: t("Pictures and text files"), extensions: [...PICTURE_EXT, ...TEXT_EXT] }] });
    if (f) add(Array.isArray(f) ? f : [f]);
  };
  useEffect(() => {                                              // files dropped on the panel (and only there, and not while a window is over it)
    if (!open) return;
    let off: (() => void) | undefined, dead = false;
    try {
      getCurrentWebview().onDragDropEvent((e) => {
        const p = e.payload;
        if (p.type === "leave") { setOver(false); return; }
        const r = panel.current?.getBoundingClientRect(), scale = window.devicePixelRatio || 1;
        const x = p.position.x / scale, y = p.position.y / scale;
        const inside = !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && !document.querySelector(".overlay");
        if (p.type === "over") { setOver(inside); return; }
        if (p.type === "drop") { setOver(false); if (inside && p.paths.length) addRef.current(p.paths); }
      }).then((u) => { if (dead) u(); else off = u; }).catch(() => {});
    } catch { /* not inside the app window */ }
    return () => { dead = true; off?.(); };
  }, [open]);

  const send = async (message: string) => {
    const m = message.trim();
    if (m.length < 2 || busy || !loaded) return;
    const before = rows, with_ = files;
    setRows([...before, { role: "user", content: m, files: with_.map((f) => f.name) }]); setText(""); setBusy(true); setErr(""); setClearing(false);
    try {
      const r = await api.directorChat(dir, { message: m, history: historyFor(before.map(({ role, content, files: names }) => ({ role, content: names?.length ? `${content} (attached: ${names.join(", ")})` : content }))),
        mode: direct && !with_.length && !fileRead ? "apply" : "propose", ...(with_.length ? { files: with_.map((f) => f.path) } : {}) });
      setFiles([]);
      setRows((cur) => [...cur, { role: "assistant", content: r.reply, steps: r.steps }]);
      if (r.not_saved) setErr(t("That answer could not be saved with the project, so it will be gone when you close it."));
      sug.load();
      if (direct && r.steps?.some((s) => s.status === "done")) onChanged?.();
    } catch (e) { setErr(errorText(e)); setText(m); } finally { setBusy(false); }
  };
  const reviewPass = (p: { id: string; args: { style?: string; scene?: number } }) => setEdit({ style: p.args.style, scene: typeof p.args.scene === "number" ? p.args.scene : undefined, proposal: p.id });
  const clear = async () => {
    setClearing(false); setErr("");
    try { await api.chatClear(dir); setRows([]); } catch (e) { setErr(errorText(e)); }
  };

  if (!open) return (
    <aside className="assist folded" aria-label={t("Assistant")}>
      <button className="assist-tab" onClick={onOpen} aria-expanded={false} title={t("Open Ask the director")}>
        <I.Sparkle /><span>{t("Ask the director")}</span>{pending.length > 0 && <i className="rail-badge" aria-label={t("{n} suggestions waiting", { n: pending.length })}>{pending.length}</i>}
      </button>
    </aside>
  );

  return (
    <aside ref={panel} className={`assist ${overlay ? "over" : ""} ${over ? "dropping" : ""}`} aria-label={t("Assistant")}>
      <div className="assist-head">
        <h2>{t("Ask the director")}</h2>
        {rows.length > 0 && !clearing && <button className="btn ghost small" disabled={busy} onClick={() => setClearing(true)}>{t("Clear conversation")}</button>}
        {clearing && <span className="assist-sure">{t("Clear it?")}{" "}<button className="btn small" onClick={clear}>{t("Clear")}</button><button className="btn ghost small" onClick={() => setClearing(false)}>{t("Keep")}</button></span>}
        <button className="icon-btn" onClick={onFold} aria-label={t("Fold the assistant away")} aria-expanded={true}><I.Close /></button>
      </div>
      {next}
      <div className="chat-log" role="log" aria-live="polite" aria-label={t("Conversation")} tabIndex={0}>
        {loaded && !rows.length && <div className="chat-start"><p className="dim">{t("Say what you want in your own words. It looks at your project, then suggests changes you can apply. Try:")}</p>
          <div className="chat-chips"><button className="chat-chip primary" disabled={busy} onClick={() => setEdit({})}>{t("Edit my film…")}</button>{STARTERS.map((s) => <button key={s} className="chat-chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}</div></div>}
        {rows.map((r, i) => (
          <div key={i} className={`chat-msg ${r.role}`}>
            <p>{r.content}</p>
            {!!r.files?.length && <div className="chat-files dim">{t("Attached:")}{" "}{r.files.join(", ")}</div>}
            {!!r.steps?.length && <ul className="chat-steps">{r.steps.map((s, j) => { const st = sug.list?.find((x) => x.id === s.proposal)?.status; return <li key={j} className={s.status}>{stepLine(s, st && st !== "pending" ? st : undefined)}</li>; })}</ul>}
            {(r.steps ?? []).map((s) => { const p = pending.find((x) => x.id === s.proposal); return p ? <SuggestionCard key={p.id} p={p} s={sug} dir={dir} onReview={reviewPass} /> : null; })}
          </div>))}
        {others.length > 0 && <section className="assist-others" aria-label={t("Also waiting for you")}>
          <h3>{t("Also waiting for you")}</h3>
          {others.map((p) => <SuggestionCard key={p.id} p={p} s={sug} dir={dir} onReview={reviewPass} />)}</section>}
        {busy && <p className="dim" role="status"><span className="spin sm" />{" "}{t("Thinking…")}</p>}
        <div ref={end} />
      </div>
      {(err || sug.error) && <div className="error-text" role="alert">{err || sug.error}</div>}
      {files.length > 0 && <ul className="chat-chips-files" aria-label={t("Files to send")}>
        {files.map((f) => <li key={f.path}>{f.thumb && <img src={f.thumb} alt="" />}<span title={f.cut ? t("Only the first part of this file will be sent.") : undefined}>{f.name}{f.cut ? t(" (first part only)") : ""}</span>
          <button className="icon-btn" onClick={() => setFiles((cur) => cur.filter((c) => c.path !== f.path))} disabled={busy} aria-label={t("Remove {name}", { name: f.name })}><I.Close size={12} /></button></li>)}
      </ul>}
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <textarea ref={box} className="text-input" rows={3} value={text} maxLength={1200} placeholder={t("Direct it like… / make the chorus… / what's wrong with…")} aria-label={t("Your message")}
          onFocus={lookWho} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
        <div className="chat-buttons">
          <button className="btn ghost small" type="button" onClick={() => setEdit({})} disabled={busy}>{t("Edit my film…")}</button>
          <button className="btn ghost small" type="button" onClick={() => setCutOpen(true)} disabled={busy} title={t("An edit of the whole film from the footage it has, kept beside the original. Free.")}>{t("Director's Cut…")}</button>
          <button className="btn ghost small" type="button" onClick={pick} disabled={busy || files.length >= MAX_FILES} title={t("Add a picture (PNG, JPG, WebP) or a text file (TXT, MD, LRC), or drop one on this panel. Nothing is sent until you press Send.")}>{t("Add file")}</button>
          <button className="btn primary" type="submit" disabled={busy || !loaded || text.trim().length < 2}>{t("Send")}</button>
        </div>
      </form>
      <p className="dim chat-note">{recipientLine(who)}{files.length > 0 ? ` ${files.length === 1 ? t("The file") : t("The {n} files", { n: files.length })} (text, or a small copy of a picture) ${files.length === 1 ? "goes" : "go"} with it.` : ""}{" "}{t("It can mistake things, so read what it says it did.")}</p>
      <label className="ly-check chat-mode"><input type="checkbox" checked={direct && !mustAsk} disabled={mustAsk} onChange={(e) => setDirect(e.target.checked)} /> {files.length > 0 ? t("With a file attached, every change waits for your Apply") : fileRead ? t("A file was read here, so changes wait for your Apply (Clear conversation to change that)") : t("Make changes straight away (each is one undo step; renders are never started from here)")}</label>
      {cutOpen && <DirectorsCutSheet dir={dir} onClose={() => { setCutOpen(false); sug.load(); }} onChanged={onChanged} />}
      {edit && <EditPassSheet dir={dir} style={edit.style} scene={edit.scene} proposal={edit.proposal} onClose={() => { setEdit(null); sug.load(); }} onChanged={onChanged} />}
    </aside>
  );
}
