import { t } from "./i18n";
/** The pure parts of the Make my film sheet: money, the cap, and where the run is. */

export type FilmPlan = {
  needs_confirm?: boolean; keyframes: number; keyframe_usd: number; keyframe_model: string; keyframe_provider: string; videos: number; video_usd: number; video_model: string; video_provider: string;
  total_usd: number; suggested_cap: number; missing_references: number; shots: number;
};
export type FilmRun = {
  active?: boolean; cloud?: boolean; cap_usd?: number; spent_usd?: number; room_usd?: number; stopped?: string | null; message?: string; export?: string | null; error?: string | null;
  with_keyframe?: number; with_video?: number; described?: number; shots?: number;
};

export const MIN_CAP = 0.25;
export const CLOUD_SAFETY = 1.25;     // the engine's margin: a batch is sent only if its estimate times this fits in what is left

/** "$4.20", "$0.045" (small prices keep their third digit). */
export const usd = (n: number): string => `$${n < 0.1 ? n.toFixed(3) : n.toFixed(2)}`;

/** The number typed in the cap box, or null when it is not a usable amount. */
export function parseCap(text: string): number | null {
  const x = Number(String(text).replace(/[$,\s]/g, ""));
  return Number.isFinite(x) && x >= MIN_CAP && x <= 10000 ? Math.round(x * 100) / 100 : null;
}

/** What is wrong with a cap for this plan, in words, or "" when it is fine. A cap too small for even the keyframes is refused by the engine; a cap smaller than the whole film is allowed but said out loud. */
export function capProblem(plan: FilmPlan, cap: number | null): string {
  if (cap === null) return t("Type how much it may spend at most, from ${n}.", { n: MIN_CAP.toFixed(2) });
  if (plan.keyframe_usd * CLOUD_SAFETY > cap) return `${usd(cap)} is not enough even for the keyframes (about ${usd(plan.keyframe_usd)}). Raise it.`;
  return "";
}

/** How much of the film this cap is expected to cover: "all of it", or "about 7 of 11 videos". */
export function coverage(plan: FilmPlan, cap: number | null): string {
  if (cap === null || plan.videos === 0) return "";
  const unit = plan.video_usd / plan.videos;
  const room = cap - plan.keyframe_usd * CLOUD_SAFETY;
  if (cap >= plan.total_usd * CLOUD_SAFETY) return t("That covers the whole film.");
  const n = Math.max(0, Math.floor(room / (unit * CLOUD_SAFETY)));
  return t("That covers about {n} of {videos} videos; it stops there and tells you, and you can raise the cap to carry on.", { n: Math.min(n, plan.videos), videos: plan.videos });
}

export type Stage = "keyframes" | "videos" | "export" | "done" | "stopped";

/** Where a run is, from the engine's status. */
export function stageOf(r: FilmRun): Stage {
  if (!r.active) return r.stopped === "done" || r.stopped === "partial" ? "done" : r.stopped === "cap" || r.stopped === "blocked" ? "stopped" : "done";
  const want = r.described ?? 0;
  if ((r.with_keyframe ?? 0) < want && (r.with_video ?? 0) === 0) return "keyframes";
  if ((r.with_video ?? 0) < want) return "videos";
  return "export";
}

export function stageLine(r: FilmRun): string {
  const want = r.described ?? 0;
  switch (stageOf(r)) {
    case "keyframes": return t("Making keyframes: {n} of {want}.", { n: r.with_keyframe ?? 0, want });
    case "videos": return t("Making videos: {n} of {want}.", { n: r.with_video ?? 0, want });
    case "export": return t("Putting the film together.");
    case "stopped": return r.message || "Stopped.";
    default: return r.stopped === "partial" ? r.message || t("Finished, with some shots missing.") : t("Your film is finished.");
  }
}

/** The spending bar's fill, 0 to 1. */
export const spentFraction = (r: FilmRun): number => (r.cap_usd && r.cap_usd > 0 ? Math.max(0, Math.min(1, (r.spent_usd ?? 0) / r.cap_usd)) : 0);
