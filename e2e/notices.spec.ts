import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test("the Alerts button opens one list of what needs you, and every notice has a way to deal with it", async ({ page }) => {
  await openStudio(page);
  await page.locator(".rail").getByRole("button", { name: /^Alerts/ }).click();
  const dlg = page.getByRole("dialog", { name: "Notifications" });
  await expect(dlg).toBeVisible();
  const buttons = dlg.locator(".nc-item .btn");
  const n = await buttons.count();
  if (n === 0) await expect(dlg.getByRole("status")).toHaveText(/Nothing needs you right now/);
  else for (let i = 0; i < n; i++) await expect(buttons.nth(i)).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
});
