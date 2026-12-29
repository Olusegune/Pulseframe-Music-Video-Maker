import { t as tr } from "./i18n";
import { useState, type PointerEvent } from "react";
import { api, errorText, type Library, type RefItem, type RefKind } from "./api";
import { Sheet } from "./Sheet";
import * as I from "./icons";

type Box = [number, number, number, number];                       // left, top, width, height as shares of the picture
const SIDES = ["Left", "Top", "Width", "Height"];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const fit = ([l, t, w, h]: Box): Box => { const x = Math.min(clamp(l), 0.99), y = Math.min(clamp(t), 0.99); return [x, y, Math.min(clamp(w), 1 - x), Math.min(clamp(h), 1 - y)]; };

/** Draw a box on a picture and save that part as an asset of its own. Several can be cut from one board. */
export function CropBoard({ dir, item, file, kinds, kindLabel, onClose, onCut }: {
  dir: string; item: RefItem; file: string; kinds: RefKind[]; kindLabel: Record<string, string>; onClose: () => void; onCut: (l: Library) => void;
}) {
  const [box, setBox] = useState<Box>([0, 0, 0, 0]);
  const [from, setFrom] = useState<[number, number] | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<RefKind>(item.kind);
  const [to, setTo] = useState<"new" | "main" | "add">("new");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const at = (e: PointerEvent<HTMLElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / (r.width || 1)), clamp((e.clientY - r.top) / (r.height || 1))];
  };
  const drag = (e: PointerEvent<HTMLElement>) => {
    if (!from) return;
    const [x, y] = at(e);
    setBox([Math.min(x, from[0]), Math.min(y, from[1]), Math.abs(x - from[0]), Math.abs(y - from[1])]);
  };
  const ready = box[2] > 0 && box[3] > 0 && (to !== "new" || !!name.trim()) && !busy;
  const cut = async () => {
    setBusy(true); setErr("");
    try {
      onCut(await api.library<Library>(dir, "crop", { id: item.id, file, box, ...(to === "new" ? { kind, name: name.trim() } : { to }) }));
      setMade((m) => [...m, to === "new" ? name.trim() : to === "main" ? `${item.name}'s main picture` : tr("a picture of {name}", { name: item.name })]); setName(""); setBox([0, 0, 0, 0]);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet onDismiss={() => !busy && onClose()} label={tr("Cut out a part")} className="as-crop">
      <div className="vs-head"><h2>{tr("Cut out a part")}</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")} disabled={busy}><I.Close size={18} /></button></div>
      <p className="sub">{tr("Drag a box round one character, outfit or object. This picture is not changed. Free.")}</p>
      <div className="as-crop-stage">
        <div className="as-crop-picture" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); const p = at(e); setFrom(p); setBox([p[0], p[1], 0, 0]); }}
          onPointerMove={drag} onPointerUp={() => setFrom(null)} onPointerCancel={() => setFrom(null)}>
          <img src={api.mediaUrl(`${dir}/${file}`)} alt={tr("{name}, picture to cut from", { name: item.name })} draggable={false} />
          {box[2] > 0 && box[3] > 0 && <span className="as-crop-box" style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }} />}
        </div>
      </div>
      <div className="wiz-row">{SIDES.map((s, n) => <label key={s}>{s} % <input className="text-input as-crop-num" type="number" min={0} max={100} value={Math.round(box[n] * 100)} disabled={busy}
        onChange={(e) => setBox((b) => { const next = [...b] as Box; next[n] = Number(e.target.value) / 100; return fit(next); })} /></label>)}</div>
      {!item.sheet && <div className="wiz-row"><span className="wiz-label">{tr("Save as")}</span>
        <select className="text-input as-merge" aria-label={tr("Save as")} value={to} disabled={busy} onChange={(e) => setTo(e.target.value as typeof to)}>
          <option value="new">{tr("A new asset")}</option>
          <option value="main">{tr("{name}'s main picture", { name: item.name })}</option>
          <option value="add">{tr("Another picture of {name}", { name: item.name })}</option>
        </select></div>}
      {to === "main" && <p className="dim">{tr("The picture you cut from stays on {name}, marked as a reference board. Shots already approved keep what they were made with.", { name: item.name })}</p>}
      {to === "new" && <div className="wiz-row">
        <input className="text-input" aria-label={tr("Name of the new asset")} placeholder={tr("Name of the new asset")} value={name} maxLength={80} disabled={busy} onChange={(e) => setName(e.target.value)} />
        <select className="text-input as-merge" aria-label={tr("What the new asset is")} value={kind} disabled={busy} onChange={(e) => setKind(e.target.value as RefKind)}>
          {kinds.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}</select>
      </div>}
      {made.length > 0 && <div role="status">{tr("Added:")}{" "}{made.join(", ")}.</div>}
      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onClose} disabled={busy}>{made.length ? tr("Done") : tr("Cancel")}</button>
        <button className="btn primary" onClick={cut} disabled={!ready}>{busy ? tr("Cutting…") : to === "new" ? tr("Make it an asset") : tr("Save the cut")}</button>
      </div>
    </Sheet>
  );
}
