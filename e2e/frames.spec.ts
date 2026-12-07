import { expect, test } from "@playwright/test";
import { openStudio, selectShot } from "./helpers";

test("opening the frames of any shot logs no error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await openStudio(page);
  for (const id of ["01-02", "01-04"]) {
    await selectShot(page, id);
    await page.locator(".insp-tabs").getByRole("tab", { name: "Video" }).click();
    await expect(page.getByText("Loading frames…")).toHaveCount(0);
    await expect(page.getByText(/could not be read/)).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
