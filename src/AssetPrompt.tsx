import { useCallback, useEffect, useRef, useState } from "react";
import { api, AUTO_IMAGE_MODEL, errorText, type CatalogItem, type KeyStatus, type RefGenStatus, type RefItem } from "./api";
import { ModelPicker } from "./ModelPicker";
import { ask } from "./ask";
import { MAX_REFS, PromptHelp, RefPictures, sentNotes, ShapeSelect, type Sent } from "./AssetMake";
import * as I from "./icons";

export const PROVIDERS = [["kie", "Kie.ai"], ["fal", "fal.ai"], ["google", "Google"], ["openai", "OpenAI"]] as const;
const ACTIVE = ["queued", "submitting", "submitted"];
const STATE: Record<string, string> = { queued: "Waiting", submitting: "Sending…", submitted: "Making…", ready: "Ready", failed: "Failed", uncertain: "Check provider" };
export const MAX_OWN = 1300;       // the engine's limit for your own description

export type Est = { usd: number | null; kie_credits_est?: number; basis: string; title: string };

export const price = (e: Est) => e.usd != null ? `about $${e.usd.toFixed(2)}${e.kie_credits_est ? ` (${e.kie_credits_est} Kie credits)` : ""}` : "a price this model doesn't publish";

/**
 * Describe a picture and make it, on the asset's own page. The words are saved with the asset; nothing is sent before the price is
 * confirmed, and a result only becomes the picture when you press Use this.
 */
