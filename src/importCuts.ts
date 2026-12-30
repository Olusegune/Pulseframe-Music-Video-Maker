import { t } from "./i18n";
/** Pure helpers for the "Import a finished video" screen: the cuts the engine found, turned into shots a person can read and correct. */
export type FoundCut = { frame: number; kind: "cut" | "dissolve" | "dip"; confidence: number };
export const IMPORT_FPS = 24;

/** 12.5 s as "0:12.50"; frames are what the project really uses, seconds are only for reading. */
export const timeLabel = (frame: number, fps = IMPORT_FPS): string => {
  const s = Math.max(0, frame) / fps;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
};

/** The shots the cuts make: each from one cut to the next, the first from frame 0 and the last to the end. */
export const shotRanges = (cuts: FoundCut[], frames: number): { from: number; to: number }[] => {
  const edges = [...new Set(cuts.map((c) => c.frame).filter((f) => f > 0 && f < frames))].sort((a, b) => a - b);
  return [0, ...edges].map((from, i, all) => ({ from, to: i + 1 < all.length ? all[i + 1] : frames }));
};

/** A cut the person adds by hand (a time in seconds). Refused when it is outside the video or within 8 frames of another cut: no shot is shorter than that. */
export const addCut = (cuts: FoundCut[], seconds: number, frames: number, fps = IMPORT_FPS): { cuts: FoundCut[]; error?: string } => {
  const frame = Math.round(seconds * fps);
  if (!Number.isFinite(frame) || frame < 8 || frame > frames - 8) return { cuts, error: t("Choose a time inside the video, at least a third of a second from its start and end.") };
  if ([0, ...cuts.map((c) => c.frame), frames].some((f) => Math.abs(f - frame) < 8)) return { cuts, error: t("That is too close to another cut. A shot is at least a third of a second.") };
  return { cuts: [...cuts, { frame, kind: "cut" as const, confidence: 1 }].sort((a, b) => a.frame - b.frame) };
};

export const kindWords = (c: FoundCut): string => c.kind === "dissolve" ? t("a dissolve") : c.kind === "dip" ? t("a dip to black") : t("a hard cut");
export const unsure = (c: FoundCut): boolean => c.confidence < 0.5;
