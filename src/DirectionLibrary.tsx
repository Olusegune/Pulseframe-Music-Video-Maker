import { t } from "./i18n";
import { Badge, directionGlyph } from "./glyphs";
import { Sheet } from "./Sheet";
import { useEffect, useMemo, useState } from "react";
import { api, errorText } from "./api";
import * as I from "./icons";
import { paletteBand, swatch } from "./colorWords";
import { directionArtUrl } from "./directionArt";
import "./directionlibrary.css";

export type Direction = { id: string; name: string; region: string; origin: string; tags: string[]; genres: string[]; bpm: [number, number];
  energy: string; summary: string; camera: string; light: string; palette: string[]; editing: string; movement: string; design: string;
  look: string; acting: string; avoid?: string; respect?: string; custom?: boolean };
type Match = { id: string; score: number; why: string[] };
export type Filters = { mood: string; genre: string; style: string; energy: string };

export const PAGE = 8;
const PARTS = [
  { id: "brief", label: t("Brief for the three directions and the treatment") },
  { id: "bible", label: t("Production Bible (world, palette, never show)") },
  { id: "look", label: t("Look") },
  { id: "acting", label: t("Acting profile") },
];
const ENERGY: Record<string, string> = { low: "Low", mid: "Mid", high: "High" };
export const energyName = (e: string) => ENERGY[e] ?? e;

/** Narrow the directions by mood, genre, visual style and energy. "" means any. Pure. */
export function filterDirections(list: Direction[], f: Filters): Direction[] {
  return list.filter((d) => (!f.mood || d.tags.includes(f.mood)) && (!f.genre || d.genres.includes(f.genre)) && (!f.style || d.look === f.style) && (!f.energy || d.energy === f.energy));
}
/** The pages a list of this size needs, and the slice of one page (1-based, kept inside the range). Pure. */
export function pageOf<T>(list: T[], page: number, size = PAGE): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { items: list.slice((p - 1) * size, p * size), page: p, pages };
}
export const countText = (n: number) => `${n} direction${n === 1 ? "" : "s"} found`;

/** A direction's picture when it has one, or its palette as colour blocks with its icon. */
function Pic({ d, className, big, caption }: { d: Direction; className: string; big?: boolean; caption?: boolean }) {
  const url = directionArtUrl(d.id, d.custom);
  const [bad, setBad] = useState(false);
  return (
    <span className={className} style={url && !bad ? undefined : { background: paletteBand(d.palette) }} data-art={url && !bad ? "picture" : "palette"}>
      {url && !bad && <img src={url} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} />}
      {(!url || bad) && <Badge icon={directionGlyph(d.name, d.origin, d.summary)} size={big ? 26 : 20} />}
      {caption && url && !bad && <span className="dlx-cap">{t("Illustrative concept, not a depiction or a reference")}</span>}
    </span>
  );
}

