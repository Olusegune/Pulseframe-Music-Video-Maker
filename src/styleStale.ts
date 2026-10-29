/** Whether any finished video take of a shot was made in a different look than the film's current one. Reading only: it never starts a render. */
export const styleChangedSince = (jobs: { state: string; kind?: string; look?: string | null }[], lookId: string): boolean =>
  jobs.some((j) => j.state === "ready" && j.kind !== "image" && !!j.look && j.look !== lookId);
