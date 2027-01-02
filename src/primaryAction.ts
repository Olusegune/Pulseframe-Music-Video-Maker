import { t } from "./i18n";
/**
 * The one orange button of the Studio's top bar: the next thing to do on the way from song to film. Everything else the bar used to show at the same time (Autopilot, Select &
 * review, Approve keyframes, Render, Direct again, media...) lives in the Actions menu. Pure, so the choice can be tested.
 */
export type PrimaryId = "direct" | "approve" | "keyframes" | "render" | "setup" | "export";
export type Primary = { id: PrimaryId; label: string; title: string };

export function primaryAction(i: {
  hasPlan: boolean;            // there is a shot plan to work on
  directed: boolean;           // the Director has planned it
  described: number;           // shots that say what happens in them (a plan from a script or a Producer package has them without the Director; the song's own cut has none)
  next: string | null;         // the Golden Path's next step: song, plan, keyframes, video, export
  pending?: number;            // shots with a keyframe made and none approved: looking at those is free, making more is not
  canRender: boolean;          // a provider key that can render video is connected
  toRender: number;            // shots that have no video yet and can be rendered
  shots: number;
}): Primary | null {
  if (!i.hasPlan) return null;
  if ((!i.directed && i.described === 0) || i.next === "song" || i.next === "plan") {
    return { id: "direct", label: t("Direct My Video"), title: t("Plan every shot on the beat of the song (free)") };
  }
  if (i.next === "keyframes" && i.pending) {
    return { id: "approve", label: i.pending === 1 ? t("Approve 1 keyframe") : t("Approve {n} keyframes", { n: i.pending }), title: t("They are made and waiting for you. See them and approve them (free), then go on") };
  }
  if (i.next === "keyframes") {
    return { id: "keyframes", label: t("Generate all keyframes"), title: t("Make a keyframe for every shot that has none, see the price first, review them on one sheet, then approve") };
  }
  if (i.next === "video" && i.toRender > 0) {
    if (!i.canRender) return { id: "setup", label: t("Connect a renderer"), title: t("Add a Kie.ai or fal.ai key in Settings to render video") };
    const n = i.toRender === i.shots ? "all" : String(i.toRender);
    return { id: "render", label: t("Render {n} shot{n2}", { n: n, n2: n === "1" ? "" : "s" }), title: t("Shows the price first") };
  }
  return { id: "export", label: t("Export video"), title: t("Join the shots with your song, add captions, and export") };
}
