import { t } from "./i18n";
import type { Version } from "./api";

/** What has been spent on one shot, from the cost recorded on each of its takes and pictures. Kie reports credits and the others dollars, so the two are kept apart and never added together.
 *  A take that failed before it was billed has no cost, so it adds nothing. Pure. */
export type Spend = { usd: number; credits: number; videos: number; pictures: number; estimated: boolean };

/** fal reports no price for a finished take, only the estimate PULSEFRAME made when it was sent; that estimate is used, and the amount is marked "about" (≈). */
export function shotSpend(versions: Pick<Version, "cost" | "cost_unit" | "kind" | "state" | "estimate_usd">[]): Spend {
  const s: Spend = { usd: 0, credits: 0, videos: 0, pictures: 0, estimated: false };
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);
  for (const v of versions) {
    const c = num(v.cost);
    const est = !c && v.state === "ready" ? num(v.estimate_usd) : 0;
    if (!c && !est) continue;
    if (c && v.cost_unit === "credits") s.credits += c; else { s.usd += c || est; if (est) s.estimated = true; }
    if (v.kind === "image") s.pictures++; else s.videos++;
  }
  return s;
}

export const addSpend = (a: Spend, b: Spend): Spend => ({ usd: a.usd + b.usd, credits: a.credits + b.credits, videos: a.videos + b.videos, pictures: a.pictures + b.pictures, estimated: a.estimated || b.estimated });

/** "$1.20", "96 cr" or "$1.20 + 96 cr"; null when nothing has been spent. */
export function spendLabel(s: Spend): string | null {
  const parts = [s.usd > 0 ? `${s.estimated ? "≈" : ""}$${s.usd < 10 ? s.usd.toFixed(2) : s.usd.toFixed(0)}` : "", s.credits > 0 ? `${Math.round(s.credits)} cr` : ""].filter(Boolean);
  return parts.length ? parts.join(" + ") : null;
}

/** The sentence for the tooltip. */
export function spendTitle(s: Spend, total?: Spend): string {
  const l = spendLabel(s);
  if (!l) return t("Nothing has been spent on this shot yet.");
  const what = [s.videos ? `${s.videos} video take${s.videos === 1 ? "" : "s"}` : "", s.pictures ? `${s.pictures} picture${s.pictures === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  const all = total && spendLabel(total) ? t(" The whole project so far: {n}.", { n: spendLabel(total) }) : "";
  return t("Spent on this shot so far: {l} ({what}). Credits are Kie.ai's; dollars are the other providers'{n}.{all}", { l, what, n: s.estimated ? t(" (≈ marks the estimate made when it was sent: that provider reports no price afterwards)") : "", all });
}
