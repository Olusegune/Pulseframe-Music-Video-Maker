import { useCallback, useEffect, useState } from "react";
import { api, errorText, type Estimate } from "./api";
import * as I from "./icons";
import { useRouting } from "./Routing";

type Item = { id: string; shot: string; source: string; severity: "major" | "minor" | "info"; title: string; detail: string; fix: string;
  kind: "image" | "video"; actions: ("accept" | "ignore" | "fix" | "regenerate")[]; status: string;
  decision?: { action: string; at: number; note?: string; provider?: string; model?: string } | null };
type Listing = { items: Item[]; summary: { open: number; major: number; minor: number; info: number; decided: number; ready: boolean } };
type Pending = { item: Item; action: "fix" | "regenerate"; provider: string; model: string; est: Estimate | null; pricing: boolean };

const ACTION_LABEL = { accept: "Accept", ignore: "Ignore", fix: "Fix", regenerate: "Regenerate" };
const STATUS_LABEL: Record<string, string> = { accept: "Accepted", ignore: "Ignored", working: "Re-rendering…", done: "Re-rendered", failed: "Re-render failed" };

/** Production Supervisor: every finding in one queue, with Review / Accept / Fix / Regenerate / Ignore. */
export function SupervisorSheet({ dir, onClose, onReview, onChanged }: { dir: string; onClose: () => void; onReview: (shot: string) => void; onChanged: () => void }) {
  const [l, setL] = useState<Listing | null>(null);
  const [show, setShow] = useState<"open" | "all">("open");
  const [sev, setSev] = useState<"all" | "major" | "minor" | "info">("all");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const { route } = useRouting(dir);
  const load = useCallback(() => api.supervisor<Listing>(dir, "list").then(setL).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const decide = async (item: Item, action: string, extra: Record<string, unknown> = {}) => {
    setBusy(item.id); setErr("");
    try { setL(await api.supervisor<Listing>(dir, "decide", { item: item.id, action, ...extra })); onChanged(); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const price = async (item: Item, action: "fix" | "regenerate") => {
    const pick = item.kind === "image" ? route?.image : route?.video;
    if (!pick?.provider) { setErr(pick?.reason ?? "No provider to render with. Check Plan & budget."); return; }
    const p: Pending = { item, action, provider: pick.provider, model: pick.model!, est: null, pricing: true };
    setPending(p);
    const est = await api.renderEstimate(dir, [item.shot], p.provider, p.model, item.kind).catch(() => null);
    setPending({ ...p, est, pricing: false });
  };
  const confirm = async () => {
    if (!pending) return;
    const p = pending; setPending(null);
    await decide(p.item, p.action, { provider: p.provider, model: p.model });
  };

  const items = (l?.items ?? []).filter((i) => (show === "all" || ["open", "failed"].includes(i.status)) && (sev === "all" || i.severity === sev));
  const cost = (e: Estimate | null, i_kind: string) => !e ? "Price unknown" : e.usd != null ? `≈ $${e.usd.toFixed(2)}` : e.kie_credits_est ? `≈ ${e.kie_credits_est} Kie credits` : `price not published (the budget counts it as $${i_kind === "image" ? "0.25" : "1.00"})`;
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass sup-sheet" role="dialog" aria-label="Production Supervisor" onClick={(e) => e.stopPropagation()}>
        <div className="vs-head"><h2>Production Supervisor</h2><div style={{ flex: 1 }} />
          <button className="btn ghost small" onClick={load}>Refresh</button>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close size={18} /></button></div>
        <p className="sub">Every quality finding in one place: take reviews, keyframe checks, continuity, failed renders and shots still
          missing. Decide each one. Fix re-renders with the finding's correction; Regenerate re-renders as planned. Both show the price first
          and follow the project's mode and budget. Nothing is ever re-rendered without you.</p>
        {l && <div className={`sup-summary ${l.summary.ready ? "ready" : ""}`}>
          {l.summary.ready ? <><I.Check size={16} /> <b>Release ready:</b> no open major findings.</> :
            <><I.Alert size={16} /> <b>{l.summary.major} major</b> finding{l.summary.major === 1 ? "" : "s"} to decide before release.</>}
          <span className="dim">{l.summary.minor} minor · {l.summary.info} notes · {l.summary.decided} decided</span>
        </div>}
        <div className="sup-filters">
          <div className="mode-toggle">{(["open", "all"] as const).map((k) => <button key={k} className={show === k ? "on" : ""} onClick={() => setShow(k)}>{k === "open" ? "To decide" : "Everything"}</button>)}</div>
          <div className="mode-toggle">{(["all", "major", "minor", "info"] as const).map((k) => <button key={k} className={sev === k ? "on" : ""} onClick={() => setSev(k)}>{k === "all" ? "All" : k === "info" ? "Notes" : k[0].toUpperCase() + k.slice(1)}</button>)}</div>
        </div>
        {err && <div className="error-text">{err}</div>}
        {!l ? <div className="dim">Checking the production…</div> : items.length === 0 ? <p className="dim">Nothing here. {show === "open" ? "Every finding has a decision." : ""}</p> :
          <div className="sup-list">{items.map((i) => (
            <div key={i.id} className={`sup-item sev-${i.severity}`}>
              <div className="sup-head">
                <span className={`sup-sev ${i.severity}`}>{i.severity === "info" ? "note" : i.severity}</span>
                <button className="link num" onClick={() => { onReview(i.shot); onClose(); }} title="Review this shot">{i.shot}</button>
                <b>{i.title}</b><span className="dim sup-src">{i.source}</span>
                {i.status !== "open" && <span className={`chip sup-status ${i.status}`}>{STATUS_LABEL[i.status] ?? i.status}</span>}
              </div>
              <div className="sup-detail">{i.detail}</div>
              {i.fix && <div className="sup-fix"><b>Correction:</b> {i.fix}</div>}
              {pending?.item.id === i.id ? (
                <div className="sup-confirm">
                  <span>{pending.action === "fix" ? "Re-render with the correction" : "Re-render as planned"} on <b>{pending.provider}</b> ({pending.model.split("/").slice(-1)[0]}):{" "}
                    <b>{pending.pricing ? "pricing…" : cost(pending.est, pending.item.kind)}</b></span>
                  <button className="btn primary small" onClick={confirm} disabled={pending.pricing}>Send</button>
                  <button className="btn ghost small" onClick={() => setPending(null)}>Cancel</button>
                </div>
              ) : (
                <div className="sup-actions">
                  <button className="btn ghost small" onClick={() => { onReview(i.shot); onClose(); }}>Review</button>
                  {i.status !== "open" && <button className="btn ghost small" disabled={busy === i.id} onClick={() => decide(i, "reopen")}>Reopen</button>}
                  {i.actions.filter((a) => !(i.status === "working" && (a === "fix" || a === "regenerate"))).map((a) => (i.status === a ? null :
                    <button key={a} className={`btn small ${a === "fix" ? "" : "ghost"}`} disabled={busy === i.id}
                            onClick={() => a === "fix" || a === "regenerate" ? price(i, a) : decide(i, a)}>{ACTION_LABEL[a]}</button>))}
                </div>)}
            </div>))}</div>}
      </div>
    </div>
  );
}
