import { useEffect, useState } from "react";
import { api, errorText } from "./api";
import { Fold } from "./Fold";

export type LockModel = { provider: string; model: string; label: string };
export type PictureLockStatus = {
  policy: "locked" | "controlled" | "adaptive"; policies: { id: string; label: string; blurb: string }[];
  baseline: { provider: string; model: string; source: "pin" | "history" } | null; baseline_label: string | null;
  overrides: (LockModel & { level: "shot" | "scene" | "asset"; id: string })[]; allowed: LockModel[];
};
type ModelRow = { label: string; provider: string; model: string };
type HistoryRow = { id: string; shot: string; kind: string; label: string; state: string; created: number; cost: number | null; origin: string; lock: string | null; changed_model: boolean; changed_from: string | null; rejected: boolean };
type History = { rows: HistoryRow[]; total: number; changes: number; duplicates: { shot: string; kind: string; label: string; jobs: string[]; cost: number | null }[] };

/** The picture-model lock: one model draws every picture, and the exceptions are listed here because a person made them. */
export function PictureLock({ dir, lock, onChanged }: { dir: string; lock: PictureLockStatus; onChanged: () => Promise<void> }) {
  const [models, setModels] = useState<ModelRow[]>([]);
  const [err, setErr] = useState("");
  const [level, setLevel] = useState<"shot" | "scene" | "asset">("shot");
  const [target, setTarget] = useState("");
  const [pick, setPick] = useState("");
  useEffect(() => { api.routing<{ image: ModelRow[] }>(dir, "models").then((m) => setModels(m.image)).catch(() => {}); }, [dir]);
  const set = async (data: Record<string, unknown>) => {
    setErr("");
    try { await api.routing(dir, "set", data); await onChanged(); } catch (e) { setErr(errorText(e)); }
  };
  const chosen = models.find((m) => `${m.provider}|${m.model}` === pick);
  const cur = lock.policies.find((p) => p.id === lock.policy) ?? lock.policies[0];
  return (
    <Fold id="picture-lock" title="Picture look lock" hint={`${cur.label}${lock.baseline_label ? ` · ${lock.baseline_label}` : ""}`}>
      <div className="plock">
        <p className="dim">Two picture models draw the same character differently. The lock keeps every picture on one model so the look stays the same. It only refuses; it never switches a model or spends money by itself.</p>
        <div role="radiogroup" aria-label="Picture model policy" className="plock-pol">
          {lock.policies.map((p) => (
            <button key={p.id} role="radio" aria-checked={lock.policy === p.id} className={`preset ${lock.policy === p.id ? "on" : ""}`} onClick={() => set({ image_policy: p.id })}>
              <span className="pl">{p.label}</span><span className="pu">{p.blurb}</span>
            </button>))}
        </div>
        <p className="plock-base">{lock.baseline
          ? <>Pictures are made with <b>{lock.baseline_label}</b> ({lock.baseline.source === "pin" ? "the model you chose for keyframes" : "the model that has made most of this project's pictures"}).</>
          : "No picture has been made yet: the first one sets the model."}</p>
        {lock.policy === "controlled" && <div>
          <b>Also allowed</b>
          {lock.allowed.length === 0 && <span className="dim"> none yet</span>}
          <ul className="plock-list">{lock.allowed.map((a) => <li key={a.provider + a.model}>{a.label} <button className="link" onClick={() => set({ image_allow: { provider: a.provider, model: a.model, clear: true } })}>Stop allowing</button></li>)}</ul>
        </div>}
        <div>
          <b>Exceptions you made</b>
          {lock.overrides.length === 0 && <span className="dim"> none</span>}
          <ul className="plock-list">{lock.overrides.map((o) => (
            <li key={o.level + o.id}>{o.level} {o.id}: {o.label} <button className="link" aria-label={`Stop the exception for ${o.level} ${o.id}`} onClick={() => set({ image_override: { level: o.level, id: o.id, clear: true } })}>Stop allowing</button></li>))}</ul>
        </div>
        {lock.policy !== "adaptive" && <div className="plock-add">
          <label className="dim" htmlFor="plock-level">Allow another model for</label>
          <select id="plock-level" className="text-input" value={level} onChange={(e) => setLevel(e.target.value as "shot" | "scene" | "asset")}>
            <option value="shot">a shot</option><option value="scene">a scene</option><option value="asset">an asset</option>
          </select>
          <input className="text-input" aria-label="Which one" placeholder={level === "scene" ? "scene number" : level === "shot" ? "S01-04" : "asset id"} value={target} onChange={(e) => setTarget(e.target.value)} />
          <select aria-label="Model" className="text-input" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Choose a model</option>
            {models.map((m) => <option key={m.provider + m.model} value={`${m.provider}|${m.model}`}>{m.label} · {m.provider}</option>)}
          </select>
          <button className="btn small" disabled={!target.trim() || !chosen} onClick={() => chosen && set({ image_override: { level, id: target.trim(), provider: chosen.provider, model: chosen.model } }).then(() => setTarget(""))}>Allow</button>
          {lock.policy === "controlled" && <button className="btn small" disabled={!chosen} onClick={() => chosen && set({ image_allow: { provider: chosen.provider, model: chosen.model } })}>Allow everywhere</button>}
        </div>}
        {err && <div className="error-text">{err}</div>}
        <GenerationHistory dir={dir} />
      </div>
    </Fold>);
}

/** Every picture and video asked for, newest first: which model, who asked, and what the lock decided. Read from the project; nothing here changes it. */
export function GenerationHistory({ dir }: { dir: string }) {
  const [h, setH] = useState<History | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) api.routing<History>(dir, "history", { limit: 60 }).then(setH).catch(() => {}); }, [dir, open]);
  return (
    <details className="plock-hist" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>Generation history</summary>
      {!h ? <p className="dim">Loading…</p> : <>
        <p className="dim">{h.total} request{h.total === 1 ? "" : "s"}{h.changes ? `, ${h.changes} that used a different model from the one before for the same shot` : ", none that changed model"}.</p>
        {h.duplicates.length > 0 && <div className="guard warn" role="status"><b>Possible double charge</b>
          <ul>{h.duplicates.map((d) => <li key={d.jobs.join()}>{d.kind} for {d.shot} on {d.label} was made twice within minutes{d.cost ? ` ($${d.cost.toFixed(2)} in all)` : ""}.</li>)}</ul></div>}
        <table className="plock-table"><thead><tr><th>When</th><th>Shot</th><th>What</th><th>Model</th><th>Asked by</th><th>State</th></tr></thead>
          <tbody>{h.rows.map((r) => (
            <tr key={r.id} className={r.changed_model ? "changed" : ""}>
              <td>{r.created ? new Date(r.created * 1000).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : ""}</td>
              <td>{r.shot}</td><td>{r.kind}</td>
              <td>{r.label}{r.changed_model ? <span className="dim"> · changed{r.changed_from ? ` from ${r.changed_from}` : ""}</span> : null}</td>
              <td>{r.origin}</td><td>{r.state}{r.rejected ? " (rejected)" : ""}</td>
            </tr>))}</tbody></table></>}
    </details>);
}
