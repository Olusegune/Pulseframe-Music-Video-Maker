import { useCallback, useEffect, useState } from "react";
import { api, errorText, type AgentProposal } from "./api";
import { MODE_LABEL, type FitMode } from "./takeWindowMath";

/** What a proposal would do, in a sentence the filmmaker can answer yes or no to. */
export function proposalText(p: AgentProposal): string {
  const shots = p.args.shots ?? (p.args.shot ? [p.args.shot] : []);
  const where = shots.length === 1 ? shots[0] : `${shots.length} shots (${shots.slice(0, 3).join(", ")}${shots.length > 3 ? "…" : ""})`;
  if (p.tool === "set_take_window" && p.args.fit) {
    const f = p.args.fit;
    const how = f.mode === "window" ? `from ${(f.in_s ?? 0).toFixed(1)} s into its take` : (MODE_LABEL[f.mode as FitMode] ?? f.mode).toLowerCase();
    return `Show ${where} ${how}`;
  }
  if (p.tool === "clear_take_window") return `Show ${where} from the start of its take again`;
  if (p.tool === "approve_take") return `Approve a take for ${where}`;
  return `${p.tool.replace(/_/g, " ")} on ${where}`;
}

/** The suggestions an AI agent has made. Nothing here has changed the project yet: Apply does it, as one step you can undo. */
export function AgentSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [list, setList] = useState<AgentProposal[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => { api.agent<{ proposals: AgentProposal[] }>(dir, "proposals").then((r) => setList(r.proposals)).catch((e) => setError(errorText(e))); }, [dir]);
  useEffect(load, [load]);

  const answer = async (p: AgentProposal, action: "apply" | "reject") => {
    setBusy(p.id); setError("");
    try { await api.agent(dir, action, p.id); if (action === "apply") onChanged?.(); } catch (e) { setError(errorText(e)); } finally { setBusy(""); load(); }
  };
  const pending = (list ?? []).filter((p) => p.status === "pending");
  const past = (list ?? []).filter((p) => p.status !== "pending").slice(-5).reverse();
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass" role="dialog" aria-label="Agent suggestions" onClick={(e) => e.stopPropagation()}>
        <h2>Agent suggestions</h2>
        <p className="sub">An AI agent working on this project can only suggest. Nothing changes until you apply it, and applying is one step you can undo.</p>
        {list && !pending.length && <p className="dim">Nothing is waiting for you.</p>}
        {pending.map((p) => (
          <div key={p.id} className="tw-row ag-row">
            <div><b>{proposalText(p)}</b>{p.reason && <div className="dim">{p.reason}</div>}<div className="dim">from {p.actor}</div></div>
            <button className="btn small" disabled={!!busy} onClick={() => answer(p, "reject")}>Not now</button>
            <button className="btn small primary" disabled={!!busy} onClick={() => answer(p, "apply")}>{busy === p.id ? "Applying…" : "Apply"}</button>
          </div>))}
        {past.length > 0 && <details style={{ marginTop: 12 }}><summary className="dim">Earlier suggestions</summary>
          {past.map((p) => <div key={p.id} className="dim">{proposalText(p)}: {p.status === "stale" ? "not applied, the shot had changed" : p.status}</div>)}</details>}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
