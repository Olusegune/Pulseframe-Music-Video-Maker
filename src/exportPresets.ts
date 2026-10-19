/** The export formats. The engine (export.py PRESETS) is the source of truth for sizes; a test keeps this list in step with it. */
export type ExportPreset = { id: string; label: string; sub: string; w: number; h: number; ar: number; use: string };

const p = (id: string, label: string, shape: string, w: number, h: number, use: string): ExportPreset => ({ id, label, sub: `${shape} · ${w}×${h}`, w, h, ar: w / h, use });

export const EXPORT_PRESETS: ExportPreset[] = [
  p("youtube", "YouTube", "16:9", 1920, 1080, "Best for YouTube and most screens"),
  p("youtube4k", "YouTube 4K", "16:9", 3840, 2160, "Best for big TVs and a sharp master"),
  p("vertical", "TikTok / Reels", "9:16", 1080, 1920, "Best for TikTok, Reels and Shorts"),
  p("square", "Square", "1:1", 1080, 1080, "Best for Instagram and X feeds"),
  p("portrait", "Feed portrait", "4:5", 1080, 1350, "Best for the Instagram feed"),
  p("classic", "Classic", "4:3", 1440, 1080, "Best for old TV and slide-style screens"),
  p("flat", "Cinema flat", "1.85:1", 1920, 1038, "Best for cinemas and festivals"),
  p("cinema", "Cinema", "2.39:1", 1920, 804, "Best for the widescreen film look"),
  p("cinema4k", "Cinema 4K", "2.39:1", 3840, 1608, "Best for a widescreen master"),
  p("ultrawide", "Ultra-wide", "21:9", 2560, 1080, "Best for ultra-wide monitors"),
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

/** Frames per second of every export (export.py FPS; a test keeps the two equal). */
export const EXPORT_FPS = 24;

/**
 * The name the engine gives the file (export.py: "<title> - <first word of the format> - <date time><(draft)>.mp4"), so the person sees it before pressing Export.
 * The date and time are shown as "date time" because they are the moment of the export.
 */
export function exportFileName(title: string | undefined, presetLabel: string, draft: boolean): string {
  const clean = (title ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "PULSEFRAME";
  const kind = presetLabel.split(" ")[0];
  return `${clean} - ${kind} - date time${draft ? " (draft)" : ""}.mp4`;
}

const RESERVED = new Set(["CON", "PRN", "AUX", "NUL", ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`), ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`)]);

/** What the engine will make of a file name someone typed (export.py safe_name): letters, digits, spaces, - _ ( ) only; no .mp4, no dots at the ends, not a name Windows refuses. */
export function cleanFileName(text: string, limit = 120): string {
  let t = text.trim();
  if (t.toLowerCase().endsWith(".mp4")) t = t.slice(0, -4);
  t = t.replace(/[^\p{L}\p{N} _()-]/gu, "").replace(/^[ .\-_]+|[ .\-_]+$/g, "").slice(0, limit).trim();
  return RESERVED.has(t.toUpperCase()) ? `${t}_` : t;
}

/**
 * A rough size for a film: H.264 at the quality the engine uses is about 0.06 to 0.15 bits per pixel per frame depending on how busy the picture is,
 * plus the song's audio (about 0.2 Mbit/s). Returned in megabytes as a low and a high figure.
 */
export function estimateSizeMB(w: number, h: number, seconds: number): { low: number; high: number } {
  const px = w * h * EXPORT_FPS * Math.max(0, seconds);
  const audio = 0.2e6 * Math.max(0, seconds);
  const mb = (bpp: number) => (px * bpp + audio) / 8 / 1e6;
  return { low: mb(0.06), high: mb(0.15) };
}

/** "about 70 to 180 MB", or in GB from 1000 MB: rounded so it does not claim more than it knows. */
export function sizeText(r: { low: number; high: number }): string {
  const round = (x: number) => x >= 1000 ? `${(x / 1000).toFixed(1)} GB` : `${x >= 100 ? Math.round(x / 10) * 10 : Math.round(x)} MB`;
  const a = round(r.low), b = round(r.high);
  return a === b ? `about ${a}` : `about ${a} to ${b}`;
}
