import { t as tr } from "./i18n";
import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type RefKind } from "./api";
import * as I from "./icons";

/** The parts of "make a picture" shared by the Create window and an asset's own page: writing help, added reference pictures and shape. */

export const SHAPES = [["", tr("Best for this kind")], ["1:1", "Square 1:1"], ["3:2", "Landscape 3:2"], ["2:3", "Portrait 2:3"], ["4:3", "Landscape 4:3"], ["3:4", "Portrait 3:4"], ["16:9", "Wide 16:9"], ["9:16", "Tall 9:16"]];
export const MAX_REFS = 3;
type Help = { prompt: string; source: "ai" | "template"; add: string[] };
export type Sent = { shape?: string | null; refs_asked?: number; refs_sent?: number };

/** What the model will not do as asked, in plain words. */
export const sentNotes = (est: Sent | null, shape: string): string[] => [
  est?.shape === null ? tr("This model chooses its own shape.") : est?.shape && est.shape !== shape ? tr("This model makes {shape}, the nearest to {shape2}.", { shape: est.shape, shape2: shape }) : "",
  est?.refs_asked && (est.refs_sent ?? 0) < est.refs_asked ? (est.refs_sent ? tr("This model looks at only {refs_sent} of the {refs_asked} pictures.", { refs_sent: est.refs_sent, refs_asked: est.refs_asked }) : tr("This model cannot look at pictures: choose an edit or image-to-image model.")) : "",
].filter(Boolean);

/** "Help me write it": a suggestion shown beside your words, used only if you say so. */
export function PromptHelp({ dir, kind, name, text, onUse, onError }: { dir: string; kind: RefKind; name: string; text: string; onUse: (t: string) => void; onError: (m: string) => void }) {
  const [help, setHelp] = useState<(Help & { kind: RefKind }) | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    setBusy(true); onError("");
    try { const h = await api.refgen<Help>(dir, "improve", { kind, name: name.trim(), text: text.trim() }); setHelp(h?.prompt ? { ...h, kind } : null); }
    catch (e) { onError(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="as-new-help">
        <button type="button" className="btn sm ghost" disabled={busy || (!name.trim() && !text.trim())} onClick={ask}><I.Wand size={14} /> {busy ? tr("Thinking…") : tr("Help me write it")}</button>
        <span className="dim">{tr("Uses your AI brain if one is set up (a cloud brain may charge a fraction of a cent).")}</span>
      </div>
      {help && help.kind === kind && <div className="as-card as-new-suggest" role="region" aria-label={tr("Suggested description")}>
        <b>{help.source === "ai" ? tr("Suggested wording") : tr("No AI brain answered, so here is a starting point")}</b>
        <p>{help.prompt}</p>
        {help.add.length > 0 && <p className="dim">{tr("Worth adding:")}{" "}{help.add.join(", ")}.</p>}
        <div className="as-actions">
          <button type="button" className="btn sm ghost" onClick={() => setHelp(null)}>{tr("Keep mine")}</button>
          <button type="button" className="btn sm primary" onClick={() => { onUse(help.prompt); setHelp(null); }}>{tr("Use this wording")}</button>
        </div>
      </div>}
    </>
  );
}

export function RefPictures({ dir, refs, extensions, onChange, onError }: { dir: string; refs: string[]; extensions: string[]; onChange: (r: string[]) => void; onError: (m: string) => void }) {
  const add = async () => {
    onError("");
    try {
      const f = await open({ multiple: false, filters: [{ name: "Pictures", extensions }] });
      if (typeof f !== "string") return;
      const rel = (await api.importReference(dir, f)).ref.replace(/^project:/, "");
      if (!refs.includes(rel)) onChange([...refs, rel].slice(0, MAX_REFS));
    } catch (e) { onError(errorText(e)); }
  };
  return (
    <div className="field"><span>{tr("Reference pictures")}{" "}<span className="dim">{tr("optional, up to {MAX_REFS}", { MAX_REFS: MAX_REFS })}</span></span>
      <div className="as-new-refs">
        {refs.map((f, n) => <figure key={f}><img src={api.mediaUrl(`${dir}/${f}`)} alt={tr("Reference {n}", { n: n + 1 })} />
          <button type="button" className="icon-btn" aria-label={tr("Remove reference {n}", { n: n + 1 })} onClick={() => onChange(refs.filter((x) => x !== f))}><I.Close size={12} /></button></figure>)}
        {refs.length < MAX_REFS && <button type="button" className="btn sm ghost" onClick={add}><I.ImageIcon size={14} />{" "}{tr("Add a picture…")}</button>}
      </div>
    </div>
  );
}

export function ShapeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="field"><span>{tr("Shape")}</span>
      <select className="text-input" aria-label={tr("Picture shape")} value={value} onChange={(e) => onChange(e.target.value)}>
        {SHAPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  );
}
