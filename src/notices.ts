import { t } from "./i18n";
/** The notification centre: one list of what needs a person, built from facts the Studio already has (failed renders, shots that need a look, keyframes waiting, the look check).
 *  Nothing here calls anything or changes anything; each notice names the place that deals with it. Pure, so the wording and the order can be tested. */
export type NoticeLevel = "error" | "warn" | "info";
export type NoticeGo = "queue" | "review" | "approve" | "look" | `shot:${string}`;
export type Notice = { id: string; level: NoticeLevel; title: string; detail: string; go: NoticeGo; label: string };

export type NoticeInput = {
  failed: { shot: string; error: string | null }[];          // the latest render of a shot failed
  attention: string[];                                        // shots the review says need attention
  keyframeFail: string[];                                     // shots whose keyframe failed its check
  flagged: string[];                                          // shots that carry notes from the plan
  pendingKeyframes: number;                                   // new keyframes waiting for approval
  look: { title: string; more: number } | null;               // what the free look check found
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const names = (ids: string[], max = 4) => ids.slice(0, max).join(", ") + (ids.length > max ? ` and ${ids.length - max} more` : "");
const clean = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, 160);

/** Most urgent first: failures, then what needs a look, then what is only waiting for a yes. Empty when all is well. */
export function collectNotices(i: NoticeInput): Notice[] {
  const out: Notice[] = [];
  if (i.failed.length) out.push({ id: "failed", level: "error", title: t("{n} failed", { n: plural(i.failed.length, "render", "renders") }), detail: `${names(i.failed.map((f) => f.shot))}${i.failed[0].error ? `: ${clean(i.failed[0].error)}` : ""}`, go: "queue", label: t("Open the render queue") });
  if (i.attention.length) out.push({ id: "attention", level: "warn", title: `${plural(i.attention.length, "shot needs", "shots need")} a look`, detail: t("{n}. The review found something to check.", { n: names(i.attention) }), go: "review", label: t("Open Review") });
  if (i.keyframeFail.length) out.push({ id: "kfail", level: "warn", title: t("{n} failed the check", { n: plural(i.keyframeFail.length, "keyframe", "keyframes") }), detail: t("{n}. Fix before any video is paid for.", { n: names(i.keyframeFail) }), go: `shot:${i.keyframeFail[0]}`, label: t("Open {n}", { n: i.keyframeFail[0] }) });
  if (i.flagged.length) out.push({ id: "flagged", level: "warn", title: `${plural(i.flagged.length, "shot has", "shots have")} notes`, detail: t("{n}. The plan left a note on each.", { n: names(i.flagged) }), go: `shot:${i.flagged[0]}`, label: t("Open {n}", { n: i.flagged[0] }) });
  if (i.look) out.push({ id: "look", level: "warn", title: i.look.title, detail: i.look.more ? `And ${plural(i.look.more, "more finding", "more findings")} after it. Free to fix.` : t("Free to fix, and cheaper now than after the videos."), go: "look", label: t("See it") });
  if (i.pendingKeyframes > 0) out.push({ id: "approve", level: "info", title: t("{n} waiting for your approval", { n: plural(i.pendingKeyframes, "keyframe", "keyframes") }), detail: t("Approved keyframes are where each video starts."), go: "approve", label: t("Review and approve") });
  return out;
}

/** The number on the button: how many notices, and the worst level among them. */
export function noticeSummary(list: Notice[]): { count: number; level: NoticeLevel | null } {
  const level: NoticeLevel | null = list.some((n) => n.level === "error") ? "error" : list.some((n) => n.level === "warn") ? "warn" : list.length ? "info" : null;
  return { count: list.length, level };
}
