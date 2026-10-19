import { useState, type ReactNode } from "react";
import { readFlag, writeFlag } from "./panelState";
import * as I from "./icons";

/**
 * A section of the inspector that stays out of the way until you want it: a one-line header with a hint of what is inside, open or closed as you last left it.
 * `id` is what the open/closed state is remembered under. `bare`: the content brings its own heading (an h4 as the first thing in it): it is hidden, since the header says it.
 */
export function Fold({ id, title, hint, defaultOpen = false, bare = false, children }: { id: string; title: string; hint?: string; defaultOpen?: boolean; bare?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => readFlag(`pf-fold-${id}`, defaultOpen));
  return (
    <details className={`insp-fold${bare ? " bare" : ""}`} open={open} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setOpen(o); writeFlag(`pf-fold-${id}`, o); }}>
      <summary><span className="fold-t">{title}</span>{hint ? <span className="fold-h">{hint}</span> : null}<I.Chevron size={14} /></summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
