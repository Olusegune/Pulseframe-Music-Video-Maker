/** The pure parts of the cut editor: how a cut and a shot's treatment are described in plain words. */
import { t as tr } from "./i18n";
import type { EditCut, EditRecipe } from "./api";

export const UNIT_LABEL: Record<string, string> = { beat: "beat", downbeat: "bar", phrase: "phrase", frame: "frame" };

/** 2.5 -> "2.50 s", 75.25 -> "1:15.25". */
export function clock(t: number): string {
  if (!Number.isFinite(t)) return "–";
  if (t < 60) return `${t.toFixed(2)} s`;
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(2).padStart(5, "0")}`;
}

/** "S01-01 | S01-02 at 2.00 s (2.00 s and 2.00 s)". */
export const cutLabel = (c: EditCut): string => `${c.left} → ${c.right} at ${clock(c.at)}`;

/** A warning when a cut leaves one side near the shortest a shot may be, so a person sees why a button stops working. */
export function cutNote(c: EditCut, min: number): string {
  const tight = c.left_s <= min + 0.05 ? c.left : c.right_s <= min + 0.05 ? c.right : "";
  return tight ? `${tight} is at its shortest (${min} s): move the cut the other way, or the shot before or after it.` : "";
}

/** A shot's treatment in a line ("played backwards, still for 0.8 s at the end"), or "none". */
export function recipeSummary(r: EditRecipe | undefined): string {
  if (!r || (!r.reverse && !r.freeze && !r.punch)) return "none";
  const parts: string[] = [];
  if (r.reverse) parts.push(tr("played backwards"));
  if (r.freeze) parts.push(tr("still for {seconds} s at the {where}", { seconds: r.freeze.seconds, where: r.freeze.where }));
  if (r.punch) parts.push(`close-ups every ${r.punch.every === "2bars" ? tr("two bars") : r.punch.every}`);
  return parts.join(", ");
}
