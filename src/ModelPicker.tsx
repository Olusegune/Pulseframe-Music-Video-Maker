import { t as tr } from "./i18n";
import { useId, useRef, useState } from "react";
import * as I from "./icons";
import { errorText, type CatalogItem } from "./api";

/** Kie lists models as "Family · Title" (for example "GPT Image · GPT Image 2.5 Flare - Image To Image"); other providers give a plain title. */
const split = (c: CatalogItem): [string, string] => {
  const i = c.title.indexOf(" · ");
  return i > 0 ? [c.title.slice(0, i), c.title.slice(i + 3)] : [c.category ? c.category.replace(/-/g, " ") : "Models", c.title];
};

/** A short name for a recommended model's button: "Google - Nano Banana 2.1" -> "Nano Banana 2.1", "GPT Image 2.5 Flare - Image To Image" -> "GPT Image 2.5 Flare". */
export const shortName = (c: CatalogItem): string => {
  let t = split(c)[1];
  t = t.replace(/\s*[-–]\s*(?:image\s*to\s*image|image\s*to\s*video|text\s*to\s*video|edit)\s*$/i, "").replace(/^(?:Google|Bytedance)\s*[-–]\s*/i, "").replace(/^bytedance-/i, "").trim();
  return t || c.title;
};

/** What the list says after a model's name: new, takes a video, cannot see your pictures, good at text. */
export const marks = (c: CatalogItem): string => [c.fresh ? "NEW" : "", c.video ? tr("takes video") : "", c.sees === false ? tr("text only") : "", c.text ? tr("clean text") : ""].filter(Boolean).join(" · ");

/**
 * Choose a model. One row says which is chosen; opening it gives a search box, the recommended models first and the rest grouped by family, each marked NEW, "takes video" (it can be sent
 * a rough animation), "text only" (it cannot see your character sheets, so faces and the look can drift) or "clean text". Any model id can be typed, and "Refresh list" asks the provider again.
 */
export function ModelPicker({ catalog, value, onChange, onBlur, label, id, onRefresh }: {
  catalog: CatalogItem[]; value: string; onChange: (model: string) => void; onBlur?: (value: string) => void; label: string; id?: string; onRefresh?: () => Promise<void> | void;
}) {
  const panelId = useId();
  const row = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const [only, setOnly] = useState<"" | "video" | "text">("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const picked = catalog.find((c) => c.model === value);

  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = catalog.filter((c) => (!only || c[only]) && words.every((w) => `${c.title} ${c.model}`.toLowerCase().includes(w)));
  const rec = shown.filter((c) => c.rec != null).sort((a, b) => (a.rec ?? 0) - (b.rec ?? 0));
  const groups = new Map<string, CatalogItem[]>();
  for (const c of shown.filter((c) => c.rec == null)) groups.set(split(c)[0], [...(groups.get(split(c)[0]) ?? []), c]);
  const sections: [string, CatalogItem[]][] = [...(rec.length ? [["Recommended", rec] as [string, CatalogItem[]]] : []), ...Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b))];

  const close = () => { setOpen(false); setFind(""); row.current?.focus(); };
  const choose = (model: string) => { onChange(model); close(); };
  const useTyped = () => { const m = typed.trim(); if (!m) return; onChange(m); onBlur?.(m); setTyped(""); close(); };
  const tags = (c: CatalogItem) => <>{c.fresh && <span className="mp-new">{tr("NEW")}</span>}{c.video && <span className="mp-tag ok">{tr("takes video")}</span>}{c.sees === false && <span className="mp-tag">{tr("text only")}</span>}{c.text && <span className="mp-tag">{tr("clean text")}</span>}</>;

  return (
    <div className="model-picker" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <button ref={row} id={id} type="button" className="mp-current" aria-expanded={open} aria-controls={panelId} aria-label={`${label}: ${picked ? split(picked)[1] : value || tr("none chosen")}`}
              title={value} onClick={() => (open ? close() : setOpen(true))}>
        <span className="mp-name">{picked ? shortName(picked) : value || tr("Choose a model…")}</span>{picked && tags(picked)}<I.Chevron size={14} />
      </button>
      {picked && picked.sees === false && (
        <p className="mp-warn" role="note">{tr("This model only reads words: it cannot see your character sheets or style pictures, so faces and the look can drift. For keyframes, pick an edit or image-to-image model.")}</p>
      )}
      {open && (
        <div className="mp-panel" id={panelId}>
          <input type="search" className="text-input" aria-label={tr("Find a model ({label})", { label: label })} placeholder={tr("Search models")} value={find} onChange={(e) => setFind(e.target.value)} autoFocus />
          <div className="mp-filters">
            {catalog.some((c) => c.video) && <label className="mp-check"><input type="checkbox" checked={only === "video"} onChange={(e) => setOnly(e.target.checked ? "video" : "")} />{" "}{tr("Takes video")}</label>}
            {catalog.some((c) => c.text) && <label className="mp-check"><input type="checkbox" checked={only === "text"} onChange={(e) => setOnly(e.target.checked ? "text" : "")} />{" "}{tr("Good at clean text")}</label>}
            {onRefresh && <button type="button" className="btn sm ghost" disabled={busy} onClick={async () => { setBusy(true); setFailed(""); try { await onRefresh(); } catch (e) { setFailed(errorText(e)); } finally { setBusy(false); } }}
                                  title={tr("Ask the service for its current list: shows models added today")}>{busy ? tr("Refreshing…") : tr("Refresh list")}</button>}
          </div>
          {failed && <p className="error-text" role="alert">{failed}</p>}
          <div className="mp-options" role="group" aria-label={tr("{label} choices", { label: label })}>
            {sections.map(([family, items]) => (
              <div key={family} role="group" aria-label={family}>
                <div className="mp-label">{family}</div>
                {items.map((c) => <button key={c.model} type="button" className={`mp-option ${c.model === value ? "on" : ""}`} aria-pressed={c.model === value} title={c.model} onClick={() => choose(c.model)}>
                  <span className="mp-name">{split(c)[1]}</span>{tags(c)}</button>)}
              </div>
            ))}
            {!shown.length && <p className="dim">{tr("No model matches.")}</p>}
          </div>
          <div className="mp-typed">
            <input className="text-input" aria-label={tr("Model id ({label})", { label: label })} placeholder={tr("or type a model id")} value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); useTyped(); } }} />
            <button type="button" className="btn sm" disabled={!typed.trim()} onClick={useTyped}>{tr("Use")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
