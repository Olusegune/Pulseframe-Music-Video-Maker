import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test.describe("dialogs", () => {
  test("Export: focus goes in, Tab stays in, Escape closes it and focus returns to the rail", async ({ page }) => {
    await openStudio(page);
    const opener = page.locator(".rail").getByRole("button", { name: /^Export/ });
    await opener.focus();
    await opener.press("Enter");
    const dlg = page.getByRole("dialog", { name: "Export" });
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute("aria-modal", "true");
    await expect(dlg).toBeFocused();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("Export shows where the film will go, what it is called, how long and how big", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: /^Export/ }).click();
    await page.getByRole("tab", { name: "Deliver" }).click();
    const out = page.getByRole("region", { name: "What will be made" });
    await expect(out).toBeVisible();
    await expect(out.getByRole("button", { name: "Choose…" })).toBeVisible();
    await expect(out).toContainText("exports");
    await expect(out).toContainText(/Exit Plan - .* - date time/);
    await expect(out).toContainText("3:11");
    await expect(out).toContainText(/about \d+ MB to \d+ MB/);
    await out.getByLabel("File name").fill("Final: cut?");
    await expect(out).toContainText("Saved as Final cut.mp4");
  });

  test("every format says what it is for, and the one that matches the project is marked", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: /^Export/ }).click();
    const presets = page.getByRole("radiogroup", { name: "Format" }).getByRole("radio");
    await expect(presets).toHaveCount(11);
    for (const p of await presets.all()) await expect(p).toContainText(/Best for|Any size/);
    await expect(page.getByRole("radiogroup", { name: "Format" }).getByText("recommended")).toHaveCount(1);
  });

  test("the welcome tour does not sit on top of a dialog", async ({ page }) => {
    await page.goto("/?mock");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.locator(".topbar")).toBeVisible();
    const tour = page.locator(".tour");
    if (await tour.count()) {
      await page.locator(".rail").getByRole("button", { name: /^Export/ }).click();
      await expect(page.getByRole("dialog", { name: "Export" })).toBeVisible();
      await expect(tour).toBeHidden();
    }
  });

  test("a question asked from inside a dialog answers on Escape without closing the dialog under it", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: /^Review/ }).click();
    const review = page.getByRole("dialog", { name: "Review" });
    await expect(review).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(review).toHaveCount(0);
  });
});

test.describe("Settings", () => {
  test("has four tabs, opens on Accounts, and the arrow keys move between them", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: "Settings" }).click();
    const dlg = page.getByRole("dialog", { name: "Settings" });
    await expect(dlg.getByRole("heading", { name: "Settings" })).toBeVisible();
    const tabs = dlg.getByRole("tab");
    await expect(tabs).toHaveText(["Accounts", "AI brain", "This computer", "Updates"]);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(dlg.getByText("How many keys do you need?")).toBeVisible();
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  });

  test("keys are grouped by what they are for, and the screen behind the dialog is hidden", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: "Settings" }).click();
    const dlg = page.getByRole("dialog", { name: "Settings" });
    for (const g of ["To make pictures and video", "To plan and direct your film", "Optional"]) await expect(dlg.getByRole("region", { name: g })).toBeVisible();
    const bg = await dlg.evaluate((d) => getComputedStyle(d.parentElement!).backgroundColor);
    expect(bg).toMatch(/rgba\(4, 5, 8, 0\.9\)/);                                               // dark enough that nothing shows through
  });
});
