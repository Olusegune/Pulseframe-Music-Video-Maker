import { t as tr } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type Library, type RefItem, type RefKind, type Revision } from "./api";
import { AffectedShots } from "./AffectedShots";
import { AssetCreate } from "./AssetCreate";
import { AssetPrompt } from "./AssetPrompt";
import { RemovedNote, useAssetOps } from "./AssetEdit";
import { isPicture, KIND_LABEL, LibrarySheet, MasterNote, rolesFor } from "./Board";
import { AssetImport } from "./AssetImport";
import { CropBoard } from "./CropBoard";
import { PackTab } from "./PackTab";
import { Fold } from "./Fold";
import { ProportionsTab } from "./ProportionsTab";
import { RefGenSheet } from "./RefGen";
import { Sheet } from "./Sheet";
import * as I from "./icons";

const KINDS: RefKind[] = ["character", "wardrobe", "set", "prop", "lighting", "style"];       // the things that have pictures
const PICTURES = ["png", "jpg", "jpeg", "webp"];
const ANGLES: Partial<Record<RefKind, string[]>> = { character: ["front", "three_quarter", "side", "back", "face"], wardrobe: ["front", "back"], prop: ["front", "three_quarter", "side"] };
const ANGLE: Record<string, string> = { front: "Front", three_quarter: "Three-quarter", side: "Side", back: "Back", face: "Face" };
const GROUP: Partial<Record<RefKind, string>> = { character: "Characters", wardrobe: "Wardrobe", set: "Sets", prop: "Props", lighting: "Lighting", style: "Style" };
const ALWAYS: RefKind[] = ["character", "wardrobe", "set", "prop"];
const TABS = ["Overview", "Views", "Proportions", "Reference pack", "Versions", "Details"] as const;
const HOW: Record<string, string> = { generated: tr("Made here"), chosen: tr("Chosen by you"), found: "Added", imported: "Imported" };

/** The library writes its rules into the notes as sentences; what is left is the description. */
export function describeAsset(it: RefItem): string {
  let text = it.notes ?? "";
  if (it.locked_rules?.length) text = text.replace(`Locked: ${it.locked_rules.join("; ")}.`, "");
  if (it.flexible_rules?.length) text = text.replace(`May vary: ${it.flexible_rules.join("; ")}.`, "");
  return text.trim();
}

