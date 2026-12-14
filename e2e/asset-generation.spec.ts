import { expect, test } from "@playwright/test";

// Screenshots only overwrite the committed docs/img files when UPDATE_DOCSHOTS=1; otherwise they go to test-results/.
const shotDir = process.env.UPDATE_DOCSHOTS ? "docs/img" : "test-results/docshots";

for (const width of [1440, 720]) {
  test(`asset results support original-file review at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/docshots.html?scene=asset-generation");
    await expect(page.getByRole("checkbox", { name: "Apply the project's art-style preset" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Apply saved body & face proportions" })).toBeChecked();
    await expect(page.getByRole("combobox", { name: "Output layout" })).toHaveValue("sheet");
    await page.getByRole("button", { name: "Inspect full size: Result for Sege" }).click();
    const viewer = page.getByRole("dialog", { name: "Inspect Result for Sege" });
    await expect(viewer).toBeVisible();
    const bounds = await viewer.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(901);
    const image = viewer.getByRole("img", { name: "Full-size Result for Sege" });
    await expect(image).toHaveAttribute("src", /s1\.png$/);
    await expect.poll(async () => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(viewer).toContainText(/\d+ × \d+ px/);
    await page.screenshot({ path: `${shotDir}/asset-generation-review-${width}.png` });
    await viewer.getByRole("button", { name: "Actual pixels" }).click();
    await expect(viewer.locator(".asset-picture-canvas")).toHaveClass(/actual/);
    await page.keyboard.press("Escape");
    await expect(viewer).not.toBeVisible();
    await expect(page.getByRole("button", { name: "Inspect full size: Result for Sege" })).toBeFocused();
    await page.locator(".as-create-image").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shotDir}/asset-generation-settings-${width}.png` });
  });
}
