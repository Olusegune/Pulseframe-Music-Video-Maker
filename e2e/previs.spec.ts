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
  await expect(page.getByRole("button", { name: "Choose a package or video…" })).toBeVisible();
  await page.screenshot({ path: "test-results/previs.png" });
  const found = (await new AxeBuilder({ page }).include(".previs").analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(found.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
  expect(errors).toEqual([]);
});
