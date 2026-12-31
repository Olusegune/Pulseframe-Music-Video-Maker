import { lightChoice, lightOn, setLightChoice, hwChoice, setHwChoice, type LightChoice } from "./lightmode";
import { LANGUAGES, language, setLanguage, t as tr } from "./i18n";
import { UpdateRow } from "./Updates";
import { Sheet } from "./Sheet";
import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, type Diagnosis, errorText, type Brain, type KeyStatus, type ProviderStatus } from "./api";
import { LocalModelsPanel } from "./Routing";
import { ComfyInstallCard } from "./ComfyInstall";
import { savedScale, setScale, UI_SCALES } from "./uiScale";
import { Check, Close } from "./icons";

const PROVIDERS: { id: keyof KeyStatus; name: string; purpose: string }[] = [
  { id: "fal", name: "fal.ai", purpose: tr("Video, images and upscaling · dependable: a good first key") },
  { id: "kie", name: "Kie.ai", purpose: tr("Video, images and upscaling · lowest prices, but jobs fail or stall more often") },
  { id: "anthropic", name: "Claude", purpose: "Anthropic's Claude plans, directs, chats and reviews your takes (pick it under AI brain)" },
  { id: "openai", name: "OpenAI", purpose: tr("Director Engine: treatment, shot planning and direction") },
  { id: "openrouter", name: "OpenRouter", purpose: tr("One key for hundreds of cheaper AI models for planning, directing and reviews (pick it under AI brain)") },
  { id: "google", name: "Google Gemini", purpose: tr("Veo video and Nano Banana images, direct from Google; also an AI brain choice (paid per use)") },
  { id: "elevenlabs", name: "ElevenLabs", purpose: tr("Voices for spoken scenes, and songs from Eleven Music") },
  { id: "topaz", name: "Topaz Labs", purpose: tr("Upscaling with your own Topaz credits (Kie and fal can do it without this)") },
];

/** Keys go straight to the Windows Credential Manager / macOS Keychain; they never touch project files. */
export function Settings({ onClose, onHelp }: { onClose: () => void; onHelp?: () => void }) {
  const [status, setStatus] = useState<KeyStatus>({ openai: false, fal: false, kie: false, google: false, elevenlabs: false, openrouter: false, anthropic: false });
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

  const [tab, setTab] = useState<SettingsTab>("accounts");   // always opens on Accounts: that is where "add your key in Settings" leads
  const pick = (t: SettingsTab) => setTab(t);
  const onTabKey = (e: ReactKeyboardEvent) => {
    const i = SETTINGS_TABS.findIndex((t) => t.id === tab);
    const to = e.key === "ArrowRight" ? (i + 1) % SETTINGS_TABS.length : e.key === "ArrowLeft" ? (i + SETTINGS_TABS.length - 1) % SETTINGS_TABS.length
      : e.key === "Home" ? 0 : e.key === "End" ? SETTINGS_TABS.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); pick(SETTINGS_TABS[to].id);
    document.getElementById(`settings-tab-${SETTINGS_TABS[to].id}`)?.focus();
  };
  const keyField = (p: (typeof PROVIDERS)[number]) => (
    <div className="field" key={p.id}>
      <label htmlFor={`k-${p.id}`} style={{ display: "flex", justifyContent: "space-between" }}>
        <span>{p.name} <span className="opt">{p.purpose}</span></span>
        {status[p.id] ? <span className="status-ok"><Check size={14} />{" "}{tr("Connected")}</span> : <span className="status-missing">{tr("Not connected")}</span>}
      </label>
      <div className="key-row">
        <input id={`k-${p.id}`} type="password" autoComplete="off" spellCheck={false} className="text-input"
               placeholder={status[p.id] ? tr("Replace key…") : tr("Paste your API key")}
               value={draft[p.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value }))}
               onKeyDown={(e) => e.key === "Enter" && save(p.id)} />
        <button className="btn primary" onClick={() => save(p.id)} disabled={!(draft[p.id] ?? "").trim()}>{tr("Save")}</button>
        {status[p.id] && <button className="btn ghost" onClick={() => remove(p.id)}>{tr("Remove")}</button>}
      </div>
      {msg[p.id] && <div className="error-text">{msg[p.id]}</div>}
    </div>
  );
  const need = keyNeeds(status);

  return (
    <Sheet onDismiss={onClose} label={tr("Settings")} overlayClass="settings-overlay" className="settings-sheet">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div>
            <h2>{tr("Settings")}</h2>
            <p className="sub">{tr("Your accounts, the AI that plans your film, this computer and updates.")}</p>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {onHelp && <button className="btn ghost sm" onClick={onHelp} title={tr("The user guide (F1)")}>{tr("Documentation")}</button>}
            <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><Close /></button>
          </div>
        </div>
        <div className="settings-tabs" role="tablist" aria-label={tr("Settings sections")} onKeyDown={onTabKey}>
          {SETTINGS_TABS.map((t) => (
            <button key={t.id} id={`settings-tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`settings-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
                    className={tab === t.id ? "on" : ""} onClick={() => pick(t.id)}>{t.label}</button>))}
        </div>
        <div id={`settings-panel-${tab}`} role="tabpanel" aria-labelledby={`settings-tab-${tab}`} className="settings-panel">
          {tab === "accounts" && <>
            <div className="key-guide" role="note">
              <b>{tr("How many keys do you need?")}</b>
              <p>{KEY_GUIDE}</p>
              <ul className="key-need">
                <li className={need.render.length ? "ok" : ""}>{need.render.length ? <Check size={14} /> : <span className="dot" />}{" "}{tr("Pictures and video:")}{" "}{need.render.length ? tr("{n} connected", { n: need.render.join(", ") }) : tr("no key yet")}</li>
                <li className={need.plan.length ? "ok" : ""}>{need.plan.length ? <Check size={14} /> : <span className="dot" />}{" "}{tr("Planning your film:")}{" "}{need.plan.length ? tr("{n} connected", { n: need.plan.join(", ") }) : tr("no key yet, or use a free AI on this computer")}</li>
              </ul>
            </div>
            <p className="dim key-store">{tr("Keys are kept in your computer's credential store (Windows Credential Manager, macOS Keychain), never in your projects.")}</p>
            {KEY_GROUPS.map((g) => (
              <section key={g.title} className="key-group" aria-label={g.title}>
                <h3>{g.title} <span className="dim">{g.note}</span></h3>
                {PROVIDERS.filter((p) => g.ids.includes(p.id)).map(keyField)}
              </section>))}
            <ProviderOverview keys={status} />
            <Diagnostics keys={status} />
          </>}
          {tab === "brain" && <BrainPanel openaiKey={status.openai} openrouterKey={!!status.openrouter} googleKey={!!status.google} claudeKey={!!status.anthropic} />}
          {tab === "computer" && <>
            <Language />
            <LightMode />
            <InterfaceSize />
            <OpeningPicture />
            <ComfyPanel />
            <LocalModelsPanel />
          </>}
          {tab === "updates" && <UpdateRow />}
        </div>
      </Sheet>
  );
}

