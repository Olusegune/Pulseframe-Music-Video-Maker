import { expect, test } from "@playwright/test";
import { openStudio, showTools } from "./helpers";

test.describe("Colour Studio", () => {
  test("the LUT section is in view the moment the sheet opens, without scrolling the panel", async ({ page }) => {
    await openStudio(page); await showTools(page);
    const rail = page.locator(".rail");
    await rail.locator('.rail-fold:has-text("Finish")').click();
    await rail.locator("#rail-group-finish").getByRole("button", { name: "Colour Studio" }).click();
    const dlg = page.getByRole("dialog", { name: "Colour Studio" });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole("button", { name: "Add a .cube file…" })).toBeInViewport();
    await expect(dlg.getByLabel("Look-up table", { exact: false }).first()).toBeInViewport();
    await expect(dlg).toContainText("Pictures here are Rec.709");
  });
});
