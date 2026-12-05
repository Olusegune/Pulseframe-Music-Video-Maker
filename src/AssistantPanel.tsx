import { useEffect, useRef, useState } from "react";
import { api, errorText, type ChatStep, type ChatTurn, type ChatWho } from "./api";
import { historyFor, stepLine } from "./chatView";
import { SuggestionCard, useSuggestions } from "./Suggestions";
import * as I from "./icons";
import "./directorchat.css";

const STARTERS = ["Direct it like Ryan Coogler", "What should I fix before I export?", "Make the second chorus more energetic", "What styles from Nigeria and South Korea can I use?"];
type Row = ChatTurn & { steps?: ChatStep[] };

/** Pure: where a message goes, in words. */
export const recipientLine = (w: ChatWho | null): string =>
  !w ? "Goes to the AI brain chosen in Settings." : w.local ? `Stays on this computer (${w.name}).` : `Goes to ${w.name}, with the project details it needs (a few cents).`;

type Props = { dir: string; open: boolean; overlay?: boolean; focusAsk?: number; onOpen: () => void; onFold: () => void; onChanged?: () => void };

/**
 * The assistant, docked beside the film: type, read what it did, and answer its suggestions in the same place. A change is only a suggestion unless "make changes straight away" is on;
 * a render is ALWAYS a suggestion with its price. Suggestions from a connected program (which is talked to in its own window) appear here too. Folded, it stays mounted, so a reply
 * on the way is not lost.
 */
export function AssistantPanel({ dir, open, overlay, focusAsk, onOpen, onFold, onChanged }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [direct, setDirect] = useState(false);
  const [err, setErr] = useState("");
  const [who, setWho] = useState<ChatWho | null>(null);
  const [clearing, setClearing] = useState(false);
  const [loaded, setLoaded] = useState(false);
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
  const inChat = new Set(rows.flatMap((r) => (r.steps ?? []).map((s) => s.proposal)));
  const others = pending.filter((p) => !inChat.has(p.id));

  const send = async (message: string) => {
    const m = message.trim();
    if (m.length < 2 || busy || !loaded) return;
    const before = rows;
    setRows([...before, { role: "user", content: m }]); setText(""); setBusy(true); setErr(""); setClearing(false);
    try {
      const r = await api.directorChat(dir, { message: m, history: historyFor(before.map(({ role, content }) => ({ role, content }))), mode: direct ? "apply" : "propose" });
      setRows((cur) => [...cur, { role: "assistant", content: r.reply, steps: r.steps }]);
      if (r.not_saved) setErr("That answer could not be saved with the project, so it will be gone when you close it.");
      sug.load();
      if (direct && r.steps?.some((s) => s.status === "done")) onChanged?.();
    } catch (e) { setErr(errorText(e)); setText(m); } finally { setBusy(false); }
  };
  const clear = async () => {
    setClearing(false); setErr("");
    try { await api.chatClear(dir); setRows([]); } catch (e) { setErr(errorText(e)); }
  };

  if (!open) return (
    <aside className="assist folded" aria-label="Assistant">
      <button className="assist-tab" onClick={onOpen} aria-expanded={false} title="Open Ask the director">
        <I.Sparkle /><span>Ask the director</span>{pending.length > 0 && <i className="rail-badge" aria-label={`${pending.length} suggestions waiting`}>{pending.length}</i>}
      </button>
    </aside>
  );

  return (
    <aside className={`assist ${overlay ? "over" : ""}`} aria-label="Assistant">
      <div className="assist-head">
        <h2>Ask the director</h2>
        {rows.length > 0 && !clearing && <button className="btn ghost small" disabled={busy} onClick={() => setClearing(true)}>Clear conversation</button>}
        {clearing && <span className="assist-sure">Clear it? <button className="btn small" onClick={clear}>Clear</button><button className="btn ghost small" onClick={() => setClearing(false)}>Keep</button></span>}
        <button className="icon-btn" onClick={onFold} aria-label="Fold the assistant away" aria-expanded={true}><I.Close /></button>
      </div>
      <div className="chat-log" role="log" aria-live="polite" aria-label="Conversation" tabIndex={0}>
        {loaded && !rows.length && <div className="chat-start"><p className="dim">Say what you want in your own words. It looks at your project, then suggests changes you can apply. Try:</p>
          <div className="chat-chips">{STARTERS.map((s) => <button key={s} className="chat-chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}</div></div>}
        {rows.map((r, i) => (
          <div key={i} className={`chat-msg ${r.role}`}>
            <p>{r.content}</p>
            {!!r.steps?.length && <ul className="chat-steps">{r.steps.map((s, j) => <li key={j} className={s.status}>{stepLine(s)}</li>)}</ul>}
            {(r.steps ?? []).map((s) => { const p = s.proposal ? sug.list?.find((x) => x.id === s.proposal) : undefined;
              if (!p) return null;
              return p.status === "pending" ? <SuggestionCard key={p.id} p={p} s={sug} />
                : <div key={p.id} className="assist-done dim">{p.status === "applied" ? "Applied." : p.status === "stale" ? "Not applied: the shot had changed." : "Not now."}</div>; })}
          </div>))}
        {others.length > 0 && <section className="assist-others" aria-label="Also waiting for you">
          <h3>Also waiting for you</h3>
          {others.map((p) => <SuggestionCard key={p.id} p={p} s={sug} />)}</section>}
        {busy && <p className="dim" role="status"><span className="spin sm" /> Thinking…</p>}
        <div ref={end} />
      </div>
      {(err || sug.error) && <div className="error-text" role="alert">{err || sug.error}</div>}
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <textarea ref={box} className="text-input" rows={3} value={text} maxLength={1200} placeholder="Direct it like… / make the chorus… / what's wrong with…" aria-label="Your message"
          onFocus={lookWho} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
        <button className="btn primary" type="submit" disabled={busy || !loaded || text.trim().length < 2}>Send</button>
      </form>
      <p className="dim chat-note">{recipientLine(who)} It can mistake things, so read what it says it did.</p>
      <label className="ly-check chat-mode"><input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} /> Make changes straight away (each is one undo step; renders are never started from here)</label>
    </aside>
  );
}
