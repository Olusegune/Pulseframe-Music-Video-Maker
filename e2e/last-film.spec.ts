import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test("the film made before is still offered to the editors when Export is opened again", async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => {
    const ti = (window as unknown as { __TAURI_INTERNALS__: { invoke: (...a: unknown[]) => Promise<unknown> } }).__TAURI_INTERNALS__;
    const orig = ti.invoke.bind(ti);
    ti.invoke = async (c: unknown, a: unknown, o: unknown) => (c === "editor_export" && (a as { action: string }).action === "last"
      ? { path: "C:\\Videos\\Midnight Drive - YouTube.mp4", name: "Midnight Drive - YouTube.mp4", made_at: Math.floor(Date.now() / 1000) - 3600 } : orig(c, a, o));
  });
  await page.locator(".rail").getByRole("button", { name: "Export" }).click();
  await page.getByRole("tab", { name: "Hand off" }).click();
  const card = page.getByRole("region", { name: "Your last film" });
  await expect(card.getByRole("button", { name: "Send to DaVinci Resolve" })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
