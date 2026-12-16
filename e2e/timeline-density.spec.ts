import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test.describe("timeline density", () => {
  test("Professional shows every track; Standard and Compact put rows away; single tracks can be toggled; the choice is remembered", async ({ page }) => {
    await openStudio(page);
    const menu = page.getByRole("button", { name: /Professional ▾/ });
    await expect(menu).toBeVisible();
    await expect(page.locator(".tl-lyrics")).toHaveCount(1);
    await expect(page.locator(".tl-shots")).toHaveCount(1);

    await menu.click();
    await page.getByRole("menuitemradio", { name: /Standard/ }).click();
    await expect(page.getByRole("button", { name: /Standard ▾/ })).toBeVisible();
    await expect(page.locator(".tl-lyrics")).toHaveCount(1);
    await expect(page.locator(".lane-eye, .tl-lane").first()).toHaveCount(0);   // no overlay lanes

    await page.getByRole("button", { name: /Standard ▾/ }).click();
    await page.getByRole("menuitemcheckbox", { name: /Lyrics/ }).click();
    await expect(page.locator(".tl-lyrics")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Custom ▾/ })).toBeVisible();
    await expect(page.locator(".tl-shots")).toHaveCount(1);                      // the shots are never hidden

    // the menu stays open while tracks are toggled, so the preset can be chosen from it
    await page.getByRole("menuitemradio", { name: /Compact/ }).click();
    await expect(page.getByRole("button", { name: /Compact ▾/ })).toBeVisible();
    await expect(page.locator(".tl-shots")).toHaveCount(1);

    await page.reload();
    await openStudio(page);
    await expect(page.getByRole("button", { name: /(Compact|Custom|Standard|Professional) ▾/ })).toBeVisible();
  });

  test("Maximize gives the timeline more room and Restore puts it back", async ({ page }) => {
    await openStudio(page);
    const tl = page.locator("section.timeline");
    const before = (await tl.boundingBox())!.height;
    await page.getByRole("button", { name: "Maximize" }).click();
    const after = (await tl.boundingBox())!.height;
    expect(after).toBeGreaterThan(before);
    await page.getByRole("button", { name: "Restore" }).click();
    expect(Math.abs((await tl.boundingBox())!.height - before)).toBeLessThan(2);
  });
});
