import type { DirectorStyle } from "./api";

/** Pure: the pace of a style in a short phrase. */
export const paceLine = (s: Pick<DirectorStyle, "shot_seconds" | "cutting">): string => {
  const [lo, hi] = s.shot_seconds;
  return `shots of ${lo}-${hi} seconds${s.cutting ? `, ${s.cutting}` : ""}`;
};

/** Pure: styles grouped by region, in the order each region first appears, with the groups' styles sorted by name. Styles with no region go under "Other". */
export const byRegion = <T extends { name: string; region?: string }>(styles: T[]): { region: string; styles: T[] }[] => {
  const groups: { region: string; styles: T[] }[] = [];
  for (const s of styles) {
    const r = s.region || "Other";
    let g = groups.find((x) => x.region === r);
    if (!g) { g = { region: r, styles: [] }; groups.push(g); }
    g.styles.push(s);
  }
  return groups.map((g) => ({ ...g, styles: [...g.styles].sort((a, b) => a.name.localeCompare(b.name)) }));
};

/** Pure: a style as short labelled lines for review, leaving out any that are empty. */
export const traitLines = (s: DirectorStyle): string[] => [
  s.tagline, ...s.craft, `Pace: ${paceLine(s)}`, s.camera && `Camera: ${s.camera}`, s.light && `Light: ${s.light}`, s.performance && `Acting: ${s.performance}`,
  s.motifs.length ? `Motifs: ${s.motifs.join(", ")}` : "",
].filter((x): x is string => !!x);
