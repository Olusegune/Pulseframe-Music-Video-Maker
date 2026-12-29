import { t as tr } from "./i18n";
import type { ReactNode } from "react";
import { Sheet } from "./Sheet";
import * as I from "./icons";

/**
 * One layout for the screens that are a list of things to look at: Check my video, Review and Continuity. Each reads the same way, top to bottom:
 *   1. the title, one plain sentence of what was found (read out as a status), the screen's own buttons, and Close;
 *   2. what it is and what it will not do, in a dim line;
 *   3. optional tabs or filters;
 *   4. the list: groups with a count, each row with a colour for how urgent it is, what it says, the shots it is about, and what to do;
 *   5. an empty state that says what was checked;
 *   6. a foot: a note on the left, the buttons on the right, the main one last.
 * The urgency is one of three tones the same everywhere: fix (act on it first), look (worth a look), note (for information). The words on each screen stay its own.
 */
export type Tone = "fix" | "look" | "note";

export function ListSheet({ label, title, status, onClose, onDismiss, className = "", actions, intro, children, foot, footNote }: {
  label: string; title: string; status?: ReactNode; onClose: () => void; onDismiss?: () => unknown; className?: string;
  actions?: ReactNode; intro?: ReactNode; children: ReactNode; foot?: ReactNode; footNote?: ReactNode;
}) {
  return (
    <Sheet onDismiss={onDismiss ?? onClose} label={label} className={`ls-sheet ${className}`.trim()}>
      <div className="ls-head rv-head">
        <div className="ls-title"><h2>{title}</h2>{status != null && status !== "" && <p className="sub ls-status" role="status">{status}</p>}</div>
        {actions && <div className="ls-actions">{actions}</div>}
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </div>
      {intro && <p className="dim ls-intro">{intro}</p>}
      {children}
      {(foot || footNote) && <div className="ls-foot rv-foot">{footNote && <span className="dim ls-note">{footNote}</span>}<div style={{ flex: 1 }} />{foot}</div>}
    </Sheet>
  );
}

/** Tabs or filters with a count each. */
export function ListTabs({ tabs, value, onChange, label = "Show" }: { tabs: { id: string; label: string; count: number }[]; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <div className="rv-tabs ls-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? "on" : ""} onClick={() => onChange(t.id)}>{t.label}<span className="rv-count">{t.count}</span></button>)}
    </div>
  );
}

/** A heading with a count, and the rows under it. */
export function ListGroup({ title, count, tone, children }: { title: string; count: number; tone?: Tone; children: ReactNode }) {
  return (
    <section className={`ls-group ${tone ? `ls-${tone}` : ""}`} aria-label={title}>
      <h3 className="ls-group-h">{title} <span className="dim">{count}</span></h3>
      {children}
    </section>
  );
}

/** One thing to look at. `lead` is a picture or a checkbox before the text; `actions` is what to do about it. */
export function ListRow({ tone, title, detail, shots, actions, lead, children, compact = false }: {
  tone?: Tone; title: ReactNode; detail?: ReactNode; shots?: ReactNode; actions?: ReactNode; lead?: ReactNode; children?: ReactNode; compact?: boolean;
}) {
  return (
    <div className={`ls-row ${tone ? `ls-${tone}` : ""} ${compact ? "compact" : ""}`.trim()}>
      {lead && <div className="ls-lead">{lead}</div>}
      <div className="ls-main">
        <div className="ls-row-title">{tone && <i className="ls-dot" aria-hidden="true" />}<b>{title}</b></div>
        {detail != null && detail !== "" && <p className="dim ls-detail">{detail}</p>}
        {children}
        {shots}
      </div>
      {actions && <div className="ls-row-actions">{actions}</div>}
    </div>
  );
}

/** The shots a row is about, each one a button that goes to it. */
export function ShotChips({ shots, more = 0, onShot }: { shots: string[]; more?: number; onShot: (id: string) => void }) {
  if (!shots.length) return null;
  return <div className="ls-shots" aria-label={tr("Shots")}>{shots.map((s) => <button key={s} className="chip" onClick={() => onShot(s)}>{s}</button>)}{more > 0 && <span className="dim">{tr("and {more} more", { more: more })}</span>}</div>;
}

/** Nothing to show, and what that means. */
export function ListEmpty({ children }: { children: ReactNode }) {
  return <div className="ls-empty review-empty"><I.Check size={20} /> <span>{children}</span></div>;
}
