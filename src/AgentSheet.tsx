import { t } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type AgentConnect } from "./api";
import { proposalText, SuggestionCard, useSuggestions } from "./Suggestions";

export { proposalText };

/** The shell command that adds this project to Claude Code (one line, quoted for the person's shell). */
export const claudeCodeCommand = (c: AgentConnect) =>
  `claude mcp add pulseframe --env PYTHONPATH="${c.engine}" -- "${c.python}" -m pulseframe_analysis.agentapi serve "${c.project}" --actor agent:claude`;

/** How to let an AI program work on this project. Nothing here changes the project: the program can only look and suggest, and a render waits for your Apply and shows its price. */
function ConnectAI({ dir }: { dir: string }) {
  const [c, setC] = useState<AgentConnect | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => { api.agentConnect(dir).then(setC).catch((e) => setNote(errorText(e))); }, [dir]);
  const copy = (text: string, what: string) => { navigator.clipboard?.writeText(text).then(() => setNote(t("{what} copied.", { what: what })), () => setNote(t("Copy failed; select the text and copy it."))); };
  const check = async () => { setNote(t("Checking…")); try { await api.agent(dir, "proposals"); setNote(t("The engine answered: an AI program started the same way will too.")); } catch (e) { setNote(errorText(e)); } };
  if (!c) return <p className="dim">{note || t("Looking…")}</p>;
  return (
    <div className="ag-connect">
      <p className="dim">{t("An AI program connected here can look at this project, review the cut and suggest changes. It cannot change anything, render or spend money by itself: every change and every render waits here for your Apply, and a render shows its price first.")}</p>
      {!c.ready && <p className="error-text">{t("The engine was not found on this computer, so nothing can be connected yet.")}</p>}
      <h4>{t("Claude Desktop")}</h4>
      <p className="dim">{t("Settings → Developer → Edit Config. Add this inside")}{" "}<code>mcpServers</code>{" "}{t("(or use the whole block if there is none), save, and restart Claude.")}</p>
      <pre className="ag-pre" tabIndex={0}>{c.desktop_config}</pre>
      <button className="btn small" onClick={() => copy(c.desktop_config, t("The settings"))}>{t("Copy the settings")}</button>
      <h4>{t("Claude Code")}</h4>
      <pre className="ag-pre" tabIndex={0}>{claudeCodeCommand(c)}</pre>
      <button className="btn small" onClick={() => copy(claudeCodeCommand(c), t("The command"))}>{t("Copy the command")}</button>
      <h4>{t("ChatGPT and other web programs")}</h4>
      <p className="dim">{t("These cannot start a program on your computer; they need an address on the internet. PULSEFRAME can run a server that answers only on this computer and only to a secret token. Reaching it from the web means you open a tunnel to it yourself, and then anyone with the token can read this project (not change it: they can only suggest). Run this in a terminal, keep it open while you work, and close it when you are done:")}</p>
      <pre className="ag-pre" tabIndex={0}>{c.http_command}</pre>
      <button className="btn small" onClick={() => copy(c.http_command, t("The command"))}>{t("Copy the command")}</button>
      <p className="dim">{t("It prints the address and the token once. Give a tunnel's host name with")}{" "}<code>--allow-host name</code>{t(". Making a film is not offered this way.")}</p>
      <div style={{ marginTop: 10 }}><button className="btn small" onClick={check}>{t("Check that the engine answers")}</button> <span className="dim" role="status">{note}</span></div>
    </div>
  );
}

/** The suggestions an AI agent has made. Nothing here has changed the project yet: Apply does it, as one step you can undo. */
export function AgentSheet({ dir, onClose, onChanged, onChat }: { dir: string; onClose: () => void; onChanged?: () => void; onChat?: () => void }) {
  const sug = useSuggestions(dir, onChanged);
  const { list, error } = sug;
  const pending = (list ?? []).filter((p) => p.status === "pending");
  const past = (list ?? []).filter((p) => p.status !== "pending").slice(-5).reverse();
  return (
    <Sheet onDismiss={onClose} label={t("Agent suggestions")}>
        <h2>{t("Agent suggestions")}</h2>
        <p className="sub">{t("An AI agent working on this project can only suggest. Nothing changes until you apply it, and applying is one step you can undo.")}</p>
        {pending.map((p) => <SuggestionCard key={p.id} p={p} s={sug} dir={dir} />)}
        <div className="ag-where">
          <p><b>{t("Where do I talk to it?")}</b>{" "}{t("A connected program such as Claude is talked to in its own window, not here: type there, and what it suggests appears in this list. It cannot be handed pictures or files from there, so add those in Assets.")}</p>
          {onChat && <p>{t("To type inside PULSEFRAME, use Ask the director, the panel on the right. It uses the AI brain chosen in Settings.")}{" "}<button className="btn small" onClick={onChat}>{t("Open the panel")}</button></p>}
        </div>
        <p className="dim"><button className="link" onClick={() => { onClose(); window.dispatchEvent(new Event("pf-open-governance")); }}>{t("What every AI part may do, and what it has done")}</button></p>
        {list && !pending.length && <p className="dim">{t("Nothing is waiting for you.")}</p>}
        <details style={{ marginTop: 12 }}><summary className="dim">{t("Connect an AI program (Claude, ChatGPT, …)")}</summary><ConnectAI dir={dir} /></details>
        {past.length > 0 && <details style={{ marginTop: 12 }}><summary className="dim">{t("Earlier suggestions")}</summary>
          {past.map((p) => <div key={p.id} className="dim">{proposalText(p)}: {p.status === "stale" ? t("not applied, the shot had changed") : p.status}</div>)}</details>}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" onClick={onClose}>{t("Close")}</button></div>
      </Sheet>
  );
}
