import { useEffect, useRef, useState } from "react";
import { api, type Overlay } from "./api";
import { moveAt } from "./overlayMotion";

/** On-screen text, pictures and cards over the Studio player, as they will be drawn on the exported film (an approximation: the export draws the lettering
 *  itself, so edges and shadow differ slightly). They move in the way you chose. Follows Export > On-screen text and the Layers panel as you change them.
 *  The layer selected in the Layers panel is always shown (faintly when it is not on at this moment) and can be dragged to where you want it. */
export function PlayerOverlays({ dir, time, selected, onSelect }: { dir: string; time: number; selected?: string | null; onSelect?: (id: string | null) => void }) {
  const [items, setItems] = useState<Overlay[]>([]);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pull = () => api.overlays(dir, "list").then(setItems).catch(() => setItems([]));
    pull();
    window.addEventListener("pf-overlays-changed", pull);
    return () => window.removeEventListener("pf-overlays-changed", pull);
  }, [dir]);

  const here = (o: Overlay) => o.enabled && o.placed && o.start != null && o.end != null && time >= o.start && time <= o.end;
  const live = items.filter((o) => here(o) || (o.id === selected && o.enabled));
  if (!live.length) return null;

  const begin = (e: React.PointerEvent, o: Overlay) => {
    if (!onSelect) return;
    e.stopPropagation();
    onSelect(o.id);
    const r = box.current?.getBoundingClientRect();
    if (!r || o.kind === "fill" || o.cover) return;
    const sx = e.clientX, sy = e.clientY, ox = o.x, oy = o.y;
    let last = { id: o.id, x: ox, y: oy };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      last = { id: o.id, x: Math.max(0, Math.min(1, ox + (ev.clientX - sx) / r.width)), y: Math.max(0, Math.min(1, oy + (ev.clientY - sy) / r.height)) };
      setDrag(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDrag(null);
      if (Math.abs(last.x - ox) + Math.abs(last.y - oy) > 0.002) {
        const rx = Math.round(last.x * 1000) / 1000, ry = Math.round(last.y * 1000) / 1000;
        setItems((all) => all.map((v) => (v.id === o.id ? { ...v, x: rx, y: ry } : v)));        // stay where it was dropped while the engine saves
        api.overlays(dir, "update", { id: o.id, x: rx, y: ry }).then(() => window.dispatchEvent(new Event("pf-overlays-changed"))).catch(() => window.dispatchEvent(new Event("pf-overlays-changed")));
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="player-overlays" ref={box}>
      {live.map((o) => {
        const on = here(o);
        const s = o.start ?? 0, e = o.end ?? s + 4;
        const f = Math.max(0.05, Math.min(o.fade || 0.4, (e - s) / 3));
        const opacity = on ? Math.max(0, Math.min(1, (time - s) / f, (e - time) / f)) : 0.45;
        const m = moveAt(o.anim, Math.min(Math.max(time, s), e), s, e, f);
        const at = drag?.id === o.id ? drag : o;
        const sel = o.id === selected;
        const cls = `po-item ${sel ? "po-sel" : ""} ${onSelect ? "po-pick" : ""}`;
        const common = { onPointerDown: onSelect ? (ev: React.PointerEvent) => begin(ev, o) : undefined };
        if (o.kind === "fill" || o.cover) {
          const style = { opacity, transform: `scale(${m.k})`, ...(o.kind === "fill" ? { background: `linear-gradient(${o.color}, ${o.color2 || o.color})` } : { objectFit: "cover" as const }) };
          return o.kind === "fill"
            ? <div key={o.id} className={`${cls} po-fill`} style={style} {...common} />
            : <img key={o.id} className={`${cls} po-fill`} alt="" style={style} src={api.mediaUrl(`${dir}/${o.file}`)} draggable={false} {...common} />;
        }
        const pos = { left: `${at.x * 100}%`, top: `${at.y * 100}%`, opacity, transform: `translate(calc(-50% + ${m.dx}cqw), calc(-50% + ${m.dy}cqh)) scale(${m.k})` };
        return o.kind === "text"
          ? <span key={o.id} className={`${cls} po-text`} style={{ ...pos, color: o.color, fontSize: `${o.size * 100}cqh` }} {...common}>{o.text}</span>
          : <img key={o.id} className={`${cls} po-img`} alt="" draggable={false} style={{ ...pos, width: `${o.width * 100}%` }} src={api.mediaUrl(`${dir}/${o.file}`)} {...common} />;
      })}
    </div>
  );
}
