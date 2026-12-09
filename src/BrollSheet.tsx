import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";
import "./broll.css";

type Clip = { id: string; track: string; opacity?: number; scale?: number; fade_in?: number; fade_out?: number; source: string; at_s: number; seconds: number; name_of_source: string; take: "ready" | "missing" | "none"; locked?: boolean; source_missing: boolean };
type Source = { id: string; name: string; seconds: number; used: boolean };
type Track = { id: string; name: string; role: string; order: number; visible?: boolean; solo?: boolean; locked?: boolean; audio?: { mute?: boolean } };
type State = { tracks: Track[]; clips: Clip[]; sources: Source[]; can_undo: boolean };

const TAKE: Record<Clip["take"], string> = { ready: "has a take", missing: "take file missing: a slate is shown", none: "no take yet: a slate is shown" };

/**
 * B-roll: cutaway shots laid over the main film. A source shot is directed and made like any shot (its takes, approvals and prices are the ordinary ones); a clip only says where on the
 * song it plays. Nothing here renders or charges. Editing a clip never changes the shot; changing the shot's direction changes every clip that uses it.
 */
export function BrollSheet({ dir, duration, onClose, onSeek }: { dir: string; duration: number; onClose: () => void; onSeek?: (t: number) => void }) {
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [secs, setSecs] = useState("4");
  const [at, setAt] = useState<Record<string, string>>({});
  const [look, setLook] = useState<Record<string, string>>({});
  const [onTrack, setOnTrack] = useState("T2");

  const load = useCallback(() => api.timeline<State>(dir, "state").then(setSt).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { void load(); }, [load]);
  const act = async (action: Parameters<typeof api.timeline>[1], data: Record<string, unknown>, said = "") => {
    setErr(""); setNote("");
    try { await api.timeline(dir, action, data); setNote(said); await load(); } catch (e) { setErr(errorText(e)); }
  };
  const n = (v: string | undefined, d = 0) => (v !== undefined && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

  return (
    <Sheet onDismiss={onClose} label="B-roll" className="editpass broll br">
      <h2>B-roll</h2>
      <p className="sub">Cutaway shots over your film. Describe a shot here, make it in the Studio like any other shot (you see the price first), then place it on the song. The song always plays on; deleting a clip never deletes the shot or its takes.</p>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <p className="dim" role="status">{note}</p>}
      <section aria-label="New B-roll shot" className="br-form">
        <h3>New B-roll shot</h3>
        <label className="br-field">Name <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Rain on glass" /></label>
        <label className="br-field wide">What it shows <textarea value={desc} maxLength={1500} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Rain running down a window at night" /></label>
        <label className="br-field">Length (seconds) <input type="number" min={0.5} max={30} step={0.5} value={secs} onChange={(e) => setSecs(e.target.value)} /></label>
        <button className="btn small" disabled={!desc.trim()} onClick={() => { void act("add_source", { name, description: desc, seconds: n(secs, 4) }, "Added. Make its picture or video in the Studio, then place it below."); setName(""); setDesc(""); }}>Add B-roll shot</button>
      </section>
      <section aria-label="Tracks">
        <h3>Tracks <span className="dim">(the higher one covers the lower; the main film is always at the bottom)</span></h3>
        {(st?.tracks ?? []).filter((t) => t.role === "broll").sort((a, b) => b.order - a.order).map((t) => <div key={t.id} className="br-row" style={{ flexWrap: "wrap", gap: 8 }}>
          <b>{t.name}</b> <span className="dim">{t.id}</span>
          <label><input type="checkbox" checked={t.visible !== false} onChange={(e) => act("set_track", { track: t.id, visible: e.target.checked })} /> Picture shown</label>
          <label><input type="checkbox" checked={!!t.solo} onChange={(e) => act("set_track", { track: t.id, solo: e.target.checked })} /> Solo</label>
          <label><input type="checkbox" checked={t.audio?.mute === false} onChange={(e) => act("set_track", { track: t.id, mute: !e.target.checked })} /> Its own sound</label>
          <label><input type="checkbox" checked={!!t.locked} onChange={(e) => act("set_track", { track: t.id, locked: e.target.checked })} /> Locked</label>
          <button className="btn small ghost" onClick={() => { const ids = (st?.tracks ?? []).filter((x) => x.role === "broll").sort((a, b) => a.order - b.order).map((x) => x.id); const i = ids.indexOf(t.id); if (i < ids.length - 1) { [ids[i], ids[i + 1]] = [ids[i + 1], ids[i]]; void act("reorder", { ids }); } }}>Move up</button>
          <button className="btn small ghost" onClick={() => act("remove_track", { track: t.id }, "Track removed.")}>Remove track</button>
        </div>)}
        <button className="btn small" onClick={() => act("add_track", {}, "Track added.")}>Add a track</button>
        <p className="dim">Hiding a track hides its picture only. Its own sound plays when "Its own sound" is ticked, and the song is never touched.</p>
      </section>
      <section aria-label="B-roll shots">
        <h3>Shots <span className="dim">({st?.sources.length ?? 0})</span></h3>
        {!st?.sources.length && <p className="dim">None yet.</p>}
        {st?.sources.map((s) => <div key={s.id} className="br-row">
          <span><b>{s.name || s.id}</b> <span className="dim">{s.id} · {s.seconds}s{s.used ? "" : " · not placed"}</span></span>
          <input aria-label={`Start of ${s.id} on the song, seconds`} type="number" min={0} max={duration} step={0.5} value={at["s" + s.id] ?? ""} placeholder="at s" onChange={(e) => setAt({ ...at, ["s" + s.id]: e.target.value })} style={{ width: 80 }} />
          <select aria-label="On track" value={onTrack} onChange={(e) => setOnTrack(e.target.value)}>{(st?.tracks ?? []).filter((t) => t.role === "broll").map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="btn small" onClick={() => act("place", { source: s.id, at: n(at["s" + s.id]), track: onTrack }, "Placed.")}>Place on song</button>
        </div>)}
      </section>
      <section aria-label="Clips">
        <h3>Clips <span className="dim">({st?.clips.length ?? 0})</span></h3>
        {!st?.clips.length && <p className="dim">Nothing is laid over the film yet.</p>}
        {st?.clips.map((c) => <div key={c.id} className="br-row">
          <span><b>{c.name_of_source || c.source}</b> <span className="dim">{c.id} · {c.at_s.toFixed(2)}s to {(c.at_s + c.seconds).toFixed(2)}s · {TAKE[c.take]}{c.locked ? " · locked" : ""}</span></span>
          <input aria-label={`New start of ${c.id}, seconds`} type="number" min={0} max={duration} step={0.25} value={at[c.id] ?? ""} placeholder="to s" onChange={(e) => setAt({ ...at, [c.id]: e.target.value })} style={{ width: 80 }} />
          <button className="btn small ghost" onClick={() => onSeek?.(c.at_s)}>Go to</button>
          <button className="btn small ghost" onClick={() => act("move", { clip: c.id, at: n(at[c.id], c.at_s) })}>Move here</button>
          <button className="btn small ghost" onClick={() => act("split", { clip: c.id, at: n(at[c.id], c.at_s + c.seconds / 2) }, "Split in two.")}>Split here</button>
          <button className="btn small ghost" onClick={() => act("trim", { clip: c.id, head: 0.25 })}>Trim 0.25s off the start</button>
          <button className="btn small ghost" onClick={() => act("trim", { clip: c.id, tail: 0.25 })}>Trim 0.25s off the end</button>
          <button className="btn small ghost" onClick={() => act("duplicate", { clip: c.id, at: n(at[c.id], c.at_s + c.seconds + 0.5) }, "Another clip of the same shot (one picture serves both).")}>Place again</button>
          <button className="btn small ghost" onClick={() => act("copy", { clip: c.id, at: n(at[c.id], c.at_s + c.seconds + 0.5) }, "A separate copy of the shot, with no takes of its own.")}>Independent copy</button>
          {(["opacity", "scale", "fade_in", "fade_out"] as const).map((k) => <label key={k} className="br-look">{k === "opacity" ? "Opacity" : k === "scale" ? "Size" : k === "fade_in" ? "Fade in s" : "Fade out s"}
            <input type="number" step={k.startsWith("fade") ? 0.25 : 0.1} min={0} max={k === "scale" ? 2 : k === "opacity" ? 1 : 30} style={{ width: 64 }} aria-label={`${k} of ${c.id}`}
              value={look[c.id + k] ?? (k === "fade_in" || k === "fade_out" ? String(((c[k] ?? 0) / 24)) : String(c[k] ?? 1))} onChange={(e) => setLook({ ...look, [c.id + k]: e.target.value })}
              onBlur={() => { const v = look[c.id + k]; if (v !== undefined && v.trim() !== "") void act("set_clip", { clip: c.id, [k]: Number(v) }); }} /></label>)}
          <button className="btn small ghost" onClick={() => act("lock", { clip: c.id, value: !c.locked })}>{c.locked ? "Unlock" : "Lock"}</button>
          <button className="btn small ghost" onClick={() => act("remove", { clip: c.id }, "Removed from the film. The shot and its takes are kept.")}>Remove clip</button>
        </div>)}
      </section>
      <div className="sheet-actions">
        <button className="btn ghost" onClick={() => act("undo", {}, "Undone.")} disabled={!st?.can_undo}>Undo</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}
