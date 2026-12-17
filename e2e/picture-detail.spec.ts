import { expect, test } from "@playwright/test";
import { openStudio, selectShot } from "./helpers";

test("keyframes offer 1K, 2K and 4K beside the other settings", async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => {
    const ti = (window as unknown as { __TAURI_INTERNALS__: { invoke: (...a: unknown[]) => Promise<unknown> } }).__TAURI_INTERNALS__;
    const orig = ti.invoke.bind(ti);
    ti.invoke = async (c: unknown, a: unknown, o: unknown) => (c === "render_preview" && (a as { kind?: string }).kind === "image"
      ? { manifest: { provider: "fal", model: "fal-ai/nano-banana-pro", title: "Nano Banana Pro", roles: {}, inputs: [{ name: "resolution", type: "string", enum: ["1K", "2K", "4K"], default: "1K" }] },
          payload: { resolution: "2K", aspect_ratio: "16:9" }, references: [] } : orig(c, a, o));
  });
  await selectShot(page);
  await page.getByRole("tab", { name: /Keyframe/ }).click();
  const group = page.getByRole("group", { name: "Picture detail" });
  await expect(group.getByRole("button", { name: "2K" })).toHaveAttribute("aria-pressed", "true");
  await group.getByRole("button", { name: "4K" }).click();
  await group.scrollIntoViewIfNeeded();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
