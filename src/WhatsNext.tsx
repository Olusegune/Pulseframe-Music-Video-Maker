import { useState } from "react";
import * as I from "./icons";

export type NextInput = {
  /** One shot to try before rendering them all (only given while no video exists yet). */
  test?: { id: string; why: string[] } | null; onOpenTest?: (id: string) => void; onTest?: () => void;
  look?: { title: string; more: number } | null; onLook?: () => void;
  tip?: { text: string; label: string } | null; onTip?: () => void; onPrepare?: () => void;
};

function readClosed(store: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(store) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}

/**
 * What's next, one thing at a time: first the one-shot test (it can save the most money), then what the look check found (cheaper to fix before the videos), then the next free step.
 * Closing one shows the one after it. A closed note stays closed for this project until what it says changes.
 */
export function WhatsNext({ projectKey = "", test, onOpenTest, onTest, look, onLook, tip, onTip, onPrepare }: NextInput & { projectKey?: string }) {
  const store = `pf-closed-notes:${projectKey}`;
  const [closed, setClosed] = useState<{ store: string; notes: string[] }>({ store: "", notes: [] });
  const notes: string[] = closed.store === store ? closed.notes : readClosed(store);
  const close = (note: string) => {
    const all = [...notes, note].slice(-20);
    try { localStorage.setItem(store, JSON.stringify(all)); } catch { /* private mode: closed until the app restarts */ }
    setClosed({ store, notes: all });
  };
  const items = [
    test && { key: `test:${test.id}`, name: "one-shot test", cls: "g-one", icon: <I.Clapper size={13} />,
      body: <span>Before you render everything, <b>test one shot</b>: <b>{test.id}</b>{test.why.length ? ` has ${test.why.join(", ")}` : ""}. If it looks right, render the rest.</span>,
      actions: <>{onOpenTest && <button className="btn small" onClick={() => onOpenTest(test.id)}>Open {test.id}</button>}
        {onTest && <button className="btn small primary" onClick={onTest} title="Shows the price first">Test it…</button>}</> },
    look && { key: `look:${look.title}:${look.more}`, name: "look check", cls: "g-look", icon: <I.Lens size={13} />,
      body: <span>Look check: <b>{look.title}</b>{look.more > 0 ? ` (and ${look.more} more)` : ""}. Free to fix, and cheaper now than after the videos.</span>,
      actions: onLook && <button className="btn small" onClick={onLook}>See it</button> },
    tip && { key: `tip:${tip.text}`, name: "next step", cls: "g-tip", icon: <I.Sparkle size={13} />,
      body: <span>Next, free: {tip.text}</span>,
      actions: <>{onTip && <button className="btn small" onClick={onTip}>{tip.label}</button>}
        {onPrepare && <button className="btn small ghost" onClick={onPrepare} title="Listens to the voices, designs the dance if there is none and runs every free check. Nothing is sent or charged.">Prepare everything (free)</button>}</> },
  ].filter((x) => !!x).filter((x) => !notes.includes(x.key));
  const [first, ...rest] = items;
  if (!first) return null;
  return (
    <section className="whats-next" aria-label="What's next">
      <div className={`g-test ${first.cls}`} role="note">
        {first.icon} {first.body}
        {first.actions}
        {rest.length > 0 && <small className="dim">{rest.length} more after this</small>}
        <button className="icon-btn g-close" onClick={() => close(first.key)} aria-label={`Close the ${first.name} note`} title="Close this note"><I.Close size={14} /></button>
      </div>
    </section>
  );
}
