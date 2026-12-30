/** The pure parts of the Colour Studio screen: which sliders there are, how a slider change becomes a grade, and a plain-words summary of a grade. */
import { t } from "./i18n";
import type { Grade } from "./api";

export type Scope = "film" | "scene" | "shot";

/** The place a grade is saved under: nothing for the film, the scene number, or the shot id. */
export const scopeKey = (scope: Scope, scene: string, shot: string): string => (scope === "film" ? "" : scope === "scene" ? scene : shot);

type Slider = { key: string; label: string; step: number };
export const SLIDER_GROUPS: { id: string; title: string; open: boolean; keys: Slider[] }[] = [
  { id: "light", title: t("Light"), open: true, keys: [
    { key: "exposure", label: t("Exposure (stops)"), step: 0.05 }, { key: "brightness", label: t("Brightness"), step: 0.02 }, { key: "contrast", label: t("Contrast"), step: 0.02 },
    { key: "highlights", label: t("Highlights"), step: 0.02 }, { key: "shadows", label: t("Shadows"), step: 0.02 }, { key: "whites", label: t("Whites"), step: 0.02 }, { key: "blacks", label: t("Blacks"), step: 0.02 }] },
  { id: "colour", title: t("Colour"), open: true, keys: [
    { key: "temperature", label: t("Temperature (cool to warm)"), step: 0.02 }, { key: "tint", label: t("Tint (green to magenta)"), step: 0.02 }, { key: "saturation", label: t("Saturation"), step: 0.02 },
    { key: "vibrance", label: t("Vibrance"), step: 0.02 }, { key: "hue", label: t("Hue turn (degrees)"), step: 1 }] },
  { id: "tone", title: t("Shadows, mids and highlights"), open: false, keys: [
    { key: "lift", label: t("Lift (shadows)"), step: 0.02 }, { key: "gamma", label: t("Gamma (midtones)"), step: 0.02 }, { key: "gain", label: t("Gain (highlights)"), step: 0.02 }] },
];

/** A grade with one number changed; a number back at its default is dropped, so a grade with nothing set is empty and the filter adds nothing. */
export function withValue(g: Grade, key: string, value: number, dflt: number): Grade {
  const { [key]: _old, ...rest } = g;
  return Math.abs(value - dflt) < 1e-9 ? rest : { ...rest, [key]: Math.round(value * 10000) / 10000 };
}

export const isEmptyGrade = (g: Grade): boolean => Object.keys(g).filter((k) => k !== "off").length === 0;

const NAMES: Record<string, string> = { exposure: "exposure", brightness: "brightness", contrast: "contrast", highlights: "highlights", shadows: "shadows", whites: "whites", blacks: "blacks", saturation: "saturation",
  vibrance: "vibrance", hue: "hue", temperature: "temperature", tint: "tint", gamma: "gamma", lift: "lift", gain: "gain" };

/** "exposure +0.5, contrast −0.2, a LUT": what a grade does, in a line. */
export function gradeSummary(g: Grade): string {
  const parts = Object.entries(NAMES).filter(([k]) => typeof g[k] === "number").map(([k, n]) => `${n} ${(g[k] as number) > 0 ? "+" : "−"}${Math.abs(g[k] as number)}`);
  if (g.lift_rgb || g.gamma_rgb || g.gain_rgb) parts.push(t("colour balance"));
  if (g.lut) parts.push(t("a LUT at {n}%", { n: Math.round(g.lut.intensity * 100) }));
  return parts.length ? parts.join(", ") : t("no change");
}
