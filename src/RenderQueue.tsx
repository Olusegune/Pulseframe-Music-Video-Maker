import { t as tr } from "./i18n";
import { retryRender } from "./retry";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type Job, type Shot } from "./api";
import { notifyEnabled, setNotify } from "./notify";
import * as I from "./icons";
import { CheaperRetry } from "./CheaperRetry";
import { FalLipsync } from "./FalLipsync";
import { batchProgress, fmtDuration, kindLabel, queueSentence, queueSummary, rowFor, stalledFor, typicalSeconds, type QueueRow, type QueueSummary } from "./queueMath";

/** The clock the queue measures against, in seconds. Ticks once a second while something is rendering, and not at all when nothing is. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    setNow(Math.floor(Date.now() / 1000));
    if (!ticking) return;
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [ticking]);
  return now;
}

export function useQueue(jobs: Job[]): QueueSummary {
  const active = jobs.some((j) => j.state === "queued" || j.state === "submitting" || j.state === "submitted");
  const now = useNow(active);
  return queueSummary(jobs, now);
}

/** In the top bar while anything is rendering: one line of truth, and a way into the queue. */
export function QueueChip({ q, onOpen }: { q: QueueSummary; onOpen: () => void }) {
  if (!q.active) return null;
  return (
    <button className="spend-chip route-chip queue-chip" onClick={onOpen} title={tr("See every render, what it is doing and how long is left")} aria-label={tr("Render queue: {n}", { n: queueSentence(q) })}>
      <span className="spin sm" /> {queueSentence({ ...q, etaS: null })}
    </button>
  );
}

/** One line in the Review sheet while renders are still coming in. */
export function QueueBanner({ q, onOpen }: { q: QueueSummary; onOpen: () => void }) {
  if (!q.active) return null;
  return (
    <div className="queue-banner" role="status">
      <span className="spin sm" /> <span><b>{tr("{active} still rendering:", { active: q.active })}</b> {queueSentence(q)}{tr(". New takes appear here, checked, as they finish.")}</span>
      <button className="btn ghost small" onClick={onOpen}>{tr("See progress")}</button>
    </div>
  );
}

function Bar({ row }: { row: QueueRow }) {
  if (row.phase !== "rendering" && row.phase !== "sending") return null;
  const pct = row.fraction != null ? Math.round(row.fraction * 100) : null;
  return (
    <div className={`q-bar ${pct == null ? "indeterminate" : ""}`} role="progressbar" aria-label={tr("{shot_id} progress", { shot_id: row.job.shot_id })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}
         aria-valuetext={pct == null ? tr("in progress") : `${pct} percent`}>
      <i style={pct == null ? undefined : { width: `${pct}%` }} />
    </div>
  );
}

/** One render, as the Video tab shows it while it runs: what it is doing, how long it has been going, how long this model usually takes (start-and-end videos take longer), and a bar. */
export function RenderProgress({ job, jobs }: { job: Job; jobs: Job[] }) {
  const now = useNow(true);
  const row = rowFor(job, jobs, now);
  const usual = typicalSeconds(job.model, job.kind, jobs, (job.kind ?? "video") === "video" ? Boolean(job.end_frame) : undefined);
  return (
    <div className="q-live" role="status">
      <div className="q-live-head"><span className="spin sm" /> <b>{row.phase === "waiting" ? tr("Waiting its turn") : row.label}</b>
        <span className="dim num">{row.elapsed != null ? tr("{n} so far", { n: fmtDuration(row.elapsed) }) : tr("waiting {n}", { n: fmtDuration(now - job.created) })}{usual ? tr(" · usually about {n} on this model{n2}", { n: fmtDuration(usual), n2: job.end_frame ? tr(" with a start and end frame") : "" }) : ""}</span></div>
      <Bar row={row} />
      <p className="dim">{job.end_frame ? tr("Videos made between two pictures take longer than ordinary ones, and the service may keep it waiting in its own queue first. ") : ""}{tr("You can leave this screen: renders keep going, and the finished take appears in Takes.")}</p>
    </div>
  );
}

