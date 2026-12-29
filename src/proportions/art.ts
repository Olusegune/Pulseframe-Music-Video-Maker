import { t } from "../i18n";
import type { ControlSpec } from "./proportions";

/** The artwork supplied with ProducerOne for the shape controls (public/art/prop). It is decoration: a concept picture of what a control changes. It is never drawn from the numbers, never a picture of the
 *  character, never saved with a project and never sent to a model. Kept apart from the copied proportion modules, which are not edited here. */
export type ArtFocus = ControlSpec["id"] | "preset" | null;

export const ART_FILES = ["elongated-arms", "elongated-legs", "eye-scale", "foot-scale", "hand-scale", "head-scale", "proportion-presets", "proportions", "shape-language", "shoulder-width", "torso-length", "world-scale"] as const;
export type ArtFile = (typeof ART_FILES)[number];

/** Which illustration goes with the control being edited. */
export function artFor(focus: ArtFocus): { file: ArtFile; title: string } {
  switch (focus) {
    case "armLength": case "armBalance": return { file: "elongated-arms", title: t("Arm length.") };
    case "legLength": case "legBalance": return { file: "elongated-legs", title: t("Leg length.") };
    case "torsoLength": return { file: "torso-length", title: t("Torso length.") };
    case "shoulderWidth": case "hipWidth": return { file: "shoulder-width", title: t("Shoulder width.") };
    case "handSize": return { file: "hand-scale", title: t("Hand size.") };
    case "footSize": return { file: "foot-scale", title: t("Foot size.") };
    case "eyeSize": case "eyeSpacing": return { file: "eye-scale", title: t("Eye size and spacing.") };
    case "noseLength": case "jawChin": case "facialElongation": case "neckLength": return { file: "head-scale", title: t("Head and face.") };
    case "shapeLanguage": return { file: "shape-language", title: t("Rounded to angular.") };
    case "preset": return { file: "proportion-presets", title: t("Starting points.") };
    default: return { file: "proportions", title: "Proportions." };
  }
}

/** The small picture beside a control's name (none for a control with no picture of its own). */
export function iconFor(id: ControlSpec["id"]): ArtFile | null {
  switch (id) {
    case "heightInHeads": return "proportions";
    case "torsoLength": return "torso-length";
    case "legLength": return "elongated-legs";
    case "armLength": return "elongated-arms";
    case "handSize": return "hand-scale";
    case "footSize": return "foot-scale";
    case "shoulderWidth": return "shoulder-width";
    case "eyeSize": return "eye-scale";
    case "shapeLanguage": return "shape-language";
    case "neckLength": return "head-scale";
    default: return null;
  }
}

export const artUrl = (file: ArtFile, size: 128 | 512) => `/art/prop/${size}/${file}.png`;
