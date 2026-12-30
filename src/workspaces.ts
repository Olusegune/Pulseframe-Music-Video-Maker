import { t } from "./i18n";
/** Workspaces: named arrangements of the panels that already exist (inspector, assistant, timeline), plus the person's own saved ones.
 *  A workspace only sets which panels are open; the project, its shots and Simple or Director mode run on the same data whichever one is chosen.
 *  Only the Director workspace sets the mode. Pure, so the choices can be tested without a screen; storage is guarded because it can be missing or damaged. */
export type TimelineState = "hidden" | "compact" | "full";
export type Layout = { inspector: boolean; assistant: boolean; timeline: TimelineState; director?: boolean };
export type WorkspaceId = "studio" | "cinema" | "editing" | "director";

export const WORKSPACES: Record<WorkspaceId, { label: string; note: string; layout: Layout }> = {
  studio: { label: t("Studio"), note: t("Balanced: viewer, inspector and timeline"), layout: { inspector: true, assistant: false, timeline: "full" } },
  cinema: { label: t("Cinema"), note: t("The film first: inspector away, timeline low"), layout: { inspector: false, assistant: false, timeline: "compact" } },
  editing: { label: t("Editing"), note: t("Timeline and media; side panels away"), layout: { inspector: false, assistant: false, timeline: "full" } },
  director: { label: t("Director"), note: t("Every creative control: inspector open, Director Mode"), layout: { inspector: true, assistant: false, timeline: "full", director: true } },
};
export const WORKSPACE_IDS = Object.keys(WORKSPACES) as WorkspaceId[];

/** How the timeline is shown, from the two flags that decide it. */
export const timelineState = (open: boolean, compact: boolean): TimelineState => (!open ? "hidden" : compact ? "compact" : "full");

/** The workspace these panels make, or null when it is the person's own arrangement. A layout that names a mode must match it; one that does not, ignores it. */
export function activeWorkspace(cur: Required<Pick<Layout, "inspector" | "assistant" | "timeline" | "director">>): WorkspaceId | null {
  return WORKSPACE_IDS.find((id) => { const l = WORKSPACES[id].layout; return l.inspector === cur.inspector && l.assistant === cur.assistant && l.timeline === cur.timeline && (l.director === undefined || l.director === cur.director); }) ?? null;
}

export type Saved = { id: string; name: string; layout: Layout };
export const MAX_SAVED = 8;
const KEY = "pf-workspaces";
type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
const cleanLayout = (v: unknown): Layout | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.inspector !== "boolean" || typeof o.assistant !== "boolean" || !["hidden", "compact", "full"].includes(String(o.timeline))) return null;
  const l: Layout = { inspector: o.inspector, assistant: o.assistant, timeline: o.timeline as TimelineState };
  if (typeof o.director === "boolean") l.director = o.director;
  return l;
};
/** The person's saved layouts. Damaged entries are dropped; at most MAX_SAVED are kept. */
export function readSaved(store: Store | null = local()): Saved[] {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: Saved[] = [];
    for (const r of raw) { const l = cleanLayout(r?.layout); const name = typeof r?.name === "string" ? r.name.trim().slice(0, 40) : ""; if (l && name && typeof r.id === "string") out.push({ id: r.id, name, layout: l }); }
    return out.slice(0, MAX_SAVED);
  } catch { return []; }
}
function write(list: Saved[], store: Store | null) { try { store?.setItem(KEY, JSON.stringify(list.slice(0, MAX_SAVED))); } catch { /* remembering is a convenience only */ } }
/** Save the current layout under a name (the same name replaces the older one). Returns the new list, or the old one when the name is empty or the list is full. */
export function saveLayout(name: string, layout: Layout, store: Store | null = local()): Saved[] {
  const n = name.trim().slice(0, 40);
  const cur = readSaved(store);
  if (!n) return cur;
  const same = cur.find((s) => s.name.toLowerCase() === n.toLowerCase());
  if (!same && cur.length >= MAX_SAVED) return cur;
  const next = same ? cur.map((s) => (s === same ? { ...s, layout } : s)) : [...cur, { id: `w${Date.now().toString(36)}${cur.length}`, name: n, layout }];
  write(next, store);
  return next;
}
export function deleteLayout(id: string, store: Store | null = local()): Saved[] {
  const next = readSaved(store).filter((s) => s.id !== id);
  write(next, store);
  return next;
}
