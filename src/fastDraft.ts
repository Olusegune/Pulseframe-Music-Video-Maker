import { t } from "./i18n";
import type { Manifest } from "./api";

/** Fast draft: look at a shot sooner. It swaps to a quicker sibling of the model only where one is known to do the same job (same family, same inputs, start and end frames included),
 *  and asks for the model's smallest picture size. Everything else (the shot, the pictures, the prompt) is unchanged, and nothing is remembered about the shot: switch back to
 *  Final quality and the next render is as it always was. */
const FASTER: Record<string, string> = {
  "bytedance/seedance-2": "bytedance/seedance-2-mini",
  "bytedance/seedance-2.5": "bytedance/seedance-2-mini",
  "bytedance/seedance-2-fast": "bytedance/seedance-2-mini",
};

/** The quicker model for this one, or null when none is known. */
export const draftModel = (provider: string, model: string): string | null => (provider === "kie" ? FASTER[model] ?? null : null);

/** The model's smallest size as the input to pin, e.g. { resolution: "480p" }; {} when the model has no size choice. */
export function lowestResolution(manifest: Manifest | null): Record<string, unknown> {
  const field = manifest?.roles?.resolution;
  const input = (manifest?.inputs ?? []).find((f) => f.name === field);
  if (!field || !input?.enum?.length) return {};
  const px = (v: unknown) => { const m = String(v).match(/\d+/); return m ? Number(m[0]) : Number.POSITIVE_INFINITY; };
  return { [field]: [...input.enum].sort((a, b) => px(a) - px(b))[0] };
}

/** The pins Fast draft adds, as a string ("{}" when it adds none). A string, so that comparing it says whether anything really changed. */
export const draftPinsKey = (on: boolean, manifest: Manifest | null, model: string): string => (on && manifest?.model === model ? JSON.stringify(lowestResolution(manifest)) : "{}");

/** What Fast draft does for this model, in words. */
export function draftNote(provider: string, model: string, manifest: Manifest | null): string {
  const swap = draftModel(provider, model);
  const size = Object.values(lowestResolution(manifest))[0];
  const parts = [swap ? `${swap.split("/").pop()} instead of ${model.split("/").pop()}` : t("the same model"), size ? t("smallest size ({n})", { n: String(size) }) : t("its usual size")];
  return t("Quick look: {n}.", { n: parts.join(", ") });
}