/** Which language the screens are shown in. Choosing one reloads the app. */
/** Calmer screens for modest computers (lightmode.ts). */
function LightMode() {
  const [choice, setChoice] = useState<LightChoice>(lightChoice);
  const pick = (c: LightChoice) => { setLightChoice(c); setChoice(c); };
  const [hw, setHw] = useState<LightChoice>(hwChoice);
  const pickHw = (c: LightChoice) => { setHwChoice(c); setHw(c); };
  const names: [LightChoice, string][] = [["auto", tr("Automatic")], ["on", tr("On")], ["off", tr("Off")]];
  return (
    <section className="key-group" aria-label={tr("Light mode")}>
      <h3>{tr("Light mode")} <span className="dim">{lightOn() ? tr("Light mode is on.") : tr("Light mode is off.")}</span></h3>
      <p className="dim">{tr("Calmer screens for laptops and older computers. Automatic turns it on when the computer has little memory or few processor cores.")}</p>
      <div role="group" aria-label={tr("Light mode")} style={{ display: "flex", gap: 8 }}>
        {names.map(([id, name]) => <button key={id} className={choice === id ? "btn primary" : "btn ghost"} aria-pressed={choice === id} onClick={() => pick(id)}>{name}</button>)}
      </div>
      <p className="dim" style={{ marginTop: 12 }}>{tr("Faster export uses this computer's video chip. The file is a little larger. Automatic turns it on with Light mode.")}</p>
      <div role="group" aria-label={tr("Faster export")} style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span>{tr("Faster export")}</span>
        {names.map(([id, name]) => <button key={id} className={hw === id ? "btn primary" : "btn ghost"} aria-pressed={hw === id} onClick={() => pickHw(id)}>{name}</button>)}
      </div>
    </section>
  );
}

function Language() {
  return (
    <section className="key-group" aria-label={tr("Language")}>
      <h3>{tr("Language")} <span className="dim">{tr("The app reloads. Some text is still in English.")}</span></h3>
      <select className="text-input" aria-label={tr("Language")} value={language()} onChange={(e) => setLanguage(e.target.value)}>
        {LANGUAGES.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}</option>)}
      </select>
    </section>
  );
}

/** Which opening screen to show. The splash window reads the same stored choice. */
function OpeningPicture() {
  const [pin, setPin] = useState(() => { try { return localStorage.getItem("pf-splash-pin") ?? ""; } catch { return ""; } });
  const choose = (v: string) => { setPin(v); try { if (v) localStorage.setItem("pf-splash-pin", v); else localStorage.removeItem("pf-splash-pin"); } catch { /* the choice lasts only for this window */ } };
  return (
    <section className="key-group" aria-label={tr("Opening picture")}>
      <h3>{tr("Opening picture")}{" "}<span className="dim">{tr("shown while PULSEFRAME starts")}</span></h3>
      <select className="text-input" aria-label={tr("Opening picture")} value={pin} onChange={(e) => choose(e.target.value)}>
        <option value="">{tr("Take turns")}</option>
        <option value="studio">{tr("Direct music into motion")}</option>
        <option value="classic">{tr("From song to screen")}</option>
      </select>
    </section>
  );
}

export type SettingsTab = "accounts" | "brain" | "computer" | "updates";
export const SETTINGS_TABS: { id: SettingsTab; label: string }[] = [
  { id: "accounts", label: tr("Accounts") }, { id: "brain", label: tr("AI brain") }, { id: "computer", label: tr("This computer") }, { id: "updates", label: tr("Updates") },
];

/** The keys, in the order a beginner needs them: something to make pictures and video, something to plan the film, then the optional extras. */
export const KEY_GROUPS: { title: string; note: string; ids: (keyof KeyStatus)[] }[] = [
  { title: tr("To make pictures and video"), note: tr("at least one"), ids: ["fal", "kie", "google"] },
  { title: tr("To plan and direct your film"), note: tr("at least one, unless a free AI runs on this computer"), ids: ["anthropic", "openai", "openrouter"] },
  { title: tr("Optional"), note: tr("voices, songs and your own Topaz upscaling"), ids: ["elevenlabs", "topaz"] },
];

