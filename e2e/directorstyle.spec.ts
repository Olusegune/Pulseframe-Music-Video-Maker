import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openStudio, showTools } from "./helpers";

test.describe("Director style", () => {
  async function open(page: import("@playwright/test").Page) {
    await openStudio(page); await showTools(page);
    const rail = page.locator(".rail");
    await rail.locator('.rail-fold:has-text("Plan")').click();
    await rail.locator("#rail-group-plan").getByRole("button", { name: "Director style" }).click();
    const dlg = page.getByRole("dialog", { name: "Director style" });
    await expect(dlg).toBeVisible();
    return dlg;
  }

  test("opens from the Plan group, groups the filmmakers by region, and a style can be chosen and stopped", async ({ page }) => {
    const dlg = await open(page);
    await expect(dlg.getByRole("region", { name: "Nigeria" })).toBeVisible();
    await expect(dlg.getByRole("region", { name: "South Korea" })).toBeVisible();
    expect(await dlg.locator(".dst-card").count()).toBeGreaterThanOrEqual(60);
    await expect(dlg).toContainText("No style chosen");
    await dlg.getByRole("button", { name: /Kemi Adetiba/ }).click();
    await expect(dlg.getByRole("status").first()).toContainText("Kemi Adetiba");
    await expect(dlg.getByRole("button", { name: /Kemi Adetiba/ })).toHaveAttribute("aria-pressed", "true");
    await dlg.getByRole("button", { name: "Stop using it" }).click();
    await expect(dlg).toContainText("No style chosen");
  });

  test("describing your own needs a few characters, and Escape closes the sheet", async ({ page }) => {
    const dlg = await open(page);
    const show = dlg.getByRole("button", { name: "Show its craft" });
    await expect(show).toBeDisabled();
    await dlg.getByRole("textbox", { name: "A filmmaker or a manner" }).fill("slow warm handheld");
    await expect(show).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
  });

  test("it has no serious accessibility problems", async ({ page }) => {
    const dlg = await open(page);
    await expect(dlg).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include(".sheet").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
});
