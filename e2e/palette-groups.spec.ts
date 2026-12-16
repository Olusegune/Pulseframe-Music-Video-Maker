import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test("the palette is grouped when empty, ranked and tagged when searching, and remembers what you used", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 950 });
  await openStudio(page);
  await page.keyboard.press("Control+Shift+KeyP");
  const box = page.getByRole("combobox", { name: "Search commands and shots" });
  const dlg = page.getByRole("dialog", { name: "Command palette" });
  await expect(dlg.getByText("Make and render", { exact: true })).toBeVisible();
  await expect(dlg.getByText("View and layout", { exact: true })).toBeVisible();
  await expect(dlg.getByText("Recent", { exact: true })).toHaveCount(0);
  await box.fill("workspace");
  await expect(dlg.getByRole("option", { name: /Workspace: Cinema/ })).toContainText("View and layout");
  await dlg.getByRole("option", { name: /Workspace: Cinema/ }).click();
  await page.keyboard.press("Control+Shift+KeyP");
  await expect(dlg.getByText("Recent", { exact: true })).toBeVisible();
  await expect(dlg.getByRole("option").first()).toContainText("Workspace: Cinema");
});
