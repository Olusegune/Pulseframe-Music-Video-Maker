import { t } from "./i18n";
/** What the Home screen says about a project: where it stands and what comes next, in plain words. Pure, so the wording can be tested. */
export type Tone = "good" | "busy" | "setup" | "neutral";
export type Status = { label: string; tone: Tone; next: string };

export const SETUP: Record<string, string> = { music: "Music", lyrics: "Lyrics", script: "Script", assets: "References", choreography: "Choreography", review: "Review" };

export function projectStatus(p: { state: string; onboarding?: { stage: string } }): Status {
  if (p.onboarding && p.onboarding.stage !== "done") return { label: t("Setup · {n}", { n: t(SETUP[p.onboarding.stage] ?? "in progress") }), tone: "setup", next: t("Finish setting up the project") };
  switch (p.state) {
    case "new": return { label: t("New"), tone: "neutral", next: t("Listen to the song to start") };
    case "analyzing": return { label: t("Song not mapped yet"), tone: "busy", next: t("Open it to finish listening to the song") };   // also what an interrupted listen looks like
    case "analyzed": return { label: t("Ready to direct"), tone: "good", next: t("Next: have the Director plan the shots") };
    case "directed": return { label: t("Directed"), tone: "good", next: t("Next: keyframes, video, then export") };
  }
  return { label: p.state, tone: "neutral", next: p.state.startsWith("Show") ? t("Open the show") : t("Open it to carry on") };       // a show: "Show · 4 items"
}

/** "Today", "Yesterday", "3 days ago", then the date: when a project was last touched, as a person says it. `now` is a parameter so it can be tested. */
export function relativeDay(modifiedSeconds: number, now: Date = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const then = new Date(modifiedSeconds * 1000);
  const n = Math.round((day(now) - day(then)) / 86_400_000);
  if (n <= 0) return t("Today");
  if (n === 1) return t("Yesterday");
  if (n < 7) return t("{n} days ago", { n });
  return then.toLocaleDateString();
}
