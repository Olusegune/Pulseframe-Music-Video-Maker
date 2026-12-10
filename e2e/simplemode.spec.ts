import { expect, test } from "@playwright/test";
import { openStudio, selectShot } from "./helpers";

for (const [width, height] of [[1280, 720], [1440, 900]]) {
  test(`at ${width}x${height} the top bar stays off the inspector, and the inspector stands the full height`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openStudio(page);
    await selectShot(page);
    const seen = await page.evaluate(() => {
      const bar = document.querySelector(".topbar")!, panel = document.querySelector("aside.inspector")!.getBoundingClientRect();
      const last = [...bar.children].filter((c) => (c as HTMLElement).offsetWidth).pop()!.getBoundingClientRect();
      return { spill: last.right - bar.getBoundingClientRect().right, panel: panel.height, window: window.innerHeight };
    });
    expect(seen.spill).toBeLessThanOrEqual(0);
    expect(seen.panel).toBeGreaterThanOrEqual(seen.window - 1);
  });
}

test("Simple mode keeps the specialist tools and Compose away until asked", async ({ page }) => {
  await openStudio(page);
  await selectShot(page);
  const rail = page.locator(".rail");
  await expect(rail.locator(".rail-group")).toHaveCount(0);
  await expect(page.locator(".insp-tabs").getByRole("tab")).toHaveText(["Shot", "Keyframe", "Video"]);
  await rail.getByRole("button", { name: "More tools" }).click();
  await expect(rail.locator(".rail-group")).toHaveCount(4);
  await rail.getByRole("button", { name: "Less tools" }).click();
  await page.getByRole("button", { name: "Director Mode" }).click();
  await expect(rail.locator(".rail-group")).toHaveCount(4);
  await expect(page.locator(".insp-tabs").getByRole("tab")).toHaveText(["Shot", "Keyframe", "Compose", "Video"]);
});

test("Shot cards give Simple mode one screen for every shot, and Director mode does without it", async ({ page }) => {
  await openStudio(page);
  await page.getByRole("button", { name: "Shot cards" }).click();
  const sheet = page.getByRole("dialog", { name: "Make your video" });
  await expect(sheet.getByRole("article").first()).toBeVisible();
  await expect(sheet.getByLabel("What we see").first()).not.toBeEmpty();
  await sheet.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Director Mode" }).click();
  await expect(page.getByRole("button", { name: "Shot cards" })).toHaveCount(0);
});
