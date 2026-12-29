import { t as tr } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText } from "./api";
import { Sheet } from "./Sheet";
import { Fold } from "./Fold";
import * as I from "./icons";

export type Part = { id: string; label: string; uses_ai: boolean; what: string; sends: string; changes: string; spends: string; spend_note: string; approval: string; undo: string; log: string };
export type Standing = { agreement: { signed: boolean; room_usd: number | null; cap_usd: number | null; uncertain: number; damaged?: boolean };
  unattended: { on: boolean; now_allowed: boolean; spent_today_usd: number | null; daily_cap_usd: number | null }; proposals_waiting: number; last_agent_call: number | null; last_agent: string | null };
export type Row = { t: number; who: string; what: string; detail: string; usd: number | null; source: string };
export type Activity = { rows: Row[]; total: number; recorded_usd: number; note: string };

const when = (t: number) => (t ? new Date(t * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "earlier");
const money = (n: number | null) => (n === null || n === undefined ? "" : `$${n.toFixed(2)}`);

/** The standing of this project, in two or three plain sentences. Pure. */
export function standingLines(s: Standing): string[] {
  const out: string[] = [];
  out.push(s.agreement.signed ? tr("A production agreement is signed: {n} of {n2} is left.{n3}", { n: money(s.agreement.room_usd), n2: money(s.agreement.cap_usd), n3: s.agreement.uncertain ? tr(s.agreement.uncertain === 1 ? " {n} charge is uncertain and needs your look." : " {n} charges are uncertain and need your look.", { n: s.agreement.uncertain }) : "" })
    : tr("No production agreement is signed, so nothing is worked out unattended."));
  out.push(s.unattended.on ? tr("Unattended batches are ON{n}. Halt them from the production run if you want them stopped.", { n: s.unattended.daily_cap_usd !== null ? tr(", up to {n} a day", { n: money(s.unattended.daily_cap_usd) }) : "" }) : tr("Unattended batches are off."));
  out.push(`${s.proposals_waiting} suggestion${s.proposals_waiting === 1 ? "" : "s"} waiting for you${s.last_agent_call ? `; the last agent call was ${when(s.last_agent_call)} (${s.last_agent})` : "; no agent has been used here"}.`);
  return out;
}

/**
 * Every AI part in one list: what it may change, what leaves this computer, whether it can spend, how you stay in charge and how to undo it; where this project stands; and one timeline of what
 * they did. Free and read-only: it changes nothing, and the table comes from the engine, where a test keeps it complete.
 */
export function GovernanceSheet({ dir, onClose }: { dir: string; onClose: () => void }) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [st, setSt] = useState<Standing | null>(null);
  const [act, setAct] = useState<Activity | null>(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("all");
  useEffect(() => {
    let live = true;
    Promise.all([api.aiGovernance<{ parts: Part[] }>(dir, "registry"), api.aiGovernance<Standing>(dir, "standing"), api.aiGovernance<Activity>(dir, "activity", { limit: 150 })])
      .then(([r, s, a]) => { if (live) { setParts(r.parts); setSt(s); setAct(a); } }).catch((e) => { if (live) setErr(errorText(e)); });
    return () => { live = false; };
  }, [dir]);
  const rows = (act?.rows ?? []).filter((r) => filter === "all" || r.source === filter);
  return (
    <Sheet onDismiss={onClose} label={tr("AI: what it may do, and what it did")}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
        <div><h2>{tr("AI: what it may do, and what it did")}</h2>
          <p className="sub">{tr("Free and read-only. Nothing here sends, spends or changes anything.")}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {st && <section className="gov-standing" aria-label={tr("Where this project stands")}>
        {standingLines(st).map((l, i) => <p key={i}>{l}</p>)}
      </section>}
      {parts && <Fold id="gov-parts" title={tr("What each AI part may do")} hint={tr("{n} parts", { n: parts.length })} defaultOpen>
        <div className="gov-parts">
          {parts.map((p) => (
            <details key={p.id} className="gov-part">
              <summary><b>{p.label}</b> <span className="dim">· {p.spends === "never" ? tr("never spends") : `spends: ${p.spends}`}</span></summary>
              <dl>
                <dt>{tr("What it does")}</dt><dd>{p.what}</dd>
                <dt>{tr("What leaves this computer")}</dt><dd>{p.sends}</dd>
                <dt>{tr("What it may change")}</dt><dd>{p.changes}</dd>
                <dt>{tr("Money")}</dt><dd>{p.spend_note}</dd>
                <dt>{tr("How you stay in charge")}</dt><dd>{p.approval}</dd>
                <dt>{tr("Undo")}</dt><dd>{p.undo}</dd>
                <dt>{tr("Written down in")}</dt><dd>{p.log}</dd>
              </dl>
            </details>))}
        </div>
      </Fold>}
      {act && <Fold id="gov-activity" title={tr("What they did here")} hint={tr("{total} events", { total: act.total })} defaultOpen>
        <div className="gov-filter" role="group" aria-label={tr("Show")}>
          {[["all", "All"], ["agent", tr("Agents and the assistant")], ["proposal", "Suggestions"], ["generation", tr("Pictures and videos")], ["upscale", "Upscales"]].map(([id, label]) => (
            <button key={id} className={`btn sm ${filter === id ? "primary" : ""}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>))}
        </div>
        {rows.length === 0 ? <p className="dim">{tr("Nothing recorded yet.")}</p> : <table className="gov-table"><thead><tr><th>{tr("When")}</th><th>{tr("Who")}</th><th>{tr("What")}</th><th>{tr("Price")}</th></tr></thead><tbody>
          {rows.map((r, i) => <tr key={i}><td>{when(r.t)}</td><td>{r.who}</td><td>{r.what}<div className="dim">{r.detail}</div></td><td>{money(r.usd)}</td></tr>)}</tbody></table>}
        <p className="dim">{act.recorded_usd > 0 ? tr("Prices recorded for pictures, videos and upscales add up to {n}. ", { n: money(act.recorded_usd) }) : ""}{act.note}</p>
      </Fold>}
    </Sheet>
  );
}
