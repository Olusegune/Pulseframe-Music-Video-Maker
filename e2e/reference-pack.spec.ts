import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test("the reference pack tab opens for a character, with no errors or serious accessibility problems", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openStudio(page);
  await page.locator(".rail").getByRole("button", { name: /^Assets/ }).click();
  await page.getByRole("tab", { name: "Reference pack" }).click();
  await expect(page.getByRole("button", { name: "Approve as master" })).toBeVisible();
  await page.getByRole("button", { name: "Approve as master" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/reference-pack.png" });
  const found = (await new AxeBuilder({ page }).include(".pack").analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(found.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
  expect(errors).toEqual([]);
});
