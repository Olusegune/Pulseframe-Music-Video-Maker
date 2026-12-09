import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";

type Step = { id: string; shot: string; kind: string; provider: string; est_usd: number; state: string; attempts: number };
type Batch = { n: number; usd: number; shots: string[]; provider: string; kind: string; first: boolean };
type Run = {
  run: string | null; status?: string; counts?: Record<string, number>; steps?: Step[]; waiting_batch?: Batch | null; needs_a_person?: string[]; stale?: string[]; log?: { t: number; what: string }[];
  money: { charged_usd: number; committed_usd: number; held_usd: number; room_usd: number }; agreement_binding: boolean;
};

type Auto = {
  enabled: boolean; expires: number | null; daily_cap_usd: number; max_batches: number; batches_made: number; spent_today_usd: number; ended: { t: number; why: string } | null;
  now_allowed: { ok: boolean; why: string }; can_authorize: { ok: boolean; why: string }; kinds: string[]; max_hours: number; default_hours: number;
};
export const AUTONOMY_PHRASE = "RUN BY ITSELF";
const TICK_MS = 45_000;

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
  const [auto, setAuto] = useState<Auto | null>(null);
  const [daily, setDaily] = useState("5");
  const [batches, setBatches] = useState("3");
  const [hours, setHours] = useState("2");
  const [typed, setTyped] = useState("");
  const [lastStep, setLastStep] = useState("");
  const stepping = useRef(false);
  const loadAuto = useCallback(() => Promise.resolve().then(() => api.autonomy<Auto>(dir, "status")).then(setAuto).catch(() => {}), [dir]);
  const load = useCallback(() => api.productionRun<Run>(dir, "observe").catch(() => api.productionRun<Run>(dir, "status")).then(setRun).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { void load(); void loadAuto(); }, [load, loadAuto]);
  // While it is switched on AND this sheet is open, take one bounded step now and then. Closing the sheet stops the ticking (the authorization itself stays until it runs out or is halted).
  useEffect(() => {
    if (!auto?.enabled) return;
    const tick = async () => {
      if (stepping.current) return;
      stepping.current = true;
      try {
        const out = await api.autonomy<{ did: string; why: string; batch?: number; usd?: number }>(dir, "step");
        setLastStep(out.did === "queued" ? `Queued batch ${out.batch} (about ${usd(out.usd ?? 0)}) without waiting.` : out.why);
      } catch (e) { setLastStep(errorText(e)); }
      finally { stepping.current = false; void load(); void loadAuto(); }
    };
    const first = setTimeout(() => { void tick(); }, 4000);
    const every = setInterval(() => { void tick(); }, TICK_MS);
    return () => { clearTimeout(first); clearInterval(every); };
  }, [auto?.enabled, dir, load, loadAuto]);
  const allow = async () => {
    setErr(""); setNote("");
    try {
      await api.autonomy(dir, "authorize", { daily_cap_usd: Number(daily), max_batches: Number(batches), hours: Number(hours), confirm: typed });
      setTyped(""); setNote("Allowed. It takes its first step in a few seconds and only while this sheet is open."); await loadAuto();
    } catch (e) { setErr(errorText(e)); }
  };
  const halt = async () => {
    setErr(""); setNote("");
    try { await api.autonomy(dir, "halt", {}); setLastStep(""); setNote("Off. Nothing new will be proposed. Work already with a provider carries on and is still charged."); await load(); await loadAuto(); } catch (e) { setErr(errorText(e)); }
  };
  const act = async (action: Parameters<typeof api.productionRun>[1], data: Record<string, unknown> = {}, said = "") => {
    setErr(""); setNote("");
    try { await api.productionRun(dir, action, data); setNote(said); await load(); } catch (e) { setErr(errorText(e)); }
  };
  const m = run?.money;
  return (
    <Sheet onDismiss={onClose} label="Production run" className="editpass production">
      <h2>Production run</h2>
      <p className="sub">What is left to make, and the money for it. By default nothing here queues or charges anything: a proposed batch only reserves money, and it is queued from the price sheet where you confirm. The one exception is <b>Run by itself</b> below, which is off until you turn it on.</p>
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
      {run?.run && auto && <section aria-label="Run by itself" className="el-quote" style={{ marginTop: 12 }}>
        {auto.enabled ? <>
          <p role="status"><b>Running by itself</b> <span className="dim">· {auto.kinds.map((k) => (k === "image" ? "pictures" : k)).join(" and ")} only · until {new Date((auto.expires ?? 0) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {auto.batches_made} of {auto.max_batches} batches · {usd(auto.spent_today_usd)} of {usd(auto.daily_cap_usd)} today</span></p>
          {lastStep && <p className="dim">{lastStep}</p>}
          <p className="dim">It only takes a step while this sheet is open. Any failure, unknown price, edit to the plan or agreement, or the end of the time turns it off.</p>
          <button className="btn small" onClick={() => void halt()}>Halt now</button>
        </> : <>
          <p><b>Run by itself</b> <span className="dim">· off</span></p>
          {auto.ended && <p className="dim" role="status">It stopped: {auto.ended.why}</p>}
          <p className="dim">You can let a few batches of <b>pictures</b> go on their own, after you have approved the first batch yourself. It stays inside your signed agreement and the limits below, never retries, and turns itself off at the first sign of trouble. Videos always wait for you.</p>
          <div className="br-add" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            <label className="br-field">Most to spend a day ($)<input inputMode="decimal" value={daily} onChange={(e) => setDaily(e.target.value)} /></label>
            <label className="br-field">Batches<input inputMode="numeric" value={batches} onChange={(e) => setBatches(e.target.value)} /></label>
            <label className="br-field">Hours (up to {auto.max_hours})<input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
          </div>
          {!auto.can_authorize.ok && <p className="dim" role="status">{auto.can_authorize.why}</p>}
          <label className="br-field" style={{ marginTop: 8 }}>Type {AUTONOMY_PHRASE} to allow it
            <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={`Type ${AUTONOMY_PHRASE} to allow it`} autoComplete="off" spellCheck={false} /></label>
          <button className="btn small" disabled={!auto.can_authorize.ok || typed !== AUTONOMY_PHRASE} onClick={() => void allow()}>Allow it</button>
        </>}
      </section>}
      <div className="sheet-actions"><button className="btn primary" onClick={onClose}>Done</button></div>
    </Sheet>
  );
}
