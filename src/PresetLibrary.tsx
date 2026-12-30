import { t } from "./i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { Sheet } from "./Sheet";
import { api, errorText, type PresetCatalog, type PresetChange, type PresetPlan, type PresetRow } from "./api";
import * as I from "./icons";
import { resolveStack } from "./pendingPresets";
import "./presets.css";

export type PresetFilter = "all" | "favorites" | "mine" | PresetRow["type"];
export const FILTERS: { id: PresetFilter; label: string }[] = [
  { id: "all", label: t("All") }, { id: "production", label: t("Production") }, { id: "treatment", label: t("Music treatment") }, { id: "performance", label: t("Performance") },
  { id: "visual", label: t("Visual") }, { id: "delivery", label: t("Delivery") }, { id: "favorites", label: t("Favourites") }, { id: "mine", label: t("Mine") },
];
const KEY_LABEL: Record<string, string> = { look: "Look", acting: t("Acting style"), controls: t("Performance controls"), delivery: "Delivery", aspect: t("Frame shape") };
const STATUS_TEXT: Record<string, string> = { new: "New", same: t("Already so"), yours: "Yours: kept", replace: "Replaced" };

/** Pure: a soft, repeatable colour for a preset's card, so every preset looks like itself before it has a picture. */
export function thumbStyle(id: string): { background: string } {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { background: `linear-gradient(135deg, hsl(${h} 38% 22%), hsl(${(h + 48) % 360} 42% 34%))` };
}

/** Pure: where a preset's picture is shipped (public/presets/<id>.webp). A preset without one keeps its colour tile. */
export const thumbSrc = (id: string): string => `presets/${id}.webp`;

/** A card's picture: the preset's own image when there is one, otherwise a soft colour tile with its kind. The tile is always underneath, so a missing or slow picture never leaves a hole. */
export function PresetThumb({ id, kind }: { id: string; kind: string }) {
  const [ok, setOk] = useState(true);
  return (
    <div className="prs-thumb" style={thumbStyle(id)} aria-hidden="true">
      {ok && <img src={thumbSrc(id)} alt="" loading="lazy" onError={() => setOk(false)} />}
      <span>{kind === "treatment" ? t("music") : kind}</span>
    </div>);
}

/** Pure: a setting's name, in words. */
export const keyLabel = (k: string): string => KEY_LABEL[k] ?? k;
/** Pure: what a status means, in words. */
export const statusText = (s: string): string => STATUS_TEXT[s] ?? s;

/** Pure: a setting's value, in words (a look by its name, controls as a short list). */
export function valueText(key: string, v: unknown, looks: Record<string, string> = {}): string {
  if (v == null || v === "") return t("not chosen");
  if (key === "look") return looks[String(v)] ?? String(v);
  if (key === "delivery") return String((v as { export?: string }).export ?? "").replace(/^./, (c) => c.toUpperCase());
  if (key === "controls") {
    const e = Object.entries(v as Record<string, unknown>);
    return e.length ? e.map(([k, x]) => `${k.replace("_", " ")} ${x}`).join(", ") : "none";
  }
  return String(v);
}

/** Pure: the stack after pressing Add or Remove on a preset (order is the order they were added; adding twice does nothing). */
export function toggleInStack(stack: string[], id: string): string[] {
  return stack.includes(id) ? stack.filter((x) => x !== id) : [...stack, id];
}

/** Pure: which presets a filter and a search show, with the ones suggested for this song first. */
export function filterPresets(rows: PresetRow[], filter: PresetFilter, query: string): PresetRow[] {
  const q = query.trim().toLowerCase();
  const shown = rows.filter((p) => (filter === "all" ? true : filter === "favorites" ? p.favorite : filter === "mine" ? p.mine : p.type === filter)
    && (!q || `${p.name} ${p.description} ${p.use}`.toLowerCase().includes(q)));
  return [...shown].sort((a, b) => (b.suggested?.score ?? 0) - (a.suggested?.score ?? 0));
}

/** Pure: the sentence under the preview: what will happen, in a line. */
export function planSummary(changes: Pick<PresetChange, "status">[]): string {
  const n = (s: string) => changes.filter((c) => c.status === s).length;
  const bits = [n("new") + n("replace") ? `${n("new") + n("replace")} will change` : "", n("yours") ? `${n("yours")} of yours will be kept` : "", n("same") ? `${n("same")} already so` : ""].filter(Boolean);
  return bits.length ? bits.join(" · ") : t("Nothing to change.");
}

/**
 * Creative presets: a recipe for the look, the acting, the controls and the delivery of a video, that you can stack, preview, apply and undo. Choosing one never makes, regenerates or charges anything:
 * only settings change, what you already chose is kept unless you say otherwise, and a scene's or a shot's own look and every approved picture and take are left alone. Suggestions come from the
 * song and are only suggestions.
 */