/** Worldwide creative-direction library: browse as pictures or a list, filter, match to the song, apply to the project, or save your own. */
export function DirectionLibrarySheet({ dir, onClose, onApplied }: { dir: string; onClose: () => void; onApplied: () => void }) {
  const [all, setAll] = useState<Direction[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [song, setSong] = useState<{ bpm: number; energy: string; moods: string[] } | null>(null);
  const [region, setRegion] = useState("Best for this song");
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filters>({ mood: "", genre: "", style: "", energy: "" });
  const [view, setView] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string | null>(null);
  const [parts, setParts] = useState<string[]>(PARTS.map((p) => p.id));
  const [overwrite, setOverwrite] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [making, setMaking] = useState(false);
  const load = () => {
    api.directionLibrary<{ directions: Direction[]; current: string | null }>("list", dir).then((r) => { setAll(r.directions); setCurrent(r.current); }).catch((e) => setErr(errorText(e)));
    api.directionLibrary<{ matches: Match[]; song: typeof song }>("match", dir).then((r) => { setMatches(r.matches); setSong(r.song); }).catch(() => setRegion("All"));
  };
  useEffect(load, [dir]); // eslint-disable-line react-hooks/exhaustive-deps
  const regions = useMemo(() => ["Best for this song", "All", ...[...new Set(all.map((d) => d.region))]], [all]);
  const opts = useMemo(() => ({
    mood: [...new Set(all.flatMap((d) => d.tags))].sort(), genre: [...new Set(all.flatMap((d) => d.genres))].sort(),
    style: [...new Set(all.map((d) => d.look).filter(Boolean))].sort(), energy: ["low", "mid", "high"].filter((e) => all.some((d) => d.energy === e)),
  }), [all]);
  const why = new Map(matches.map((m) => [m.id, m]));
  const inRegion = region === "Best for this song" ? matches.map((m) => all.find((d) => d.id === m.id)!).filter(Boolean) : all.filter((d) => region === "All" || d.region === region);
  const found = filterDirections(inRegion.filter((d) => !q || `${d.name} ${d.origin} ${d.tags.join(" ")} ${d.genres.join(" ")} ${d.summary}`.toLowerCase().includes(q.toLowerCase())), f);
  const pg = pageOf(found, page);
  const d = all.find((x) => x.id === sel);
  const change = (fn: () => void) => { fn(); setPage(1); };
  const apply = async () => {
    if (!d) return;
    setErr(""); setMsg("");
    try {
      const r = await api.directionLibrary<{ name: string; changed: string[] }>("apply", dir, { id: d.id, parts, overwrite });
      setCurrent(d.id); setMsg(`${r.name} applied: ${r.changed.join(", ") || t("nothing new to change (your own settings were kept)")}.`); onApplied();
    } catch (e) { setErr(errorText(e)); }
  };
  const keep = async () => {
    if (!d) return;
    setErr(""); setMsg("");
    try {
      await api.directionLibrary("save", null, { name: `${d.name} (mine)`, origin: d.origin, summary: d.summary, camera: d.camera, light: d.light, palette: d.palette, editing: d.editing,
        movement: d.movement, design: d.design, avoid: d.avoid ?? "", tags: d.tags, energy: d.energy, look: d.look, acting: d.acting, bpm: d.bpm });
      setMsg(t("A copy of {name} is in My directions. Change it there any time.", { name: d.name })); load();
    } catch (e) { setErr(errorText(e)); }
  };
  const brief: [string, React.ReactNode, string][] = d ? [["Camera", <I.Camera size={14} key="c" />, d.camera], ["Lighting", <I.Light size={14} key="l" />, d.light],
    ["Editing", <I.Scissors size={14} key="e" />, d.editing], ["Movement", <I.Move size={14} key="m" />, d.movement], ["Design", <I.Layers size={14} key="d" />, d.design]].map(([k, ic, v]) => [k as string, ic as React.ReactNode, v as string]) : [];
  return (
    <Sheet onDismiss={onClose} label={t("Direction library")} className="dl-sheet dlx">
      <div className="dlx-head">
        <span className="dlx-mark" aria-hidden="true"><I.Clapper size={30} /></span>
        <div><h2>{t("Direction Library")}</h2><p className="sub">{t("Cinematic directions from film and music video traditions around the world. Each preset gives you a director's brief for camera, light, palette, editing and design. Free.")}</p></div>
        <div style={{ flex: 1 }} />
        <button className="btn ghost small" onClick={() => { setMaking(true); setSel(null); }}>{t("Save my own…")}</button>
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button>
      </div>
      <div className="dlx-songrow">
        {song && <span className="dl-song"><I.Wave size={13} />{" "}{t("This song:")}{" "}{song.bpm}{" "}{t("BPM ·")}{" "}{song.energy}{" "}{t("energy")}{song.moods.length ? ` · ${song.moods.slice(0, 3).join(" · ").toLowerCase()}` : ""}</span>}
        {matches.length > 0 && <button className="btn small dlx-match" onClick={() => change(() => setRegion("Best for this song"))}><I.Sparkle size={14} />{" "}{t("Match directions to my song")}</button>}
        <div style={{ flex: 1 }} />
        <input className="text-input dl-search" type="search" placeholder={t("Search directions, mood, genre…")} aria-label={t("Search directions")} value={q} onChange={(e) => change(() => setQ(e.target.value))} />
      </div>
      <div className="dl-regions dlx-regions" role="tablist" aria-label={t("Where it comes from")}>{regions.map((r) => <button key={r} role="tab" aria-selected={region === r} className={region === r ? "on" : ""} onClick={() => change(() => setRegion(r))}>{r === "Best for this song" ? t("Best for this song") : r === "All" ? t("All") : r === "My directions" ? t("My directions") : r}</button>)}</div>
      <div className="dlx-filters">
        <span className="dim">{t("Filter by")}</span>
        <select aria-label={t("Mood")} value={f.mood} onChange={(e) => change(() => setF({ ...f, mood: e.target.value }))}><option value="">{t("Mood")}</option>{opts.mood.map((m) => <option key={m} value={m}>{m}</option>)}</select>
        <select aria-label={t("Genre")} value={f.genre} onChange={(e) => change(() => setF({ ...f, genre: e.target.value }))}><option value="">{t("Genre")}</option>{opts.genre.map((m) => <option key={m} value={m}>{m}</option>)}</select>
        <select aria-label={t("Visual style")} value={f.style} onChange={(e) => change(() => setF({ ...f, style: e.target.value }))}><option value="">{t("Visual style")}</option>{opts.style.map((m) => <option key={m} value={m}>{m}</option>)}</select>
        <select aria-label={t("Energy")} value={f.energy} onChange={(e) => change(() => setF({ ...f, energy: e.target.value }))}><option value="">{t("Energy")}</option>{opts.energy.map((m) => <option key={m} value={m}>{energyName(m)}</option>)}</select>
        <div style={{ flex: 1 }} />
        <div className="dlx-view" role="radiogroup" aria-label={t("View")}>
          {(["grid", "list"] as const).map((v) => <button key={v} role="radio" aria-checked={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{v === "grid" ? t("Grid") : t("List")}</button>)}</div>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {msg && <div className="dl-msg" role="status"><I.Check size={14} /> {msg}</div>}
      <div className="dlx-body">
        <div className="dlx-main">
          <div className={`dlx-grid ${view}`}>{pg.items.map((x) => (
            <button key={x.id} className={`dlx-card ${sel === x.id ? "on" : ""}`} onClick={() => { setSel(x.id); setMaking(false); }} aria-pressed={sel === x.id}>
              <Pic d={x} className="dlx-pic" />
              {current === x.id ? <span className="dl-flag use">{t("In use")}</span> : why.get(x.id)?.why.length ? <span className="dl-flag fit" title={why.get(x.id)!.why.join(" · ")}>{t("Fits your song")}</span> : null}
              <span className="dlx-text">
                <b>{x.name}</b>
                <span className="dl-origin">{x.origin}</span>
                <span className="dl-sum">{x.summary}</span>
                <span className="dlx-chips" aria-label={t("Palette")}>{x.palette.slice(0, 5).map((c) => <i key={c} style={{ background: swatch(c) }} title={c} />)}</span>
              </span>
            </button>))}
            {found.length === 0 && <p className="dim">{t("No directions match.")}</p>}</div>
          <div className="dlx-foot">
            <span className="dim" role="status">{countText(found.length)}</span>
            {pg.pages > 1 && <nav className="dlx-pages" aria-label={t("Pages")}>
              <button aria-label={t("Previous page")} disabled={pg.page <= 1} onClick={() => setPage(pg.page - 1)}><I.ArrowLeft size={14} /></button>
              {Array.from({ length: pg.pages }, (_, i) => i + 1).map((n) => <button key={n} aria-label={t("Page {n}", { n: n })} aria-current={n === pg.page ? "page" : undefined} className={n === pg.page ? "on" : ""} onClick={() => setPage(n)}>{n}</button>)}
              <button aria-label={t("Next page")} disabled={pg.page >= pg.pages} onClick={() => setPage(pg.page + 1)}><I.ArrowRight size={14} /></button></nav>}
          </div>
        </div>
        <aside className="dl-detail dlx-detail" aria-label={t("Direction details")}>
          {making ? <SaveOwn onSaved={() => { setMaking(false); load(); setRegion("My directions"); }} /> : !d ? <div className="dl-empty"><span className="dl-empty-art" aria-hidden="true"><i /><i /><i /><i /></span><b>{t("Pick a direction")}</b><span className="dim">{t("Its camera, light, palette, editing and design appear here, and you can use it for your video.")}</span></div> : <>
            <Pic d={d} className="dlx-hero" big caption />
            <h3>{d.name}</h3><div className="dim">{d.origin} · {d.region}</div>
            <p className="dl-lead">{d.summary}</p>
            <section className="dlx-brief" aria-label={t("Director's brief")}><h4><I.Clapper size={15} />{" "}{t("Director's brief")}</h4>
              <dl>{brief.map(([k, ic, v]) => <div key={k}><dt>{ic}{k}</dt><dd>{v}</dd></div>)}</dl></section>
            <h4 className="dlx-h">{t("Colour palette")}</h4>
            <div className="dlx-pal" role="list" aria-label={t("Palette")}>{d.palette.map((c) => <span key={c} role="listitem" title={c} style={{ background: swatch(c) }}><em>{c}</em></span>)}</div>
            <details className="dl-more"><summary>{t("Suits, look and acting")}</summary>
              <dl className="dl-kv">
                <dt>{t("Suits")}</dt><dd>{d.genres.join(", ") || t("any")} · {d.bpm[0]}–{d.bpm[1]}{" "}{t("BPM ·")}{" "}{d.energy}{" "}{t("energy")}</dd>
                <dt>{t("Look · acting")}</dt><dd>{d.look || "—"} · {d.acting || "—"}</dd>
                {d.avoid && <><dt>{t("Avoid")}</dt><dd>{d.avoid}</dd></>}
              </dl></details>
            {d.respect && <div className="dl-respect"><I.Alert size={13} /> {d.respect}</div>}
            <details className="dl-more"><summary>{t("What to apply")}{" "}<span className="dim">{t("{n} of {n2}", { n: parts.length, n2: PARTS.length })}</span></summary>
              <div className="dl-parts">{PARTS.map((p) => <label key={p.id}><input type="checkbox" checked={parts.includes(p.id)}
                onChange={(e) => setParts((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} /> {p.label}</label>)}
                <label><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />{" "}{t("Replace my own look, acting and bible entries too")}</label></div></details>
            <p className="dim dl-then">{t("Then press “Show me three directions”: the AI builds on this brief.")}</p>
            <div className="dl-apply-bar">
              {d.custom ? <button className="btn ghost" onClick={() => api.directionLibrary("delete", null, { id: d.id }).then(() => { setSel(null); load(); })}>{t("Delete")}</button>
                : <button className="btn ghost" onClick={keep}>{t("Save to my library")}</button>}
              <button className="btn primary" onClick={apply} disabled={!parts.length}>{t("Apply this direction")}</button></div>
          </>}
        </aside>
      </div>
    </Sheet>
  );
}

function SaveOwn({ onSaved }: { onSaved: () => void }) {
  const [f, setF] = useState<Record<string, string>>({ name: "", origin: "", summary: "", camera: "", light: "", palette: "", editing: "", movement: "", design: "", avoid: "" });
  const [err, setErr] = useState("");
  const row = (k: string, label: string, ph: string) => <><span className="k">{label}</span>
    <input className="text-input" value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return (
    <div>
      <h3>{t("Save my own direction")}</h3>
      <div className="kv settings-kv">
        {row("name", "Name", "e.g. Grandma's Kitchen")}{row("origin", t("Inspired by"), "e.g. my childhood in Ibadan")}
        {row("summary", t("In one line"), t("What it looks and feels like"))}{row("camera", "Camera", "")}{row("light", "Light", "")}
        {row("palette", "Palette", "Comma-separated colours")}{row("editing", "Editing", "")}{row("movement", "Movement", "")}
        {row("design", "Design", t("Places, wardrobe, props"))}{row("avoid", "Avoid", "")}
      </div>
      {err && <div className="error-text">{err}</div>}
      <div className="sheet-actions"><button className="btn primary" onClick={() => api.directionLibrary("save", null, { ...f, palette: f.palette.split(",") })
        .then(onSaved).catch((e) => setErr(errorText(e)))}>{t("Save to my library")}</button></div>
    </div>
  );
}
