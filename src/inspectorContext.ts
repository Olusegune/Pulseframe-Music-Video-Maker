/** The inspector's "where am I" line: Project › Scene › Shot (or Project › Section), and the shots either side of the one open.
 *  Pure: it only reads what is already selected. */
import { t } from "./i18n";
import type { Shot, Scene, SongMap } from "./api";

export type Crumb = { label: string; go: "project" | null };

/** The trail for a shot: always starts at the project (a way back to the project page), then its scene heading, then the shot. */
export function shotTrail(shot: Pick<Shot, "id" | "scene">, scene?: Pick<Scene, "number" | "heading">): Crumb[] {
  const sc = scene ? `Scene ${scene.number}` : `Scene ${shot.scene}`;
  return [{ label: t("Project"), go: "project" }, { label: sc, go: null }, { label: shot.id, go: null }];
}
export function sectionTrail(map: Pick<SongMap, "sections"> | null, index: number): Crumb[] {
  const sec = map?.sections[index];
  return [{ label: t("Project"), go: "project" }, { label: sec ? (sec.group || sec.label) : t("Section"), go: null }];
}

/** The shot before and after this one in the film's order, or null at either end. */
export function neighbours(shots: Pick<Shot, "id">[], id: string): { prev: string | null; next: string | null; at: number; of: number } {
  const i = shots.findIndex((s) => s.id === id);
  if (i < 0) return { prev: null, next: null, at: 0, of: shots.length };
  return { prev: i > 0 ? shots[i - 1].id : null, next: i < shots.length - 1 ? shots[i + 1].id : null, at: i + 1, of: shots.length };
}
