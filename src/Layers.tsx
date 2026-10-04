import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type Overlay } from "./api";
import { ask } from "./ask";
import { IntroCardSheet } from "./IntroCard";
import * as I from "./icons";

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const label = (o: Overlay) => o.name || o.text || o.file?.split("/").pop() || (o.kind === "fill" ? "Colour backdrop" : "Picture");
const ANIMS: [string, string][] = [["fade", "Fade"], ["rise", "Rise"], ["drop", "Drop in"], ["slide_left", "Slide from the right"], ["slide_right", "Slide from the left"],
  ["zoom_in", "Zoom in and settle"], ["zoom_out", "Settle down"], ["pushin", "Slow push-in"]];

/**
 * Layers: everything drawn over the film (text, pictures, signs, colour backdrops) as a stack, top layer first. Show or hide a layer, change its order,
 * duplicate or remove it, and edit it here; the selected layer shows on the player where you can drag it into place. Drawn at export, so it is free.
 */
export function LayersPanel({ dir, selected, onSelect, onClose, time }: { dir: string; selected: string | null; onSelect: (id: string | null) => void; onClose: () => void; time: number }) {
  const [items, setItems] = useState<Overlay[] | null>(null);
  const [err, setErr] = useState("");
  const [card, setCard] = useState(false);
  const load = useCallback(() => api.overlays(dir, "list").then(setItems).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); window.addEventListener("pf-overlays-changed", load); return () => window.removeEventListener("pf-overlays-changed", load); }, [load]);

  const changed = () => window.dispatchEvent(new Event("pf-overlays-changed"));
  const call = async (action: "add" | "update" | "remove" | "reorder" | "duplicate", data: Record<string, unknown>) => {
    setErr("");
    try { setItems(await api.overlays(dir, action, data)); changed(); }
    catch (e) { setErr(errorText(e)); }
  };
  const added = async (data: Record<string, unknown>) => {
    setErr("");
    try { const r = await api.overlays(dir, "add", data); setItems(r); onSelect(r[r.length - 1]?.id ?? null); changed(); }
    catch (e) { setErr(errorText(e)); }
  };
  const from = () => Math.max(0, Math.floor(time * 10) / 10);
  const addText = () => added({ kind: "text", text: "Your text", y: 0.5, start: from(), end: from() + 4, anim: "rise" });
  const addPicture = async () => {
    const f = await open({ filters: [{ name: "Picture or text sign", extensions: ["png", "jpg", "jpeg", "webp", "svg"] }] });
    if (typeof f === "string") await added({ image: f, y: 0.5, width: 0.3, start: from(), end: from() + 4, anim: "zoom_in" });
  };
  const remove = async (o: Overlay) => {
    if (!await ask(`Remove the layer “${label(o)}”?`, { ok: "Remove", danger: true })) return;
    if (selected === o.id) onSelect(null);
    await call("remove", { id: o.id });
  };

  const list = [...(items ?? [])].reverse();                       // the last layer is drawn on top, so it is listed first
  const sel = items?.find((o) => o.id === selected) ?? null;
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  return (
    <aside className="layers glass" aria-label="Layers">
      <div className="ly-head"><I.Layers size={16} /> <b>Layers</b><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label="Close layers"><I.Close size={16} /></button></div>
      <p className="dim">Text, pictures and backdrops over the film. Pick a layer, then drag it on the player. Free: drawn when you export.</p>
      <div className="ly-add">
        <button className="btn small" onClick={addText}>+ Text</button>
        <button className="btn small" onClick={addPicture}>+ Picture…</button>
        <button className="btn small ghost" onClick={() => setCard(true)}>Intro card…</button></div>
      {err && <p className="error-text" role="alert">{err}</p>}
      {items && !items.length && <p className="dim">No layers yet.</p>}
      <ul className="ly-list">
        {list.map((o, i) => (
          <li key={o.id} className={`ly-row ${o.id === selected ? "sel" : ""} ${o.enabled ? "" : "off"}`}>
            <div className="ly-line">
              <label title={o.enabled ? "Shown in the film" : "Hidden"}><input type="checkbox" checked={o.enabled} onChange={(e) => call("update", { id: o.id, enabled: e.target.checked })} /></label>
              <button className="link ly-name" onClick={() => onSelect(o.id === selected ? null : o.id)}>{label(o)}</button>
              <span className="dim num">{o.placed ? clock(o.start!) : "not placed"}</span>
              <button className="icon-btn" title="Bring forward" disabled={i === 0} onClick={() => call("reorder", { id: o.id, to: "up" })}><span className="ly-arrow">▲</span></button>
              <button className="icon-btn" title="Send back" disabled={i === list.length - 1} onClick={() => call("reorder", { id: o.id, to: "down" })}><span className="ly-arrow">▼</span></button>
              <button className="icon-btn" title="Duplicate" onClick={() => call("duplicate", { id: o.id })}><I.Layers size={14} /></button>
              <button className="icon-btn" title="Remove" onClick={() => remove(o)}><I.Trash size={14} /></button>
            </div>
          </li>))}
      </ul>
      {sel && <div className="ly-edit" key={sel.id}>
        <b>{label(sel)}</b>
        <label className="field"><span>Name</span><input className="text-input" defaultValue={sel.name ?? ""} placeholder={sel.text || "Layer name"} maxLength={60}
          onBlur={(e) => e.target.value !== (sel.name ?? "") && call("update", { id: sel.id, name: e.target.value })} /></label>
        {sel.kind === "text" && <label className="field"><span>Text</span><textarea className="text-input" rows={2} maxLength={300} defaultValue={sel.text}
          onBlur={(e) => e.target.value !== sel.text && call("update", { id: sel.id, text: e.target.value })} /></label>}
        {sel.kind !== "fill" && !sel.cover && <label className="field"><span>Movement</span>
          <select className="text-input" value={sel.anim ?? "fade"} onChange={(e) => call("update", { id: sel.id, anim: e.target.value })}>
            {ANIMS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}
        <div className="ly-two">
          <label className="field"><span>Start (s)</span><input className="text-input" inputMode="decimal" defaultValue={sel.start ?? ""} onBlur={(e) => call("update", { id: sel.id, start: num(e.target.value) })} /></label>
          <label className="field"><span>End (s)</span><input className="text-input" inputMode="decimal" defaultValue={sel.end ?? ""} onBlur={(e) => call("update", { id: sel.id, end: num(e.target.value) })} /></label></div>
        {sel.kind === "text" && <div className="ly-two">
          <label className="field"><span>Size</span><input type="range" min={0.02} max={0.3} step={0.005} value={sel.size} onChange={(e) => call("update", { id: sel.id, size: Number(e.target.value) })} /></label>
          <label className="field"><span>Colour</span><input type="color" value={sel.color} onChange={(e) => call("update", { id: sel.id, color: e.target.value })} /></label></div>}
        {(sel.kind === "image" || sel.kind === "svg") && !sel.cover && <label className="field"><span>Width</span>
          <input type="range" min={0.05} max={1} step={0.01} value={sel.width} onChange={(e) => call("update", { id: sel.id, width: Number(e.target.value) })} /></label>}
      </div>}
      {card && <IntroCardSheet dir={dir} onClose={() => setCard(false)} onChanged={() => { changed(); load(); }} />}
    </aside>
  );
}
