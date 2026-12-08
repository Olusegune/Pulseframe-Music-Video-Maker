# Production workflow hardening — implementation and review handoff

December 8, 2026. Repository: Olusegune/Pulseframe-Music-Video-Maker.
Branch: `feature/production-workflow-hardening`.
Baseline: main `586e5f4cbb66088417ab198de95f1f0cc810d3b3`, package v1.103.1.
This is an unreleased feature branch. Main and the version number are unchanged.

## Implemented

1. **Approved panels → actual shot references.** Reference pack → Use for shots adds a chosen approved/current panel to the existing character files with a role. Existing library revisions, reference preview, limits, job snapshots and pins are reused. Removing a published panel preserves its media and earlier job revisions. A regression follows it through preview and a mocked provider submission, not merely through React state.
2. **Review.** Compare a panel with its master; both pictures retain the existing original-resolution viewer. Contact sheets receive labels drawn locally.
3. **Cancellation.** Stop pending panels is character-scoped. A new atomic Store operation refuses to overwrite a concurrent claim or submission. Prepared/submitted jobs remain untouched. There is no false remote-cancellation promise.
4. **Design provenance.** Newly approved masters have content hashes. New panel jobs retain design-context fingerprints and source hashes; changed source content is refused before upload. Relevant style/proportion changes mark panels outdated; unrelated settings do not. New shot jobs retain the pack context alongside reference revisions; the existing Earlier indicator reports changes without revoking approval.
5. **Pack confirmation.** Estimate signatures cover candidates, reference content, model and estimated price. The pack screen passes the signature after confirmation; the engine checks it under its project write lock. Legacy clients remain compatible; the signature is a stale-confirmation check, not a new authorization mechanism.
6. **Comparison.** Per-model input/reference and omission disclosure; refresh inputs/prices; recheck all compared models before the first enqueue. Changed inputs/prices require a fresh click. Independent queue-failure handling is retained.
7. **Review consent.** Editing the Watch my film range immediately invalidates its old plan. Late plan responses are ignored. Provider-retention wording now states what the app controls and avoids promising provider-side deletion.
8. **Blender.** Real Blender discovery includes PATH/Linux. The real add-on fixture checks fps, camera movement, cues, restoration, camera-cut refusal, media, and now actual attachment to a project. Existing safe format validation and explicit conditioning routes are retained.
9. **Rough-animation display.** Missing still files are filtered rather than handed to the viewer. Fixed an existing regression exposed by the broader local tests. Updated obsolete module wording about video routing.
10. **Audio test provisioning.** CI explicitly warms the public htdemucs model before pytest’s offline guard, caches checkpoint files and fails if provisioning fails. No tests were skipped/removed to hide the original failures; no network or real-key access was enabled inside tests. CI must confirm this resolves the Windows/macOS failures.
11. **Keys.** Free pack read/adopt/route/cancel/sheet actions no longer receive provider keys through the Rust bridge.

## Verification

- Full Vitest suite: **1,008 passed**, 130 files.
- TypeScript check and production Vite build: passed; existing chunk-size/dynamic-import warnings remain.
- Focused Python suite: **186 passed** before the last documentation-only wording change. Includes charpack, refgen paths, library/revisions/pins, queue, previs routes, shotbridge, real Blender, rehearsal and watchfilm. The exact final rerun is recorded in the PR/update.
- Real headless Blender **4.3.2**: export → package validation → project attach, six-frame fixture passed. This is narrow fixture evidence, not certification of every Blender version or full character animation. The add-on’s declared minimum remains 4.4; existing 5.2 evidence is separate.
- Python compileall and git diff whitespace check: passed.
- Browser attempt: blocked before any test ran. Playwright download returned HTTP 403; system chromium wrapper points to a missing binary. No visual/accessibility/scaling pass is claimed from this machine.
- Rust toolchain is unavailable locally; require CI compile/Clippy/tests before merging.
- Real image/video providers and paid renders were NOT exercised. Image identity/skin/acting quality is not established by fake providers.
- Real Demucs weights were not downloaded or separation run locally; the changed provisioning step must be verified by remote CI.

## Plan disposition and follow-up

The branch implements the concrete missing connections and safety fixes above. Existing Blender import/route/rehearsal, review proposal validation and independent model failures were retained and regression-tested rather than rewritten.

Remaining product work is explicit, not claimed complete:
- Automatic context-aware selection of expressions/poses/wardrobe per shot is not introduced. Users select what joins character references and can override normal library assignments. A model may omit references due to its cap; preview discloses this.
- A full cross-feature dependency graph for every wardrobe/direction/lighting edit, a global impact inbox, and a standalone reference-pack ZIP export are follow-up features. Current work covers pack context, library revisions and existing previs version provenance.
- Model comparison preflight is not an atomic multi-provider transaction. Existing shell spend tokens/budget controls remain authoritative; a server-bound resolved quote/request contract across every generation entry point is further hardening.
- Watch my film continues to produce notes, not executable automatic edits. Cancellation of an already sent external request and structured fix proposals are separate work.
- Review quality/subjective confidence, all-provider parity, actual image quality, Windows desktop QA and 1280×720 / 1440×900 / increased scaling require human/agent validation. Do not certify based on unit tests.
- Earlier published panels are not silently removed when a new panel is approved. Manage them in asset Overview/Details; automatic replacement would change future inputs without consent.
- Foyege-inspired skin/performance direction is not a new feature in this branch. Do not describe it as implemented here.

## Reviewer route

Use `CLAUDE_REVIEW_PRODUCTION_HARDENING.md`. Review the diff against the recorded baseline and against latest main, inspect CI and run the smoke journey. Fix problems on this branch. Squash-merge this bounded PR only if required checks and QA pass and the remaining items are explicitly accepted as follow-up. Then implement those follow-ups on a fresh branch from updated main. Do not keep building indefinitely on an already merged branch.

## Compatibility and rollback

New metadata is additive. No migration deletes files or changes approved takes. Routing makes an ordinary versioned library change; previous revisions remain accessible. Old jobs/packs without fingerprints still open with their previous behavior. Do not manufacture historical fingerprint evidence.

Before desktop validation, copy a fixture project. If rejecting the feature before merge, close the PR; main is untouched. After merge use a normal revert PR. Reverting code does not remove already published reference files: users must explicitly remove those references through the library; their stored history must remain.
