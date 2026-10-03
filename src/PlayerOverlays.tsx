import { useEffect, useState } from "react";
import { api, type Overlay } from "./api";

/** On-screen text over the Studio player, as it will be drawn on the exported film (an approximation: the export draws the lettering
 *  itself, so edges and shadow differ slightly). Follows Export > On-screen text as you change it. */
export function PlayerOverlays({ dir, time }: { dir: string; time: number }) {
  const [items, setItems] = useState<Overlay[]>([]);
  useEffect(() => {
    const pull = () => api.overlays(dir, "list").then(setItems).catch(() => setItems([]));
    pull();
    window.addEventListener("pf-overlays-changed", pull);
    return () => window.removeEventListener("pf-overlays-changed", pull);
  }, [dir]);

  const live = items.filter((o) => o.enabled && o.placed && o.start != null && o.end != null && time >= o.start && time <= o.end);
  if (!live.length) return null;
  return (
    <div className="player-overlays" aria-hidden>
      {live.map((o) => {
        const f = Math.max(0.05, Math.min(o.fade || 0.4, (o.end! - o.start!) / 3));
        const opacity = Math.max(0, Math.min(1, (time - o.start!) / f, (o.end! - time) / f));
        const pos = { left: `${o.x * 100}%`, top: `${o.y * 100}%`, opacity };
        if (o.kind === "fill")
          return <div key={o.id} className="po-item po-fill" style={{ opacity, background: `linear-gradient(${o.color}, ${o.color2 || o.color})` }} />;
        if (o.cover)
          return <img key={o.id} className="po-item po-fill" alt="" style={{ opacity, objectFit: "cover" }} src={api.mediaUrl(`${dir}/${o.file}`)} />;
        return o.kind === "text"
          ? <span key={o.id} className="po-item po-text" style={{ ...pos, color: o.color, fontSize: `${o.size * 100}cqh` }}>{o.text}</span>
          : <img key={o.id} className="po-item po-img" alt="" style={{ ...pos, width: `${o.width * 100}%` }} src={api.mediaUrl(`${dir}/${o.file}`)} />;
      })}
    </div>
  );
}