/** One asset at a time: its pictures and what each is for, every earlier version, and the shots that use it. Same library as the Library sheet. */
export function AssetStudio({ dir, scenes, onClose, onChanged }: {
  dir: string; scenes: { number: number; heading: string }[]; onClose: () => void; onChanged: () => void;
}) {
  const [lib, setLib] = useState<Library | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [usedIn, setUsedIn] = useState<Record<string, string[]>>({});
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const [creating, setCreating] = useState(false);
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [marked, setMarked] = useState<string[] | null>(null);       // not null while choosing several to delete
  const [panel, setPanel] = useState<"make" | "views" | "library" | "affected" | "import" | null>(null);
  const [err, setErr] = useState("");
  const [sceneOf, setSceneOf] = useState<Record<string, number>>({});
  const [find, setFind] = useState("");
  const [only, setOnly] = useState<RefKind | null>(null);
  const [shut, setShut] = useState<RefKind[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const shapeGuard = useRef<(() => Promise<boolean>) | null>(null);
  const registerShapeGuard = useCallback((guard: (() => Promise<boolean>) | null) => { shapeGuard.current = guard; }, []);
  const leave = async (action: () => void) => { if (await (shapeGuard.current?.() ?? true)) action(); };
  const selectTab = (next: (typeof TABS)[number]) => { if (next !== tab) void leave(() => setTab(next)); };
  const close = () => { void leave(onClose); };
  const [shown, setShown] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [cutting, setCutting] = useState(false);
  const [full, setFull] = useState(false);
  const [allScenes, setAllScenes] = useState(false);
  const [missing, setMissing] = useState<number | null>(null);        // how many assets have no picture of their own

  const load = useCallback(() => {
    api.library<Library>(dir, "library").then(setLib).catch((e) => setErr(errorText(e)));
    api.storyboard(dir).then((b) => {
      const used: Record<string, string[]> = {};
      for (const s of b.shots) for (const r of s.references) (used[r.id] ??= []).push(s.id);
      setUsedIn(used);
      setSceneOf(Object.fromEntries(b.shots.map((sh) => [sh.id, sh.scene])));
    }).catch(() => setUsedIn({}));                      // no shot list yet: nothing uses anything
    api.refgen<{ candidates: unknown[] }>(dir, "status", {}).then((s) => setMissing(Array.isArray(s?.candidates) ? s.candidates.length : null)).catch(() => setMissing(null));
  }, [dir]);
  useEffect(() => { load(); }, [load]);
  const changed = useCallback(() => { load(); onChanged(); }, [load, onChanged]);
  const ops = useAssetOps(dir, PICTURES, useCallback((l: Library | null) => { if (l) setLib(l); changed(); }, [changed]));

  const items = (lib?.items ?? []).filter((i) => KINDS.includes(i.kind));
  const it: RefItem | undefined = items.find((i) => i.id === id) ?? items[0];
  const pictures = it?.files.filter(isPicture) ?? [];
  const history = [...(it?.revisions ?? [])].reverse();
  const angles = (it && !it.sheet && ANGLES[it.kind]) || [];
  const shaped = it?.kind === "character" && !it.sheet;
  const views = angles.map((a) => ({ angle: a, file: it?.views?.[a] && it.files.includes(it.views[a]) ? it.views[a] : undefined }));
  const made = views.filter((v) => v.file).length;
  const toMake = views.filter((v) => !v.file);

  useEffect(() => {
    const want = [...items.map((i) => i.files.find(isPicture)), ...pictures, ...history.map((r) => r.files[0]?.path), it?.view_sheet]
      .filter((f): f is string => !!f && !(f in thumbs));
    if (want.length) api.thumbs(dir, [...new Set(want)]).then((t) => setThumbs((o) => ({ ...o, ...t }))).catch(() => {});
  }, [lib, it?.id, it?.view_sheet]);   // eslint-disable-line react-hooks/exhaustive-deps

  const call = async (action: string, data: Record<string, unknown>) => {
    setErr("");
    try {
      setLib(await api.library<Library>(dir, action, data)); changed(); window.dispatchEvent(new Event("pf-library-changed"));
      return true;
    } catch (e) { setErr(errorText(e)); return false; }
  };
  const addPicture = async () => {
    if (!it) return;
    setErr("");
    try {
      const f = await open({ multiple: false, filters: [{ name: "Pictures", extensions: PICTURES }] });
      if (typeof f !== "string") return;
      const rel = (await api.importReference(dir, f)).ref.replace(/^project:/, "");
      await call("replace", { id: it.id, file: rel, index: null });
    } catch (e) { setErr(errorText(e)); }
  };
  const assemble = async () => {
    if (!it) return;
    setErr("");
    try { await api.refgen(dir, "sheet", { id: it.id }); changed(); } catch (e) { setErr(errorText(e)); }
  };
  const create = async (key: string, kind: RefKind, name: string, prompt: string) => {
    try { setLib(await api.library<Library>(dir, "upsert", { id: key, kind, name, files: [], ...(prompt && { prompt }) })); } catch (e) { return errorText(e); }
    changed(); window.dispatchEvent(new Event("pf-library-changed"));
    return "";
  };
  const created = (key: string, kind: RefKind) => {          // shown only now, so its page finds the picture that was just queued
    setId(key); setFind(""); setOnly(null); setShut((s) => s.filter((k) => k !== kind)); setTab("Overview"); setShown(0); setCreating(false);
  };
  const thumb = (f: string | undefined, alt: string, cls: string) => f && thumbs[f]
    ? <img className={cls} src={api.mediaUrl(`${dir}/${thumbs[f]}`)} alt={alt} />
    : <span className={`as-none ${cls}`} {...(alt ? { role: "img", "aria-label": `${alt}: no picture` } : { "aria-hidden": true })}><I.ImageIcon size={16} /></span>;
  const state = (r: Revision) => (r.id === it?.current ? tr("In use") : r.state === "rejected" ? "Rejected" : "Earlier");
  const when = (r: Revision) => [HOW[r.source?.how ?? ""], r.at && new Date(r.at * 1000).toLocaleDateString(), `${r.files.length} ${r.files.length === 1 ? "picture" : "pictures"}`].filter(Boolean).join(" · ");
  const pick = (i: RefItem) => { if (i.id !== it?.id) void leave(() => { setId(i.id); setShown(0); setZoom(false); setAllScenes(false); }); };

  const matches = items.filter((i) => i.name.toLowerCase().includes(find.trim().toLowerCase()));
  const kinds = KINDS.filter((k) => ALWAYS.includes(k) || items.some((i) => i.kind === k));
  const main = pictures[Math.min(shown, pictures.length - 1)];
  const owner = it?.owner ? items.find((i) => i.external_id === it.owner) : undefined;
  const used = (it && usedIn[it.id]) || [];
  const approved = (it && lib?.pinned?.[it.id]) || [];
  const behind = (it && lib?.behind?.[it.id]) || [];
  const byScene = used.reduce<Record<number, string[]>>((o, s) => { (o[sceneOf[s] ?? 0] ??= []).push(s); return o; }, {});
  const sceneRows = Object.entries(byScene).map(([n, ids]) => ({ n: Number(n), ids })).sort((a, b) => a.n - b.n);
  const description = it ? describeAsset(it) : "";
  const starting = it ? [description || it.name, it.locked_rules?.length ? tr("Keep exactly: {n}.", { n: it.locked_rules.join("; ") }) : ""].filter(Boolean).join(" ") : "";
  const usesOf = (ids: string[]) => [...new Set(ids.flatMap((x) => usedIn[x] ?? []))].sort();
  const removeOne = (i: RefItem) => leave(() => { void ops.remove(i, lib?.pinned?.[i.id] ?? [], usedIn[i.id] ?? []); });
  const mark = (x: string) => setMarked((m) => (m?.includes(x) ? m.filter((y) => y !== x) : [...(m ?? []), x]));

  const versions = (rows: Revision[]) => <ul className="as-history">{rows.map((r) => <li key={r.id}>{thumb(r.files[0]?.path, `${it!.name}, version ${r.id.slice(2)}`, "as-mini")}
    <b className="num">v{Number(r.id.slice(2))}</b><span className={`as-badge ${r.id === it!.current ? "ok" : ""}`}>{state(r)}</span><span className="dim">{when(r)}</span></li>)}</ul>;
  const viewCards = <ul className="as-views">{views.map((v) => <li key={v.angle}>{thumb(v.file, `${it?.name}, ${ANGLE[v.angle]} view`, "as-view")}
    <span><b>{ANGLE[v.angle]}</b><span className={`as-badge ${v.file ? "ok" : "no"}`}>{v.file ? tr("Added") : tr("Missing")}</span></span></li>)}</ul>;
  const makeViews = <button className="btn" onClick={() => setPanel("views")} title={tr("You see the price before anything is sent")}>{toMake.length ? tr("Make views…") : tr("Make views again…")}</button>;
  const pictureButtons = <div className="as-actions">
    {it && ["character", "wardrobe", "set", "prop"].includes(it.kind) && !it.sheet &&
      <button className="btn" onClick={() => { void leave(() => { setTab("Overview"); setTimeout(() => document.querySelector(".as-create-image")?.scrollIntoView?.({ block: "start", behavior: "smooth" }), 0); }); }}
        title={tr("Write what it should look like and make a picture. You see the price first.")}><I.Sparkle size={15} />{" "}{tr("Create an image…")}</button>}
    <button className="btn" onClick={addPicture}><I.ImageIcon size={15} />{" "}{tr("Add my picture…")}</button>
    {!!pictures.length && <button className="btn ghost" onClick={() => it && ops.replacePicture(it)}><I.Refresh size={15} />{" "}{tr("Replace the main picture…")}</button>}
    {!!pictures.length && <button className="btn ghost" onClick={() => setCutting(true)} title={tr("Make a new asset from part of the picture shown. Free.")}><I.Focus size={15} />{" "}{tr("Cut out a part…")}</button>}
  </div>;

  return (
    <Sheet onDismiss={close} label={tr("Asset studio")} className="asset-studio">
      <div className="as-top"><I.Layers size={22} /><h2>{tr("Asset studio")}</h2><div style={{ flex: 1 }} />
        <button className="btn ghost" onClick={() => { void leave(() => setPanel("make")); }} title={tr("Make pictures for assets that have none. You see the price before anything is sent.")} disabled={missing === 0}>{missing === 0 ? tr("No pictures missing") : missing ? tr("Make missing pictures ({missing})…", { missing: missing }) : tr("Make missing pictures…")}</button>
        <button className="btn ghost" onClick={() => { void leave(() => setPanel("import")); }} title={tr("Bring in your own pictures or a ProducerOne package. Free, nothing is rendered.")}>{tr("Import…")}</button>
        <button className="btn" onClick={() => { void leave(() => setPanel("library")); }} title={tr("Names, notes, scenes and removing")}><I.Folder size={15} />{" "}{tr("Open the library…")}</button>
        <button className="btn primary" onClick={() => { void leave(() => setCreating(true)); }}>{tr("Create asset")}</button>
        <button className="icon-btn" onClick={close} aria-label={tr("Close")}><I.Close size={18} /></button></div>
      {(err || ops.err) && <div className="error-text" role="alert">{err || ops.err}</div>}
      {ops.removed && <RemovedNote name={ops.removed.name} onUndo={ops.undo} onDismiss={ops.dismiss} />}
      {!lib ? <div className="dim">{tr("Loading…")}</div> : !it ? <p className="dim as-empty">{tr("No assets yet. Press Create asset, and start with a character: they matter most.")}</p> :
        <div className="as-body">
          <nav className={`as-list ${layout}`} aria-label={tr("Assets")}>
            <div className="as-find"><I.Search size={15} /><input type="search" aria-label={tr("Find assets")} placeholder={tr("Find assets")} value={find} onChange={(e) => setFind(e.target.value)} /></div>
            <div className="as-chips" role="group" aria-label={tr("Show")}>
              <button aria-pressed={only === null} onClick={() => setOnly(null)}>{tr("All")}</button>
              {kinds.map((k) => <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>{GROUP[k]}</button>)}
            </div>
            <div className="as-listbar">
              <div className="seg" role="group" aria-label={tr("Show as")}>
                <button className={layout === "grid" ? "on" : ""} aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}>{tr("Cards")}</button>
                <button className={layout === "list" ? "on" : ""} aria-pressed={layout === "list"} onClick={() => setLayout("list")}>{tr("List")}</button>
              </div>
              <div style={{ flex: 1 }} />
              <button className="btn small ghost" aria-pressed={marked !== null} onClick={() => setMarked(marked ? null : [])}>{marked ? tr("Done") : tr("Select")}</button>
            </div>
            {marked && <div className="as-listbar"><span className="dim">{tr("{n} selected", { n: marked.length })}</span><div style={{ flex: 1 }} />
              <button className="btn small danger" disabled={!marked.length}
                onClick={() => { void leave(() => { void ops.removeMany(items.filter((i) => marked.includes(i.id)), usesOf(marked)).then((ok) => { if (ok) setMarked(null); }); }); }}><I.Trash size={14} />{" "}{tr("Delete selected…")}</button></div>}
            {kinds.filter((k) => (only === null || only === k)).map((k) => {
              const rows = matches.filter((i) => i.kind === k);
              if (!rows.length) return null;
              const open_ = !shut.includes(k);
              return <div key={k} className="as-group">
                <button className="as-group-head" aria-expanded={open_} onClick={() => setShut(open_ ? [...shut, k] : shut.filter((x) => x !== k))}>
                  <I.Chevron size={14} /> {GROUP[k]} <span className="dim">({rows.length})</span></button>
                {open_ && <div className="as-items">{rows.map((i) => <div key={i.id} className="as-cell">
                  <button className={`as-item ${i.id === it.id ? "on" : ""}`} aria-current={i.id === it.id} aria-pressed={marked ? marked.includes(i.id) : undefined}
                    onClick={() => (marked ? mark(i.id) : pick(i))} title={i.name}>
                    {marked && <span className={`as-tick ${marked.includes(i.id) ? "on" : ""}`} aria-hidden="true">{marked.includes(i.id) && <I.Check size={12} />}</span>}
                    {thumb(i.files.find(isPicture), "", "as-face")}<span className="as-name">{i.name}</span></button>
                  {!marked && <button className="icon-btn as-del" aria-label={tr("Delete {name}", { name: i.name })} title={tr("Delete (you can undo)")} onClick={() => removeOne(i)}><I.Trash size={14} /></button>}
                </div>)}</div>}
              </div>;
            })}
            {!matches.length && <p className="dim">{tr("No asset is called that.")}</p>}
          </nav>

          <section className="as-main" aria-label={it.name}>
            <div className="as-crumb dim">{GROUP[it.kind]}{owner ? <> / {owner.name}</> : null}</div>
            <div className="as-title"><h3>{it.name}</h3>
              {used.length > 0 && <span className="as-badge ok"><I.Check size={13} />{" "}{tr("In this film")}</span>}
              {it.canonical && <span className="as-badge gold"><I.Lock size={13} />{" "}{tr("Canonical")}</span>}
              <div style={{ flex: 1 }} />
              {!it.sheet && items.some((i) => i.kind === it.kind && i.id !== it.id && !i.sheet) &&
                <select className="text-input as-merge" aria-label={tr("Merge a duplicate into this asset")} value=""
                  onChange={(e) => { const dup = items.find((i) => i.id === e.target.value); if (dup) ops.merge(it, dup); }}>
                  <option value="">{tr("Merge a duplicate…")}</option>
                  {items.filter((i) => i.kind === it.kind && i.id !== it.id && !i.sheet).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>}
              <button className="btn small ghost" onClick={() => removeOne(it)}><I.Trash size={14} />{" "}{tr("Delete asset…")}</button></div>
            {description && <p className="as-desc">{description}</p>}
            <div className="as-card as-hero">
              <div className="as-card-head"><b>{tr("Main reference")}</b><div style={{ flex: 1 }} />
                {main && <><button className="btn small ghost" aria-pressed={zoom} onClick={() => setZoom(!zoom)}><I.Search size={14} />{" "}{tr("Zoom")}</button>
                  <button className="btn small ghost" onClick={() => setFull(true)}><I.Focus size={14} />{" "}{tr("Full screen")}</button></>}
              </div>
              <div className={`as-stage ${zoom ? "zoomed" : ""}`} tabIndex={zoom ? 0 : -1}>
                {main ? <img src={api.mediaUrl(`${dir}/${main}`)} alt={tr("{name}, picture {n}", { name: it.name, n: pictures.indexOf(main) + 1 })} />
                  : <p className="dim">{tr("No picture yet. Add your own, or make one.")}</p>}
              </div>
              {pictures.length > 1 && <div className="as-strip">{pictures.map((f, n) => <button key={f} aria-pressed={f === main} aria-label={tr("Show picture {n}", { n: n + 1 })} onClick={() => setShown(n)}>{thumb(f, "", "as-mini")}</button>)}</div>}
              {pictureButtons}
            </div>
            <div className="as-tabs" role="tablist" aria-label={tr("About this asset")}>
              {TABS.filter((t) => (t !== "Views" || angles.length > 0) && (t !== "Proportions" || shaped) && (t !== "Reference pack" || it.kind === "character")).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => selectTab(t)}>{tr(t)}</button>)}
            </div>

            {(tab === "Overview" || (tab === "Views" && !angles.length) || (tab === "Proportions" && !shaped) || (tab === "Reference pack" && it.kind !== "character")) && <div role="tabpanel" aria-label={tr("Overview")}>
              {["character", "wardrobe", "set", "prop"].includes(it.kind) && !it.sheet &&
                <div className="as-create-image"><AssetPrompt key={it.id} dir={dir} item={it} initial={starting} hasPicture={!!pictures.length} extensions={PICTURES}
                  onSave={(prompt) => call("upsert", { id: it.id, kind: it.kind, name: it.name, prompt })} onChanged={() => { setShown(0); changed(); }} /></div>}
              {it.kind === "character" && !!pictures.length && <p className="dim">{tr("This makes one picture or character sheet. For expression, pose, vocal and detail sheets, use the")}{" "}<button className="link" onClick={() => selectTab("Reference pack")}>{tr("Reference pack tab")}</button>.</p>}
              {angles.length > 0 && !!pictures.length && <div className="as-card">
                <div className="as-card-head"><b>{tr("Reference views")}</b><div style={{ flex: 1 }} />{makeViews}</div>
                {viewCards}
              </div>}
              {history.length > 0 && <div className="as-card"><div className="as-card-head"><b>{tr("Version")}</b><div style={{ flex: 1 }} />
                {history.length > 1 && <button className="btn small ghost" onClick={() => selectTab("Versions")}>{tr("All")}{" "}{history.length}{" "}{tr("versions")}{" "}<I.ArrowRight size={13} /></button>}</div>
                {versions(history.filter((r) => r.id === it.current).slice(0, 1))}</div>}
            </div>}

            {tab === "Views" && angles.length > 0 && <div role="tabpanel" aria-label={tr("Views")} className="as-card">
              {pictures.length ? <>{viewCards}
                <div className="as-actions">{makeViews}
                  {made >= 2 && <button className="btn ghost" onClick={assemble} title={tr("Side by side in one picture. Free, made on this computer.")}>{tr("Put views on a sheet")}</button>}</div>
                {it.view_sheet && thumbs[it.view_sheet] && <figure className="as-sheet"><img src={api.mediaUrl(`${dir}/${thumbs[it.view_sheet]}`)} alt={tr("{name}, view sheet", { name: it.name })} />
                  <figcaption className="dim">{tr("For you to look at or share. Models are sent the separate views, not this sheet.")}{" "}<span className="num">{it.view_sheet}</span></figcaption></figure>}</>
                : <p className="dim">{tr("Add a main picture first: views are made from it.")}</p>}
            </div>}

            {tab === "Proportions" && shaped && <div role="tabpanel" aria-label={tr("Proportions")} className="as-card">
              <ProportionsTab key={it.id} item={it} registerLeaveGuard={registerShapeGuard} onSave={(profile, words) => call("set_proportions", { id: it.id, profile, words })}
                onGenerate={() => { setTab("Overview"); setTimeout(() => document.querySelector(".as-create-image")?.scrollIntoView?.({ block: "start", behavior: "smooth" }), 0); }} /></div>}

            {tab === "Reference pack" && it.kind === "character" && <div role="tabpanel" aria-label={tr("Reference pack")} className="as-card">
              <PackTab key={it.id + "-" + it.files.join("|")} dir={dir} item={it} unused={!used.length} behind={behind.length} onReview={() => setPanel("affected")} onChanged={changed} onCut={() => setCutting(true)} onShow={(f) => setShown(Math.max(0, pictures.indexOf(f)))} /></div>}

            {tab === "Versions" && <div role="tabpanel" aria-label={tr("Versions")} className="as-card">
              {history.length ? versions(history) : <p className="dim">{tr("No versions yet.")}</p>}</div>}

            {tab === "Details" && <div role="tabpanel" aria-label={tr("Details")} className="as-card">
              <b>{tr("What each picture is for")}</b>
              <div className="as-pictures">
                {pictures.map((f, n) => <figure key={f}>{thumb(f, `${it.name}, picture ${n + 1}`, "as-role")}
                  <figcaption><select className="text-input" aria-label={tr("What picture {n} is for", { n: n + 1 })} value={it.roles?.[f] ?? ""} disabled={it.sheet}
                    onChange={(e) => call("set_role", { id: it.id, file: f, role: e.target.value })}>
                    {rolesFor(it).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></figcaption></figure>)}
                {!pictures.length && <p className="dim">{tr("No picture yet.")}</p>}
              </div>
              {!it.sheet && pictures.length > 0 && <MasterNote it={it} />}
              {it.notes && <><b>{tr("Notes sent with it")}</b><p className="dim">{it.notes}</p></>}
            </div>}
          </section>

          <aside className="as-side" aria-label={tr("Used in this film")}>
            <h3>{tr("Usage & continuity")}</h3>
            <div className="as-card">
              {used.length ? <><b className="as-count">{used.length} {used.length === 1 ? tr("shot") : tr("shots")}</b>
                <span className="dim">{tr("Across")}{" "}{sceneRows.length} {sceneRows.length === 1 ? tr("scene") : tr("scenes")}.</span></>
                : <span className="dim">{tr("No shot uses it yet.")}</span>}
              {(approved.length > 0 || behind.length > 0) && <div className="as-tally">
                <span className="as-badge ok"><I.Check size={13} /> {approved.length}{" "}{tr("approved with it")}</span>
                <span className={`as-badge ${behind.length ? "no" : ""}`}><I.Alert size={13} /> {behind.length}{" "}{tr("on an earlier version")}</span></div>}
            </div>
            {(allScenes ? sceneRows : sceneRows.slice(0, 3)).map((r) => <Fold key={`${it.id}-${r.n}`} id={`as-scene-${r.n}`} title={tr("Scene {n}", { n: String(r.n).padStart(2, "0") })} hint={`${r.ids.length} ${r.ids.length === 1 ? "shot" : "shots"}`}>
              <span className="num dim">{r.ids.join(", ")}</span></Fold>)}
            {sceneRows.length > 3 && <button className="as-link" onClick={() => setAllScenes(!allScenes)}>{allScenes ? tr("Show fewer") : tr("View all usage")} <I.ArrowRight size={13} /></button>}
            {(!!it.locked_rules?.length || !!it.flexible_rules?.length) && <><h3>{tr("Continuity rules")}</h3>
              <ul className="as-rules">
                {it.locked_rules?.map((r) => <li key={`l-${r}`}><I.Lock size={14} /><span>{r}</span><b className="dim">{tr("Locked")}</b></li>)}
                {it.flexible_rules?.map((r) => <li key={`f-${r}`}><I.Wave size={14} /><span>{r}</span><b className="dim">{tr("May vary")}</b></li>)}
              </ul></>}
            {behind.length > 0 ? <div className="as-card as-impact"><span><I.Info size={15} />{" "}{tr("Some approved shots are still on an earlier version.")}</span>
              <button className="btn primary" onClick={() => setPanel("affected")}>{tr("Review impact ({n})", { n: behind.length })}</button></div>
              : approved.length > 0 && <div className="as-card as-impact"><span><I.Info size={15} />{" "}{tr("Replacing the picture makes a new version. Approved shots keep this one.")}</span></div>}
          </aside>
        </div>}
      {full && it && main && <Sheet onDismiss={() => setFull(false)} label={tr("Picture, full screen")} className="as-full">
        <button className="icon-btn" onClick={() => setFull(false)} aria-label={tr("Close the picture")}><I.Close size={18} /></button>
        <img src={api.mediaUrl(`${dir}/${main}`)} alt={it.name} /></Sheet>}
      {cutting && it && main && <CropBoard dir={dir} item={it} file={main} kinds={KINDS} kindLabel={KIND_LABEL} onClose={() => setCutting(false)}
        onCut={(l) => { setLib(l); changed(); window.dispatchEvent(new Event("pf-library-changed")); }} />}
      {creating && <AssetCreate dir={dir} kinds={KINDS} kindLabel={KIND_LABEL} extensions={PICTURES} onCreate={create} onDone={created} onClose={() => setCreating(false)} />}
      {panel === "make" && <RefGenSheet dir={dir} onClose={() => { setPanel(null); load(); }} onChanged={changed} />}
      {panel === "views" && it && <RefGenSheet dir={dir} views={(toMake.length ? toMake : views).map((v) => `view_${v.angle}__${it.id}`)}
        onClose={() => { setPanel(null); load(); }} onChanged={changed} />}
      {panel === "library" && <LibrarySheet dir={dir} scenes={scenes} onClose={() => { setPanel(null); load(); }} onChanged={changed} />}
      {panel === "import" && <AssetImport dir={dir} kinds={KINDS} kindLabel={KIND_LABEL} extensions={PICTURES} startKind={it?.kind ?? "character"}
        onClose={() => { setPanel(null); load(); }} onImported={() => { changed(); window.dispatchEvent(new Event("pf-library-changed")); }} />}
      {panel === "affected" && it && <AffectedShots dir={dir} itemId={it.id} onClose={() => setPanel(null)} onChanged={changed} />}
    </Sheet>
  );
}
