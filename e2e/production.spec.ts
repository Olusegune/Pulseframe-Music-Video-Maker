import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

async function openFromPalette(page: import("@playwright/test").Page, item: RegExp, dialog: string) {
  await openStudio(page);
  await page.keyboard.press("Control+Shift+KeyP");
  await page.getByRole("combobox", { name: "Search commands and shots" }).fill(item.source.replace(/[\/]/g, ""));
  await page.getByRole("option", { name: item }).first().click();
  const dlg = page.getByRole("dialog", { name: dialog });
  await expect(dlg).toBeVisible();
  return dlg;
}

test.describe("B-roll and the production run", () => {
  test("B-roll opens from Actions, shows a clip and its slate warning, keeps focus inside and closes with Escape", async ({ page }) => {
    const dlg = await openFromPalette(page, /B-roll/, "B-roll");
    await expect(dlg).toContainText("Rain on a window");
    await expect(dlg.getByRole("button", { name: /No take yet: a card is shown/ })).toBeVisible();
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
  });

  test("B-roll has no serious accessibility violations", async ({ page }) => {
    const dlg = await openFromPalette(page, /B-roll/, "B-roll");
    await expect(dlg).toContainText("Rain on a window");
    const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });

  test("Production run with no run yet explains how a run starts and cannot plan without a signed agreement", async ({ page }) => {
    const dlg = await openFromPalette(page, /Production run/, "Production run");
    await expect(dlg).toContainText("No run yet");
    await expect(dlg.getByRole("button", { name: "Plan the run" })).toBeDisabled();
    await expect(dlg).toContainText("By default nothing here queues or charges anything");
  });

  test("Production run has no serious accessibility violations", async ({ page }) => {
    const dlg = await openFromPalette(page, /Production run/, "Production run");
    await expect(dlg).toContainText("No run yet");
    const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });
});
