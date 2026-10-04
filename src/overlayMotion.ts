/** How a layer moves in, as the player draws it: the same numbers the export uses (see overlays.motion in the engine). Offsets are in percent of the frame. */
export type Move = { dx: number; dy: number; k: number };

const clip = (v: number) => Math.max(0, Math.min(1, v));

export function moveAt(anim: string | undefined, t: number, start: number, end: number, fade: number): Move {
  const m = Math.max(fade, Math.min(1.2, (end - start) / 2));
  const ease = Math.pow(1 - clip((t - start) / m), 3);       // 1 at the start, 0 once settled
  switch (anim) {
    case "rise": return { dx: 0, dy: 7 * ease, k: 1 };
    case "drop": return { dx: 0, dy: -7 * ease, k: 1 };
    case "slide_left": return { dx: 14 * ease, dy: 0, k: 1 };
    case "slide_right": return { dx: -14 * ease, dy: 0, k: 1 };
    case "zoom_in": return { dx: 0, dy: 0, k: 0.82 + 0.18 * (1 - ease) };
    case "zoom_out": return { dx: 0, dy: 0, k: 1.18 - 0.18 * (1 - ease) };
    case "pushin": return { dx: 0, dy: 0, k: 1 + 0.08 * clip((t - start) / Math.max(0.5, end - start)) };
    default: return { dx: 0, dy: 0, k: 1 };
  }
}
