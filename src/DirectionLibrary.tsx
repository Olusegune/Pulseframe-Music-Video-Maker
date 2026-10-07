import { Badge, directionGlyph } from "./glyphs";
import { useEffect, useMemo, useState } from "react";
import { api, errorText } from "./api";
import * as I from "./icons";

type Direction = { id: string; name: string; region: string; origin: string; tags: string[]; genres: string[]; bpm: [number, number];
  energy: string; summary: string; camera: string; light: string; palette: string[]; editing: string; movement: string; design: string;
  look: string; acting: string; avoid?: string; respect?: string; custom?: boolean };
type Match = { id: string; score: number; why: string[] };

const PARTS = [
  { id: "brief", label: "Brief for the three directions and the treatment" },
  { id: "bible", label: "Production Bible (world, palette, never show)" },
  { id: "look", label: "Look" },
  { id: "acting", label: "Acting profile" },
];

/** Worldwide creative-direction library: browse, match to the song, apply to the project, or save your own. */
export function DirectionLibrarySheet({ dir, onClose, onApplied }: { dir: string; onClose: () => void; onApplied: () => void }) {
  const [all, setAll] = useState<Direction[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [song, setSong] = useState<{ bpm: number; energy: string; moods: string[] } | null>(null);
  const [region, setRegion] = useState("Best for this song");
  const [q, setQ] = useState("");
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
  const why = new Map(matches.map((m) => [m.id, m]));
  const shown = (region === "Best for this song" ? matches.map((m) => all.find((d) => d.id === m.id)!).filter(Boolean)
    : all.filter((d) => region === "All" || d.region === region))
    .filter((d) => !q || `${d.name} ${d.origin} ${d.tags.join(" ")} ${d.genres.join(" ")} ${d.summary}`.toLowerCase().includes(q.toLowerCase()));
  const d = all.find((x) => x.id === sel);
  const apply = async () => {
    if (!d) return;
    setErr(""); setMsg("");
    try {
      const r = await api.directionLibrary<{ name: string; changed: string[] }>("apply", dir, { id: d.id, parts, overwrite });
      setCurrent(d.id); setMsg(`${r.name} applied: ${r.changed.join(", ") || "nothing new to change (your own settings were kept)"}.`); onApplied();
    } catch (e) { setErr(errorText(e)); }
  };
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass dl-sheet" role="dialog" aria-label="Direction library" onClick={(e) => e.stopPropagation()}>
        <div className="vs-head"><h2>Direction library</h2><div style={{ flex: 1 }} />
          <button className="btn ghost small" onClick={() => { setMaking(true); setSel(null); }}>Save my own…</button>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close size={18} /></button></div>
        <p className="sub">Visual traditions from cinema and music video around the world, each a working brief: camera, light, palette,
          editing, movement and design. Apply one and it guides the three AI directions, the treatment, the Production Bible, the look
          and the acting. Free.{song ? ` This song: ${song.bpm} BPM, ${song.energy} energy${song.moods.length ? `, ${song.moods.slice(0, 3).join(", ").toLowerCase()}` : ""}.` : ""}</p>
        <div className="dl-filters">
          <div className="dl-regions">{regions.map((r) => <button key={r} className={`chip ${region === r ? "on" : ""}`} onClick={() => setRegion(r)}>{r}</button>)}</div>
          <input className="text-input dl-search" placeholder="Search: mood, genre, country…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {err && <div className="error-text">{err}</div>}
        {msg && <div className="dl-msg"><I.Check size={14} /> {msg}</div>}
        <div className="dl-body">
          <div className="dl-grid">{shown.map((x) => (
            <button key={x.id} className={`dl-card ${sel === x.id ? "on" : ""}`} onClick={() => { setSel(x.id); setMaking(false); }}>
              <div className="dl-card-head"><Badge icon={directionGlyph(x.name, x.origin, x.summary)} /><b>{x.name}</b>{current === x.id && <span className="chip ready">In use</span>}</div>
              <span className="dl-origin">{x.origin}</span>
              <span className="dl-sum">{x.summary}</span>
              <span className="dl-pal">{x.palette.slice(0, 4).map((c) => <i key={c}>{c}</i>)}</span>
              {why.get(x.id)?.why.length ? <span className="dl-why">{why.get(x.id)!.why.join(" · ")}</span> : null}
            </button>))}
            {shown.length === 0 && <p className="dim">No directions match.</p>}</div>
          <div className="dl-detail">
            {making ? <SaveOwn onSaved={() => { setMaking(false); load(); setRegion("My directions"); }} /> : !d ? <p className="dim">Choose a direction to see its full brief.</p> : <>
              <h3>{d.name}</h3><div className="dim">{d.origin} · {d.region}</div>
              <p>{d.summary}</p>
              <dl className="dl-kv">
                <dt>Camera</dt><dd>{d.camera}</dd><dt>Light</dt><dd>{d.light}</dd><dt>Palette</dt><dd>{d.palette.join(", ")}</dd>
                <dt>Editing</dt><dd>{d.editing}</dd><dt>Movement</dt><dd>{d.movement}</dd><dt>Design</dt><dd>{d.design}</dd>
                <dt>Suits</dt><dd>{d.genres.join(", ") || "any"} · {d.bpm[0]}–{d.bpm[1]} BPM · {d.energy} energy</dd>
                <dt>Look · acting</dt><dd>{d.look || "—"} · {d.acting || "—"}</dd>
                {d.avoid && <><dt>Avoid</dt><dd>{d.avoid}</dd></>}
              </dl>
              {d.respect && <div className="dl-respect"><I.Alert size={13} /> {d.respect}</div>}
              <div className="dl-parts">{PARTS.map((p) => <label key={p.id}><input type="checkbox" checked={parts.includes(p.id)}
                onChange={(e) => setParts((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} /> {p.label}</label>)}
                <label><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> Replace my own look, acting and bible entries too</label></div>
              <div className="sheet-actions">
                {d.custom && <button className="btn ghost" onClick={() => api.directionLibrary("delete", null, { id: d.id }).then(() => { setSel(null); load(); })}>Delete</button>}
                <button className="btn primary" onClick={apply} disabled={!parts.length}>Use this direction</button></div>
              <p className="dim">Then press “Show me three directions” (or Direct Again): the AI builds on this brief.</p>
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}

function SaveOwn({ onSaved }: { onSaved: () => void }) {
  const [f, setF] = useState<Record<string, string>>({ name: "", origin: "", summary: "", camera: "", light: "", palette: "", editing: "", movement: "", design: "", avoid: "" });
  const [err, setErr] = useState("");
  const row = (k: string, label: string, ph: string) => <><span className="k">{label}</span>
    <input className="text-input" value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>;
  return (
    <div>
      <h3>Save my own direction</h3>
      <div className="kv settings-kv">
        {row("name", "Name", "e.g. Grandma's Kitchen")}{row("origin", "Inspired by", "e.g. my childhood in Ibadan")}
        {row("summary", "In one line", "What it looks and feels like")}{row("camera", "Camera", "")}{row("light", "Light", "")}
        {row("palette", "Palette", "Comma-separated colours")}{row("editing", "Editing", "")}{row("movement", "Movement", "")}
        {row("design", "Design", "Places, wardrobe, props")}{row("avoid", "Avoid", "")}
      </div>
      {err && <div className="error-text">{err}</div>}
      <div className="sheet-actions"><button className="btn primary" onClick={() => api.directionLibrary("save", null, { ...f, palette: f.palette.split(",") })
        .then(onSaved).catch((e) => setErr(errorText(e)))}>Save to my library</button></div>
    </div>
  );
}
