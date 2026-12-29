import { t } from "./i18n";
/** The notification centre's "Earlier" list: the messages the Studio showed as toasts (a direction that stopped, a song that could not play, a note about your media),
 *  kept after they are dismissed so a message is never lost by pressing OK too soon. Session only, newest first, capped. Pure. */
export type Logged = { id: number; title: string; text: string; level: "error" | "info"; at: number };
export const LOG_MAX = 20;

/** Add a message at the front. The same title and text as the newest one is not added twice. Empty text is ignored. */
export function addMessage(list: Logged[], m: { title: string; text: string; level: "error" | "info" }, at = Date.now()): Logged[] {
  const text = m.text.replace(/\s+/g, " ").trim();
  if (!text) return list;
  if (list[0] && list[0].title === m.title && list[0].text === text) return list;
  const id = (list[0]?.id ?? 0) + 1;
  return [{ id, title: m.title, text: text.slice(0, 400), level: m.level, at }, ...list].slice(0, LOG_MAX);
}

/** "just now", "5 min ago", "2 h ago": enough to tell what is recent. */
export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return t("just now");
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}
