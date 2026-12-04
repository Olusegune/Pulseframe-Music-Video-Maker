import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type Library, type RefItem, type RefKind, type Revision } from "./api";
import { AffectedShots } from "./AffectedShots";
import { RemovedNote, useAssetOps } from "./AssetEdit";
import { isPicture, KIND_LABEL, LibrarySheet, ROLE_LABEL } from "./Board";
import { ProducerImport } from "./ProducerImport";
import { RefGenSheet } from "./RefGen";
import { Sheet } from "./Sheet";
import * as I from "./icons";

const KINDS: RefKind[] = ["character", "wardrobe", "set", "prop", "lighting", "style"];       // the things that have pictures
const PICTURES = ["png", "jpg", "jpeg", "webp"];
const ANGLES: Partial<Record<RefKind, string[]>> = { character: ["front", "three_quarter", "side", "back", "face"], wardrobe: ["front", "back"], prop: ["front", "three_quarter", "side"] };
const ANGLE: Record<string, string> = { front: "Front", three_quarter: "Three-quarter", side: "Side", back: "Back", face: "Face" };
const HOW: Record<string, string> = { generated: "Made here", chosen: "Chosen by you", found: "Added", imported: "Imported" };

/** One asset at a time: its pictures and what each is for, every earlier version, and the shots that use it. Same library as the Library sheet. */
export function AssetStudio({ dir, scenes, onClose, onChanged }: {
  dir: string; scenes: { number: number; heading: string }[]; onClose: () => void; onChanged: () => void;
}) {
  const [lib, setLib] = useState<Library | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [usedIn, setUsedIn] = useState<Record<string, string[]>>({});
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const [draft, setDraft] = useState<{ kind: RefKind; name: string } | null>(null);
  const [panel, setPanel] = useState<"make" | "views" | "library" | "affected" | "producerone" | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    api.library<Library>(dir, "library").then(setLib).catch((e) => setErr(errorText(e)));
    api.storyboard(dir).then((b) => {
      const used: Record<string, string[]> = {};
      for (const s of b.shots) for (const r of s.references) (used[r.id] ??= []).push(s.id);
      setUsedIn(used);
    }).catch(() => setUsedIn({}));                      // no shot list yet: nothing uses anything
  }, [dir]);
  useEffect(() => { load(); }, [load]);
  const changed = useCallback(() => { load(); onChanged(); }, [load, onChanged]);
  const ops = useAssetOps(dir, PICTURES, useCallback((l: Library | null) => { if (l) setLib(l); changed(); }, [changed]));

  const items = (lib?.items ?? []).filter((i) => KINDS.includes(i.kind));
  const it: RefItem | undefined = items.find((i) => i.id === id) ?? items[0];
  const pictures = it?.files.filter(isPicture) ?? [];
  const history = [...(it?.revisions ?? [])].reverse();
  const angles = (it && !it.sheet && ANGLES[it.kind]) || [];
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
  const create = async () => {
    if (!draft?.name.trim()) return;
    const key = crypto.randomUUID().slice(0, 10);
    if (await call("upsert", { id: key, kind: draft.kind, name: draft.name, files: [] })) { setId(key); setDraft(null); }
  };
  const img = (f: string | undefined, alt: string, size: number) => f && thumbs[f]
    ? <img src={api.mediaUrl(`${dir}/${thumbs[f]}`)} alt={alt} width={size} height={size} style={{ objectFit: "contain", borderRadius: 8 }} />
    : <span className="as-none" style={{ width: size, height: size }} role="img" aria-label={`${alt}: no picture`}>—</span>;
  const state = (r: Revision) => (r.id === it?.current ? "In use" : r.state === "rejected" ? "Rejected" : "Earlier");

  return (
    <Sheet onDismiss={onClose} label="Asset studio" className="asset-studio">
      <div className="vs-head"><h2>Asset studio</h2><div style={{ flex: 1 }} />
        <button className="btn ghost" onClick={() => setPanel("make")} title="Make pictures for assets that have none. You see the price before anything is sent.">Make missing pictures…</button>
        <button className="btn ghost" onClick={() => setPanel("library")} title="Names, notes, scenes and removing">Open the library…</button>
        <button className="btn ghost" onClick={() => setPanel("producerone")} title="Bring in approved pictures from a ProducerOne package. Free, nothing is rendered.">Update from ProducerOne…</button>
        <button className="btn" onClick={() => setDraft({ kind: "character", name: "" })}>Create asset</button>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close size={18} /></button></div>
      {draft && <div className="as-draft">
        <select className="text-input" aria-label="Kind of asset" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as RefKind })}>
          {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
        <input className="text-input" aria-label="Name of the asset" placeholder="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <button className="btn ghost" onClick={() => setDraft(null)}>Cancel</button>
        <button className="btn primary" onClick={create} disabled={!draft.name.trim()}>Create</button>
      </div>}
      {(err || ops.err) && <div className="error-text" role="alert">{err || ops.err}</div>}
      {ops.removed && <RemovedNote name={ops.removed.name} onUndo={ops.undo} onDismiss={ops.dismiss} />}
      {!lib ? <div className="dim">Loading…</div> : !it ? <p className="dim">No assets yet. Create a character first: they matter most.</p> :
        <div className="as-body">
          <nav className="as-list" aria-label="Assets">
            {KINDS.filter((k) => items.some((i) => i.kind === k)).map((k) => <div key={k}><h3>{KIND_LABEL[k]}</h3>
              {items.filter((i) => i.kind === k).map((i) => <button key={i.id} className={`as-item ${i.id === it.id ? "on" : ""}`} aria-current={i.id === it.id} onClick={() => setId(i.id)}>
                {img(i.files.find(isPicture), "", 36)}<span>{i.name}</span></button>)}
            </div>)}
          </nav>
          <section className="as-main" aria-label={it.name}>
            <h3>{it.name}</h3>
            {it.notes && <p className="dim">{it.notes}</p>}
            <div className="as-pictures">
              {pictures.map((f, n) => <figure key={f}>{img(f, `${it.name}, picture ${n + 1}`, 180)}
                <figcaption><select className="text-input" aria-label={`What picture ${n + 1} is for`} value={it.roles?.[f] ?? ""} disabled={it.sheet}
                  onChange={(e) => call("set_role", { id: it.id, file: f, role: e.target.value })}>
                  {ROLE_LABEL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></figcaption></figure>)}
              {!pictures.length && <p className="dim">No picture yet. Add your own, or make one.</p>}
            </div>
            <div className="sheet-actions">
              <button className="btn" onClick={addPicture}>Add my picture…</button>
              {!!pictures.length && <button className="btn ghost" onClick={() => ops.replacePicture(it)}>Replace the main picture…</button>}
            </div>
            {angles.length > 0 && !!pictures.length && <><h3>Views</h3>
              <ul className="as-views">{views.map((v) => <li key={v.angle}>{img(v.file, `${it.name}, ${ANGLE[v.angle]} view`, 72)}<span className="dim">{ANGLE[v.angle]}</span></li>)}</ul>
              <div className="sheet-actions">
                <button className="btn" onClick={() => setPanel("views")} title="You see the price before anything is sent">{toMake.length ? "Make views…" : "Make views again…"}</button>
                {made >= 2 && <button className="btn ghost" onClick={assemble} title="Side by side in one picture. Free, made on this computer.">Put views on a sheet</button>}
              </div>
              {it.view_sheet && thumbs[it.view_sheet] && <figure className="as-sheet"><img src={api.mediaUrl(`${dir}/${thumbs[it.view_sheet]}`)} alt={`${it.name}, view sheet`} />
                <figcaption className="dim">For you to look at or share. Models are sent the separate views, not this sheet. <span className="num">{it.view_sheet}</span></figcaption></figure>}</>}
            {history.length > 0 && <><h3>Versions</h3>
              <ul className="as-history">{history.map((r) => <li key={r.id}>{img(r.files[0]?.path, `${it.name}, version ${r.id.slice(2)}`, 56)}
                <b>{state(r)}</b><span className="dim">{[HOW[r.source?.how ?? ""], r.at && new Date(r.at * 1000).toLocaleDateString(), `${r.files.length} ${r.files.length === 1 ? "picture" : "pictures"}`].filter(Boolean).join(" · ")}</span></li>)}</ul></>}
          </section>
          <aside className="as-side" aria-label="Used in this film">
            <h3>Used in this film</h3>
            <p>{usedIn[it.id]?.length ? <><b>{usedIn[it.id].length} {usedIn[it.id].length === 1 ? "shot" : "shots"}</b> <span className="num dim">{usedIn[it.id].join(", ")}</span></> : <span className="dim">No shot uses it yet.</span>}</p>
            {!!lib.pinned?.[it.id]?.length && <p className="dim">Approved with it: <span className="num">{lib.pinned[it.id].join(", ")}</span></p>}
            {!!lib.behind?.[it.id]?.length && <button className="btn" onClick={() => setPanel("affected")}>See version impact ({lib.behind[it.id].length})</button>}
          </aside>
        </div>}
      {panel === "make" && <RefGenSheet dir={dir} onClose={() => { setPanel(null); load(); }} onChanged={changed} />}
      {panel === "views" && it && <RefGenSheet dir={dir} views={(toMake.length ? toMake : views).map((v) => `view_${v.angle}__${it.id}`)}
        onClose={() => { setPanel(null); load(); }} onChanged={changed} />}
      {panel === "library" && <LibrarySheet dir={dir} scenes={scenes} onClose={() => { setPanel(null); load(); }} onChanged={changed} />}
      {panel === "producerone" && <ProducerImport into={dir} onOpen={() => {}} onClose={() => { setPanel(null); load(); }}
        onImported={() => { changed(); window.dispatchEvent(new Event("pf-library-changed")); }} />}
      {panel === "affected" && it && <AffectedShots dir={dir} itemId={it.id} onClose={() => setPanel(null)} onChanged={changed} />}
    </Sheet>
  );
}
