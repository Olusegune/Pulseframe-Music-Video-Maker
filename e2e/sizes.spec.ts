import { expect, test } from "@playwright/test";
import { openStudio, showTools } from "./helpers";

// 1280x720 is a 1920x1080 screen at 150% scaling; 1100x700 is the smallest the app window can be (tauri.conf.json).
for (const [width, height] of [[1280, 720], [1440, 900], [1100, 700]]) {
  test(`the Studio at ${width}x${height}: nothing spills sideways, and the rail's actions and tool menus stay reachable`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openStudio(page);
    await showTools(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const rail = page.locator(".rail");
    for (const name of ["Export", "Settings"]) await expect(rail.getByRole("button", { name: new RegExp(`^${name}`) })).toBeInViewport({ ratio: 1 });
    for (const group of ["Plan", "Cast", "Shots", "Finish"]) {
      const button = rail.locator(`.rail-fold:has-text("${group}")`);
      await button.click();
      const menu = rail.locator(".rail-flyout");
      await expect(menu).toBeInViewport({ ratio: 1 });
      const last = menu.getByRole("button").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      await page.keyboard.press("Escape");
    }
  });
}
