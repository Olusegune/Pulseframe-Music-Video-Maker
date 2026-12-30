import { t } from "./i18n";
import type { FitChoice, FitRow } from "./api";

export const MAX_SPEED = 4, MIN_SPEED = 0.5;
export const TOLERANCE_S = 0.25;
export type FitMode = "head" | "tail" | "window" | "speed";
export const MODE_LABEL: Record<FitMode, string> = { head: t("From the start"), tail: t("To the end"), window: "From…", speed: t("Fit by speed") };

/** What a shot shows of its take, in words: "0.0–2.5 s of 4.5 s", or "all of it, 1.6× faster". */
export function describeUse(row: FitRow): string {
  if (!row.take || !row.plan) return t("no take yet");
  const take = row.take.seconds;
  if (row.take.kind === "image" || row.take.kind === "own") return row.take.kind === "image" ? t("a moving still") : t("your clip, repeated to fill the shot");
  const { in_s, used_s, speed, frozen_s } = row.plan;
  const to = in_s + used_s;
  const part = `${in_s.toFixed(1)}–${to.toFixed(1)} s of ${take.toFixed(1)} s`;
  const fast = speed > 1.005 ? t(", {n}× faster", { n: speed.toFixed(2) }) : speed < 0.995 ? t(", {n}× slower", { n: speed.toFixed(2) }) : "";
  return frozen_s > TOLERANCE_S ? `${part}${fast}; then holds the last picture for ${frozen_s.toFixed(1)} s` : `${part}${fast}`;
}

/** A choice from the form: the mode, and for "From…" the start in seconds. */
export function choiceFor(mode: FitMode, start = 0): FitChoice {
  if (mode === "window") return { mode, in_s: Math.max(0, start) };
  if (mode === "speed") return { mode, in_s: 0 };
  return { mode };
}

/** How much faster a shot would have to play to show its whole take (1 = as made). */
export const speedToFit = (row: FitRow): number => (row.take && row.take.seconds > 0 && row.slot_s > 0 ? row.take.seconds / row.slot_s : 1);

/** The shots that only need a gentle speed-up (at most `max`×) to show all of their take: the ones where fitting by speed does not change how the action looks. */
export const gentleShots = (rows: FitRow[], max = 1.25): string[] =>
  rows.filter((r) => r.flags.includes("unused") && !r.locked && r.take?.kind === "video" && speedToFit(r) <= max).map((r) => r.shot);

/** Rows worth showing first: leftover footage or held pictures, most leftover first. */
export const needsAttention = (rows: FitRow[]): FitRow[] =>
  rows.filter((r) => r.flags.includes("unused") || r.flags.includes("frozen")).sort((a, b) => b.leftover_s - a.leftover_s || (b.plan?.frozen_s ?? 0) - (a.plan?.frozen_s ?? 0));

/** Which part of a take shows beat `i` of `n`: a video model spreads a shot's beats evenly over its clip, so beat i sits about i/n of the way in. The last beat is the end of the take, the first is its start. */
export function windowForBeat(slot: number, take: number, i: number, n: number): FitChoice {
  if (!(take > 0) || n < 2 || i <= 0) return { mode: "head" };
  if (i >= n - 1) return { mode: "tail" };
  return { mode: "window", in_s: Math.round(Math.min(Math.max(0, take - slot), (i / n) * take) * 100) / 100 };
}

/** The headline of the footage panel in numbers: shots that show all of their take, shots that show part of it, and of those how many have a choice recorded. */
export function completeness(rows: FitRow[]): { videos: number; whole: number; partial: number; decided: number } {
  const videos = rows.filter((r) => r.take?.kind === "video" || r.take?.kind === "lipsync");
  const partial = videos.filter((r) => r.flags.includes("unused") || r.flags.includes("frozen"));
  return { videos: videos.length, whole: videos.length - partial.length, partial: partial.length, decided: partial.filter((r) => r.fit).length };
}

/** The same arithmetic as the engine's fit.plan, so the preview shows what the export will: where in the take a shot starts and how fast it plays. */
export function planFit(slot: number, take: number, fit?: FitChoice | null): { in_s: number; speed: number; used_s: number; unused_s: number; frozen_s: number } {
  const clamp = (x: unknown, lo: number, hi: number, d: number) => { const n = Number(x); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const mode = fit && ["head", "tail", "window", "speed"].includes(fit.mode) ? fit.mode : "head";
  if (!(take > 0) || !(slot > 0)) return { in_s: 0, speed: 1, used_s: 0, unused_s: Math.max(0, take), frozen_s: take > 0 ? 0 : Math.max(0, slot) };
  let in_s = 0, speed = 1;
  const want = clamp(fit?.in_s ?? 0, 0, 3600, 0);
  if (mode === "tail") in_s = Math.max(0, take - slot);
  else if (mode === "window") in_s = Math.min(want, Math.max(0, take - slot));
  else if (mode === "speed") {
    in_s = Math.min(want, Math.max(0, take - 0.1));
    speed = fit?.speed ? clamp(fit.speed, MIN_SPEED, MAX_SPEED, 1) : Math.min(MAX_SPEED, Math.max(MIN_SPEED, (take - in_s) / slot));
  }
  const avail = take - in_s, need = slot * speed, used = Math.min(avail, need);
  return { in_s, speed, used_s: used, unused_s: in_s + Math.max(0, avail - need), frozen_s: Math.max(0, slot - avail / speed) };
}
