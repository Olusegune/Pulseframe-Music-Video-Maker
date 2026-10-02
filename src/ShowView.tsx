import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, errorText, fmtTime, type ShowItem, type ShowStatus } from "./api";
import { LibrarySheet } from "./Board";
import { DialogueEditor, VoicesSheet } from "./Dialogue";
import * as I from "./icons";

const AUDIO = ["mp3", "wav", "m4a", "flac", "aac", "ogg"];
const TRANSITION: Record<ShowItem["transition"], string> = { cut: "Cut", black: "Through black", flow: "Flow into next" };
const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** A show: acts of numbers (songs) and spoken scenes, one cast and one world, exported as one film. */
export function ShowView({ dir, onOpenItem, onHome }: { dir: string; onOpenItem: (path: string) => void; onHome: () => void }) {
  const [st, setSt] = useState<ShowStatus | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState<null | { kind: "number" | "scene"; song?: string; title: string; setting?: string; act: number }>(null);
  const [castOpen, setCastOpen] = useState(false);
  const [voicesOpen, setVoicesOpen] = useState(false);
  const [dialogue, setDialogue] = useState<ShowItem | null>(null);
  const [progress, setProgress] = useState("");

  const load = useCallback(async () => { setSt(await api.show("status", dir)); }, [dir]);
  useEffect(() => { load().catch((e) => setErr(errorText(e))); }, [load]);
  useEffect(() => {
    const un = api.onEngine((e) => { if ((e.task === "show" || e.task === "voices") && e.stage) setProgress(String(e.stage)); });
    return () => { un.then((f) => f()); };
  }, []);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label); setErr(""); setNote("");
    try { await fn(); await load(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); setProgress(""); }
  };
  const chooseSong = async (actIndex: number) => {
    const f = await open({ filters: [{ name: "Song", extensions: AUDIO }] });
    if (typeof f === "string") setAdding({ kind: "number", song: f, title: f.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ""), act: actIndex });
  };
  const addExisting = async (actIndex: number) => {
    const f = await open({ filters: [{ name: "PULSEFRAME Project", extensions: ["pulseframe"] }] });
    if (typeof f === "string") await act("existing", () => api.show("add_existing", dir, { project: f.replace(/[\\/][^\\/]+\.pulseframe$/i, ""), act: actIndex }));
  };
  const exportShow = (actIndex?: number) => act("export", async () => {
    const r = await api.show<{ path: string; items: number; duration: number }>("export", dir, actIndex === undefined ? {} : { act: actIndex });
    setNote(`Exported ${r.items} items (${mins(r.duration)}).`);
    await revealItemInDir(r.path).catch(() => {});
  });

  if (!st) return <div className="show-page"><p className="dim">{err || "Opening the show…"}</p></div>;
  const all = st.acts.flatMap((a) => a.items);
  const noVoice = Array.from(new Set(st.characters)).filter((c) => !st.voices[c]);

  return (
    <div className="show-page">
      <header className="show-head">
        <button className="icon-btn" onClick={onHome} title="Home" aria-label="Home"><I.Home /></button>
        <div className="show-title">
          <input className="show-name" defaultValue={st.title} aria-label="Show title"
                 onBlur={(e) => e.target.value.trim() && e.target.value !== st.title && act("rename", () => api.show("rename", dir, { title: e.target.value }))} />
          <span className="dim num">{all.length} item{all.length === 1 ? "" : "s"} · {mins(st.duration)}</span>
        </div>
        <div className="show-actions">
          <button className="btn ghost" onClick={() => setCastOpen(true)} title="Characters, places and props shared by every number and scene">Cast &amp; Bible</button>
          <button className="btn ghost" onClick={() => setVoicesOpen(true)}>Voices{noVoice.length ? ` (${noVoice.length} to cast)` : ""}</button>
          <button className="btn primary" disabled={!!busy || !all.length} onClick={() => exportShow()}>{busy === "export" ? "Exporting…" : "Export the show"}</button>
        </div>
      </header>
      {(progress || note || err) && <p className={err ? "error-text" : "dim"} role={err ? "alert" : "status"}>{err || progress || note}</p>}

      {st.acts.map((a) => (
        <section key={a.index} className="show-act">
          <div className="show-act-head">
            <input className="show-act-name" defaultValue={a.name} aria-label={`Name of ${a.name}`}
                   onBlur={(e) => e.target.value.trim() && e.target.value !== a.name && act("rename", () => api.show("rename", dir, { title: e.target.value, act: a.index }))} />
            <span className="dim num">{mins(a.items.reduce((t, i) => t + i.duration, 0))}</span>
            <div style={{ flex: 1 }} />
            {a.items.length > 0 && <button className="link" disabled={!!busy} onClick={() => exportShow(a.index)}>Export this act</button>}
            {a.items.length === 0 && st.acts.length > 1 && <button className="link" disabled={!!busy} onClick={() => act("act", () => api.show("remove_act", dir, { act: a.index }))}>Remove this empty act</button>}
          </div>
          <ol className="show-items">
            {a.items.map((it) => {
              const k = all.findIndex((x) => x.id === it.id);
              const needsDialogue = it.kind === "scene" && (!it.has_audio || it.lines === 0);
              return (
                <li key={it.id} className={`show-item ${it.kind}`}>
                  <div className="si-kind" aria-hidden>{it.kind === "number" ? "♪" : "”"}</div>
                  <div className="si-main">
                    <b>{it.title}</b>
                    <span className="dim num">
                      {it.kind === "number" ? "Number" : `Spoken scene · ${it.lines} line${it.lines === 1 ? "" : "s"}`}
                      {it.duration ? ` · ${fmtTime(it.duration)}` : ""}
                      {it.shots ? ` · ${it.rendered}/${it.shots} shots rendered` : it.analysed ? " · not directed yet" : needsDialogue ? "" : " · not analysed yet"}
                      {it.cost.usd || it.cost.kie_credits ? ` · spent ${it.cost.usd ? `$${it.cost.usd.toFixed(2)}` : ""}${it.cost.usd && it.cost.kie_credits ? " + " : ""}${it.cost.kie_credits ? `${it.cost.kie_credits} credits` : ""}` : ""}
                    </span>
                    {it.problems.length > 0 && <ul className="si-problems">{it.problems.map((x) => <li key={x}>{x}</li>)}</ul>}
                    <div className="si-progress" aria-hidden><i style={{ width: `${it.shots ? (100 * it.rendered) / it.shots : 0}%` }} /></div>
                  </div>
                  <div className="si-actions">
                    {it.kind === "scene" && <button className="btn sm" onClick={() => setDialogue(it)}>Dialogue</button>}
                    <button className="btn sm primary" disabled={needsDialogue} title={needsDialogue ? "Write and voice the dialogue first" : undefined}
                            onClick={() => onOpenItem(it.path)}>Open</button>
                    <button className="icon-btn" disabled={!!busy || k === 0} aria-label={`Move ${it.title} earlier`} onClick={() => act("move", () => api.show("move", dir, { item: it.id, delta: -1 }))}>↑</button>
                    <button className="icon-btn" disabled={!!busy || k === all.length - 1} aria-label={`Move ${it.title} later`} onClick={() => act("move", () => api.show("move", dir, { item: it.id, delta: 1 }))}>↓</button>
                    {st.acts.length > 1 && <select value={a.index} aria-label={`Act for ${it.title}`} onChange={(e) => act("act", () => api.show("set_act", dir, { item: it.id, act: Number(e.target.value) }))}>
                      {st.acts.map((x) => <option key={x.index} value={x.index}>{x.name}</option>)}</select>}
                    <button className="icon-btn" aria-label={`Remove ${it.title}`} title="Remove from the show (its folder is kept)"
                            onClick={() => confirm(`Remove "${it.title}" from the show? Its folder is kept in the show's "removed" folder.`) && act("remove", () => api.show("remove", dir, { item: it.id }))}>
                      <I.Close size={14} /></button>
                  </div>
                  {k < all.length - 1 && <label className="si-transition">
                    <span className="dim">then</span>
                    <select value={it.transition} disabled={!!busy} onChange={(e) => act("transition", () => api.show("transition", dir, { item: it.id, kind: e.target.value }))}>
                      {Object.entries(TRANSITION).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>}
                </li>
              );
            })}
          </ol>
          <div className="show-add">
            <button className="btn ghost sm" disabled={!!busy} onClick={() => chooseSong(a.index)}>+ Song</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => setAdding({ kind: "scene", title: "", setting: "", act: a.index })}>+ Spoken scene</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => addExisting(a.index)}>+ Existing project…</button>
          </div>
        </section>
      ))}
      <button className="btn ghost" disabled={!!busy} onClick={() => act("act", () => api.show("add_act", dir, {}))}>+ Add an act</button>

      {adding && <div className="overlay" onClick={() => setAdding(null)}>
        <form className="sheet glass" onClick={(e) => e.stopPropagation()} style={{ width: "min(520px, calc(100vw - 48px))" }}
              onSubmit={(e) => { e.preventDefault(); const x = adding; setAdding(null);
                act("add", () => x.kind === "number" ? api.show("add_number", dir, { song: x.song, title: x.title.trim() || "Untitled", act: x.act })
                  : api.show("add_scene", dir, { title: x.title.trim() || "Scene", setting: x.setting, act: x.act })); }}>
          <h2>{adding.kind === "number" ? "Add a song" : "Add a spoken scene"}</h2>
          {adding.song && <p className="dim">{adding.song.split(/[\\/]/).pop()}</p>}
          <label className="field"><span>Title</span><input className="text-input" autoFocus value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} /></label>
          {adding.kind === "scene" && <label className="field"><span>Where and when (optional)</span>
            <textarea className="text-input" rows={2} value={adding.setting} placeholder="e.g. A rooftop at dusk, after the market closes"
                      onChange={(e) => setAdding({ ...adding, setting: e.target.value })} /></label>}
          <div className="sheet-actions"><button type="button" className="btn ghost" onClick={() => setAdding(null)}>Cancel</button>
            <button className="btn primary" type="submit">Add</button></div>
        </form>
      </div>}
      {castOpen && <LibrarySheet dir={st.cast_dir} scenes={[]} onClose={() => { setCastOpen(false); act("sync", () => api.show("sync", dir, {})); }} onChanged={() => {}} />}
      {voicesOpen && <VoicesSheet show={dir} characters={st.characters} onClose={() => { setVoicesOpen(false); load(); }} />}
      {dialogue && <DialogueEditor item={dialogue} characters={st.characters} voices={st.voices}
                                   onVoices={() => setVoicesOpen(true)} onClose={() => { setDialogue(null); load(); }}
                                   onOpen={(p) => { setDialogue(null); onOpenItem(p); }} />}
    </div>
  );
}

/** The show folder an item belongs to (items live in <show>/items/<item>), or null for a path that can't be one. */
export function showDirOf(dir: string): string | null {
  const parts = dir.replace(/[\\/]+$/, "").split(/[\\/]/);
  if (parts.length < 3 || parts[parts.length - 2].toLowerCase() !== "items") return null;
  const sep = dir.includes("\\") ? "\\" : "/";
  return parts.slice(0, -2).join(sep);
}
