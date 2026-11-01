/**
 * Presets chosen before there is a song. The choice waits here (in this computer's local storage, never in a project) and is applied once to the next project that is made, then forgotten.
 * Everything takes a storage object so it can be tested; a missing or blocked storage only means the choice is not kept, never an error.
 */
export const PENDING_KEY = "pf-pending-presets";
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const store = (s?: StorageLike): StorageLike | null => {
  if (s) return s;
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
};

/** The waiting stack: preset ids, in order, only well-formed ones, at most 20. */
export function readPending(s?: StorageLike): string[] {
  try {
    const raw = store(s)?.getItem(PENDING_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[a-z0-9][a-z0-9_-]{1,59}$/.test(x)).slice(0, 20) : [];
  } catch { return []; }
}

export function writePending(ids: string[], s?: StorageLike): void {
  try {
    const st = store(s);
    if (!st) return;
    if (ids.length) st.setItem(PENDING_KEY, JSON.stringify(ids.slice(0, 20)));
    else st.removeItem(PENDING_KEY);
  } catch { /* the choice is simply not kept */ }
}

export const clearPending = (s?: StorageLike): void => writePending([], s);

/** The preset names to show for a waiting stack ("Ballad + Cinematic Storybook 2.5D"), skipping any id the catalogue no longer has. */
export function pendingLabel(ids: string[], names: Record<string, string>): string {
  return ids.map((i) => names[i]).filter(Boolean).join(" + ");
}

/** What a stack asks for, setting by setting, for the browse screen (the same rule the engine uses: included presets first, later ones win). */
export function resolveStack(rows: { id: string; includes: string[]; settings: Record<string, unknown> }[], stack: string[]): { key: string; value: unknown; by: string }[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const order: string[] = [];
  const visit = (id: string, depth: number, trail: string[]) => {
    const p = byId.get(id);
    if (!p || depth > 3 || trail.includes(id)) return;
    for (const inc of p.includes) visit(inc, depth + 1, [...trail, id]);
    if (!order.includes(id)) order.push(id);
  };
  stack.forEach((id) => visit(id, 0, []));
  const out = new Map<string, { key: string; value: unknown; by: string }>();
  for (const id of order) for (const [key, value] of Object.entries(byId.get(id)!.settings)) out.set(key, { key, value, by: id });
  return [...out.values()];
}
