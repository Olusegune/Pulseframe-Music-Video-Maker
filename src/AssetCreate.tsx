import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { api, AUTO_IMAGE_MODEL, errorText, type CatalogItem, type KeyStatus, type RefKind } from "./api";
import { PromptHelp, RefPictures, sentNotes, ShapeSelect, type Sent } from "./AssetMake";
import { MAX_OWN, price, PROVIDERS, type Est } from "./AssetPrompt";
import { ModelPicker } from "./ModelPicker";
import { Sheet } from "./Sheet";
import { ask } from "./ask";
import * as I from "./icons";

const VISUAL: RefKind[] = ["character", "wardrobe", "prop", "set"];
const DRAFT = "new_asset";           // the engine prices an asset not made yet under this id, and never queues it
type CreateEst = Est & Sent;

/** Make a new asset: name it, describe it (with help), choose a model, shape and reference pictures. Nothing is sent before the price is confirmed. */
export function AssetCreate({ dir, kinds, kindLabel, extensions, onCreate, onDone, onClose }: {
  dir: string; kinds: RefKind[]; kindLabel: Record<RefKind, string>; extensions: string[];
  onCreate: (id: string, kind: RefKind, name: string, prompt: string) => Promise<string>; onDone: (id: string, kind: RefKind) => void; onClose: () => void;
}) {
  const [kind, setKind] = useState<RefKind>("character");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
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

  const notes = sentNotes(est, shape);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!named || busy) return;
    setBusy(true); setErr("");
    const problem = await onCreate(key.current, kind, name.trim(), visual ? text.trim() : "");
    if (problem) { setErr(problem); setBusy(false); } else onDone(key.current, kind);
  };
  const generate = async () => {
    if (!est || !named || busy) return;
    const ok = await ask(t("Create “{n}” and make its picture with {title}?\n\nCost: {n2}.{n3}{n4}\n\nNothing is sent until you press Make. You choose whether to use the result.", { n: name.trim(), title: est.title, n2: price(est), n3: est.basis ? `\n${est.basis}.` : "", n4: notes.length ? `\n${notes.join("\n")}` : "" }), { ok: t("Make it") });
    if (!ok) return;
    setBusy(true); setErr("");
    const problem = await onCreate(key.current, kind, name.trim(), text.trim());
    if (problem) { setErr(problem); setBusy(false); return; }
    try { await api.refgen(dir, "queue", { ...asked(key.current), confirmed: true }); onDone(key.current, kind); }
    catch (x) { setErr(t("“{n}” was created, but no picture was started. {n2}", { n: name.trim(), n2: errorText(x) })); setBusy(false); }
  };

  const why = !named ? t("Type a name to continue.") : !visual ? "" : !described ? t("Describe it to generate a picture.") : noKey ? t("Add this service's key in Settings to generate.") : est ? price(est) : t("Working out the price…");
  return (
    <Sheet onDismiss={onClose} label={t("Create an asset")} className="as-new" onSubmit={create}>
      <h2>{t("Create an asset")}</h2>
      <p className="sub">{visual ? t("Name it, describe it and generate a picture. You can also create it now and add your own picture later.") : t("Name it. You can add pictures and notes on its page.")}</p>
      <div className="as-chips" role="group" aria-label={t("Kind of asset")}>
        {kinds.map((k) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); }}>{kindLabel[k]}</button>)}
      </div>
      <label className="field"><span>{t("Name")}</span>
        <input className="text-input" aria-label={t("Name of the asset")} autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t("For example: Ada, or Rooftop at night")} /></label>

      {visual && <>
        <label className="field"><span>{t("Describe it")}</span>
          <textarea className="text-input" aria-label={t("Describe it")} rows={4} maxLength={MAX_OWN} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }}
            placeholder={t("What it looks like: materials, colours, age, mood, art style…")} /></label>
        <PromptHelp dir={dir} kind={kind} name={name} text={text} onUse={setText} onError={setErr} />
        <RefPictures dir={dir} refs={refs} extensions={extensions} onChange={setRefs} onError={setErr} />

        <div className="as-new-row">
          <ShapeSelect value={shape} onChange={setShape} />
          <label className="field"><span>{t("Service")}</span>
            <select className="text-input" aria-label={t("Image service")} value={provider} onChange={(e) => { setProvider(e.target.value); setModel(AUTO_IMAGE_MODEL[e.target.value]); }}>
              {PROVIDERS.map(([p, label]) => <option key={p} value={p}>{label}{keys && !keys[p as keyof KeyStatus] ? t(" (no key)") : ""}</option>)}</select></label>
        </div>
        <div className="field"><span>{t("Image model")}</span>
          <ModelPicker catalog={catalog} value={model} onChange={setModel} label={t("Image model")} onRefresh={async () => setCatalog(await api.renderCatalog(provider, "image", true))} />
        </div>
        {notes.map((n) => <p key={n} className="mp-warn" role="note">{n}</p>)}
      </>}

      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions as-new-actions">
        <span className="dim">{why}</span>
        <div style={{ flex: 1 }} />
        <button type="button" className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button type="submit" className={`btn ${visual ? "ghost" : "primary"}`} disabled={!named || busy}>{visual ? t("Create without a picture") : t("Create")}</button>
        {visual && <button type="button" className="btn primary" disabled={!named || !described || !est || noKey || busy} onClick={generate}><I.ImageIcon size={15} /> {busy ? t("Working…") : t("Create and generate…")}</button>}
      </div>
    </Sheet>
  );
}
