/** What the viewer shows when nothing is playing and no shot is under the playhead: the selected shot's picture, or the first shot that has one, labelled as a preview.
 *  Never while playing (a black frame in a playing film is the film), and never a made-up picture: only a keyframe or still the project already has. Pure. */
export type IdleMedia = { id: string; keyframe?: string | null; preview?: string | null; preview_kind?: string | null };
export function idlePreview(shots: { id: string }[], media: Map<string, IdleMedia>, selectedShot: string | null, playing: boolean, hasShown: boolean): { id: string; src: string; what: string } | null {
  if (playing || hasShown) return null;
  const pic = (id: string) => { const m = media.get(id); if (!m) return null; if (m.preview && m.preview_kind === "image") return { id, src: m.preview, what: "still" }; return m.keyframe ? { id, src: m.keyframe, what: "keyframe" } : null; };
  return (selectedShot ? pic(selectedShot) : null) ?? shots.map((s) => pic(s.id)).find(Boolean) ?? null;
}