export const KEY_GUIDE = tr("Most people need two keys: one to make the pictures and video (fal.ai is the dependable first choice; Kie.ai is cheaper) and one for the AI that plans the film (OpenRouter costs little; Claude and OpenAI cost more and plan best). ")
  + tr("A single Google Gemini key can do both. ElevenLabs is only for voices and songs. If you run ComfyUI and a free AI on this computer you need none (see the AI brain and This computer tabs). ")
  + tr("Nothing is charged without showing you the price first.");

/** Which of the keys that matter for a first film are connected: what makes pictures and video, and what plans the film (Google does both). */
export function keyNeeds(s: KeyStatus): { render: string[]; plan: string[] } {
  const names = (ids: (keyof KeyStatus)[]) => ids.filter((i) => s[i]).map((i) => PROVIDERS.find((p) => p.id === i)!.name);
  return { render: names(["kie", "fal", "google"]), plan: names(["anthropic", "openai", "openrouter", "google"]) };
}

/** Local rendering with your own ComfyUI workflows: no key, no per-render charge. */
type ComfyFound = { running: { url: string; version?: string; device?: string; vram_gb?: number }[];
  installs: { kind: string; path: string; start: string | null }[]; configured_url: string };
type ComfyHealth = { connected: boolean; device?: string; vram_gb?: number; vram_free_gb?: number; version?: string; running: number; waiting: number; advice: string[] };
type ComfyTemplate = { id: string; title: string; kind: string; ready: boolean; uses?: string; missing: string[]; gb?: number };
const KIND_LABEL: Record<string, string> = { image: "Pictures", video: "Video", audio: "Music" };

