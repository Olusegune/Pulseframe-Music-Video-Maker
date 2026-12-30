import { t as tr } from "./i18n";
/**
 * Which tools the Studio's left rail shows. The rail used to carry sixteen tool buttons at once, most of them greyed out until a shot plan existed. Now it shows the few that
 * belong to the step the film is at (the golden path's next step), keeps the rest one press away under "More", and shows nothing that cannot work yet. The command palette
 * (Ctrl+Shift+P) and the menus reach every tool whatever the rail shows. Pure, so the choice can be tested.
 */
export type ToolId = "directions" | "art" | "scenes" | "acting" | "performance" | "presets" | "continuity" | "voices" | "spoken" | "dance" | "instruments" | "models"
  | "integrity" | "supervisor" | "ai" | "layers" | "lighting" | "cuts" | "motion" | "dstyle" | "chat" | "film" | "grade" | "colour" | "cleanup" | "watch" | "pictures";
export type Phase = "plan" | "keyframes" | "video" | "export";

/** The order a tool has in the More fold. */
export const TOOL_ORDER: ToolId[] = ["directions", "art", "scenes", "acting", "performance", "presets", "continuity", "voices", "spoken", "dance", "instruments", "models",
  "integrity", "supervisor", "ai", "layers", "lighting", "cuts", "motion", "dstyle", "chat", "film", "grade", "colour", "cleanup", "watch", "pictures"];

/** Tools that work before there is a shot plan; every other one needs it. */
export const WITHOUT_PLAN: ToolId[] = ["directions", "art"];

export const PHASE_CAPTION: Record<Phase, string> = { plan: "Plan", keyframes: "Keyframes", video: "Video", export: "Export" };

/** What belongs to each step: the decisions that shape the pictures before keyframes, the checks while videos are made, the finishing touches before export. */
export const TOOLS_FOR: Record<Phase, ToolId[]> = {
  plan: ["directions", "art"],
  keyframes: ["art", "scenes", "acting", "continuity", "lighting"],
  video: ["integrity", "supervisor", "cuts", "models", "pictures"],
  export: ["supervisor", "layers", "grade", "colour", "cleanup"],
};

/** The golden path's next step as a phase of the work (song and plan are both "plan"; nothing left to do is "export"). */
export function phaseOf(next: string | null): Phase {
  return next === "keyframes" ? "keyframes" : next === "video" ? "video" : next === "song" || next === "plan" ? "plan" : "export";
}

export function railLayout(i: { hasPlan: boolean; phase: Phase; promote?: ToolId | null }): { caption: string; shown: ToolId[]; more: ToolId[] } {
  const available = i.hasPlan ? TOOL_ORDER : TOOL_ORDER.filter((t) => WITHOUT_PLAN.includes(t));
  const wanted = i.hasPlan ? TOOLS_FOR[i.phase] : WITHOUT_PLAN;
  const shown = available.filter((t) => wanted.includes(t) || (i.hasPlan && t === i.promote));
  return { caption: PHASE_CAPTION[i.hasPlan ? i.phase : "plan"], shown: wanted.filter((t) => shown.includes(t)).concat(shown.filter((t) => !wanted.includes(t))), more: available.filter((t) => !shown.includes(t)) };
}

/** The four groups the rail is made of. Every tool is in exactly one of them, so a tool is always found in the same place whatever step the film is at. */
export type GroupId = "plan" | "cast" | "shots" | "finish";
export const GROUPS: { id: GroupId; label: string; hint: string; tools: ToolId[] }[] = [
  { id: "plan", label: tr("Plan"), hint: tr("The look, the story and the plan for the film"), tools: ["directions", "art", "dstyle", "scenes", "models", "film", "chat", "ai"] },
  { id: "cast", label: tr("Cast"), hint: tr("Who is in it: acting, voices, dance and instruments"), tools: ["acting", "performance", "voices", "spoken", "dance", "instruments"] },
  { id: "shots", label: tr("Shots"), hint: tr("How each shot looks and holds together"), tools: ["continuity", "lighting", "presets", "integrity", "supervisor", "pictures"] },
  { id: "finish", label: tr("Finish"), hint: tr("Cuts, titles, colour and tidying up before export"), tools: ["cuts", "motion", "layers", "grade", "colour", "cleanup", "watch"] },
];

export function groupOf(tool: ToolId): GroupId {
  return (GROUPS.find((g) => g.tools.includes(tool)) ?? GROUPS[0]).id;
}

/** The rail as four groups. Before there is a shot plan only the tools that work without one are offered. `current` marks the group the film's next step belongs to (and the one a guide tip points at):
 *  it starts unfolded and carries a dot; the others start folded. A group the filmmaker folded or unfolded stays as they left it (the Studio keeps that). */
/** The one group each step of the work starts with unfolded: the plan with Plan, pictures and video with Shots, the end with Finish. Cast opens when the guide points at voices or dance. */
export const GROUP_FOR: Record<Phase, GroupId> = { plan: "plan", keyframes: "shots", video: "shots", export: "finish" };

export function railGroups(i: { hasPlan: boolean; phase: Phase; promote?: ToolId | null }): { id: GroupId; label: string; hint: string; tools: ToolId[]; current: boolean }[] {
  const now = new Set<GroupId>([i.hasPlan ? GROUP_FOR[i.phase] : "plan"]);
  if (i.hasPlan && i.promote) now.add(groupOf(i.promote));
  return GROUPS.map((g) => ({ ...g, tools: g.tools.filter((t) => i.hasPlan || WITHOUT_PLAN.includes(t)), current: now.has(g.id) })).filter((g) => g.tools.length > 0);
}
