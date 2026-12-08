import { expect, test } from "@playwright/test";
import { openStudio, selectShot, showTools } from "./helpers";

test.describe("the Studio's top bar", () => {
  test("has exactly one orange button, and it is the next step", async ({ page }) => {
    await openStudio(page);
    const primary = page.locator(".topbar .btn.hero");
    await expect(primary).toHaveCount(1);
    await expect(primary).toHaveText(/generate all keyframes/i);
    // the path strip does not carry a second orange button
    await expect(page.locator(".golden .btn.primary")).toHaveCount(0);
  });

  test("the Actions menu holds the rest, and Escape or a click elsewhere closes it", async ({ page }) => {
    await openStudio(page);
    const actions = page.getByRole("button", { name: /^Actions/ });
    await actions.click();
    const menu = page.locator(".tb-actions");
    await expect(menu).toBeVisible();
    for (const name of [/Ask the Director/, /Autopilot/, /Select & review/, /Direct My Video|Direct again/, /Add images and clips/, /Insert a frame/, /Render overnight/]) {
      await expect(menu.getByRole("menuitem", { name })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await actions.click();
    await expect(menu).toBeVisible();
    await page.locator(".viewer").click({ position: { x: 20, y: 20 } });
    await expect(menu).toHaveCount(0);
  });

  test("choosing Select & review from the menu opens that dialog", async ({ page }) => {
    await openStudio(page);
    await page.getByRole("button", { name: /^Actions/ }).click();
    await page.getByRole("menuitem", { name: /Select & review/ }).click();
    await expect(page.getByRole("dialog", { name: "Select and review" })).toBeVisible();
  });

  test("the keyframe review shows the free look check with its advice and fixes", async ({ page }) => {
    await openStudio(page);
    await page.getByRole("button", { name: /^Actions/ }).click();
    await page.getByRole("menuitem", { name: /Select & review/ }).click();
    const dialog = page.getByRole("dialog", { name: "Select and review" });
    await dialog.getByRole("button", { name: "All", exact: true }).click();
    await dialog.getByRole("button", { name: /Next: keyframes/ }).click();
    const check = dialog.getByRole("region", { name: "Look check" });
    await expect(check.getByText("The whole film leans yellow")).toBeVisible();
    await expect(check.getByRole("button", { name: "Neutralise when exporting" })).toBeVisible();
    await expect(check.getByRole("button", { name: /stills again/ })).toBeVisible();
  });

  test("the golden strip says what the look check found, and See it opens the keyframe review", async ({ page }) => {
    await openStudio(page);
    const note = page.locator(".g-look");
    await expect(note).toContainText("The whole film leans yellow");
    await note.getByRole("button", { name: "See it" }).click();
    await expect(page.getByRole("dialog", { name: "Select and review" })).toBeVisible();
  });

  test("Test one shot first is in the Actions menu and starts with a shot chosen and a price to come", async ({ page }) => {
    await openStudio(page);
    await page.getByRole("button", { name: /^Actions/ }).click();
    await page.getByRole("menuitem", { name: /Test one shot first/ }).click();
    const dialog = page.getByRole("dialog", { name: "Test one shot first" });
    await expect(dialog.getByRole("combobox", { name: "Test shot" })).toBeVisible();
    await dialog.getByRole("button", { name: "Next: see the price" }).click();
    await expect(page.getByRole("dialog", { name: "Confirm render" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog", { name: "Confirm render" })).toHaveCount(0);
  });

  test("never runs over its width, even in the narrowest supported window", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await openStudio(page);
    const over = await page.locator(".topbar").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
    await expect(page.locator(".topbar .btn.hero")).toBeVisible();
  });

  test("still fits the narrowest window when the system font runs wide", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await openStudio(page);
    await page.addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" });
    const over = await page.locator(".topbar").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
    await expect(page.locator(".topbar .btn.hero")).toBeVisible();
  });
});

test.describe("the left rail", () => {
  test("opening a group folds the others, and the wide-view key hides both side panels and brings them back", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("pf-rail-groups", JSON.stringify({ cast: true, shots: true })));   // saved by an older version
    await openStudio(page); await showTools(page);
    await expect(page.locator(".rail .rail-group.open")).toHaveCount(0);
    const rail = page.locator(".rail");
    await rail.locator('.rail-fold:has-text("Finish")').click();
    await expect(rail.locator("#rail-group-finish")).toBeVisible();
    await rail.locator('.rail-fold:has-text("Plan")').click();
    await expect(rail.locator("#rail-group-finish")).toHaveCount(0);
    await expect(rail.locator(".rail-group.open")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(rail.locator(".rail-group.open")).toHaveCount(0);
    const inspector = page.locator("aside.inspector");
    await page.locator("body").press("Backslash");
    await expect(inspector).toHaveClass(/collapsed/);
    await page.locator("body").press("Backslash");
    await expect(inspector).not.toHaveClass(/collapsed/);
    await expect(page.locator(".golden .g-spent")).toHaveCount(0);
  });

  test("is four groups, Plan, Cast, Shots and Finish, with the group the film is at marked and its tools a press away", async ({ page }) => {
    await openStudio(page); await showTools(page);
    const rail = page.locator(".rail");
    for (const g of ["Plan", "Cast", "Shots", "Finish"]) await expect(rail.locator(`.rail-fold:has-text("${g}")`)).toBeVisible();
    await expect(rail.locator(".rail-now")).not.toHaveCount(0);                            // where the film is now
    await expect(rail.locator(".rail-flyout")).toHaveCount(0);                              // nothing is out until asked
    await expect(rail.locator(".rail-menu")).toHaveCount(4);                                  // every group says it holds a menu
    await expect(rail.locator('.rail-group[data-group="shots"] .rail-now')).toBeVisible();
    await rail.locator('.rail-fold:has-text("Shots")').click();
    for (const t of ["Continuity", "Lighting", "Supervisor", "Changed pictures"]) await expect(rail.getByRole("button", { name: t })).toBeVisible();           // the Shots group
    await expect(rail.getByRole("button", { name: "Colour Studio" })).toHaveCount(0);        // another group's tools are not out
    await expect(rail.getByRole("button", { name: "Acting" })).toHaveCount(0);
    for (const t of ["Home", "Project", "Assets", "Studio", "Check", "Review", "Export", "Settings"]) await expect(rail.getByRole("button", { name: new RegExp(`^${t}`) })).toBeVisible();
    // nothing on it is greyed out
    await expect(rail.locator("button:disabled")).toHaveCount(0);
  });

  test("a group's tools open beside the rail, Export stays put, Escape and a click elsewhere close them, and a tool works", async ({ page }) => {
    await openStudio(page); await showTools(page);
    const rail = page.locator(".rail");
    const exportBtn = rail.getByRole("button", { name: /^Export/ });
    const where = await exportBtn.boundingBox();
    const finish = rail.locator('.rail-fold:has-text("Finish")');
    const list = rail.locator("#rail-group-finish");
    await finish.press("Enter");
    await expect(list).toBeVisible();
    expect(await exportBtn.boundingBox()).toEqual(where);
    const box = (await list.boundingBox())!, view = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual((await rail.boundingBox())!.width);                  // beside the rail, not over it
    expect(box.y + box.height).toBeLessThanOrEqual(view.height);
    await page.keyboard.press("Tab");                                                          // the keyboard goes straight into it
    await expect(list.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(finish).toBeFocused();
    await finish.click();
    await page.locator(".topbar .title").click();
    await expect(list).toHaveCount(0);
    await finish.click();
    await list.getByRole("button", { name: "Colour Studio" }).click();
    await expect(page.getByRole("dialog", { name: "Colour Studio" })).toBeVisible();
    await expect(list).toHaveCount(0);
  });
});

test.describe("the inspector", () => {
  test("with nothing selected it is a short Project panel with folded sections", async ({ page }) => {
    await openStudio(page);
    const body = page.locator(".inspector-body");
    await expect(page.locator(".inspector-head")).toContainText("Project");
    await expect(body.locator(".proj-sum")).toContainText("Exit Plan");
    await expect(body.getByText("MATERIALS", { exact: false }).first()).toBeVisible();
    const folds = body.locator(".insp-fold summary");
    await expect(folds.nth(0)).toContainText("Reference pictures");
    await expect(folds.nth(1)).toContainText("Frame & quality");
    await expect(folds.nth(2)).toContainText("Story and cast");
    expect(await body.evaluate((el) => el.scrollHeight)).toBeLessThan(900);                  // it was about 1,400 px
    await expect(body.getByText("Renderer")).toHaveCount(0);                                 // a row that was always "Auto" is gone
  });

  test("a fold opens, and stays as you left it after another shot is selected", async ({ page }) => {
    await openStudio(page);
    const fold = page.locator(".insp-fold", { hasText: "Story and cast" });
    await fold.locator("summary").click();
    await expect(fold).toHaveAttribute("open", "");
    await selectShot(page, "01-02");
    await page.locator(".inspector-head .icon-btn").click();                                 // back to the Project
    await expect(page.locator(".insp-fold", { hasText: "Story and cast" })).toHaveAttribute("open", "");
  });

  test("a shot has three tabs in Simple mode, and its own media is a part of the Video tab", async ({ page }) => {
    await openStudio(page);
    await selectShot(page);
    const tabs = page.locator(".insp-tabs").getByRole("tab");
    await expect(tabs).toHaveText(["Shot", "Keyframe", "Video"]);   // Compose is a Director Mode tab
    await page.locator(".insp-tabs").getByRole("tab", { name: "Video" }).click();
    const own = page.locator(".insp-fold", { hasText: "Your own picture or clip" });
    await own.locator("summary").click();
    await expect(own.getByText("Use my image or clip")).toBeVisible();
  });

  test("a shot can be played in a look of its own, set from the Keyframe tab", async ({ page }) => {
    await openStudio(page);
    await selectShot(page);
    await page.locator(".insp-tabs").getByRole("tab", { name: "Keyframe" }).click();
    const pick = page.getByLabel("Look for this shot");
    await expect(pick).toHaveValue("");
    await pick.selectOption("anime");
    await expect(pick).toHaveValue("anime");
  });

  test("in Director Mode the Shot tab folds the Director's notes into one section", async ({ page }) => {
    await openStudio(page);
    await page.getByRole("button", { name: "Director Mode" }).click();
    await selectShot(page);
    await page.locator(".insp-tabs").getByRole("tab", { name: "Shot" }).click();
    const fold = page.locator(".insp-fold", { hasText: "Director's notes and source" });
    await expect(fold).toHaveCount(1);
    await fold.locator("summary").click();
    await expect(fold.getByText("Script source", { exact: false })).toBeVisible();
  });

  test("one shot can be quoted on two models before anything is sent", async ({ page }) => {
    await openStudio(page);
    await selectShot(page);
    await page.locator(".insp-tabs").getByRole("tab", { name: "Video" }).click();
    await page.getByRole("button", { name: "Compare models…" }).click();
    const sheet = page.getByRole("dialog", { name: /Compare models/ });
    await sheet.getByRole("button", { name: "Add a model: none chosen" }).click();
    await sheet.getByRole("button", { name: /^Kling 4 Reference/ }).click();
    await expect(sheet.locator(".mc-list li")).toHaveCount(2);
    await expect(sheet.getByRole("button", { name: "Render 2 takes" })).toBeEnabled();
    await expect(sheet.locator(".cost")).toContainText("2 renders");
  });

  test("the timeline has one Add menu for a shot or a layer", async ({ page }) => {
    await openStudio(page);
    await page.locator(".tl-add").getByRole("button", { name: /^\+ Add/ }).click();
    const menu = page.locator(".tl-add-menu");
    for (const n of ["Shot…", "Text", "Picture…", "Icon", "Shape", "Colour tint"]) await expect(menu.getByRole("menuitem", { name: n })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  });
});

test.describe("the reference library", () => {

  test("Edit opens in the card, a rename sticks, and Remove can be undone", async ({ page }) => {
    await openStudio(page);
    await page.locator(".rail").getByRole("button", { name: /^Assets/ }).click();
    await page.getByRole("button", { name: "Open the library…" }).click();
    const card = page.locator(".lib-group", { hasText: "Sets" }).locator(".lib-item");
    await card.getByRole("button", { name: "Edit Night train platform" }).click();
    const name = card.getByRole("textbox", { name: "Name" });
    await expect(name).toBeVisible();
    await name.fill("Rainy platform");
    await card.getByRole("button", { name: "Save changes" }).click();
    await expect(page.locator(".lib-item", { hasText: "Rainy platform" })).toBeVisible();
    await page.getByRole("button", { name: "Remove Rainy platform" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.locator(".lib-item", { hasText: "Rainy platform" })).toHaveCount(0);
    await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".lib-item", { hasText: "Rainy platform" })).toBeVisible();
  });
});

test.describe("Watch my film", () => {
  test("is in the command palette, says who gets what and the price first, and shows notes worst first only after the press", async ({ page }) => {
    await openStudio(page);
    await page.keyboard.press("Control+Shift+KeyP");
    await page.getByRole("combobox", { name: "Search commands and shots" }).fill("Watch my film");
    await page.getByRole("option", { name: /Watch my film/ }).click();
    const dlg = page.getByRole("dialog", { name: "Watch my film" });
    await expect(dlg).toBeVisible();
    await expect(dlg.locator("li", { hasText: "Goes to:" })).toContainText("Google Gemini");
    await expect(dlg.locator("li", { hasText: "What changes:" })).toContainText("Nothing in your film");
    await expect(dlg.getByRole("region", { name: "Fix first" })).toHaveCount(0);            // nothing is sent, so no notes yet
    await dlg.getByRole("button", { name: /Send and watch \(/ }).click();
    const fix = dlg.getByRole("region", { name: "Fix first" });
    await expect(fix).toContainText("six fingers", { ignoreCase: true });
    await expect(dlg.getByRole("region", { name: "For your information" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
  });
});

test("a new frame shape reaches the preview and the panel at once", async ({ page }) => {
  await openStudio(page);
  const fold = page.locator(".inspector-body .insp-fold", { hasText: "Frame & quality" });
  await fold.locator("summary").click();
  await fold.locator("select").first().selectOption("21:9");
  const ar = () => page.locator(".viewer").evaluate((e) => Number((e as HTMLElement).style.getPropertyValue("--ar")));
  await expect.poll(ar).toBeCloseTo(21 / 9, 2);
  await expect(fold).toContainText("21:9 · ");
});

test("the picture service picked for a shot is still there after looking at another shot", async ({ page }) => {
  await openStudio(page);
  await page.getByRole("button", { name: "Director Mode" }).click();
  await selectShot(page, "01-04");
  await page.locator(".insp-tabs").getByRole("tab", { name: "Keyframe" }).click();
  const services = page.getByRole("group", { name: "Image service" });
  const google = services.getByRole("button", { name: "Google" });
  await google.click();
  await expect(google).toHaveClass(/on/);
  await selectShot(page, "01-03");
  await page.locator(".insp-tabs").getByRole("tab", { name: "Keyframe" }).click();
  await expect(google).not.toHaveClass(/on/);
  await selectShot(page, "01-04");
  await page.locator(".insp-tabs").getByRole("tab", { name: "Keyframe" }).click();
  await expect(google).toHaveClass(/on/);
});
