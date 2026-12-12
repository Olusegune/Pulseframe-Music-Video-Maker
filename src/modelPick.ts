// The video model a person picked for this project, kept so the next shot, a new keyframe or another tab does not put it back to the automatic one
// (which meant choosing it again before every render, and a missed re-pick rendered on a model that cannot follow the song).
export type Pick = { provider: string; model: string };
const key = (dir: string) => `pf-video-pick:${dir}`;

export function readPick(dir: string, store: Pick | null = null): Pick | null {
  if (store) return store;
  try {
    const v = JSON.parse(localStorage.getItem(key(dir)) || "null");
    return v && typeof v.provider === "string" && typeof v.model === "string" && v.model ? { provider: v.provider, model: v.model } : null;
  } catch { return null; }
}

export function savePick(dir: string, provider: string, model: string): void {
  try {
    if (model) localStorage.setItem(key(dir), JSON.stringify({ provider, model }));
    else localStorage.removeItem(key(dir));
  } catch { /* not kept */ }
}

/** The model last picked for this service, read at the moment of asking: a copy taken when the screen opened would put an earlier pick back. */
export function pickedModel(dir: string, provider: string): string | null {
  const p = readPick(dir);
  return p?.provider === provider ? p.model : null;
}

/** The remembered pick, only when its provider still has a key. */
export function usablePick(dir: string, has: (provider: string) => boolean): Pick | null {
  const p = readPick(dir);
  return p && has(p.provider) ? p : null;
}
