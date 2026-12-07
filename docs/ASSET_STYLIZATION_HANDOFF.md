# Asset stylization repair — agent handoff

Date: December 7, 2026. App version unchanged: 1.90.0.
Branch: `fix/audit-recovery-and-draft-safety`; existing draft PR #34.
Baseline: `88f8cd1714b7800e1a509c4f90f265ba27b35602`, including the earlier recovery/draft fixes.
The development base `feature/asset-refine` was still `66b4e384745e92e13e43fed7ce34d1b309953964` when checked. Main and the development base are not modified by this repair.

## What the audit found

1. `refgen.prompt_candidates()` used only the description and generic background/no-text suffix. It omitted saved proportions and the current look, unlike the built-in sheet builder. Imported written specs could also bypass those newer choices.
2. Restyle/view reference labels instructed preservation of old anatomy or style. Moreover, `build_payload()` uploaded image URLs without adding those per-reference instructions to the model's prompt. A label in an internal dictionary does not itself instruct an image provider.
3. A model without a reference-image input could silently omit the image, undermining identity preservation.
4. Results were thumbnail cards without an original-file inspection path. The quick-look action can also request low quality when supported; it must not be presented as a final-quality sheet.
5. Saving proportions did not lead clearly to applying them to a new picture. The illustration is decorative, not a generated preview of the character.
6. Redraw sheets showed unrelated asset jobs, and Use all could include those. After approving a result, the unscoped status response could also replace the redraw's candidate list.

## Resulting flow

1. Assets → choose character → Proportions.
2. Adjust the starting figure, character type, body or face traits.
3. **Save & generate a candidate…** saves successfully before opening Overview's generation form. A failed save leaves the user with the draft. Opening the form never queues generation.
4. In **Generate a candidate**, choose **Character sheet** or **Single picture**. Describe the character, choose picture aspect and an image-editing model.
5. The project's art-style preset and saved proportions are on by default, with visible opt-outs. Show the current picture/sheet for identity when wanted. These choices change generation inputs, not the already approved reference.
6. Confirm the shown price. Unsupported reference models show a reason and cannot proceed. Budget/Local First/engine confirmation guards remain intact.
7. Inspect the generated candidate at full size. The viewer reads the original output path, shows natural pixel dimensions, and supports fit versus actual pixels, scrolling, Escape and restored focus.
8. Close the viewer and choose **Use this** deliberately. Existing pictures are not replaced merely by inspection or generation. Already made shots still need explicit regeneration to change.

Use **Try this look** as a low-quality test where the provider supports low quality. Use a full redraw for the final reference. This patch does not silently increase model resolution or spend more for larger output.

## Implementation map

| Area | Files |
|---|---|
| Shared design context; reference guidance in actual payload; unsupported/missing reference refusal | `analysis/pulseframe_analysis/refgen.py` |
| Description generation options and output layout | `src/AssetPrompt.tsx` |
| Save-to-generation bridge | `src/ProportionsTab.tsx`, `src/AssetStudio.tsx` |
| Original-file viewer | `src/AssetPicture.tsx`, `src/polish.css` |
| Scoped redraw/view review, price errors, draft copy | `src/RefGen.tsx` |
| Engine regressions | `analysis/tests/test_asset_stylization.py` |
| Component regressions | `src/__tests__/component/assetstudio.dom.test.tsx`, `refgen-review.dom.test.tsx` |
| Browser regression and reproducible guide screenshots | `e2e/asset-generation.spec.ts`, `src/docshots/main.tsx` |

Engine own-prompt data adds `use_style`, `use_proportions` (both default true) and optional `layout` (`picture` or `sheet`; sheet allowed only for characters). The user's description still has its 1,300-character limit. Internally composed prompt allowance is 6,000 characters to make room for saved design instructions. Preset numbers remain prompt guidance; this is not a geometric deformation engine.

## Screenshots

