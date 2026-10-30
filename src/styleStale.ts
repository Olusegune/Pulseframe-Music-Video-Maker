/** Whether any finished video take of a shot was made in a different look than the film's current one. Reading only: it never starts a render. */
export const styleChangedSince = (jobs: { state: string; kind?: string; look?: string | null }[], lookId: string): boolean =>
  jobs.some((j) => j.state === "ready" && j.kind !== "image" && !!j.look && j.look !== lookId);

/** The look a shot is played in: its own, else its scene's, else the film's (the same order the engine uses, `resolve_look`). */
export const effectiveLook = (own: { shots?: Record<string, string>; scenes?: { scene: number; style: string | null }[] } | null, shotId: string, scene: number | undefined, filmLook: string): string =>
  own?.shots?.[shotId] || own?.scenes?.find((x) => x.scene === scene)?.style || filmLook;

/** The look the shot's approved keyframe was made in (what its job recorded), or null when it is the person's own picture or was made before looks were recorded. Reading only. */
export const keyframeMadeIn = (jobs: { kind?: string; state: string; output?: string | null; look?: string | null }[], approved: string | null): string | null =>
  (approved ? jobs.find((j) => j.kind === "image" && j.state === "ready" && `project:${j.output}` === approved)?.look : null) || null;

/** Whether the approved keyframe was made in another look than the shot is played in now (so a new keyframe is what makes the look apply). */
export const keyframeLookChanged = (madeIn: string | null, now: string): boolean => !!madeIn && madeIn !== now;
