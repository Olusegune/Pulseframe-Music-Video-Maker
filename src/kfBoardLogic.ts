import { t } from "./i18n";
export type KfOptions = { chosen: string | null; options: { job: string; image: string; rejected: boolean; check: boolean | null }[]; active: number; failed: number };
export type KfStatus = "approved" | "choose" | "rendering" | "failed" | "missing" | "locked";

/** Where one shot's keyframe stands. Pure. */
export function kfStatus(o: KfOptions | undefined, locked = false): KfStatus {
  if (locked) return "locked";
  if (o?.active) return "rendering";
  if (o?.chosen) return "approved";
  if (o?.options.some((p) => !p.rejected)) return "choose";
  if (o?.failed) return "failed";
  return "missing";
}

export const KF_LABEL: Record<KfStatus, string> = { approved: "Approved", choose: "Ready: choose one", rendering: "Rendering", failed: "Failed", missing: t("Not made yet"), locked: "Locked" };

/** Counts for the progress line over the shots in view. Pure. */
export function kfSummary(ids: string[], opts: Record<string, KfOptions | undefined>, locked: Set<string> = new Set()): Record<KfStatus, number> & { total: number; done: number } {
  const c: Record<KfStatus, number> = { approved: 0, choose: 0, rendering: 0, failed: 0, missing: 0, locked: 0 };
  for (const id of ids) c[kfStatus(opts[id], locked.has(id))]++;
  return { ...c, total: ids.length, done: c.approved + c.locked };
}

/** The progress sentence. Pure. */
export function kfLine(s: ReturnType<typeof kfSummary>): string {
  const bits = [s.rendering && t("{n} rendering", { n: s.rendering }), s.choose && t("{n} ready to choose", { n: s.choose }), s.failed && t("{n} failed", { n: s.failed }), s.missing && t("{n} not made yet", { n: s.missing })].filter(Boolean);
  return `${s.done} of ${s.total} approved${bits.length ? " · " + bits.join(" · ") : ""}`;
}

/** Shots to (re)make: those with nothing usable (`failed` or `missing`), never one that is approved, locked, rendering or waiting for a choice. Pure. */
export function kfToMake(ids: string[], opts: Record<string, KfOptions | undefined>, locked: Set<string> = new Set(), onlyFailed = false): string[] {
  return ids.filter((id) => { const s = kfStatus(opts[id], locked.has(id)); return onlyFailed ? s === "failed" : s === "failed" || s === "missing"; });
}
