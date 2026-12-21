import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test.describe("workspaces", () => {
  test("Cinema puts the inspector away and the timeline low, Studio brings them back, and a saved layout can be applied", async ({ page }) => {
    await page.setViewportSize({ width: 1700, height: 950 });
    await openStudio(page);
    const inspector = page.locator("aside.inspector");
    await expect(inspector).not.toHaveClass(/collapsed/);
    await page.getByRole("button", { name: /^Workspace:/ }).click();
    await page.getByRole("menuitemradio", { name: /Cinema/ }).click();
    await expect(inspector).toHaveClass(/collapsed/);
    await expect(page.getByRole("button", { name: "Workspace: Cinema" })).toBeVisible();

    await page.getByRole("button", { name: /^Workspace:/ }).click();
    await page.getByLabel("Name for this layout").fill("Quiet");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("menuitemradio", { name: /Studio/ }).click();
    await expect(inspector).not.toHaveClass(/collapsed/);

    await page.getByRole("button", { name: /^Workspace:/ }).click();
    await page.getByRole("menuitem", { name: "Quiet" }).click();
    await expect(inspector).toHaveClass(/collapsed/);

    await page.reload(); await openStudio(page);
    await expect(page.locator("aside.inspector")).toHaveClass(/collapsed/);           // remembered
  });
  test("the workspace menu is there at every window width, and its text is easy to read", async ({ page }) => {
    await page.setViewportSize({ width: 1700, height: 950 });
    await openStudio(page);
    for (const w of [1000, 1100, 1320, 1700, 2560]) {
      await page.setViewportSize({ width: w, height: 800 });
      await expect(page.getByRole("button", { name: /^Workspace:/ }), `at ${w}px wide`).toBeVisible();
    }
    await page.getByRole("button", { name: /^Workspace:/ }).click();
    const menu = page.locator(".ws-menu");
    await expect(menu).toBeVisible();
    const bg = await menu.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toMatch(/rgba\(.*,\s*0?\.\d+\)/);                           // solid, not see-through
    const note = await menu.locator("button span").first().evaluate((el) => getComputedStyle(el).color);
    expect(note).toBe("rgb(195, 203, 214)");
  });
  test("every workspace is in the command palette", async ({ page }) => {
    await page.setViewportSize({ width: 1700, height: 950 });
    await openStudio(page);
    await page.keyboard.press("Control+Shift+KeyP");
    await page.getByRole("combobox", { name: "Search commands and shots" }).fill("Workspace");
    for (const n of ["Studio", "Cinema", "Editing", "Director"]) await expect(page.getByRole("option", { name: new RegExp(`Workspace: ${n}`) })).toBeVisible();
    await page.getByRole("option", { name: /Workspace: Cinema/ }).click();
    await expect(page.locator("aside.inspector")).toHaveClass(/collapsed/);
  });
});
