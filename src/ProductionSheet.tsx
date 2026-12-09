import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";

type Step = { id: string; shot: string; kind: string; provider: string; est_usd: number; state: string; attempts: number };
type Batch = { n: number; usd: number; shots: string[]; provider: string; kind: string; first: boolean };
type Run = {
  run: string | null; status?: string; counts?: Record<string, number>; steps?: Step[]; waiting_batch?: Batch | null; needs_a_person?: string[]; stale?: string[]; log?: { t: number; what: string }[];
  money: { charged_usd: number; committed_usd: number; held_usd: number; room_usd: number }; agreement_binding: boolean;
};

const WORDS: Record<string, string> = { planned: "to do", awaiting_approval: "waiting for you", queued: "queued", done: "done", escalated: "needs you", uncertain: "needs you (send not confirmed)" };
const usd = (n: number) => `$${n.toFixed(2)}`;

/**
 * The supervised production run. It shows what is left to make, the money (spent, committed, held, room) and the one batch waiting for your answer. Nothing here queues or charges: a proposed batch
 * only reserves money. Pause stops new proposals; work already sent to a provider carries on and is still charged.
 */
export function ProductionSheet({ dir, onClose }: { dir: string; onClose: () => void }) {
  const [run, setRun] = useState<Run | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(() => api.productionRun<Run>(dir, "observe").catch(() => api.productionRun<Run>(dir, "status")).then(setRun).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { void load(); }, [load]);
  const act = async (action: Parameters<typeof api.productionRun>[1], data: Record<string, unknown> = {}, said = "") => {
    setErr(""); setNote("");
    try { await api.productionRun(dir, action, data); setNote(said); await load(); } catch (e) { setErr(errorText(e)); }
  };
  const m = run?.money;
  return (
    <Sheet onDismiss={onClose} label="Production run" className="editpass production">
      <h2>Production run</h2>
      <p className="sub">What is left to make, and the money for it. Nothing here queues or charges anything: a proposed batch only reserves money, and it is queued from the price sheet where you confirm.</p>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <p className="dim" role="status">{note}</p>}
      {m && <p role="group" aria-label="Money"><b>Room {usd(m.room_usd)}</b> <span className="dim">· spent or queued {usd(m.committed_usd)} · held for the next batch {usd(m.held_usd)}{run?.agreement_binding ? "" : " · no signed agreement yet"}</span></p>}
      {run && !run.run && <>
        <p className="dim">No run yet. A run is made from the coverage plan once a production agreement is signed.</p>
        <button className="btn small" disabled={!run.agreement_binding} onClick={() => act("plan", {}, "Planned.")}>Plan the run</button>
      </>}
      {run?.run && <>
        <p><b>{run.status}</b> <span className="dim">· {Object.entries(run.counts ?? {}).map(([k, v]) => `${v} ${WORDS[k] ?? k}`).join(", ")}</span></p>
        {!!run.stale?.length && <div className="error-text" role="alert">{run.stale.join(" ")} Stop this run and plan again.</div>}
        {!!run.needs_a_person?.length && <div role="alert" className="error-text"><b>Needs you:</b> {run.needs_a_person.join("; ")}</div>}
        {run.waiting_batch && <div role="group" aria-label="Waiting batch" className="el-quote">
          <p><b>Batch {run.waiting_batch.n} is waiting for you:</b> {run.waiting_batch.shots.join(", ")} on {run.waiting_batch.provider} ({run.waiting_batch.kind}), {usd(run.waiting_batch.usd)} held{run.waiting_batch.first ? ". This is the first batch the agreement asks you to check." : "."}</p>
          <p className="dim">To go ahead, queue these shots from the Studio's price sheet and confirm the price there. This sheet does not queue anything; once every shot has its job the run notices by itself.</p>
          <button className="btn ghost small" onClick={() => act("decline", { batch: run.waiting_batch!.n }, "Declined. The money is released.")}>Decline and release the money</button>
        </div>}
        <ul className="dim">{(run.steps ?? []).map((s) => <li key={s.id}>{s.shot}: {WORDS[s.state] ?? s.state} <span>({s.kind} on {s.provider}, about {usd(s.est_usd)}{s.attempts ? `, tried ${s.attempts}` : ""})</span></li>)}</ul>
        <p>
          {run.status === "active" && <><button className="btn small" disabled={!!run.waiting_batch} onClick={() => act("propose", {}, "A batch is reserved and waiting for you.")}>Propose the next batch</button>{" "}
            <button className="btn small ghost" onClick={() => act("pause", {}, "Paused: no new batch. Work already sent carries on and is still charged.")}>Pause</button>{" "}</>}
          {run.status === "paused" && <button className="btn small" onClick={() => act("resume")}>Resume</button>}
          {(run.status === "active" || run.status === "paused") && <button className="btn small ghost" onClick={() => act("stop", {}, "Stopped. A waiting batch was declined; queued work is not touched.")}>Stop the run</button>}
        </p>
      </>}
      <div className="sheet-actions"><button className="btn primary" onClick={onClose}>Done</button></div>
    </Sheet>
  );
}
