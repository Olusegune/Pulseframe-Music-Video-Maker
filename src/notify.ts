import { t } from "./i18n";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";

/** "Tell me when it's done": when a run of renders settles and the window is not the one you are looking at, say so outside it: a soft sound, the taskbar icon flashing, a system notice when
 *  Windows allows one, and a title that says what happened until you come back. In the window itself the toast already says it. Off with one tick box in the Render queue. */
const KEY = "pf-notify";

export const notifyEnabled = (): boolean => { try { return localStorage.getItem(KEY) !== "0"; } catch { return true; } };
export const setNotify = (on: boolean) => { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* optional */ } };

/** Only when it is wanted and you are not looking at the window. Pure. */
export const shouldNotify = (s: { enabled: boolean; focused: boolean; visible: boolean }): boolean => s.enabled && (!s.focused || !s.visible);

/** The words, from how many came out. Pure. */
export function doneMessage(ready: number, failed: number): { title: string; body: string } {
  if (!ready && !failed) return { title: t("Renders finished"), body: t("Your renders have finished.") };
  const body = `${ready} ready${failed ? t(", {failed} failed", { failed }) : ""}. ${failed ? t("The failed ones are listed in the Render queue with the reason.") : t("Review shows what needs a second look.")}`;
  return { title: failed ? t("Renders finished, with problems") : t("Renders finished"), body };
}

function chime(ok: boolean) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    const t0 = ctx.currentTime;
    (ok ? [660, 880] : [440, 330]).forEach((f, i) => {            // two soft notes: rising when all is well, falling when something failed
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.22); g.gain.exponentialRampToValueAtTime(0.12, t0 + i * 0.22 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.22 + 0.45);
      o.connect(g).connect(ctx.destination); o.start(t0 + i * 0.22); o.stop(t0 + i * 0.22 + 0.5);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch { /* no sound is not a failure */ }
}

/** Tell the person, if they are away. Never throws: a notice that cannot be shown is not worth an error. */
export async function tellDone(ready: number, failed: number): Promise<void> {
  if (typeof document === "undefined" || !shouldNotify({ enabled: notifyEnabled(), focused: document.hasFocus(), visible: document.visibilityState === "visible" })) return;
  const m = doneMessage(ready, failed);
  chime(!failed);
  const was = document.title;
  document.title = `${failed ? "!" : "✓"} ${m.title} · PULSEFRAME`;
  window.addEventListener("focus", () => { document.title = was; }, { once: true });
  try { await getCurrentWindow().requestUserAttention(UserAttentionType.Informational); } catch { /* the taskbar flash is optional */ }
  try {
    if (typeof Notification !== "undefined") {
      if (Notification.permission === "default") await Notification.requestPermission();
      if (Notification.permission === "granted") new Notification(m.title, { body: m.body, silent: true });
    }
  } catch { /* the system notice is optional */ }
}
