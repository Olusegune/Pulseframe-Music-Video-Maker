/**
 * Which tools the Studio's left rail shows. The rail used to carry sixteen tool buttons at once, most of them greyed out until a shot plan existed. Now it shows the few that
 * belong to the step the film is at (the golden path's next step), keeps the rest one press away under "More", and shows nothing that cannot work yet. The command palette
 * (Ctrl+Shift+P) and the menus reach every tool whatever the rail shows. Pure, so the choice can be tested.
 */
export type ToolId = "directions" | "art" | "scenes" | "acting" | "performance" | "presets" | "continuity" | "voices" | "spoken" | "dance" | "instruments" | "models"
  | "integrity" | "supervisor" | "ai" | "layers" | "lighting" | "cuts" | "motion" | "dstyle" | "chat" | "film" | "grade" | "colour" | "cleanup";
export type Phase = "plan" | "keyframes" | "video" | "export";

/** The order a tool has in the More fold. */
export const TOOL_ORDER: ToolId[] = ["directions", "art", "scenes", "acting", "performance", "presets", "continuity", "voices", "spoken", "dance", "instruments", "models",
  "integrity", "supervisor", "ai", "layers", "lighting", "cuts", "motion", "dstyle", "chat", "film", "grade", "colour", "cleanup"];

/** Tools that work before there is a shot plan; every other one needs it. */
export const WITHOUT_PLAN: ToolId[] = ["directions", "art"];

export const PHASE_CAPTION: Record<Phase, string> = { plan: "Plan", keyframes: "Keyframes", video: "Video", export: "Export" };

/** What belongs to each step: the decisions that shape the pictures before keyframes, the checks while videos are made, the finishing touches before export. */
export const TOOLS_FOR: Record<Phase, ToolId[]> = {
  plan: ["directions", "art"],
  keyframes: ["art", "scenes", "acting", "continuity", "lighting"],
  video: ["integrity", "supervisor", "cuts", "models"],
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