export function AssetPrompt({ dir, item, initial, hasPicture, extensions, onSave, onChanged }: {
  dir: string; item: RefItem; initial: string; hasPicture: boolean; extensions: string[]; onSave: (text: string) => void; onChanged: () => void;
}) {
  const [text, setText] = useState(item.prompt || initial);
  const [usePicture, setUsePicture] = useState(true);
  const [refs, setRefs] = useState<string[]>([]);
  const [shape, setShape] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const [provider, setProvider] = useState<string>("kie");
  const [model, setModel] = useState(AUTO_IMAGE_MODEL.kie);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [keys, setKeys] = useState<KeyStatus | null>(null);
  const [jobs, setJobs] = useState<RefGenStatus["jobs"]>([]);
  const [est, setEst] = useState<(Est & Sent) | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const mine = jobs.filter((j) => j.asset_id === item.id);
  const working = mine.some((j) => ACTIVE.includes(j.state));
  const load = useCallback(() => api.refgen(dir, "status").then((s) => setJobs(s?.jobs ?? [])).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); api.keyStatus().then(setKeys).catch(() => {}); }, [load]);
  useEffect(() => { api.renderCatalog(provider, "image").then((c) => setCatalog(Array.isArray(c) ? c : [])).catch(() => setCatalog([])); }, [provider]);
  useEffect(() => {
    if (!working) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [working, load]);

  const asked = () => ({ ids: [item.id], provider, model, prompts: { [item.id]: { text: text.trim(), use_picture: usePicture, ...(refs.length && { refs }), ...(shape && { shape }) } } });
  const empty = !text.trim();
  useEffect(() => {                    // the price follows the model and what is sent along, not every keystroke
    setEst(null);
    if (empty || !model) return;
    let alive = true;
    api.refgen<Est & Sent>(dir, "estimate", asked()).then((e) => alive && setEst(e)).catch(() => {});
    return () => { alive = false; };
  }, [dir, item.id, provider, model, usePicture, refs, shape, empty]);   // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => { if (text.trim() !== (item.prompt || initial).trim()) onSave(text.trim()); };
  const noKey = !!(keys && !keys[provider as keyof KeyStatus]);
  const notes = sentNotes(est, shape);
  const refine = (output: string) => {                 // the result is shown to the model in place of the current picture
    setRefs((x) => [output, ...x.filter((r) => r !== output)].slice(0, MAX_REFS));
    setUsePicture(false);
    box.current?.focus();
  };
  const generate = async () => {
    if (!est) return;
    const ok = await ask(`Make a picture of “${item.name}” with ${est.title}?\n\nCost: ${price(est)}.${est.basis ? `\n${est.basis}.` : ""}${notes.length ? `\n${notes.join("\n")}` : ""}\n\nNothing is sent until you press Make. You choose whether to use the result.`, { ok: "Make it" });
    if (!ok) return;
    setBusy(true); setErr("");
    save();
    try { await api.refgen(dir, "queue", { ...asked(), confirmed: true }); await load(); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const act = async (action: "use" | "discard", job: string) => {
    setErr("");
    try { const s = await api.refgen(dir, action, { job }); setJobs(s?.jobs ?? []); if (action === "use") { onChanged(); window.dispatchEvent(new Event("pf-library-changed")); } }
    catch (e) { setErr(errorText(e)); }
  };

  return (
    <div className="as-card as-prompt">
      <label htmlFor="as-prompt-text"><b>Describe it</b></label>
      <textarea ref={box} id="as-prompt-text" className="text-input" value={text} maxLength={MAX_OWN} rows={5} onChange={(e) => setText(e.target.value)} onBlur={save}
        placeholder="What it looks like: materials, colours, age, mood, art style…" />
      <PromptHelp dir={dir} kind={item.kind} name={item.name} text={text} onUse={(t) => { setText(t); onSave(t); }} onError={setErr} />
      <RefPictures dir={dir} refs={refs} extensions={extensions} onChange={setRefs} onError={setErr} />
      <ShapeSelect value={shape} onChange={setShape} />
      <div className="as-prompt-row">
        <select className="text-input" aria-label="Image provider" value={provider} onChange={(e) => { setProvider(e.target.value); setModel(AUTO_IMAGE_MODEL[e.target.value]); }}>
          {PROVIDERS.map(([p, label]) => <option key={p} value={p}>{label}{keys && !keys[p as keyof KeyStatus] ? " (no key)" : ""}</option>)}</select>
        <ModelPicker catalog={catalog} value={model} onChange={setModel} label="Image model" onRefresh={async () => setCatalog(await api.renderCatalog(provider, "image", true))} />
      </div>
      {hasPicture && <label className="as-check"><input type="checkbox" checked={usePicture} onChange={(e) => setUsePicture(e.target.checked)} /> Show the model the current picture, to keep the design</label>}
      {notes.map((n) => <p key={n} className="mp-warn" role="note">{n}</p>)}
      <div className="as-actions">
        <span className="dim">{empty ? "Write a description to generate." : noKey ? "Add this provider's key in Settings to use it." : working ? "A picture is being made." : est ? price(est) : "Working out the price…"}</span>
        <div style={{ flex: 1 }} />
        <button className="btn primary" onClick={generate} disabled={empty || !est || busy || working || noKey}><I.ImageIcon size={15} /> {busy ? "Sending…" : "Generate…"}</button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {mine.length > 0 && <><b>Results</b>
        <ul className="as-results">{mine.map((j) => <li key={j.id}>
          {j.state === "ready" && j.output ? <img src={api.mediaUrl(`${dir}/${j.output}`)} alt={`Result for ${item.name}`} loading="lazy" />
            : <div className="rg-wait">{ACTIVE.includes(j.state) ? <span className="spin" /> : <I.Alert size={16} />}</div>}
          <span className="dim">{j.used ? "In use" : STATE[j.state] ?? j.state}{j.cost ? ` · ${j.cost}${j.cost_unit === "credits" ? " credits" : ""}` : ""}</span>
          {j.error && <span className="error-text">{j.error}</span>}
          <div className="as-actions">
            {j.state === "ready" && !j.used && <button className="btn sm primary" onClick={() => act("use", j.id)}>Use this</button>}
            {j.state === "ready" && j.output && <button className="btn sm ghost" title="Make another from this one: change the words, then Generate" onClick={() => refine(j.output as string)}>Refine</button>}
            {!ACTIVE.includes(j.state) && !j.used && <button className="btn sm ghost" onClick={() => act("discard", j.id)}>Discard</button>}
          </div>
        </li>)}</ul></>}
    </div>
  );
}
