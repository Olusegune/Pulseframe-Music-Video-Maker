import { t as tr } from "./i18n";
import type { ChatStep, ChatTurn } from "./api";

/** Pure: a tool name as words ("set_director_style" -> "set director style"). */
export const toolWords = (tool: string): string => tool.replace(/_/g, " ");

/** Pure: one step the assistant took, as a short line for the filmmaker. */
export function stepLine(s: ChatStep, answered?: "applied" | "rejected" | "stale"): string {
  const w = toolWords(s.tool);
  if (s.status === "proposed" && answered) return `Proposed: ${w}. ${answered === "applied" ? tr("You applied it") : answered === "stale" ? tr("Not applied: the shot had changed") : tr("You said not now")}`;
  if (s.status === "proposed") {
    const usd = s.cost?.usd;
    return s.tool === "render_shots" ? tr("Asked to render ({n}); nothing is rendered or spent until you say so", { n: typeof usd === "number" ? `about $${usd.toFixed(2)}` : tr("price shown when you review") }) : `Proposed: ${w}. Waiting for you`;
  }
  if (s.status === "refused") return tr("Could not {w}{n}", { w, n: s.detail ? `: ${s.detail}` : "" });
  return `Did: ${w}`;
}

/** Pure: how many of the steps are waiting for the filmmaker. */
export const waiting = (steps: ChatStep[]): number => steps.filter((s) => s.status === "proposed").length;

/** Pure: the turns to send back as history: plain text only, the last few, none empty. */
export const historyFor = (turns: ChatTurn[], keep = 10): ChatTurn[] => turns.filter((t) => t.content.trim()).slice(-keep);