These show the real components with harmless documentation fixtures. The example result is a placeholder still, not evidence of a real provider's stylization quality.

![Generation settings, desktop](img/asset-generation-settings-1440.png)
![Original-file review, desktop](img/asset-generation-review-1440.png)
![Original-file review, narrow](img/asset-generation-review-720.png)

Recreate using the browser test `e2e/asset-generation.spec.ts`. Its fixtures use `/docshots.html?scene=asset-generation`; no engine/model is called.

## Validation and limits

Final local checks: **986 frontend tests passed** across 123 files; **81 targeted Python tests passed** with network calls blocked; **4 browser tests passed**, including original-file review at 1440 and 720 px plus the existing draft-safety scenarios. TypeScript and the production build passed; Vite still reports its existing chunk-size/dynamic-import warnings. `git diff --check` is clean. Focused engine tests block external networking; uploaded references and provider payloads are tested with fakes. Frontend tests exercise save-before-navigation, style/proportions flags, price confirmation, reference-model error visibility, full-size viewing and redraw scoping.

A broader run also hit an existing motion-graphics export failure: `test_shapes.py::test_a_shape_and_an_icon_are_on_the_real_video_where_they_were_put` reports FFmpeg's `Unrecognized option 'filter_complex_script'`. This is the overlays/export path, not character proportions; none of that implementation changed. Investigate separately against the bundled Windows FFmpeg version. Do not report that broader run as entirely green.

Not checked: paid providers, actual visual compliance on the user's sheet, installed Windows/macOS app, Rust checks (cargo unavailable here), full Python suite. No real project or paid render was used. The fixes ensure the requested instructions reach the model; they cannot guarantee a model follows anatomy or style perfectly.

## Claude's next safe check

Build this branch with its matching engine. Use a copied project and one real sheet. Verify a strong shape change and a clearly different look in the outgoing prompt first, then let Victor explicitly approve the price for one provider test. Check reference identity, legibility of all sheet views and the viewer's actual dimensions. Never auto-use a new result or batch-regenerate approved shots. Keep the PR draft until installed-app checks are done.


## Broader QA follow-up — December 7, 2026

See [the expanded QA report](QA_REPORT_2026-12-07.md) and [Claude continuation prompt](CLAUDE_QA_MERGE_PROMPT.md). Fresh local checks passed 986 frontend tests, all 62 browser tests and 106 focused Python tests (1 Windows-only skip). Exact-commit Windows CI and Rust tests also passed their functional stages, but the overall run failed Rust/Python dependency audits. The report identifies the dependency pins, missing-frame-data console error, FFmpeg compatibility gap and the blocked broad local provider-facing test run. Keep the PR draft until those are resolved; earlier narrow green checks are not a release clearance.

## Follow-up on 1.91.1 (December 7, 2026)

- QA-01 to QA-05 addressed: serde_json 1.0.157 (plus five flagged Rust packages), filelock 4.3.0 and av 18.1.1, a guarded frames screen, `-/filter_complex` (overlay tests run on FFmpeg 7.1 and 9.0.2), and an offline guard for the engine tests, which caught one test reading docs.kie.ai.
- Stylization: a real generation on 1.91.0 (nano-banana-edit) carried the style and proportions but returned a near copy of the old sheet at 1248 x 832. 1.91.1 defaults character sheets to Nano Banana Pro at 2K, leads with the proportions and drops "match the sheet" orders from the look notes. **Confirmed by the owner with a real generation on 1.91.1:** the new proportions and style were applied and the sheet was large. One real result, not every model or character.
- Checks on Windows: engine 3032 passed, 5 skipped; screen 987 passed; browser 63 passed; Rust 23 passed and Clippy clean; cargo audit no vulnerabilities, 11 warnings (unmaintained transitive crates and glib, Linux only).
- Not checked: the installed-app journey on a copied project, macOS, signed installers, CI on this commit. Keep the PR draft.
