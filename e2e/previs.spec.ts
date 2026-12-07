import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openStudio, selectShot } from "./helpers";

test("a shot offers a rough animation, with no errors or serious accessibility problems", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openStudio(page);
  await selectShot(page, "01-02");
  await page.locator(".insp-tabs").getByRole("tab", { name: "Shot" }).click();
  await page.getByText("Rough animation", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Add a newer version…" })).toBeVisible();
  await page.screenshot({ path: "test-results/previs.png" });
  const found = (await new AxeBuilder({ page }).include(".previs").analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(found.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
  await page.getByRole("button", { name: "Rehearse with the song" }).click();
  const sheet = page.getByRole("dialog", { name: "Rehearse the rough animation" });
  await expect(sheet.getByText(/no rough picture/).first()).toBeVisible();
  await page.screenshot({ path: "test-results/previs-rehearse.png" });
  const inSheet = (await new AxeBuilder({ page }).include(".pv-rehearse").analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(inSheet.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  expect(errors).toEqual([]);
});
