/** The export formats. The engine (export.py PRESETS) is the source of truth for sizes; a test keeps this list in step with it. */
export type ExportPreset = { id: string; label: string; sub: string; w: number; h: number; ar: number };

const p = (id: string, label: string, shape: string, w: number, h: number): ExportPreset => ({ id, label, sub: `${shape} · ${w}×${h}`, w, h, ar: w / h });

export const EXPORT_PRESETS: ExportPreset[] = [
  p("youtube", "YouTube", "16:9", 1920, 1080),
  p("youtube4k", "YouTube 4K", "16:9", 3840, 2160),
  p("vertical", "TikTok / Reels", "9:16", 1080, 1920),
  p("square", "Square", "1:1", 1080, 1080),
  p("portrait", "Feed portrait", "4:5", 1080, 1350),
  p("classic", "Classic", "4:3", 1440, 1080),
  p("flat", "Cinema flat", "1.85:1", 1920, 1038),
  p("cinema", "Cinema", "2.39:1", 1920, 804),
  p("cinema4k", "Cinema 4K", "2.39:1", 3840, 1608),
  p("ultrawide", "Ultra-wide", "21:9", 2560, 1080),
];

/** The format that matches a project's own shape (the same table as the engine's PRESET_FOR_ASPECT). */
const FOR_ASPECT: Record<string, string> = { "2.39:1": "cinema", "21:9": "ultrawide", "9:16": "vertical", "1:1": "square", "4:5": "portrait", "4:3": "classic", "1.85:1": "flat" };
export const presetForAspect = (aspect?: string | null): string => FOR_ASPECT[aspect ?? ""] ?? "youtube";

export const CUSTOM_MIN = 160, CUSTOM_MAX = 7680;

/** '1920x1080' as whole, even sides inside the range the engine accepts; null when it is not a size. */
export function parseSize(text: string): { w: number; h: number } | null {
  const m = /^\s*(\d{3,4})\s*[xX×]\s*(\d{3,4})\s*$/.exec(text);
  if (!m) return null;
  const w = parseInt(m[1], 10), h = parseInt(m[2], 10);
  if (w < CUSTOM_MIN || h < CUSTOM_MIN || w > CUSTOM_MAX || h > CUSTOM_MAX) return null;
  return { w: w - (w % 2), h: h - (h % 2) };
}