/** The whole batch on one bar, so a long queue shows that it is moving. */
export function BatchBar({ q, now }: { q: QueueSummary; now: number }) {
  const b = batchProgress(q, now);
  if (!q.active) return null;
  const pct = Math.round(b.fraction * 100);
  return (
    <div className="q-batch">
      <div className="q-bar" role="progressbar" aria-label={tr("All renders")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${b.finished} of ${b.total} finished`}><i style={{ width: `${pct}%` }} /></div>
      <span className="dim num">{b.finished}{" "}{tr("of")}{" "}{b.total}{" "}{tr("finished")}{b.making ? tr(" · {making} being made now", { making: b.making }) : ""}</span>
    </div>
  );
}

function Row({ row, name, dir, now, onShow, onChanged, onError }: { row: QueueRow; now: number; name: string; dir: string; onShow: (shot: string) => void; onChanged: (j: Job) => void; onError: (m: string) => void }) {
  const j = row.job;
  const act = async (action: "cancel" | "retry" | "dismiss") => { try { const done = action === "retry" ? await retryRender(dir, j) : await api.resolveJob(dir, j.id, action); if (done) onChanged(done); } catch (e) { onError(errorText(e)); } };
  const model = j.kind === "asset" ? (j.asset_name ?? tr("reference picture")) : j.model.split("/").slice(-2).join("/");
  return (
    <li className={`q-row ${row.phase}`}>
      <div className="q-main">
        <span className="q-id num">{j.shot_id || "—"}</span>
        <span className="q-kind">{kindLabel(j)}</span>
        <span className="dim q-model">{model}</span>
        <span className="q-state">{row.phase === "done" ? <I.Check size={13} /> : row.phase === "failed" || row.phase === "check" ? <I.Alert size={13} /> : null} {row.label}</span>
        <span className="q-time dim num">
          {row.phase === "waiting" && tr("waiting {n}", { n: fmtDuration(now - j.created) })}
          {row.elapsed != null && tr("{n} so far", { n: fmtDuration(row.elapsed) })}{row.etaS != null && row.etaS > 0 && tr(" · about {n} left", { n: fmtDuration(row.etaS) })}
          {row.phase === "done" && j.cost != null && j.cost > 0 && `${j.cost_unit === "credits" ? j.cost + " credits" : "$" + j.cost.toFixed(2)}`}
        </span>
      </div>
      <Bar row={row} />
      {(row.phase === "failed" || row.phase === "check") && j.error && <div className="q-error">{j.error}</div>}
      {j.retry_note && <div className="dim q-note">{j.auto_retried ? tr("Retried automatically. ") : ""}{j.retry_note}</div>}
      {j.retried_as && <div className="dim q-note">{tr("Retried on another model.")}</div>}
      <div className="q-actions">
        {j.shot_id && <button className="btn ghost small" onClick={() => onShow(j.shot_id)}>{tr("Show {name}", { name: name })}</button>}
        {j.state === "queued" && <button className="btn ghost small" onClick={() => act("cancel")}>{tr("Cancel (not sent yet, nothing billed)")}</button>}
        {row.phase === "failed" && <CheaperRetry dir={dir} job={j} onJobs={(js) => js.forEach(onChanged)} />}
        {row.phase === "failed" && <FalLipsync dir={dir} job={j} onJobs={(js) => js.forEach(onChanged)} onError={onError} />}
        {(row.phase === "failed" || row.phase === "check") && <>
          <button className="btn small" onClick={() => act("retry")}>{tr("Try again")}</button>
          <button className="btn ghost small" onClick={() => act("dismiss")}>{tr("Dismiss")}</button></>}
      </div>
    </li>
  );
}

export function RenderQueueSheet({ dir, jobs, shots, onJob, onShow, onReview, onClose }: {
  dir: string; jobs: Job[]; shots: Shot[]; onJob: (j: Job) => void; onShow: (shot: string) => void; onReview: () => void; onClose: () => void;
}) {
  const q = useQueue(jobs);
  const now = useNow(q.active > 0);
  const stalled = stalledFor(q, now);
  const [err, setErr] = useState("");
  const [starting, setStarting] = useState(false);
  const [tell, setTell] = useState(notifyEnabled);
  const start = async () => { setStarting(true); setErr(""); try { await api.ensureRenderer(dir); } catch (e) { setErr(errorText(e)); } finally { setTimeout(() => setStarting(false), 4000); } };
  const name = (id: string) => (shots.some((s) => s.id === id) ? `shot ${id}` : "it");
  const groups: [string, QueueRow[]][] = [[tr("Failed or needs a check"), q.failed], [tr("Rendering and waiting"), q.rows], [tr("Finished in the last 15 minutes"), q.done]];
  const empty = !q.rows.length && !q.done.length && !q.failed.length;
  return (
    <Sheet onDismiss={onClose} label={tr("Render queue")} className="queue-sheet">
        <div className="rv-head">
          <div>
            <h2>{tr("Render queue")}</h2>
            <p className="sub" role="status">{q.active ? queueSentence(q) + (q.estUsd != null ? tr(" · about ${n} in flight", { n: q.estUsd.toFixed(2) }) : "") : tr("Nothing is rendering right now.")}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
        </div>
        <BatchBar q={q} now={now} />
        {stalled != null && <div className="q-stalled" role="alert">
          <span><b>{tr("Nothing has been sent for")}{" "}{fmtDuration(stalled)}.</b>{" "}{tr("The renders below are only waiting: none has been sent, so nothing has been billed. The part of PULSEFRAME that sends them may have stopped (for example when the app was updated or closed).")}</span>
          <button className="btn small primary" disabled={starting} onClick={start}>{starting ? tr("Starting…") : tr("Start rendering")}</button></div>}
        {empty && <div className="review-empty">{tr("No renders yet. Queue some from a shot, or press “Render all”.")}</div>}
        <div className="queue-list">
          {groups.map(([title, rows]) => rows.length > 0 && (
            <section key={title}>
              <h3 className="perf-h">{title} <span className="dim" style={{ textTransform: "none", letterSpacing: 0 }}>{rows.length}</span></h3>
              <ul className="q-rows">{rows.map((r) => <Row key={r.job.id} row={r} now={now} name={name(r.job.shot_id)} dir={dir} onShow={(s) => { onShow(s); onClose(); }} onChanged={onJob} onError={setErr} />)}</ul>
            </section>))}
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        <div className="rv-foot">
          <span className="dim">{tr("Renders keep going if you close this. Times are estimates from this project's earlier takes.")}</span>
          <label className="q-tell"><input type="checkbox" checked={tell} onChange={(e) => { setTell(e.target.checked); setNotify(e.target.checked); }} />{" "}{tr("Tell me when they finish")}</label>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={() => { onClose(); onReview(); }}>{tr("Open Review")}</button>
        </div>
      </Sheet>
  );
}
