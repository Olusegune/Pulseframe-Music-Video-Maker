import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type KeyStatus, type ProviderStatus } from "./api";
import { Check, Close } from "./icons";

const PROVIDERS: { id: keyof KeyStatus; name: string; purpose: string }[] = [
  { id: "openai", name: "OpenAI", purpose: "Director Engine: treatment, shot planning and direction" },
  { id: "fal", name: "fal.ai", purpose: "Video and image rendering" },
  { id: "kie", name: "Kie.ai", purpose: "Video and image rendering" },
  { id: "google", name: "Google Gemini", purpose: "Veo video and Nano Banana images, direct from Google" },
];

/** Keys go straight to the Windows Credential Manager / macOS Keychain; they never touch project files. */
export function Settings({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<KeyStatus>({ openai: false, fal: false, kie: false, google: false });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});

  const refresh = () => api.keyStatus().then((k) => { setStatus(k); window.dispatchEvent(new Event("pf-keys-changed")); });
  useEffect(() => { refresh(); }, []);

  const save = async (id: string) => {
    try {
      await api.setKey(id, draft[id] ?? "");
      setDraft((d) => ({ ...d, [id]: "" }));
      setMsg((m) => ({ ...m, [id]: "" }));
      refresh();
    } catch (e) { setMsg((m) => ({ ...m, [id]: errorText(e) })); }
  };
  const remove = async (id: string) => { await api.deleteKey(id); refresh(); };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass" role="dialog" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div>
            <h2>Connections</h2>
            <p className="sub">Keys are stored securely by Windows, never in your projects.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Close /></button>
        </div>
        {PROVIDERS.map((p) => (
          <div className="field" key={p.id}>
            <label htmlFor={`k-${p.id}`} style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{p.name} <span className="opt">{p.purpose}</span></span>
              {status[p.id] ? <span className="status-ok"><Check size={14} /> Connected</span> : <span className="status-missing">Not connected</span>}
            </label>
            <div className="key-row">
              <input id={`k-${p.id}`} type="password" autoComplete="off" spellCheck={false} className="text-input"
                     placeholder={status[p.id] ? "Replace key…" : "Paste your API key"}
                     value={draft[p.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                     onKeyDown={(e) => e.key === "Enter" && save(p.id)} />
              <button className="btn primary" onClick={() => save(p.id)} disabled={!(draft[p.id] ?? "").trim()}>Save</button>
              {status[p.id] && <button className="btn ghost" onClick={() => remove(p.id)}>Remove</button>}
            </div>
            {msg[p.id] && <div className="error-text">{msg[p.id]}</div>}
          </div>
        ))}
        <ComfyPanel />
        <ProviderOverview keys={status} />
      </div>
    </div>
  );
}

/** Local rendering with your own ComfyUI workflows: no key, no per-render charge. */
function ComfyPanel() {
  const [c, setC] = useState<ProviderStatus["comfyui"] | null>(null);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (action: "status" | "comfy_config" | "comfy_add" | "comfy_remove", data: Record<string, unknown> = {}) => {
    setBusy(true); setErr("");
    try {
      const r = await api.providers(action, data);
      const next = "providers" in r ? r.comfyui : r;
      setC(next); setUrl((u) => u || next.url);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  useEffect(() => { run("status"); }, []);
  const add = async () => {
    const f = await open({ filters: [{ name: "ComfyUI workflow (API format)", extensions: ["json"] }] });
    if (typeof f === "string") run("comfy_add", { path: f });
  };
  return (
    <div className="field comfy-panel">
      <label style={{ display: "flex", justifyContent: "space-between" }}>
        <span>ComfyUI <span className="opt">Render on your own GPU with your own workflows · no charge</span></span>
        {c?.connected ? <span className="status-ok"><Check size={14} /> Running{c.device ? ` · ${c.device}` : ""}</span> :
          <span className="status-missing">{c ? "Not running" : "Checking…"}</span>}
      </label>
      <div className="key-row">
        <input className="text-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:8188" spellCheck={false} />
        <button className="btn" disabled={busy} onClick={() => run("comfy_config", { url })}>{busy ? "Checking…" : "Connect"}</button>
      </div>
      {c && !c.connected && <div className="dim" style={{ marginTop: 4 }}>Start ComfyUI, then click Connect.</div>}
      <div className="comfy-flows">
        {c?.workflows.map((w) => (
          <div key={w.model} className="comfy-flow">
            <span><b>{w.title}</b> <span className="dim">· {w.kind} · {w.placeholders.length ? w.placeholders.map((p) => `{{${p}}}`).join(" ") : "auto-wired"}</span></span>
            <button className="btn ghost small" onClick={() => run("comfy_remove", { model: w.model })}>Remove</button>
          </div>
        ))}
        <button className="btn small" onClick={add}>Add workflow…</button>
        <p className="dim" style={{ marginTop: 6 }}>In ComfyUI, export your workflow with <b>Export (API)</b>. Type <code>{"{{prompt}}"}</code>,{" "}
          <code>{"{{image}}"}</code>, <code>{"{{seed}}"}</code>, <code>{"{{width}}"}</code>, <code>{"{{height}}"}</code> or <code>{"{{frames}}"}</code> into
          any field you want PULSEFRAME to fill. Without them, the prompt goes into the positive text node and the start frame into the first Load Image node.</p>
      </div>
      {err && <div className="error-text">{err}</div>}
    </div>
  );
}

/** Which model families each provider carries, and which were confirmed with a real render. */
function ProviderOverview({ keys }: { keys: KeyStatus }) {
  const [s, setS] = useState<ProviderStatus | null>(null);
  useEffect(() => { api.providers("status").then((r) => { if ("providers" in r) setS(r); }).catch(() => {}); }, [keys]);
  if (!s) return null;
  return (
    <div className="field">
      <label>Models by provider</label>
      <table className="prov-table"><tbody>
        {s.providers.map((p) => (
          <tr key={p.provider}>
            <td><b>{p.name}</b><br /><span className={p.connected ? "status-ok" : "status-missing"}>{p.connected ? "Connected" : "Not connected"}</span></td>
            <td>{p.families.join(" · ") || (p.provider === "comfyui" ? "Your workflows" : "")}
              <div className="dim">{p.verified.length ? `Tested with a real render: ${p.verified.length} model${p.verified.length > 1 ? "s" : ""}` : "Not yet tested with a real render"}</div></td>
          </tr>
        ))}
      </tbody></table>
      <p className="dim">Other models appear in Director Mode. Models not yet tested with a real render are checked against the provider's published inputs only.</p>
    </div>
  );
}
