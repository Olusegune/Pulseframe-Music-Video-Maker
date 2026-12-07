import { expect, test } from "@playwright/test";

test("proportions require an explicit discard before leaving the tab", async ({ page }) => {
  await page.goto("/docshots.html?scene=proportions");
  await page.getByRole("tab", { name: "Proportions", exact: true }).click();
  const notes = page.getByRole("textbox", { name: "Anything else about the shape" });
  await notes.fill("Keep the long silhouette");
  await page.getByRole("tab", { name: "Overview", exact: true }).click();
  const question = page.getByRole("alertdialog", { name: "Discard unsaved proportions?" });
  await expect(question).toBeVisible();
  await page.screenshot({ path: "test-results/proportions-unsaved.png" });
  await question.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(notes).toHaveValue("Keep the long silhouette");
  await page.getByRole("tab", { name: "Overview", exact: true }).click();
  await question.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(notes).toHaveCount(0);
});

test("Escape keeps a voice assignment unless discard is confirmed", async ({ page }) => {
  await page.goto("/docshots.html?scene=voices");
  const performer = page.getByLabel("Who voices line 1", { exact: true });
  await performer.selectOption("Sege");
  // Escape on a focused native select belongs to that select first.
  await page.getByRole("button", { name: "Save", exact: true }).focus();
  await page.keyboard.press("Escape");
  const question = page.getByRole("alertdialog", { name: "Discard unsaved voice assignments?" });
  await expect(question).toBeVisible();
  await page.screenshot({ path: "test-results/voices-unsaved.png" });
  await question.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(performer).toHaveValue("Sege");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
});
