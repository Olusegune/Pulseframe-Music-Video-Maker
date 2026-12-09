import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type ElevatePlan, type ElevateQuote } from "./api";

const GROUPS: { id: ElevatePlan["items"][number]["group"]; title: string }[] = [
  { id: "flashes", title: "Flashes into the hooks" }, { id: "hold", title: "The long hold" }, { id: "ending", title: "Ending" },
  { id: "motion", title: "Camera moves" }, { id: "rewrite", title: "Weak pictures" },
];

/**
 * Elevate my film: the director's touches, each ticked by hand and undone in one step. Everything is free except "Ask the AI director", which shows who gets what and the price
 * before anything is sent. The proposals come from the engine; this screen only shows them.
 */
export function ElevateSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [plan, setPlan] = useState<ElevatePlan | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [quote, setQuote] = useState<ElevateQuote | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ id: string; applied: number; skipped: { id: string; why: string }[]; undone?: boolean } | null>(null);

  const run = useCallback(async (words: string, work: () => Promise<void>) => {
    setBusy(words); setErr("");
    try { await work(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  }, []);
  const show = (p: ElevatePlan) => { setPlan(p); setOff(new Set()); };
  useEffect(() => { run("Looking at the film…", async () => show(await api.elevate<ElevatePlan>(dir, "plan"))); }, [dir, run]);

  const kept = (plan?.items ?? []).filter((i) => !off.has(i.id));
  const toggle = (id: string) => setOff((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const price = () => run("Working out the price…", async () => setQuote(await api.elevate<ElevateQuote>(dir, "look")));
  const ask = () => {
    if (!quote) return;
    const code = quote.code;
    setQuote(null);
    run("The AI director is looking at your pictures…", async () => show(await api.elevate<ElevatePlan>(dir, "ask", { confirm: code })));
  };
  const apply = () => run("Making the changes…", async () => {
    if (!plan) return;
    setDone(await api.elevate<{ id: string; applied: number; skipped: { id: string; why: string }[] }>(dir, "apply", { id: plan.id, only: kept.map((i) => i.id) }));
    onChanged?.();
  });
  const undo = () => run("Putting it back…", async () => {
    if (!done) return;
    await api.elevate(dir, "undo", { id: done.id });
    setDone({ ...done, undone: true });
    onChanged?.();
  });

  return (
    <Sheet onDismiss={onClose} label="Elevate my film" className="editpass elevate">
      <h2>Elevate my film</h2>
      <p className="sub">A director's touches on a finished cut. Nothing changes until you press Apply, and one Undo puts it all back. Nothing is rendered.</p>
      {busy && <p className="dim" role="status"><span className="spin sm" /> {busy}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {plan && !done && <>
        {plan.advised && plan.summary && <p className="el-summary"><b>The AI director:</b> {plan.summary}{plan.motif ? ` Motif: ${plan.motif}.` : ""}</p>}
        {!plan.items.length && <p className="dim">There is nothing to add right now: the film needs shots with pictures and a mapped song.</p>}
        {GROUPS.map((g) => { const rows = plan.items.filter((i) => i.group === g.id); return rows.length ? (
          <section key={g.id} className="ep-group" aria-label={g.title}>
            <h3>{g.title} <span className="dim">({rows.length})</span></h3>
            {rows.map((i) => <label key={i.id} className="ep-item"><input type="checkbox" checked={!off.has(i.id)} onChange={() => toggle(i.id)} />
              <span><b>{i.what}</b><span className="dim"> {i.why}</span></span></label>)}
          </section>) : null; })}
        {plan.items.some((i) => i.group === "rewrite") && <p className="dim">A new description does not change the picture you have. Make that shot's picture again when you want it; the price is shown first.</p>}
        {!quote && <p><button className="btn small" onClick={price} disabled={!!busy}>{plan.advised ? "Ask the AI director again…" : "Ask the AI director…"}</button>
          <span className="dim"> It looks at your pictures for a motif, weak shots and an ending. You see the price first.</span></p>}
        {quote && <div className="el-quote" role="group" aria-label="Confirm the AI director">
          <p>{quote.sends} To: <b>{quote.recipient}</b> ({quote.model}).</p>
          <p><b>{quote.local ? "Free: it stays on this computer." : `About $${quote.usd.toFixed(2)} (an estimate).`}</b></p>
          <button className="btn primary small" onClick={ask} disabled={!!busy}>{quote.local ? "Ask it" : "Send and pay"}</button>
          <button className="btn ghost small" onClick={() => setQuote(null)}>Cancel</button>
        </div>}
      </>}
      {done && <div role="status" className="ep-done">
        <p><b>{done.undone ? "Put back as it was." : `Made ${done.applied} change${done.applied === 1 ? "" : "s"}.`}</b></p>
        {done.skipped.map((s) => <p key={s.id} className="dim">Skipped one: {s.why}</p>)}
        {!done.undone && done.applied > 0 && <button className="btn small" onClick={undo} disabled={!!busy}>Undo all of it</button>}
      </div>}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>{done ? "Close" : "Not now"}</button>
        {!done && <button className="btn primary" onClick={apply} disabled={!!busy || !kept.length}>{kept.length ? `Apply ${kept.length} change${kept.length === 1 ? "" : "s"}` : "Apply"}</button>}
      </div>
    </Sheet>
  );
}
