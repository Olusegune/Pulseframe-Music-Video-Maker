import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type AgentConnect, type AgentProposal } from "./api";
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
  if (p.tool === "render_shots") return `Render ${where} on ${p.args.provider ?? "a provider"}${p.args.model ? ` (${p.args.model})` : ""}${p.cost?.usd != null ? `: about $${p.cost.usd.toFixed(2)}` : ""}`;
  if (p.tool === "approve_take") return `Approve a take for ${where}`;
  return `${p.tool.replace(/_/g, " ")} on ${where}`;
}

/** The shell command that adds this project to Claude Code (one line, quoted for the person's shell). */
export const claudeCodeCommand = (c: AgentConnect) =>
  `claude mcp add pulseframe --env PYTHONPATH="${c.engine}" -- "${c.python}" -m pulseframe_analysis.agentapi serve "${c.project}" --actor agent:claude`;

/** How to let an AI program work on this project. Nothing here changes the project: the program can only look and suggest, and a render waits for your Apply and shows its price. */
function ConnectAI({ dir }: { dir: string }) {
  const [c, setC] = useState<AgentConnect | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => { api.agentConnect(dir).then(setC).catch((e) => setNote(errorText(e))); }, [dir]);
  const copy = (text: string, what: string) => { navigator.clipboard?.writeText(text).then(() => setNote(`${what} copied.`), () => setNote("Copy failed; select the text and copy it.")); };
  const check = async () => { setNote("Checking…"); try { await api.agent(dir, "proposals"); setNote("The engine answered: an AI program started the same way will too."); } catch (e) { setNote(errorText(e)); } };
  if (!c) return <p className="dim">{note || "Looking…"}</p>;
  return (
    <div className="ag-connect">
      <p className="dim">An AI program connected here can look at this project, review the cut and suggest changes. It cannot change anything, render or spend money by itself: every change and every render waits here for your Apply, and a render shows its price first.</p>
      {!c.ready && <p className="error-text">The engine was not found on this computer, so nothing can be connected yet.</p>}
      <h4>Claude Desktop</h4>
      <p className="dim">Settings → Developer → Edit Config. Add this inside <code>mcpServers</code> (or use the whole block if there is none), save, and restart Claude.</p>
      <pre className="ag-pre" tabIndex={0}>{c.desktop_config}</pre>
      <button className="btn small" onClick={() => copy(c.desktop_config, "The settings")}>Copy the settings</button>
      <h4>Claude Code</h4>
      <pre className="ag-pre" tabIndex={0}>{claudeCodeCommand(c)}</pre>
      <button className="btn small" onClick={() => copy(claudeCodeCommand(c), "The command")}>Copy the command</button>
      <h4>ChatGPT and other web programs</h4>
      <p className="dim">These cannot start a program on your computer; they need an address on the internet. PULSEFRAME can run a server that answers only on this computer and only to a secret token. Reaching it from the web means you open a tunnel to it yourself, and then anyone with the token can read this project (not change it: they can only suggest). Run this in a terminal, keep it open while you work, and close it when you are done:</p>
      <pre className="ag-pre" tabIndex={0}>{c.http_command}</pre>
      <button className="btn small" onClick={() => copy(c.http_command, "The command")}>Copy the command</button>
      <p className="dim">It prints the address and the token once. Give a tunnel's host name with <code>--allow-host name</code>. Making a film is not offered this way.</p>
      <div style={{ marginTop: 10 }}><button className="btn small" onClick={check}>Check that the engine answers</button> <span className="dim" role="status">{note}</span></div>
    </div>
  );
}

/** The suggestions an AI agent has made. Nothing here has changed the project yet: Apply does it, as one step you can undo. */
export function AgentSheet({ dir, onClose, onChanged, onChat }: { dir: string; onClose: () => void; onChanged?: () => void; onChat?: () => void }) {
  const [list, setList] = useState<AgentProposal[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => { api.agent<{ proposals: AgentProposal[] }>(dir, "proposals").then((r) => setList(r.proposals)).catch((e) => setError(errorText(e))); }, [dir]);
  useEffect(load, [load]);

  const [priced, setPriced] = useState<Record<string, number>>({});          // a render's price, worked out here (the agent has no provider keys)
  const getPrice = async (p: AgentProposal) => {
    setBusy(p.id); setError("");
    try {
      const e = await api.renderEstimate(dir, p.args.shots ?? [], p.args.provider ?? "fal", p.args.model ?? null);
      if (typeof e.usd !== "number") setError("This model's price is not published, so PULSEFRAME cannot say what this would cost. Render it yourself from the Render queue if you want it.");
      else setPriced({ ...priced, [p.id]: e.usd });
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  const answer = async (p: AgentProposal, action: "apply" | "reject") => {
    setBusy(p.id); setError("");
    try {
      // applying a request to render is the confirmation of its price: the token is bound to exactly the shots and provider the request names
      const token = action === "apply" && p.tool === "render_shots"
        ? await api.confirmSpend(dir, p.args.shots ?? [], p.args.provider ?? "fal", p.args.kind === "image" ? "image" : "video") : null;
      await api.agent(dir, action, p.id, token);
      if (action === "apply") onChanged?.();
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); load(); }
  };
  const pending = (list ?? []).filter((p) => p.status === "pending");
  const past = (list ?? []).filter((p) => p.status !== "pending").slice(-5).reverse();
  return (
    <Sheet onDismiss={onClose} label="Agent suggestions">
        <h2>Agent suggestions</h2>
        <p className="sub">An AI agent working on this project can only suggest. Nothing changes until you apply it, and applying is one step you can undo.</p>
        <div className="ag-where">
          <p><b>Where do I talk to it?</b> A connected program such as Claude is talked to in its own window, not here: type there, and what it suggests appears in this list. It cannot be handed pictures or files from there, so add those in Assets.</p>
          {onChat && <p>To type inside PULSEFRAME, use the director chat. It uses the AI brain chosen in Settings. <button className="btn small" onClick={onChat}>Open the director chat</button></p>}
        </div>
        {list && !pending.length && <p className="dim">Nothing is waiting for you.</p>}
        {pending.map((p) => (
          <div key={p.id} className="tw-row ag-row">
            <div><b>{proposalText(p)}</b>{p.reason && <div className="dim">{p.reason}</div>}<div className="dim">from {p.actor}</div></div>
            <button className="btn small" disabled={!!busy} onClick={() => answer(p, "reject")}>Not now</button>
            {p.tool === "render_shots" && p.cost?.usd == null && priced[p.id] == null
              ? <button className="btn small primary" disabled={!!busy} onClick={() => getPrice(p)}>{busy === p.id ? "Working out the price…" : "Show the price"}</button>
              : <button className="btn small primary" disabled={!!busy} onClick={() => answer(p, "apply")}>{busy === p.id ? "Applying…" : p.tool === "render_shots" ? `Render (about $${(p.cost?.usd ?? priced[p.id]).toFixed(2)})` : "Apply"}</button>}
          </div>))}
        <details style={{ marginTop: 12 }}><summary className="dim">Connect an AI program (Claude, ChatGPT, …)</summary><ConnectAI dir={dir} /></details>
        {past.length > 0 && <details style={{ marginTop: 12 }}><summary className="dim">Earlier suggestions</summary>
          {past.map((p) => <div key={p.id} className="dim">{proposalText(p)}: {p.status === "stale" ? "not applied, the shot had changed" : p.status}</div>)}</details>}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </Sheet>
  );
}
