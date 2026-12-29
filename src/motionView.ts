/** The pure parts of the Motion sheet: starting values for a preset's options, and what is sent to the engine. */
import { t } from "./i18n";
import type { MotionOption, MotionPreset } from "./api";

export type OptionValues = Record<string, string | number | boolean | null>;

/** The values a preset's form starts with: each option's own default (empty text for a required one). */
export function defaults(p: MotionPreset): OptionValues {
  const out: OptionValues = {};
  for (const o of p.options) out[o.key] = o.default ?? (o.type === "bool" ? false : o.type === "number" ? null : "");
  return out;
}

/** The options as they are sent: numbers as numbers (an empty or unreadable number is left out so the engine's own default applies), the rest as typed. */
export function toSend(p: MotionPreset, v: OptionValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const o of p.options) {
    const x = v[o.key];
    if (o.type === "number") { if (x !== null && x !== "" && Number.isFinite(Number(x))) out[o.key] = Number(x); }
    else if (o.type === "bool") out[o.key] = !!x;
    else out[o.key] = x ?? "";
  }
  return out;
}

/** The required options that have nothing in them yet, so the buttons can say what is missing. */
export const missing = (p: MotionPreset, v: OptionValues): MotionOption[] => p.options.filter((o) => o.required && !String(v[o.key] ?? "").trim());

export const KIND_LABEL: Record<string, string> = { lyrics: "Lyrics", title: t("Titles"), structure: t("Song structure") };

/** "3 layers, replacing 4" for a plan. */
export const planLine = (count: number, replaces: number): string => `${count} layer${count === 1 ? "" : "s"}${replaces ? t(", replacing {replaces} from the same preset or lyrics look", { replaces }) : ""}`;
