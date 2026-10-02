import { useId } from "react";
import type { CatalogItem } from "./api";

/** Kie lists models as "Family · Title" (for example "GPT Image · GPT Image 2.5 Flare - Image To Image"); other providers give a plain title. */
const split = (c: CatalogItem): [string, string] => {
  const i = c.title.indexOf(" · ");
  return i > 0 ? [c.title.slice(0, i), c.title.slice(i + 3)] : [c.category ? c.category.replace(/-/g, " ") : "Models", c.title];
};

/** A GPT Image model that can take reference images (what keyframes with characters need): "GPT Image 2.5 Flare - Image To Image" -> "2.5 Flare". */
const gptChip = (c: CatalogItem): string | null => {
  const [family, title] = split(c);
  if (!/gpt/i.test(family) || !/image.?to.?image/i.test(title)) return null;
  return title.replace(/\s*[-–]\s*image.?to.?image/i, "").replace(/^GPT\s*Image[-\s]*/i, "").trim() || title;
};

/**
 * Choose a model: grouped by family in a list (GPT Image first), quick buttons for GPT Image models that take reference images,
 * and a box to type any model id (a new model the list doesn't have yet).
 */
export function ModelPicker({ catalog, value, onChange, onBlur, label, id }: {
  catalog: CatalogItem[]; value: string; onChange: (model: string) => void; onBlur?: (value: string) => void; label: string; id?: string;
}) {
  const listId = useId();
  const groups = new Map<string, CatalogItem[]>();
  for (const c of catalog) {
    const [family] = split(c);
    groups.set(family, [...(groups.get(family) ?? []), c]);
  }
  const ordered = Array.from(groups.entries()).sort(([a], [b]) => Number(/gpt/i.test(b)) - Number(/gpt/i.test(a)) || a.localeCompare(b));
  const known = catalog.some((c) => c.model === value);
  const chips = catalog.map((c) => [c, gptChip(c)] as const).filter((x): x is readonly [CatalogItem, string] => x[1] !== null);
  return (
    <div className="model-picker">
      {catalog.length > 0 && (
        <select aria-label={`${label} (list)`} value={known ? value : ""} onChange={(e) => e.target.value && onChange(e.target.value)}>
          {!known && <option value="">{value ? `Custom: ${value}` : "Choose a model…"}</option>}
          {ordered.map(([family, items]) => (
            <optgroup key={family} label={`${family} (${items.length})`}>
              {items.map((c) => <option key={c.model} value={c.model}>{split(c)[1]}</option>)}
            </optgroup>
          ))}
        </select>
      )}
      {chips.length > 0 && (
        <div className="model-chips" role="group" aria-label="GPT Image models that take reference images">
          <span className="dim">GPT Image</span>
          {chips.map(([c, name]) => (
            <button key={c.model} type="button" className={`btn sm ${c.model === value ? "primary" : "ghost"}`} aria-pressed={c.model === value}
                    title={`${c.title} (${c.model})`} onClick={() => onChange(c.model)}>{name}</button>
          ))}
        </div>
      )}
      <input id={id} className="text-input" list={listId} value={value} onChange={(e) => onChange(e.target.value)} onBlur={(e) => onBlur?.(e.target.value)}
             aria-label={label} placeholder="or type a model id" />
      <datalist id={listId}>{catalog.map((c) => <option key={c.model} value={c.model}>{c.title}</option>)}</datalist>
    </div>
  );
}
