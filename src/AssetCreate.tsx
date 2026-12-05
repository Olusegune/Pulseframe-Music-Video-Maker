import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, AUTO_IMAGE_MODEL, errorText, type CatalogItem, type KeyStatus, type RefKind } from "./api";
import { MAX_OWN, price, PROVIDERS, type Est } from "./AssetPrompt";
import { ModelPicker } from "./ModelPicker";
import { Sheet } from "./Sheet";
import { ask } from "./ask";
import * as I from "./icons";

const VISUAL: RefKind[] = ["character", "wardrobe", "prop", "set"];
const SHAPES = [["", "Best for this kind"], ["1:1", "Square 1:1"], ["3:2", "Landscape 3:2"], ["2:3", "Portrait 2:3"], ["4:3", "Landscape 4:3"], ["3:4", "Portrait 3:4"], ["16:9", "Wide 16:9"], ["9:16", "Tall 9:16"]];
const DRAFT = "new_asset";           // the engine prices an asset not made yet under this id, and never queues it
const MAX_REFS = 3;
type Help = { prompt: string; source: "ai" | "template"; add: string[] };
type CreateEst = Est & { shape?: string | null; refs_asked?: number; refs_sent?: number };

/** Make a new asset: name it, describe it (with help), choose a model, shape and reference pictures. Nothing is sent before the price is confirmed. */
export function AssetCreate({ dir, kinds, kindLabel, extensions, onCreate, onDone, onClose }: {
  dir: string; kinds: RefKind[]; kindLabel: Record<RefKind, string>; extensions: string[];
  onCreate: (id: string, kind: RefKind, name: string, prompt: string) => Promise<string>; onDone: (id: string, kind: RefKind) => void; onClose: () => void;
}) {
  const [kind, setKind] = useState<RefKind>("character");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [help, setHelp] = useState<Help | null>(null);
  const [helping, setHelping] = useState(false);
  const [refs, setRefs] = useState<string[]>([]);
  const [shape, setShape] = useState("");
  const [provider, setProvider] = useState("kie");
  const [model, setModel] = useState(AUTO_IMAGE_MODEL.kie);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [keys, setKeys] = useState<KeyStatus | null>(null);
  const [est, setEst] = useState<CreateEst | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID().slice(0, 10));      // one id for this window, so trying again never makes a second asset

  const visual = VISUAL.includes(kind);
  const named = !!name.trim();
  const described = !!text.trim();
  const noKey = !!(keys && !keys[provider as keyof KeyStatus]);
  useEffect(() => { api.keyStatus().then(setKeys).catch(() => {}); }, []);
  useEffect(() => { api.renderCatalog(provider, "image").then((c) => setCatalog(Array.isArray(c) ? c : [])).catch(() => setCatalog([])); }, [provider]);

  const asked = (id: string) => ({
    ids: [id], provider, model,
    prompts: { [id]: { text: text.trim(), use_picture: false, refs, ...(shape && { shape }), ...(id === DRAFT && { kind, name: name.trim() || "New asset" }) } },
  });
  useEffect(() => {                    // the price follows the model and what is sent along, not every keystroke
    setEst(null);
    if (!visual || !described || !model) return;
    let alive = true;
    api.refgen<CreateEst>(dir, "estimate", asked(DRAFT)).then((e) => alive && setEst(e)).catch((e) => alive && setErr(errorText(e)));
    return () => { alive = false; };
  }, [dir, kind, provider, model, refs, shape, described]);   // eslint-disable-line react-hooks/exhaustive-deps

  const notes = [
    est?.shape === null ? "This model chooses its own shape." : est?.shape && est.shape !== shape ? `This model makes ${est.shape}, the nearest to ${shape}.` : "",
    est?.refs_asked && (est.refs_sent ?? 0) < est.refs_asked ? (est.refs_sent ? `This model looks at only ${est.refs_sent} of your ${est.refs_asked} pictures.` : "This model cannot look at pictures: choose an edit or image-to-image model.") : "",
  ].filter(Boolean);

  const improve = async () => {
    setHelping(true); setErr("");
    try { setHelp(await api.refgen<Help>(dir, "improve", { kind, name: name.trim(), text: text.trim() })); }
    catch (e) { setErr(errorText(e)); } finally { setHelping(false); }
  };
  const addPicture = async () => {
    setErr("");
    try {
      const f = await open({ multiple: false, filters: [{ name: "Pictures", extensions }] });
      if (typeof f !== "string") return;
      const rel = (await api.importReference(dir, f)).ref.replace(/^project:/, "");
      setRefs((x) => (x.includes(rel) ? x : [...x, rel].slice(0, MAX_REFS)));
    } catch (e) { setErr(errorText(e)); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!named || busy) return;
    setBusy(true); setErr("");
    const problem = await onCreate(key.current, kind, name.trim(), visual ? text.trim() : "");
    if (problem) { setErr(problem); setBusy(false); } else onDone(key.current, kind);
  };
  const generate = async () => {
    if (!est || !named || busy) return;
    const ok = await ask(`Create “${name.trim()}” and make its picture with ${est.title}?\n\nCost: ${price(est)}.${est.basis ? `\n${est.basis}.` : ""}${notes.length ? `\n${notes.join("\n")}` : ""}\n\nNothing is sent until you press Make. You choose whether to use the result.`, { ok: "Make it" });
    if (!ok) return;
    setBusy(true); setErr("");
    const problem = await onCreate(key.current, kind, name.trim(), text.trim());
    if (problem) { setErr(problem); setBusy(false); return; }
    try { await api.refgen(dir, "queue", { ...asked(key.current), confirmed: true }); onDone(key.current, kind); }
    catch (x) { setErr(`“${name.trim()}” was created, but no picture was started. ${errorText(x)}`); setBusy(false); }
  };

  const why = !named ? "Type a name to continue." : !visual ? "" : !described ? "Describe it to generate a picture." : noKey ? "Add this provider's key in Settings to generate." : est ? price(est) : "Working out the price…";
  return (
    <Sheet onDismiss={onClose} label="Create an asset" className="as-new" onSubmit={create}>
      <h2>Create an asset</h2>
      <p className="sub">{visual ? "Name it, describe it and generate a picture. You can also create it now and add your own picture later." : "Name it. You can add pictures and notes on its page."}</p>
      <div className="as-chips" role="group" aria-label="Kind of asset">
        {kinds.map((k) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setHelp(null); }}>{kindLabel[k]}</button>)}
      </div>
      <label className="field"><span>Name</span>
        <input className="text-input" aria-label="Name of the asset" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="For example: Ada, or Rooftop at night" /></label>

      {visual && <>
        <label className="field"><span>Describe it</span>
          <textarea className="text-input" aria-label="Describe it" rows={4} maxLength={MAX_OWN} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }}
            placeholder="What it looks like: materials, colours, age, mood, art style…" /></label>
        <div className="as-new-help">
          <button type="button" className="btn sm ghost" disabled={helping || (!named && !described)} onClick={improve}><I.Wand size={14} /> {helping ? "Thinking…" : "Help me write it"}</button>
          <span className="dim">Uses your AI brain if one is set up (a cloud brain may charge a fraction of a cent).</span>
        </div>
        {help && <div className="as-card as-new-suggest" role="region" aria-label="Suggested description">
          <b>{help.source === "ai" ? "Suggested wording" : "No AI brain answered, so here is a starting point"}</b>
          <p>{help.prompt}</p>
          {help.add.length > 0 && <p className="dim">Worth adding: {help.add.join(", ")}.</p>}
          <div className="as-actions">
            <button type="button" className="btn sm ghost" onClick={() => setHelp(null)}>Keep mine</button>
            <button type="button" className="btn sm primary" onClick={() => { setText(help.prompt); setHelp(null); }}>Use this wording</button>
          </div>
        </div>}

        <div className="field"><span>Reference pictures <span className="dim">optional, up to {MAX_REFS}</span></span>
          <div className="as-new-refs">
            {refs.map((f, n) => <figure key={f}><img src={api.mediaUrl(`${dir}/${f}`)} alt={`Reference ${n + 1}`} />
              <button type="button" className="icon-btn" aria-label={`Remove reference ${n + 1}`} onClick={() => setRefs(refs.filter((x) => x !== f))}><I.Close size={12} /></button></figure>)}
            {refs.length < MAX_REFS && <button type="button" className="btn sm ghost" onClick={addPicture}><I.ImageIcon size={14} /> Add a picture…</button>}
          </div>
        </div>

        <div className="as-new-row">
          <label className="field"><span>Shape</span>
            <select className="text-input" aria-label="Picture shape" value={shape} onChange={(e) => setShape(e.target.value)}>
              {SHAPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="field"><span>Provider</span>
            <select className="text-input" aria-label="Image provider" value={provider} onChange={(e) => { setProvider(e.target.value); setModel(AUTO_IMAGE_MODEL[e.target.value]); }}>
              {PROVIDERS.map(([p, label]) => <option key={p} value={p}>{label}{keys && !keys[p as keyof KeyStatus] ? " (no key)" : ""}</option>)}</select></label>
        </div>
        <div className="field"><span>Image model</span>
          <ModelPicker catalog={catalog} value={model} onChange={setModel} label="Image model" onRefresh={async () => setCatalog(await api.renderCatalog(provider, "image", true))} />
        </div>
        {notes.map((n) => <p key={n} className="mp-warn" role="note">{n}</p>)}
      </>}

      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions as-new-actions">
        <span className="dim">{why}</span>
        <div style={{ flex: 1 }} />
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        <button type="submit" className={`btn ${visual ? "ghost" : "primary"}`} disabled={!named || busy}>{visual ? "Create without a picture" : "Create"}</button>
        {visual && <button type="button" className="btn primary" disabled={!named || !described || !est || noKey || busy} onClick={generate}><I.ImageIcon size={15} /> {busy ? "Working…" : "Create and generate…"}</button>}
      </div>
    </Sheet>
  );
}
