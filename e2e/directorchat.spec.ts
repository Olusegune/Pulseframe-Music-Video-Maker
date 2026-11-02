import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openStudio } from "./helpers";

test.describe("Ask the director", () => {
  async function open(page: import("@playwright/test").Page) {
    await openStudio(page);
    const rail = page.locator(".rail");
    await rail.getByRole("button", { name: /^More/ }).click();
    await rail.locator(".rail-more-body").getByRole("button", { name: "Ask the director" }).click();
    const dlg = page.getByRole("dialog", { name: "Ask the director" });
    await expect(dlg).toBeVisible();
    return dlg;
  }

  test("a starter question gets an answer, a change is a suggestion, and Review opens the suggestions", async ({ page }) => {
    const dlg = await open(page);
    await dlg.getByRole("button", { name: "Direct it like Ryan Coogler" }).click();
    const log = dlg.getByRole("log", { name: "Conversation" });
    await expect(log).toContainText("I've proposed directing it in Ryan Coogler's manner");
    await expect(log).toContainText("Proposed: set director style. Waiting for you");
    await expect(dlg.getByRole("checkbox")).not.toBeChecked();                       // asking first is the default
    await dlg.getByRole("button", { name: /Review 1 suggestion/ }).click();
    await expect(dlg).toHaveCount(0);
  });

  test("typing a message sends it, an empty one cannot be sent, and Escape closes", async ({ page }) => {
    const dlg = await open(page);
    const send = dlg.getByRole("button", { name: "Send", exact: true });
    await expect(send).toBeDisabled();
    await dlg.getByRole("textbox", { name: "Your message" }).fill("how is my project?");
    await expect(send).toBeEnabled();
    await send.click();
    await expect(dlg.getByRole("log", { name: "Conversation" })).toContainText("Every shot has a keyframe");
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
  });

  test("it has no serious accessibility problems", async ({ page }) => {
    const dlg = await open(page);
    await dlg.getByRole("button", { name: "Direct it like Ryan Coogler" }).click();
    await expect(dlg.getByRole("log", { name: "Conversation" })).toContainText("proposed");
    const { violations } = await new AxeBuilder({ page }).include(".sheet").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
});