export function PresetLibrarySheet({ dir, onClose, onChanged, onUse, initialStack }: { dir: string | null; onClose: () => void; onChanged?: () => void; onUse?: (stack: string[]) => void; initialStack?: string[] }) {
  const browse = dir === null;           // before there is a project (from Home): look around, choose a stack for the next song; nothing can be applied or kept yet
  const [cat, setCat] = useState<PresetCatalog | null>(null);
  const [stack, setStack] = useState<string[]>(initialStack ?? []);
  const [filter, setFilter] = useState<PresetFilter>("all");
  const [query, setQuery] = useState("");
  const [plan, setPlan] = useState<PresetPlan | null>(null);
  const [replace, setReplace] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mineName, setMineName] = useState("");
  const load = useCallback(() => api.presets<PresetCatalog>(dir ?? "", "catalog").then((c) => { setCat(c); setStack((s) => (s.length ? s : c.stack)); }).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true); setErr(""); setNote("");
    try { await fn(); await load(); if (done) setNote(done); onChanged?.(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const looks = cat?.look_names ?? {};
  const rows = useMemo(() => filterPresets(cat?.presets ?? [], filter, query), [cat, filter, query]);
  const byId = useMemo(() => new Map((cat?.presets ?? []).map((p) => [p.id, p])), [cat]);
  const preview = async () => { setErr(""); setPlan(null); setReplace([]); try { setPlan(await api.presets<PresetPlan>(dir ?? "", "plan", { stack })); } catch (e) { setErr(errorText(e)); } };
  const apply = () => run(async () => {
    const r = await api.presets<{ changed: string[]; kept: string[] }>(dir ?? "", "apply", { stack, replace });
    setPlan(null);
    setNote(r.changed.length ? `Applied: ${r.changed.map(keyLabel).join(", ").toLowerCase()}.${r.kept.length ? t(" Kept yours: {n}.", { n: r.kept.map(keyLabel).join(", ").toLowerCase() }) : ""}` : t("Nothing needed to change."));
  });
  const undo = () => run(async () => {
    const r = await api.presets<{ restored: string[]; kept_as_changed_since: string[] }>(dir ?? "", "undo");
    setPlan(null);
    setNote(t("Put back: {n}.{n2}", { n: r.restored.map(keyLabel).join(", ").toLowerCase() || t("nothing"), n2: r.kept_as_changed_since.length ? t(" Left as you changed it since: {n}.", { n: r.kept_as_changed_since.map(keyLabel).join(", ").toLowerCase() }) : "" }));
  });
  const exportOne = async (id: string) => {
    const path = await saveDialog({ defaultPath: `${id}.json`, filters: [{ name: "Pulseframe preset", extensions: ["json"] }] });
    if (path) await run(() => api.presets(dir ?? "", "export", { id, path }), t("Saved as a file you can share."));
  };
  const importOne = async () => {
    const path = await openDialog({ filters: [{ name: "Pulseframe preset", extensions: ["json"] }] });
    if (typeof path === "string") await run(() => api.presets(dir ?? "", "import_file", { path }), "Imported. It is under Mine.");
  };
  return (
    <Sheet onDismiss={onClose} label={t("Creative presets")} className="prs-sheet">
      <div className="rv-head">
        <div><h2>{t("Creative presets")}</h2><p className="sub">{t("Start from a recipe, then change anything. Choosing one never makes, regenerates or charges anything.")}{browse ? t(" Choose the ones you like now; they are applied to your next project.") : ""}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      <div className="prs-tools">
        <div className="prs-filters" role="group" aria-label={t("Kind of preset")}>
          {FILTERS.map((f) => <button key={f.id} className={`chip ${filter === f.id ? "on" : ""}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
        <input type="search" className="prs-search" placeholder={t("Search presets")} aria-label={t("Search presets")} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {cat && cat.song.bpm != null && <p className="dim prs-song">{t("Suggestions are for your song: {bpm} BPM, {energy} energy. They are only suggestions; nothing is chosen for you.", { bpm: cat.song.bpm, energy: cat.song.energy })}</p>}
      <div className="prs-stack" aria-label={t("Your stack")}>
        <b>{t("Your stack")}</b>
        {stack.length === 0 && <span className="dim">{t("Add presets below. Later ones win over earlier ones; what you already chose is kept.")}</span>}
        {stack.map((id, i) => <span key={id} className="prs-pill"><i>{i + 1}</i>{byId.get(id)?.name ?? id}<button aria-label={t("Remove {n} from the stack", { n: byId.get(id)?.name ?? id })} onClick={() => { setStack(toggleInStack(stack, id)); setPlan(null); }}><I.Close size={12} /></button></span>)}
        <div className="prs-stack-actions">
          {browse ? <button className="btn primary" disabled={stack.length === 0} onClick={() => onUse?.(stack)}>{t("Use for my next song")}</button> : <>
            <button className="btn primary" disabled={busy || stack.length === 0} onClick={preview}>{t("Preview changes")}</button>
            <button className="btn" disabled={busy || !cat?.applied} onClick={undo} title={t("Puts back what the last application changed, but only where it is still as it left it")}>{t("Undo last")}</button></>}
        </div>
      </div>
      {browse && stack.length > 0 && cat && (
        <section className="prs-plan" aria-label={t("What this stack would set")}>
          <h3>{t("What this stack would set")}</h3>
          <ul>{resolveStack(cat.presets, stack).map((c) => <li key={c.key} className="prs-ch new"><b>{keyLabel(c.key)}</b><span>{valueText(c.key, c.value, looks)}</span><span className="prs-st">{t("from")}{" "}{byId.get(c.by)?.name ?? c.by}</span></li>)}</ul>
          <p className="dim prs-note">{t("Applied once to the next project you make. Anything you choose yourself afterwards is kept, a song's own energy decides nothing, and nothing is made or charged.")}</p>
        </section>)}
      {plan && (
        <section className="prs-plan" aria-label={t("What applying would change")}>
          <h3>{t("What this would change")}</h3>
          <p className="dim">{planSummary(plan.changes)}</p>
          <ul>
            {plan.changes.map((c) => (
              <li key={c.key} className={`prs-ch ${c.status}`}>
                <b>{keyLabel(c.key)}</b>
                <span>{valueText(c.key, c.now, looks)} → {valueText(c.key, c.to, looks)}</span>
                <span className="prs-st">{statusText(replace.includes(c.key) ? "replace" : c.status)}</span>
                {c.status === "yours" && <label className="prs-rep"><input type="checkbox" checked={replace.includes(c.key)} onChange={(e) => setReplace(e.target.checked ? [...replace, c.key] : replace.filter((k) => k !== c.key))} />{" "}{t("Replace mine")}</label>}
              </li>))}
          </ul>
          {plan.notes.map((n) => <p key={n} className="dim prs-note">{n}</p>)}
          <div className="prs-stack-actions"><button className="btn primary" disabled={busy} onClick={apply}>{t("Apply")}</button><button className="btn" onClick={() => setPlan(null)}>{t("Cancel")}</button></div>
        </section>)}
      {!cat && !err && <p className="dim">{t("Loading…")}</p>}
      {cat && rows.length === 0 && <div className="pd-empty"><b>{t("No presets here.")}</b><p className="dim">{t("Try another kind, or clear the search.")}</p></div>}
      <ul className="prs-grid">
        {rows.map((p) => (
          <li key={p.id} className={`prs-card ${p.in_stack || stack.includes(p.id) ? "on" : ""}`}>
            <PresetThumb id={p.id} kind={p.type} />
            <div className="prs-body">
              <div className="prs-top"><b>{p.name}</b>
                {!browse && <button className="icon-btn" aria-pressed={p.favorite} aria-label={p.favorite ? t("Remove {name} from favourites", { name: p.name }) : t("Add {name} to favourites", { name: p.name })} onClick={() => run(() => api.presets(dir ?? "", "favorite", { id: p.id, on: !p.favorite }))}>{p.favorite ? "★" : "☆"}</button>}</div>
              <p className="dim prs-desc">{p.description}</p>
              {p.suggested && <p className="prs-sug"><I.Sparkle size={12} />{" "}{t("Suggested for your song:")}{" "}{p.suggested.why}</p>}
              {p.includes.length > 0 && <p className="dim prs-inc">{t("Includes")}{" "}{p.includes.map((i) => byId.get(i)?.name ?? i).join(", ")}</p>}
              <div className="prs-actions">
                <button className={`btn ${stack.includes(p.id) ? "" : "primary"}`} onClick={() => { setStack(toggleInStack(stack, p.id)); setPlan(null); }}>{stack.includes(p.id) ? t("Remove from stack") : t("Add to stack")}</button>
                {!browse && <button className="link" onClick={() => exportOne(p.id)}>{t("Export")}</button>}
                {!browse && p.mine && <button className="link" onClick={() => run(() => api.presets(dir ?? "", "delete_mine", { id: p.id }), "Deleted.")}>{t("Delete")}</button>}
              </div>
            </div>
          </li>))}
      </ul>
      <div className="rv-foot prs-foot">
        {browse ? <span className="dim">{t("Suggestions for your song appear here once a project has one.")}</span> : <>
        <input className="prs-name" placeholder={t("Name your choices to keep them as a preset")} aria-label={t("Name for your own preset")} value={mineName} onChange={(e) => setMineName(e.target.value)} />
        <button className="btn" disabled={busy || !mineName.trim()} onClick={() => run(async () => { await api.presets(dir ?? "", "save_mine", { name: mineName, stack }); setMineName(""); }, t("Kept under Mine."))}>{t("Keep as my preset")}</button>
        <button className="btn" disabled={busy} onClick={importOne}>{t("Import a preset file")}</button></>}
        <div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>{t("Close")}</button>
      </div>
    </Sheet>
  );
}
