import { getCurrentWebview } from "@tauri-apps/api/webview";
import { currentMonitor } from "@tauri-apps/api/window";

/** Interface size: the whole app scales like browser zoom, so large and 4K screens (TVs) read at a normal size. */
export const UI_SCALES: { id: string; label: string }[] = [
  { id: "auto", label: "Automatic (fits this screen)" }, { id: "0.9", label: "90%" }, { id: "1", label: "100%" }, { id: "1.25", label: "125%" },
  { id: "1.5", label: "150%" }, { id: "1.75", label: "175%" }, { id: "2", label: "200%" }, { id: "2.5", label: "250%" },
];

/** Screens wider than 1600 logical pixels (large monitors, TVs) get scaled up in quarter steps. */
export async function autoScale(): Promise<number> {
  // the monitor's real size in logical pixels (physical ÷ Windows scaling); the page's own screen size changes with the zoom
  let w = window.screen.width;
  try { const m = await currentMonitor(); if (m) w = m.size.width / m.scaleFactor; } catch { /* browser preview */ }
  return Math.min(2.5, Math.max(1, Math.round((w / 1600) * 4) / 4));
}

export function savedScale(): string {
  try { return localStorage.getItem("pf-ui-scale") || "auto"; } catch { return "auto"; }
}

export async function applyScale(choice = savedScale()): Promise<number> {
  const s = choice === "auto" ? await autoScale() : Number(choice) || 1;
  try { await getCurrentWebview().setZoom(s); } catch { /* browser preview: ignore */ }
  return s;
}

export async function setScale(choice: string): Promise<number> {
  try { localStorage.setItem("pf-ui-scale", choice); } catch { /* optional */ }
  return applyScale(choice);
}
