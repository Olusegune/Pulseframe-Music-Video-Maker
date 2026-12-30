/** The command palette's headings. With nothing typed the commands are shown by what they are for (and the ones just used come first);
 *  once something is typed it is one list ranked by how well it matches, each row tagged with its group. Pure: no screen, so the grouping can be tested. */
import { t } from "./i18n";
import type { Command } from "./Palette";

export const GROUPS = ["Ask and direct", "Make and render", "Check and review", "Story and cast", "Edit and finish", "View and layout", "App"] as const;
export type Group = (typeof GROUPS)[number];

const OF: Record<string, Group> = {};
const put = (g: Group, ids: string[]) => ids.forEach((i) => { OF[i] = g; });
put("Ask and direct", ["director", "direct", "chat", "dstyle", "agent", "make-my-film", "prepare"]);
put("Make and render", ["render", "testshot", "select", "preview", "export", "watch", "production", "versions", "model-plans", "one-model", "check-hands", "clean"]);
put("Check and review", ["review", "notices", "checkup", "supervisor", "dreview", "continuity", "integrity", "pictures", "next-flag"]);
put("Story and cast", ["acting", "performance-director", "direction", "cast", "voices", "spoken", "dance", "instruments", "lighting", "library", "assets", "art-style", "presets", "project", "directions"]);
put("Edit and finish", ["lanes", "shot-cards", "motion", "edit-cuts", "colour", "colour-studio", "frame", "layers", "broll"]);
put("View and layout", ["play", "mute", "focus", "inspector", "wide", "timeline", "timeline-compact", "undo-shot", "redo-shot"]);
put("App", ["simple", "director-mode", "shortcuts", "settings", "home"]);

/** The group of a command. The workspaces are view commands; anything not listed goes with the app's own commands so it is never hidden. */
export const groupOf = (id: string): Group => OF[id] ?? (id.startsWith("workspace-") ? "View and layout" : "App");

export type Section = { title: string; commands: Command[] };
export const RECENT_MAX = 5;

/** Recent commands first (only ones that still exist), then each group in order, every command exactly once. Empty sections are left out. */
export function arrange(commands: Command[], recent: string[]): Section[] {
  const by = new Map(commands.map((c) => [c.id, c]));
  const rec = recent.map((id) => by.get(id)).filter((c): c is Command => !!c).slice(0, RECENT_MAX);
  const seen = new Set(rec.map((c) => c.id));
  const out: Section[] = rec.length ? [{ title: t("Recent"), commands: rec }] : [];
  for (const g of GROUPS) {
    const cs = commands.filter((c) => groupOf(c.id) === g && !seen.has(c.id));
    if (cs.length) out.push({ title: g, commands: cs });
  }
  return out;
}

/** Put an id at the front of the recent list (no repeats, capped). */
export const remember = (recent: string[], id: string): string[] => [id, ...recent.filter((x) => x !== id)].slice(0, RECENT_MAX);

const KEY = "pf-palette-recent";
export function readRecent(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, RECENT_MAX) : []; } catch { return []; }
}
export function writeRecent(list: string[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, RECENT_MAX))); } catch { /* remembering is a convenience only */ } }
