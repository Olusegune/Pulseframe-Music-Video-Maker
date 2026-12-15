import { expect, test } from "@playwright/test";
import { openStudio, selectShot } from "./helpers";

test("a selected shot says where it is, steps to its neighbours, and the project crumb goes back to the project page", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 950 });
  await openStudio(page);
  await selectShot(page);
  const bar = page.getByRole("navigation", { name: "Selection location" });
  await expect(bar).toBeVisible();
  await expect(bar.getByText(/^Scene \d+$/)).toBeVisible();
  const next = bar.getByRole("button", { name: "Next shot" });
  const before = await page.locator(".inspector-head .t").first().innerText();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.locator(".inspector-head .t").first()).not.toHaveText(before);
  await bar.getByRole("button", { name: "Project" }).click();
  await expect(page.getByRole("navigation", { name: "Selection location" })).toHaveCount(0);
});
