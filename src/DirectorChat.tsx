import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type ChatStep, type ChatTurn } from "./api";
import { historyFor, stepLine, waiting } from "./chatView";
import * as I from "./icons";
import "./directorchat.css";

const STARTERS = ["Direct it like Ryan Coogler", "What should I fix before I export?", "Make the second chorus more energetic", "What styles from Nigeria and South Korea can I use?"];
type Row = ChatTurn & { steps?: ChatStep[] };

/**
 * Ask the director: say what you want and the assistant looks, then acts through the same tools an outside agent gets. By default a change is only a suggestion you apply; a render is ALWAYS a
 * suggestion with its price, and is never started from here. Turn on "make changes straight away" to let it apply changes that cost nothing or only a few cents of the AI brain (one undo step each).
 */
export function DirectorChat({ dir, onClose, onSuggestions }: { dir: string; onClose: () => void; onSuggestions: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [direct, setDirect] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [rows, busy]);

  const send = async (message: string) => {
    const m = message.trim();
    if (m.length < 2 || busy) return;
    const before = rows;
    setRows([...before, { role: "user", content: m }]); setText(""); setBusy(true); setErr("");
    try {
      const r = await api.directorChat(dir, { message: m, history: historyFor(before.map(({ role, content }) => ({ role, content }))), mode: direct ? "apply" : "propose" });
      setRows((cur) => [...cur, { role: "assistant", content: r.reply, steps: r.steps }]);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Sheet onDismiss={onClose} label="Ask the director" className="chat-sheet">
      <div className="rv-head">
        <div><h2>Ask the director</h2><p className="sub">Say what you want. The assistant looks at your project, then suggests or makes changes with the film's own tools. Renders cost money, so it can only ask; you decide.</p></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
      </div>
      <div className="chat-log" role="log" aria-live="polite" aria-label="Conversation">
        {!rows.length && <div className="chat-start"><p className="dim">Try one of these, or write your own:</p>
          <div className="chat-chips">{STARTERS.map((s) => <button key={s} className="chat-chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}</div></div>}
        {rows.map((r, i) => (
          <div key={i} className={`chat-msg ${r.role}`}>
            <p>{r.content}</p>
            {!!r.steps?.length && <ul className="chat-steps">{r.steps.map((s, j) => <li key={j} className={s.status}>{stepLine(s)}</li>)}</ul>}
            {!!r.steps && waiting(r.steps) > 0 && <button className="btn small primary" onClick={onSuggestions}>Review {waiting(r.steps)} suggestion{waiting(r.steps) === 1 ? "" : "s"}</button>}
          </div>))}
        {busy && <p className="dim" role="status"><span className="spin sm" /> Thinking…</p>}
        <div ref={end} />
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input className="text-input" value={text} maxLength={1200} placeholder="Direct it like… / make the chorus… / what's wrong with…" aria-label="Your message" onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" type="submit" disabled={busy || text.trim().length < 2}>Send</button>
      </form>
      <label className="ly-check chat-mode"><input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} /> Make changes straight away (each is one undo step; renders are never started from here)</label>
      <p className="dim chat-note">This sends your message and the project details it needs to your AI brain (a few cents, or free on a local model). It can mistake things, so read what it says it did.</p>
    </Sheet>
  );
}