function ComfyPanel() {
  const [c, setC] = useState<ProviderStatus["comfyui"] | null>(null);
  const [found, setFound] = useState<ComfyFound | null>(null);
  const [templates, setTemplates] = useState<ComfyTemplate[] | null>(null);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [dl, setDl] = useState<{ gb: number; free_gb: number | null; files: { name: string; gb: number }[] } | null>(null);
  useEffect(() => {
    const un = api.onEngine((e) => { if (e.task === "comfy" && e.stage) setBusy(`${e.stage[0].toUpperCase()}${e.stage.slice(1)}${typeof e.progress === "number" ? ` · ${Math.round((e.progress as number) * 100)}%` : ""}`); });
    return () => { un.then((f) => f()); };
  }, []);
  const planDownload = async () => {
    const ids = (templates ?? []).filter((t) => !t.ready).map((t) => t.id);
    try { setDl(await api.comfySetup("downloads", { templates: ids, url })); } catch (e) { setErr(errorText(e)); }
  };
  const runDownload = async (only?: string) => {
    const ids = only ? [only] : (templates ?? []).filter((t) => !t.ready).map((t) => t.id);
    setDl(null); setBusy(tr("Starting the download…")); setErr("");
    try { const r = await api.comfySetup<{ templates: ComfyTemplate[] }>("download", { templates: ids, url }); setTemplates(r.templates); await run("status"); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const run = async (action: "status" | "comfy_config" | "comfy_add" | "comfy_remove", data: Record<string, unknown> = {}) => {
    setBusy("…"); setErr("");
    try {
      const r = await api.providers(action, data);
      if (!r) return;                       // the engine sent nothing back: keep what is shown
      const next = "providers" in r ? r.comfyui : r;
      setC(next); setUrl((u) => u || next.url);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  useEffect(() => { run("status"); }, []);
  const find = async () => {
    setBusy(tr("Looking for ComfyUI on this computer…")); setErr("");
    try {
      const f = await api.comfySetup<ComfyFound>("detect");
      setFound(f);
      if (f.running.length) {
        setUrl(f.running[0].url);
        setBusy(tr("Setting up ready-made workflows…"));
        const r = await api.comfySetup<{ templates: ComfyTemplate[] }>("setup", { url: f.running[0].url });
        setTemplates(r.templates);
      }
      await run("status");
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const start = async (path: string) => {
    setBusy(tr("Starting ComfyUI… (the first start can take a minute)")); setErr("");
    try {
      await api.comfySetup("start", { path });
      for (let i = 0; i < 24; i++) {   // wait up to two minutes for it to answer
        await new Promise((r) => setTimeout(r, 5000));
        const f = await api.comfySetup<ComfyFound>("detect");
        if (f.running.length) { setBusy(""); await find(); return; }
      }
      setErr(tr("ComfyUI didn't answer yet. When its window says it's ready, press Find ComfyUI."));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const [wantInstall, setWantInstall] = useState(false);
  const [health, setHealth] = useState<ComfyHealth | null>(null);
  const [made, setMade] = useState<{ seconds: number; url: string } | null>(null);
  const checkHealth = async () => {
    setBusy(tr("Checking ComfyUI…")); setErr(""); setMade(null);
    try { setHealth(await api.comfySetup<ComfyHealth>("health", { url })); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const testPicture = async () => {
    setBusy(tr("Making a small test picture…")); setErr(""); setMade(null);
    try { setMade(await api.comfySetup<{ seconds: number; url: string }>("test", { url })); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const add = async () => {
    const f = await open({ filters: [{ name: "ComfyUI workflow (API format)", extensions: ["json"] }] });
    if (typeof f === "string") run("comfy_add", { path: f });
  };
  return (
    <div className="field comfy-panel">
      <label style={{ display: "flex", justifyContent: "space-between" }}>
        <span>{tr("ComfyUI")}{" "}<span className="opt">{tr("Free renders on your own graphics card")}</span></span>
        {c?.connected ? <span className="status-ok"><Check size={14} />{" "}{tr("Running")}{c.device ? ` · ${c.device}` : ""}</span> :
          <span className="status-missing">{c ? tr("Not running") : tr("Checking…")}</span>}
      </label>
      <div className="comfy-find">
        <button className="btn primary" onClick={find} disabled={!!busy}>{c?.connected ? tr("Check ComfyUI and update workflows") : tr("Find ComfyUI")}</button>
        <span className="dim">{busy || tr("Looks for a running ComfyUI (Desktop or portable) and installed copies, then sets everything up. No nodes to wire.")}</span>
      </div>
      {!c?.connected && !found && !wantInstall && <p className="dim" style={{ margin: "4px 0" }}>{tr("No ComfyUI yet?")}{" "}<button className="link" onClick={() => setWantInstall(true)}>{tr("Install it for me")}</button></p>}
      {wantInstall && !found && <ComfyInstallCard onInstalled={(path) => { setWantInstall(false); start(path); }} />}
      {found && !found.running.length && (found.installs.length ? <div className="comfy-installs">
          {found.installs.some((i) => (i as { hint?: string }).hint) && <div className="dim">{(found.installs.find((i) => (i as { hint?: string }).hint) as { hint?: string }).hint}</div>}
          <div className="dim">{tr("ComfyUI is installed but not running:")}</div>
          {found.installs.map((i) => <div key={i.path} className="comfy-flow"><span><b>{i.kind}</b> <span className="dim">{i.path}</span></span>
            {i.start ? <button className="btn small" disabled={!!busy} onClick={() => start(i.start!)}>{tr("Start it")}</button> : <span className="dim">{tr("start it yourself")}</span>}</div>)}
        </div> : <ComfyInstallCard onInstalled={(path) => start(path)} />)}
      {c?.connected && <div className="comfy-find">
        <button className="btn small" disabled={!!busy} onClick={checkHealth}>{tr("Check health")}</button>
        <button className="btn small" disabled={!!busy} onClick={testPicture}>{tr("Make a test picture")}</button>
        <span className="dim">{tr("Free. The health check says what's missing in plain words; the test renders one small picture.")}</span></div>}
      {health?.connected && <div className="comfy-health" role="status">
        <span><b>{health.device ?? tr("Graphics card")}</b>{health.vram_gb ? tr(" · {vram_gb} GB, {vram_free_gb} GB free", { vram_gb: health.vram_gb, vram_free_gb: health.vram_free_gb }) : ""}{health.version ? tr(" · ComfyUI {version}", { version: health.version }) : ""}
          {tr(" · {running} rendering, {waiting} waiting", { running: health.running, waiting: health.waiting })}</span>
        <ul>{health.advice.map((a) => <li key={a}>{a}</li>)}</ul></div>}
      {made && <div className="status-ok" role="status" style={{ marginTop: 6 }}>{tr("It works: a test picture was made in {seconds} s on your own computer.", { seconds: made.seconds })}</div>}
      {found?.running[0] && <div className="dim" style={{ marginTop: 6 }}>{tr("Found at")}{" "}{found.running[0].url}
        {found.running[0].device ? ` · ${found.running[0].device}` : ""}{found.running[0].vram_gb ? ` · ${found.running[0].vram_gb} GB` : ""}
        {found.running[0].version ? tr(" · ComfyUI {version}", { version: found.running[0].version }) : ""}</div>}
      {templates && templates.some((t) => !t.ready) && <div className="comfy-dl">
        {!dl ? <button className="btn" disabled={!!busy} onClick={planDownload}>{tr("Download the missing models for me…")}</button> :
          <div className="sup-confirm">
            <span>{tr("Download")}{" "}<b>{tr("{n} files, {gb} GB", { n: dl.files.length, gb: dl.gb })}</b>{" "}{tr("into ComfyUI's model folders")}{dl.free_gb ? tr(" ({free_gb} GB free)", { free_gb: dl.free_gb }) : ""}{tr(". Free, from Hugging Face; can take a while. You can keep working.")}</span>
            <button className="btn primary small" onClick={() => runDownload()}>{tr("Download")}</button>
            <button className="btn ghost small" onClick={() => setDl(null)}>{tr("Cancel")}</button></div>}
      </div>}
      {templates && <div className="comfy-templates">{templates.map((t) => (
        <div key={t.id} className={`diag ${t.ready ? "diag-verified" : "diag-blocked"}`}>
          <div className="diag-head"><b>{KIND_LABEL[t.kind] ?? t.kind} · {t.title}</b><span className="diag-pill">{t.ready ? tr("Ready") : tr("Needs a download")}</span></div>
          {t.ready ? <div className="dim">{tr("Uses {uses}. Choose Local First in Plan & budget to render with it.", { uses: t.uses })}</div>
            : <div className="dim">{tr("Needs:")}{" "}{t.missing.join("; ")}.
                {t.gb ? <> <button className="btn small" disabled={!!busy} onClick={() => runDownload(t.id)}>{tr("Install this one")}{t.gb ? ` (${t.gb} GB, free)` : ""}</button></> : null}</div>}
        </div>))}</div>}
      <details className="comfy-advanced">
        <summary>{tr("Advanced: address and your own workflows")}</summary>
        <div className="key-row" style={{ marginTop: 8 }}>
          <input className="text-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={tr("http://127.0.0.1:8188")} spellCheck={false} />
          <button className="btn" disabled={!!busy} onClick={() => run("comfy_config", { url })}>{tr("Connect")}</button>
        </div>
        <div className="comfy-flows">
          {c?.workflows.map((w) => (
            <div key={w.model} className="comfy-flow">
              <span><b>{w.title}</b> <span className="dim">· {w.kind} · {w.placeholders.length ? w.placeholders.map((p) => `{{${p}}}`).join(" ") : tr("auto-wired")}</span></span>
              <button className="btn ghost small" onClick={() => run("comfy_remove", { model: w.model })}>{tr("Remove")}</button>
            </div>
          ))}
          <button className="btn small" onClick={add}>{tr("Add your own workflow…")}</button>
          <p className="dim" style={{ marginTop: 6 }}>{tr("In ComfyUI, export your workflow with")}{" "}<b>{tr("Export (API)")}</b>{tr(". Type")}{" "}<code>{"{{prompt}}"}</code>,{" "}
            <code>{"{{image}}"}</code>, <code>{"{{seed}}"}</code>, <code>{"{{width}}"}</code>, <code>{"{{height}}"}</code>{" "}{tr("or")}{" "}<code>{"{{frames}}"}</code>{" "}{tr("into any field you want PULSEFRAME to fill.")}</p>
        </div>
      </details>
      {err && <div className="error-text">{err}</div>}
    </div>
  );
}

/** Which model families each provider carries, and which were confirmed with a real render. */
function ProviderOverview({ keys }: { keys: KeyStatus }) {
  const [s, setS] = useState<ProviderStatus | null>(null);
  useEffect(() => { api.providers("status").then((r) => { if (r && "providers" in r) setS(r); }).catch(() => {}); }, [keys]);
  if (!s) return null;
  return (
    <div className="field">
      <label>{tr("Models by service")}</label>
      <table className="prov-table"><tbody>
        {s.providers.map((p) => (
          <tr key={p.provider}>
            <td><b>{p.name}</b><br /><span className={p.connected ? "status-ok" : "status-missing"}>{p.connected ? tr("Connected") : tr("Not connected")}</span></td>
            <td>{p.families.join(" · ") || (p.provider === "comfyui" ? tr("Your workflows") : "")}
              <div className="dim">{p.verified.length ? tr("Tested with a real render: {n} model{n2}", { n: p.verified.length, n2: p.verified.length > 1 ? "s" : "" }) : tr("Not yet tested with a real render")}</div></td>
          </tr>
        ))}
      </tbody></table>
      <p className="dim">{tr("Other models appear in Director Mode. Models not yet tested with a real render are checked against the service's published inputs only.")}</p>
    </div>
  );
}

const DIAG_LABEL = { verified: "Working", unverified: tr("Signed in, no finished render yet"), blocked: tr("Out of credit"), unavailable: tr("Not available") };
const ago = (t: number) => { if (!t) return ""; const s = Date.now() / 1000 - (t > 1e12 ? t / 1000 : t);
  return s < 3600 ? `${Math.max(1, Math.round(s / 60))} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };

/** Free health check per provider: sign-in, balance, last real success and failure, and what to do about it. */
function Diagnostics({ keys }: { keys: KeyStatus }) {
  const [d, setD] = useState<Diagnosis[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = () => { setBusy(true); setErr(""); api.diagnostics().then((r) => setD(r?.providers ?? [])).catch((e) => setErr(errorText(e) || tr("The check could not be made. Try again in a moment."))).finally(() => setBusy(false)); };
  useEffect(run, [keys]);
  return (
    <div className="field">
      <div className="wiz-row" style={{ justifyContent: "space-between" }}>
        <label>{tr("Service health")}</label>
        <button className="btn ghost small" onClick={run} disabled={busy}>{busy ? <><span className="spin sm" />{" "}{tr("Checking…")}</> : tr("Check again")}</button>
      </div>
      {err && <div className="error-text">{err}</div>}
      {d && <div className="diag-list">{d.map((p) => (
        <div key={p.provider} className={`diag diag-${p.status}`}>
          <div className="diag-head"><b>{p.name}</b><span className="diag-pill">{DIAG_LABEL[p.status]}</span></div>
          <div className="dim">{p.message}</div>
          {p.recovery && <div className="diag-fix">{p.explanation} {p.recovery}</div>}
          <div className="dim diag-hist">
            {p.history.ready}{" "}{tr("finished ·")}{" "}{p.history.failed}{" "}{tr("failed")}
            {p.history.last_ok && <>{" "}{tr("· last success")}{" "}{ago(p.history.last_ok.at)} ({p.history.last_ok.shot}, {p.history.last_ok.model.split("/").slice(-1)[0]})</>}
          </div>
          {p.history.last_fail && (!p.history.last_ok || p.history.last_fail.at > p.history.last_ok.at) &&
            <div className="diag-fix">{tr("Last failure")}{" "}{ago(p.history.last_fail.at)} ({p.history.last_fail.shot}): {p.history.last_fail.recovery}</div>}
        </div>))}</div>}
      <p className="dim">{tr("These checks are free: they sign in and read your balance, and never send a render. “Working” means signed in now and at least one real render has finished.")}</p>
    </div>
  );
}

/** What the person is told about the price of each brain, in the order they are offered: free first. */
export const BRAIN_COST: Record<Brain["provider"], { tag: string; warn: string }> = {
  ollama: { tag: "Free", warn: "" },
  lmstudio: { tag: "Free", warn: "" },
  openrouter: { tag: tr("Low cost"), warn: "" },
  anthropic: { tag: "Paid", warn: tr("Claude charges for every plan, direction and review. Opus plans best; Sonnet costs half as much and Haiku a tiny fraction.") },
  gemini: { tag: "Paid", warn: tr("Google Gemini charges for every plan, direction and review. It is much more expensive than a model on this computer, so use it when you want its quality.") },
  openai: { tag: tr("Paid, the dearest"), warn: "OpenAI charges for every plan, direction and review and is usually the most expensive way to run PULSEFRAME's AI. A free model on this computer (Ollama or LM Studio) or a cheap one on OpenRouter does the same job for much less." },
};

const BRAINS: { id: Brain["provider"]; name: string; url: string; blurb: string }[] = [
  { id: "ollama", name: "Ollama", url: "http://127.0.0.1:11434/v1", blurb: tr("Free, on this PC. Pick and download models in the Ollama app, then leave it running.") },
  { id: "lmstudio", name: "LM Studio", url: "http://127.0.0.1:1234/v1", blurb: tr("Free, on this PC. An app: download a model in its Discover tab, then turn on the local server (Developer tab).") },
  { id: "anthropic", name: "Claude", url: "", blurb: tr("Cloud, from Anthropic, with your Claude key (Accounts tab). Plans, directs, chats about your film and looks at your takes to review them.") },
  { id: "openai", name: "OpenAI", url: "", blurb: tr("Cloud. Best plans and reviews; uses your OpenAI key and credits.") },
  { id: "gemini", name: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai", blurb: tr("Cloud, from Google, with your Google Gemini key (Accounts tab). Its models see pictures, so they can review takes too.") },
  { id: "openrouter", name: "OpenRouter", url: "https://openrouter.ai/api/v1", blurb: tr("Cloud, one key (add it on the Accounts tab). Hundreds of models, many far cheaper than OpenAI: pick one by price. Plans and reviews are only as good as the model you choose.") },
];

/** Which AI plans, directs, choreographs and reviews: OpenAI, or a local model via Ollama / LM Studio. */
function BrainPanel({ openaiKey, openrouterKey, googleKey = false, claudeKey = false }: { openaiKey: boolean; openrouterKey: boolean; googleKey?: boolean; claudeKey?: boolean }) {
  const [b, setB] = useState<Brain | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [vision, setVision] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [prices, setPrices] = useState<Record<string, { in: number; out: number }>>({});
  const [structured, setStructured] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  useEffect(() => { api.aiBrain<Brain>("get").then(setB).catch(() => {}); }, []);
  if (!b) return null;
  const routed = b.provider === "openrouter";
  const gemini = b.provider === "gemini";
  const claude = b.provider === "anthropic";
  const priced = routed || claude;
  const label = (m: string) => claude ? CLAUDE_NAMES[m] ?? m : m;
  const local = b.provider !== "openai";
  const pick = (id: Brain["provider"]) => { const start = id === "anthropic" ? CLAUDE_DEFAULT : "";       // Claude needs no looking: start on its best all-round model
    setB({ ...b, provider: id, base_url: BRAINS.find((x) => x.id === id)!.url, model: id === b.provider ? b.model : start, vision_model: id === b.provider ? b.vision_model : start });
    if (id === "anthropic") { setModels(Object.keys(CLAUDE_NAMES)); setVision(Object.keys(CLAUDE_NAMES)); setPrices(CLAUDE_PRICES); setMsg(""); setErr(""); return; }
    setModels([]); setMsg(""); setErr(""); if (id === "openai") save({ ...b, provider: "openai" }); };
  const find = async () => {
    setBusy(tr("Looking…")); setErr(""); setMsg("");
    try {
      const r = await api.aiBrain<{ base_url: string; models: string[]; vision_capable: string[]; prices?: Record<string, { in: number; out: number }>; structured?: string[] }>("models", { provider: b.provider, base_url: b.base_url });
      setModels(r.models); setVision(r.vision_capable); setPrices(r.prices ?? {}); setStructured(r.structured ?? []);
      if (!r.models.length) setErr(routed ? tr("OpenRouter sent no models. Try again in a minute.") : tr("The server is running but has no models yet. Download one first."));
      const model = claude ? (r.models.includes(b.model) ? b.model : r.models[0] ?? "") : routed ? routedDefault(b.model, r.models, r.structured ?? []) : planningDefault(b.model, r.models, r.vision_capable);
      setB({ ...b, base_url: r.base_url, model,
             vision_model: r.models.includes(b.vision_model) ? b.vision_model : claude ? model : routed ? routedVision(r.vision_capable) : r.vision_capable[0] ?? "" });
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const save = async (next: Brain = b) => {
    setErr("");
    try { setB(await api.aiBrain<Brain>("set", next)); window.dispatchEvent(new Event("pf-keys-changed")); setMsg(next.provider === "openai" ? tr("Using OpenAI.") : "Saved."); }
    catch (e) { setErr(errorText(e)); }
  };
  const test = async () => {
    setBusy(tr("Testing…")); setErr(""); setMsg("");
    try {
      await api.aiBrain<Brain>("set", b);
      const r = await api.aiBrain<{ model: string; seconds: number; sample: { shot: string; energy: number } }>("test", {});
      setMsg(tr("Works: {model} answered in {seconds}s: “{shot}” (energy {energy}).", { model: r.model, seconds: r.seconds, shot: r.sample.shot, energy: r.sample.energy }));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  return (
    <div className="field brain-panel">
      <label style={{ display: "flex", justifyContent: "space-between" }}>
        <span>{tr("AI brain")}{" "}<span className="opt">{tr("Plans, directs, choreographs and reviews · renders still use fal / Kie / Google")}</span></span>
        <span className="status-ok">{BRAINS.find((x) => x.id === b.provider)!.name}{local && b.model ? ` · ${label(b.model).replace(/^Claude /, "")}` : ""}</span>
      </label>
      <div className="seg" role="radiogroup" aria-label={tr("AI brain")} style={{ marginBottom: 8 }}>
        {BRAINS.map((x) => <button key={x.id} role="radio" aria-checked={b.provider === x.id} className={b.provider === x.id ? "on" : ""} onClick={() => pick(x.id)}>
          {x.name} <span className={`brain-cost cost-${BRAIN_COST[x.id].tag.split(",")[0].toLowerCase().replace(" ", "-")}`}>{BRAIN_COST[x.id].tag}</span>{x.id === "openai" && !openaiKey && <span className="dim">{" "}{tr("· no key")}</span>}{x.id === "openrouter" && !openrouterKey && <span className="dim">{" "}{tr("· no key")}</span>}{x.id === "gemini" && !googleKey && <span className="dim">{" "}{tr("· no key")}</span>}{x.id === "anthropic" && !claudeKey && <span className="dim">{" "}{tr("· no key")}</span>}</button>)}
      </div>
      {b.auto && <p className="status-ok" role="status" style={{ margin: "0 0 8px" }}>{tr("Chosen for you:")}{" "}{BRAINS.find((x) => x.id === b.provider)!.name}{" "}{tr("is running on this computer, so PULSEFRAME uses it for free. Pick another brain below any time.")}</p>}
      <p className="dim" style={{ margin: "0 0 8px", fontSize: 12.5 }}>{BRAINS.find((x) => x.id === b.provider)!.blurb}</p>
      {BRAIN_COST[b.provider].warn && <p className="warn-text" role="note">{BRAIN_COST[b.provider].warn}</p>}
      {local && <>
        <div className="key-row">
          {routed ? <span className="dim" style={{ flex: 1, alignSelf: "center" }}>{tr("Models and prices come from openrouter.ai (public list, no key needed to look).")}</span>
            : claude ? <span className="dim" style={{ flex: 1, alignSelf: "center" }}>{tr("Find models asks Anthropic which ones your key can use.")}</span>
            : gemini ? <span className="dim" style={{ flex: 1, alignSelf: "center" }}>{tr("Models come from Google, using your Gemini key.")}</span>
            : <input className="text-input" aria-label={tr("Server address")} value={b.base_url} onChange={(e) => setB({ ...b, base_url: e.target.value })} spellCheck={false} />}
          <button className="btn" onClick={find} disabled={!!busy}>{busy === tr("Looking…") ? busy : routed ? tr("Find models and prices") : tr("Find models")}</button>
        </div>
        {routed && !openrouterKey && <p className="mp-warn" role="note">{tr("Add your OpenRouter key on the Accounts tab, then press Test.")}</p>}
        {claude && !claudeKey && <p className="mp-warn" role="note">{tr("Add your Claude key on the Accounts tab, then press Test.")}</p>}
        {gemini && !googleKey && <p className="mp-warn" role="note">{tr("Add your Google Gemini key on the Accounts tab, then press Find models.")}</p>}
        {routed && models.length > 0 && <input className="text-input" aria-label={tr("Search models")} placeholder={tr("Search models, for example gemini, deepseek, qwen")} value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginTop: 8 }} />}
        {(models.length > 0 || b.model) && <div className="brain-models">
          <label className="wiz-label" htmlFor="brain-model">{tr("Model for planning and direction")}</label>
          <select id="brain-model" className="text-input" value={b.model} onChange={(e) => setB({ ...b, model: e.target.value })}>
            {[...new Set([b.model, ...models])].filter(Boolean).filter((m) => m === b.model || !filter || m.toLowerCase().includes(filter.toLowerCase())).map((m) => <option key={m} value={m}>{priced ? `${label(m)}  ·  ${priceLabel(prices[m] ?? CLAUDE_PRICES[m])}${routed && structured.length && !structured.includes(m) ? "  ·  may not return clean JSON" : ""}` : m}</option>)}
          </select>
          {priced && (prices[b.model] ?? CLAUDE_PRICES[b.model]) && <p className="dim" style={{ fontSize: 12, margin: "4px 0 0" }}>{priceLabel(prices[b.model] ?? CLAUDE_PRICES[b.model])}{tr(". A whole project plan is roughly 20,000 tokens in and 10,000 out: about")}{" "}{planCost(prices[b.model] ?? CLAUDE_PRICES[b.model])}.</p>}
          <label className="wiz-label" htmlFor="brain-vision" style={{ marginTop: 8 }}>{tr("Model for reviewing takes (must see images)")}</label>
          <select id="brain-vision" className="text-input" value={b.vision_model} onChange={(e) => setB({ ...b, vision_model: e.target.value })}>
            <option value="">{tr("None: skip the visual review")}</option>
            {[...new Set([b.vision_model, ...vision, ...(routed ? [] : models)])].filter(Boolean).filter((m) => m === b.vision_model || !filter || m.toLowerCase().includes(filter.toLowerCase())).map((m) => <option key={m} value={m}>{label(m)}{priced && prices[m] ? `  ·  ${priceLabel(prices[m])}` : ""}{vision.includes(m) ? tr(" · sees images") : ""}</option>)}
          </select>
        </div>}
        <div className="wiz-row" style={{ marginTop: 8 }}>
          <button className="btn primary" onClick={() => save()} disabled={!b.model || !!busy}>{tr("Use this model")}</button>
          <button className="btn" onClick={test} disabled={!b.model || !!busy}>{busy === tr("Testing…") ? busy : tr("Test")}</button>
        </div>
        {claude ? <p className="dim" style={{ fontSize: 12, marginTop: 6 }}><b>{tr("Opus 5.5")}</b>{" "}{tr("is the best choice for planning and direction.")}{" "}<b>{tr("Sonnet 5.5")}</b>{" "}{tr("costs half as much;")}{" "}<b>{tr("Haiku 5.5")}</b>{" "}{tr("is cheapest and good for quick reviews.")}</p>
        : routed ? <p className="dim" style={{ fontSize: 12, marginTop: 6 }}>{tr("Good cheap starting points:")}{" "}<b>{tr("google/gemini-2.5-flash")}</b>{" "}{tr("(sees images too),")}{" "}<b>{tr("deepseek/deepseek-chat-v3.1")}</b>{" "}{tr("or")}{" "}<b>{tr("openai/gpt-4.1-mini")}</b>{" "}{tr("for planning. Models marked “may not return clean JSON” can fail on the Director's structured plans; the Test button tells you before you spend anything real.")}</p> : <p className="dim" style={{ fontSize: 12, marginTop: 6 }}>{tr("For a 12 GB graphics card, good choices:")}{" "}<b>{tr("qwen2.5 14B")}</b>{" "}{tr("or")}{" "}<b>{tr("qwen3 14B")}</b>{" "}{tr("for planning,")}
          <b>{" "}{tr("gemma3 12B")}</b>{" "}{tr("(also sees images) or")}{" "}<b>{tr("llava")}</b>{" "}{tr("for reviews. DeepSeek-R1 14B works but thinks slowly. Local models are free and private, but plans are simpler than GPT-5’s; you can switch back any time.")}</p>}
      </>}
      {msg && <div className="status-ok" style={{ marginTop: 6 }}>{msg}</div>}
      {err && <div className="error-text">{err}</div>}
    </div>
  );
}

/** Planning model: keep a valid choice; else the best text model (vision models are usually weaker planners). */
/** OpenRouter's price of a model as words: "$0.15 in / $0.60 out per million tokens", or "free". */
export function priceLabel(p?: { in: number; out: number }): string {
  if (!p) return tr("price unknown");
  if (p.in === 0 && p.out === 0) return "free";
  const f = (n: number) => `$${n < 10 ? n.toFixed(2) : Number.isInteger(n) ? n : n.toFixed(1)}`;
  return `${f(p.in)} in / ${f(p.out)} out per million tokens`;
}

/** What one whole plan costs on a model, in words (20,000 tokens in, 10,000 out). */
export function planCost(p: { in: number; out: number }): string {
  const usd = (20_000 * p.in + 10_000 * p.out) / 1e6;
  return usd === 0 ? "nothing" : usd < 0.01 ? tr("less than 1 cent") : `${Math.round(usd * 100) / 100 < 1 ? Math.round(usd * 100) + " cents" : "$" + usd.toFixed(2)}`;
}

/** Claude's current models (the engine's claude.py has the same list and prices), best all-round first. */
export const CLAUDE_DEFAULT = "claude-opus-5-5";
export const CLAUDE_NAMES: Record<string, string> = { "claude-opus-5-5": "Claude Opus 5.5", "claude-sonnet-5-5": "Claude Sonnet 5.5", "claude-haiku-5-5": "Claude Haiku 5.5", "claude-fable-5-2": "Claude Fable 5.2" };
export const CLAUDE_PRICES: Record<string, { in: number; out: number }> = { "claude-opus-5-5": { in: 4, out: 20 }, "claude-sonnet-5-5": { in: 2, out: 10 }, "claude-haiku-5-5": { in: 0.1, out: 0.5 }, "claude-fable-5-2": { in: 8, out: 40 } };

const ROUTED_FAVOURITES = ["google/gemini-2.5-flash", "openai/gpt-4.1-mini", "deepseek/deepseek-chat-v3.1", "deepseek/deepseek-chat", "qwen/qwen3-235b-a22b", "anthropic/claude-sonnet-4"];

/** The model to start with on OpenRouter: the one already chosen if it is still listed, else a well-liked cheap one that can answer in JSON, else the cheapest that can. */
export function routedDefault(current: string, models: string[], structured: string[]): string {
  if (current && models.includes(current)) return current;
  const ok = structured.length ? structured : models;
  return ROUTED_FAVOURITES.find((m) => ok.includes(m)) ?? ok[0] ?? "";
}

/** The model that looks at pictures for take review on OpenRouter: a well-liked cheap one if it sees images, else the cheapest that does. */
export function routedVision(vision: string[]): string {
  return ROUTED_FAVOURITES.find((m) => vision.includes(m)) ?? vision[0] ?? "";
}

export function planningDefault(current: string, models: string[], vision: string[]): string {
  if (current && models.includes(current) && !vision.includes(current)) return current;
  const text = models.filter((m) => !vision.includes(m) && !/embed|whisper|tts|rerank/i.test(m));
  const rank = (m: string) => {
    const size = Number((m.match(/(\d+(?:\.\d+)?)\s*b/i) ?? [])[1] ?? 7);
    const family = /qwen3|qwen2\.5|llama3\.[13]|mistral-small|gpt-oss|deepseek/i.test(m) ? 100 : 0;
    const reasoning = /deepseek-r1|qwq/i.test(m) ? -20 : 0;   // slow thinkers: fine, but not first choice
    return family + reasoning + Math.min(size, 32);
  };
  return [...text].sort((a, b) => rank(b) - rank(a))[0] ?? (current && models.includes(current) ? current : models[0] ?? "");
}

/** Interface size for large screens and TVs. */
function InterfaceSize() {
  const [v, setV] = useState(savedScale());
  const [now, setNow] = useState<number | null>(null);
  return (
    <div className="field">
      <label htmlFor="ui-scale">{tr("Interface size")}{" "}<span className="dim">{tr("(for large screens and TVs)")}</span></label>
      <div className="wiz-row">
        <select id="ui-scale" className="text-input" style={{ maxWidth: 280 }} value={v}
                onChange={async (e) => { setV(e.target.value); setNow(await setScale(e.target.value)); }}>
          {UI_SCALES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        {now !== null && <span className="dim">{tr("Now {n}%", { n: Math.round(now * 100) })}</span>}
      </div>
    </div>
  );
}
