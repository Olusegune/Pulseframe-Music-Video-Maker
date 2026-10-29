/** Whether any finished video take of a shot was made in a different look than the film's current one. Reading only: it never starts a render. */
export const styleChangedSince = (jobs: { state: string; kind?: string; look?: string | null }[], lookId: string): boolean =>
  jobs.some((j) => j.state === "ready" && j.kind !== "image" && !!j.look && j.look !== lookId);

/** The look a shot is played in: its own, else its scene's, else the film's (the same order the engine uses, `resolve_look`). */
export const effectiveLook = (own: { shots?: Record<string, string>; scenes?: { scene: number; style: string | null }[] } | null, shotId: string, scene: number | undefined, filmLook: string): string =>
  own?.shots?.[shotId] || own?.scenes?.find((x) => x.scene === scene)?.style || filmLook;
