import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openApp, openStudio, sampleProjects, selectShot, showHomeWith, showTools } from "./helpers";

/**
 * Automated accessibility checks with axe-core against WCAG 2.1 A and AA. A scan finds what a machine can find (names, roles, contrast, landmarks, focus order traps);
 * it does not replace a person using a screen reader. Anything serious or critical fails the test.
 * Rules that are switched off are listed here with the reason, so that nobody has to wonder:
 */
const OFF: Record<string, string> = {
  // (none: every rule is on)
};

async function scan(page: Page, what: string, include?: string) {
  let b = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(Object.keys(OFF));
  if (include) { await page.locator(include).first().waitFor({ state: "visible" }); b = b.include(include); }       // a screen is loaded when first opened: wait for it
  const { violations } = await b.analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const text = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join("\n    ")}${v.nodes.length > 4 ? `\n    …and ${v.nodes.length - 4} more` : ""}`);
  expect(text, `${what}: accessibility violations`).toEqual([]);
}

test.describe("accessibility (axe, WCAG 2.1 A and AA)", () => {
  test("Home on a first visit", async ({ page }) => { await showHomeWith(page, []); await scan(page, "Home, first visit"); });
  test("Home with projects", async ({ page }) => { await showHomeWith(page, sampleProjects()); await scan(page, "Home, with projects"); });
  test("the Studio", async ({ page }) => { await openStudio(page); await scan(page, "Studio"); });
  test("the Studio with a shot selected", async ({ page }) => { await openStudio(page); await selectShot(page); await scan(page, "Studio, shot selected"); });
  test("the Actions menu", async ({ page }) => { await openStudio(page); await page.getByRole("button", { name: /^Actions/ }).click(); await scan(page, "Actions menu", ".tb-actions"); });
  test("Rendering & Shading, with a look chosen", async ({ page }) => {
    await openStudio(page);
    await page.evaluate(() => window.dispatchEvent(new Event("pf-open-rendering")));
    await page.getByRole("radio", { name: /Spectral Glass/ }).click();
    await expect(page.getByRole("radio", { name: /Spectral Glass/ })).toHaveAttribute("aria-checked", "true");
    await scan(page, "Rendering & Shading", ".rs-sheet");
    await page.getByRole("radio", { name: /Spectral Glass/ }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: /Natural Bounce/ })).toBeFocused();
  });
  test("the Asset studio", async ({ page }) => { await openStudio(page); await page.locator(".rail").getByRole("button", { name: /^Assets/ }).click(); await page.locator(".as-body").waitFor(); await scan(page, "Asset studio", ".asset-studio"); });
  test("the rail's groups", async ({ page }) => { await openStudio(page); await showTools(page); await page.locator(".rail").locator('.rail-fold:has-text("Finish")').click(); await scan(page, "Rail groups", ".rail-mid"); });
  test("the Asset studio Proportions tab", async ({ page }) => { await openStudio(page); await page.locator(".rail").getByRole("button", { name: /^Assets/ }).click(); await page.getByRole("tab", { name: "Proportions" }).click(); await page.getByRole("combobox", { name: "Starting point" }).selectOption("elongated"); await page.locator(".shp").scrollIntoViewIfNeeded(); await page.screenshot({ path: "test-results/proportions.png" }); await scan(page, "Proportions tab", ".asset-studio"); });
  test("Settings", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: "Settings" }).click();
    await scan(page, "Settings, Accounts", '[role="dialog"]');
    for (const tab of ["AI brain", "This computer", "Updates"]) { await page.getByRole("tab", { name: tab }).click(); await scan(page, `Settings, ${tab}`, '[role="dialog"]'); }
  });
  test("Export", async ({ page }) => { await openStudio(page); await page.locator(".rail").getByRole("button", { name: /^Export/ }).click(); await scan(page, "Export", '[role="dialog"]'); });
  test("the new-project wizard", async ({ page }) => { await showHomeWith(page, []); await page.getByRole("button", { name: /New project/ }).click(); await expect(page.getByText("Upload Your Music")).toBeVisible(); await scan(page, "Wizard, first step"); });
  test("Home and the Studio at the narrowest supported window", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await openApp(page); await scan(page, "Home at 1100 px");
    await openStudio(page); await scan(page, "Studio at 1100 px");
  });
});
