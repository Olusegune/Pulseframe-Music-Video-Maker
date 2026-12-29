import { t } from "./i18n";
// Small pure helpers the app shell needs before any screen is loaded (kept apart so the screens can be loaded on demand).

/** The show folder an item belongs to (items live in <show>/items/<item>), or null for a path that can't be one. */
export function showDirOf(dir: string): string | null {
  const parts = dir.replace(/[\\/]+$/, "").split(/[\\/]/);
  if (parts.length < 3 || parts[parts.length - 2].toLowerCase() !== "items") return null;
  const sep = dir.includes("\\") ? "\\" : "/";
  return parts.slice(0, -2).join(sep);
}

/** A PULSEFRAME Producer package: a .pfproducer or .zip file, or a folder's manifest.json. */
export const isProducerPackage = (p: string) => /\.(pfproducer|zip)$|[\\/]manifest\.json$/i.test(p);

/** For the message after packing: what the project uses that is not inside it, so another computer will not have it. */
export function notCarried(outside: { what: string; name: string }[] = []): string {
  if (!outside.length) return "";
  const shown = outside.slice(0, 5).map((o) => `${o.what} (${o.name})`).join(", ");
  return t(". Not inside the file, so add them on the other computer: {shown}{n}", { shown, n: outside.length > 5 ? t(" and {n} more", { n: outside.length - 5 }) : "" });
}
