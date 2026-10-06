import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorText, type Overlay } from "./api";
import { barBox, drag, packLanes, seekInto, SNAP_PX, type Drag } from "./laneMath";
import "./lanes.css";

export const LANE_H = 22;

const KIND_GLYPH: Record<string, string> = { text: "T", image: "▣", svg: "▣", fill: "■", shape: "◆", icon: "★" };
const labelOf = (o: Overlay) => o.name || o.text || o.file?.split(/[\\/]/).pop() || (o.kind === "fill" ? "Colour backdrop" : o.kind === "shape" ? "Shape" : o.kind === "icon" ? "Icon" : "Picture");
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** How many lanes the layers need; the timeline uses it to size its scroll area. */
export function laneCount(items: Overlay[]): number {
  const placed = items.filter((o) => o.placed && o.start != null && o.end != null);
  return placed.length ? Math.max(...Object.values(packLanes(placed.map((o) => ({ id: o.id, start: o.start!, end: o.end! }))))) + 1 : 0;
}

/** One layer as a bar: drag to move, drag an edge to trim, the eye hides it, arrow keys nudge it. `live` is what a drag in progress looks like. */
export function LayerBar({ o, lane, pps, selected, live, onSelect, onToggle, onPointer, onNudge }: {
  o: Overlay; lane: number; pps: number; selected: boolean; live?: { start: number; end: number };
  onSelect: () => void; onToggle: () => void; onPointer: (kind: Drag, e: React.PointerEvent) => void; onNudge: (dt: number) => void;
}) {
  const span = { start: live?.start ?? o.start!, end: live?.end ?? o.end!, keys: o.keys };
  const b = barBox(span, pps);
  const name = labelOf(o);
  return (
    <div role="group" aria-label={`Layer ${name}, ${clock(span.start)} to ${clock(span.end)}${o.enabled ? "" : ", hidden"}`}
         className={["lane-bar", `k-${o.kind}`, selected && "sel", !o.enabled && "off", live && "dragging"].filter(Boolean).join(" ")}
         style={{ left: b.left, width: b.width, top: lane * LANE_H }}
         onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <i className="lane-edge l" onPointerDown={(e) => onPointer("trim-start", e)} title="Drag to trim the start" />
      <button className="lane-eye" onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-pressed={o.enabled}
              aria-label={o.enabled ? `Hide ${name}` : `Show ${name}`} title={o.enabled ? "Hide this layer" : "Show this layer"}>{o.enabled ? "●" : "○"}</button>
      <span className="lane-body" tabIndex={0} onPointerDown={(e) => onPointer("move", e)} title={`${name} · ${clock(span.start)} – ${clock(span.end)} · drag to move, arrow keys to nudge`}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 1 : 0.1;
              if (e.key === "ArrowLeft") { e.preventDefault(); onNudge(-step); } else if (e.key === "ArrowRight") { e.preventDefault(); onNudge(step); }
              else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); }
            }}>
        <b aria-hidden>{KIND_GLYPH[o.kind] ?? "▣"}</b> {name}
      </span>
      {b.keys.map((k, i) => <u key={i} className="lane-key" style={{ left: k }} title="Keyframe" aria-hidden />)}
      <i className="lane-edge r" onPointerDown={(e) => onPointer("trim-end", e)} title="Drag to trim the end" />
    </div>
  );
}

/** The layers as lanes above the shots, Premiere style. Reads and writes through the same engine calls as the Layers panel and tells it (and the player) when something changed. */
export function LayerLanes({ dir, pps, duration, selected, onSelect, snap, top, onCount, time, onSeek }: {
  dir: string; pps: number; duration: number; selected: string | null; onSelect: (id: string | null) => void; snap: number[]; top: number; onCount?: (lanes: number) => void;
  time?: number; onSeek?: (t: number) => void;
}) {
  const [items, setItems] = useState<Overlay[]>([]);
  const [err, setErr] = useState("");
  const [live, setLive] = useState<{ id: string; start: number; end: number } | null>(null);
  const load = useCallback(() => api.overlays(dir, "list").then((r) => setItems(r ?? [])).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); window.addEventListener("pf-overlays-changed", load); return () => window.removeEventListener("pf-overlays-changed", load); }, [load]);

  const placed = useMemo(() => items.filter((o) => o.placed && o.start != null && o.end != null), [items]);
  const lanes = useMemo(() => packLanes(placed.map((o) => ({ id: o.id, start: o.start!, end: o.end! }))), [placed]);
  const count = placed.length ? Math.max(...Object.values(lanes)) + 1 : 0;
  useEffect(() => { onCount?.(count); }, [count, onCount]);

  const save = async (id: string, patch: Record<string, unknown>) => {
    setErr("");
    try { setItems((await api.overlays(dir, "update", { id, ...patch })) ?? []); window.dispatchEvent(new Event("pf-overlays-changed")); }
    catch (e) { setErr(errorText(e)); }
  };
  const pick = (o: Overlay) => {
    onSelect(o.id);
    const t = onSeek && time != null && o.start != null && o.end != null ? seekInto(time, o.start, o.end) : null;      // outside it: go into it, so it is on the player at full strength
    if (t != null) onSeek!(t);
  };
  const begin = (o: Overlay, kind: Drag, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    pick(o);
    const x0 = e.clientX, from = { start: o.start!, end: o.end! }, reach = SNAP_PX / pps;
    let last = from;
    const move = (ev: PointerEvent) => {
      last = drag(kind, from, (ev.clientX - x0) / pps, duration, ev.altKey ? [] : snap, reach);     // Alt turns snapping off
      setLive({ id: o.id, ...last });
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setLive(null);
      if (Math.abs(last.start - from.start) > 0.004 || Math.abs(last.end - from.end) > 0.004) void save(o.id, { start: last.start, end: last.end });
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const nudge = (o: Overlay, dt: number) => { const r = drag("move", { start: o.start!, end: o.end! }, dt, duration); void save(o.id, r); };

  const unplaced = items.filter((o) => !o.placed);
  return (
    <div className="tl-lanes" style={{ top, height: Math.max(1, count) * LANE_H + 4 }} aria-label="Layers on the timeline">
      {placed.map((o) => (
        <LayerBar key={o.id} o={o} lane={lanes[o.id]} pps={pps} selected={o.id === selected} live={live?.id === o.id ? live : undefined}
                  onSelect={() => pick(o)} onToggle={() => save(o.id, { enabled: !o.enabled })} onPointer={(k, e) => begin(o, k, e)} onNudge={(dt) => nudge(o, dt)} />
      ))}
      {!items.length && <span className="lane-empty">No layers yet. Use <b>+ Layer</b> above to add text, a picture or an icon at the playhead.</span>}
      {unplaced.length > 0 && <span className="lane-unplaced" title={unplaced.map((o) => `${labelOf(o)}: ${o.reason}`).join("\n")}>{unplaced.length} layer{unplaced.length > 1 ? "s" : ""} without a time</span>}
      {err && <span className="lane-err" role="alert">{err}</span>}
    </div>
  );
}
