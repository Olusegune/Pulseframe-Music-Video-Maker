/**
 * The one orange button of the Studio's top bar: the next thing to do on the way from song to film. Everything else the bar used to show at the same time (Autopilot, Select &
 * review, Approve keyframes, Render, Direct again, media...) lives in the Actions menu. Pure, so the choice can be tested.
 */
export type PrimaryId = "direct" | "keyframes" | "render" | "setup" | "export";
export type Primary = { id: PrimaryId; label: string; title: string };

export function primaryAction(i: {
  hasPlan: boolean;            // there is a shot plan to work on
  directed: boolean;           // the Director has planned it
  described: number;           // shots that say what happens in them (a plan from a script or a Producer package has them without the Director; the song's own cut has none)
  next: string | null;         // the Golden Path's next step: song, plan, keyframes, video, export
  canRender: boolean;          // a provider key that can render video is connected
  toRender: number;            // shots that have no video yet and can be rendered
  shots: number;
}): Primary | null {
  if (!i.hasPlan) return null;
  if ((!i.directed && i.described === 0) || i.next === "song" || i.next === "plan") {
    return { id: "direct", label: "Direct My Video", title: "Plan every shot on the beat of the song (free)" };
  }
  if (i.next === "keyframes") {
    return { id: "keyframes", label: "Generate all keyframes", title: "Make a keyframe for every shot that has none, see the price first, review them on one sheet, then approve" };
  }
  if (i.next === "video" && i.toRender > 0) {
    if (!i.canRender) return { id: "setup", label: "Connect a renderer", title: "Add a Kie.ai or fal.ai key in Settings to render video" };
    const n = i.toRender === i.shots ? "all" : String(i.toRender);
    return { id: "render", label: `Render ${n} shot${n === "1" ? "" : "s"}`, title: "Shows the price first" };
  }
  return { id: "export", label: "Export video", title: "Join the shots with your song, add captions, and export" };
}
