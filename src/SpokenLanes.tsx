import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, type SpokenLine, type SpokenRead } from "./api";

export const SPOKEN_ROW_H = 20;
export const SPOKEN_CHANGED = "pf-spoken-changed";

/** A hue for a speaker's name, the same every time (so a person keeps their colour across the timeline and the sheet). Pure. */
export function speakerHue(name: string): number {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export type SpokenRow = { speaker: string; muted: boolean; lines: SpokenLine[] };

/** The spoken lines as one row per speaker, in order of first speaking. Pure. */
export function spokenRows(r: Pick<SpokenRead, "lines" | "muted"> | null): SpokenRow[] {
  if (!r) return [];
  const by = new Map<string, SpokenLine[]>();
  for (const l of [...r.lines].sort((a, b) => a.start - b.start)) by.set(l.character, [...(by.get(l.character) ?? []), l]);
  return [...by.entries()].map(([speaker, lines]) => ({ speaker, muted: r.muted.includes(speaker), lines }));
}

/** How long a line looks on the timeline: its real length once voiced, else about two and a half words a second. Pure. */
export function lineSeconds(l: Pick<SpokenLine, "end" | "start" | "text">): number {
  if (l.end != null) return Math.max(0.3, l.end - l.start);
  return Math.max(1, l.text.trim().split(/\s+/).filter(Boolean).length / 2.5);
}

/**
 * The spoken lines on the timeline, one row per speaker under the lyrics: each line is a bar at its second, solid once voiced and dashed while it is not. A speaker's name at the left mutes
 * and unmutes them (a muted speaker is left out of the film's soundtrack and the editor files). Click a bar to open the lines.
 */
export function SpokenLanes({ dir, pps, top, onCount, onOpen, onSeek }: {
  dir: string; pps: number; top: number; onCount?: (rows: number) => void; onOpen: (id: string) => void; onSeek: (t: number) => void;
}) {
  const [r, setR] = useState<SpokenRead | null>(null);
  const load = useCallback(() => { api.spoken(dir, "read").then(setR).catch(() => setR(null)); }, [dir]);
  useEffect(load, [load]);
  useEffect(() => {
    window.addEventListener(SPOKEN_CHANGED, load);
    return () => window.removeEventListener(SPOKEN_CHANGED, load);
  }, [load]);
  const rows = spokenRows(r);
  useEffect(() => { onCount?.(rows.length); }, [rows.length]);         // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return null;
  const toggle = async (row: SpokenRow) => {
    if (!r) return;
    const muted = row.muted ? r.muted.filter((n) => n !== row.speaker) : [...r.muted, row.speaker];
    try { setR(await api.spoken(dir, "set_lines", { lines: r.lines, muted })); window.dispatchEvent(new Event(SPOKEN_CHANGED)); } catch { /* the lane stays as it was */ }
  };
  return (
    <div className="tl-spoken" style={{ top, height: rows.length * SPOKEN_ROW_H + 2 }} aria-label={tr("Spoken lines on the timeline")}>
      {rows.map((row, i) => {
        const hue = speakerHue(row.speaker);
        return (
          <div key={row.speaker} className={`sp-row ${row.muted ? "muted" : ""}`} style={{ top: i * SPOKEN_ROW_H, ["--sp-hue" as string]: hue }}>
            <button className="sp-name" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); toggle(row); }} aria-pressed={row.muted}
                    title={row.muted ? tr("{speaker} is muted: click to hear them again", { speaker: row.speaker }) : tr("Mute {speaker} (left out of the film's sound and the editor files)", { speaker: row.speaker })}>
              {row.speaker}</button>
            {row.lines.map((l) => (
              <div key={l.id} role="button" tabIndex={0} className={`sp-bar ${l.state === "voiced" || l.state === "recorded" ? "" : "pending"} ${l.onscreen ? "on-screen" : ""}`}
                   style={{ left: l.start * pps, width: Math.max(18, lineSeconds(l) * pps) }} title={`${l.character}: ${l.text}${l.onscreen ? tr(" (shown speaking)") : " (voice-over)"}`}
                   onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onSeek(l.start); onOpen(l.id); }}
                   onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSeek(l.start); onOpen(l.id); } }}>{l.text}</div>
            ))}
          </div>);
      })}
    </div>
  );
}
