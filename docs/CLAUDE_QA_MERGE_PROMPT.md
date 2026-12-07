# Prompt for Claude — finish QA, preserve updates, prepare integration

Continue Pulseframe in `Olusegune/Pulseframe-Music-Video-Maker` on **`fix/audit-recovery-and-draft-safety`**, the head of draft PR #34. Fetch first and inspect the working tree. Preserve any newer commits and local user work. Do not reset to an older SHA, copy files over main, force push, merge main or publish a release automatically.

Read these files before changing anything:
- `CLAUDE.md`
- `docs/QA_REPORT_2026-12-07.md`
- `docs/ASSET_STYLIZATION_HANDOFF.md`
- `docs/TESTING.md`

The tested implementation was commit `37957f14ab64af88b5e8ef86e479bcbc5dd45543` (1.90.0), after recovery commit `88f8cd1`. Newer documentation commits are expected. Record the exact head you start from. Keep the recovery, project-lock, draft-safety, generation-context, reference-image and full-size viewer fixes intact.

## Finish these QA items

1. **Rust dependencies:** inspect the exact CI cargo-audit findings in run 47822326443. It reports serde_json 1.0.151 under RUSTSEC-2026-0649/0650, with >=1.0.157 recommended. Verify current primary advisories and dependency paths. Update compatible versions through Cargo, not hand-edited checksums. Rerun Clippy with warnings denied, Rust tests and cargo audit. Triage remaining maintenance/unsound/yanked warnings; do not blanket-ignore them.
2. **Python dependencies:** inspect the filelock 4.2.1 pin and pip-audit findings in that run. The scanner reports 30 entries and commonly recommends 4.3.0. Verify official fix information, update the compatible pin and related install metadata, then rerun pip-audit, Bandit, fresh engine installation and project-lock/recovery regressions on Windows. Avoid unrelated dependency churn.
3. **Missing frame data:** reproduce the browser console error at `src/Frames.tsx:165` (`g[shot].end_state` when no entry exists). Establish whether it is an incomplete mock or a real missing/stale-response case. Add tests, repair the appropriate response/handling and keep a useful loading/error state. Make the affected browser journey detect unexpected console/page errors; do not suppress every error globally.
4. **FFmpeg compatibility:** reproduce the overlay integration failure with the executable actually bundled/installed on supported Windows. This Linux host's FFmpeg n9.0.2 rejects `-filter_complex_script`; Windows CI integration passed. Choose a supported argument strategy or explicit version constraint with tests for supported binaries. Protect export duration, audio, overlays and subtitles.
5. **Offline tests:** the broad local unit run was stopped by automatic approval review after detecting a Fal.ai request attempt. Do not rerun it through a workaround. Locate and mock provider/catalog network activity first; run tests with no real keys and enforced external-network denial. Local fake HTTP servers may be used where needed. No paid requests or renders for QA.

## Validation

Fresh starting evidence: 986 frontend tests passed, 62 complete browser tests passed, 106 focused Python tests passed/1 Windows-only test skipped. Exact-commit Windows CI marker groups passed (unit 2029, regression 520, security 417, acceptance 63, integration 995, e2e 4; counts overlap), export-validator 11 passed; Rust 23 passed and Clippy passed. The overall CI run nevertheless failed dependency scans. Never report it as green.

After fixes, run the repository's documented checks with correct dependencies. Record commands, exact commit, environment, pass/fail/skip counts and reasons. Rerun tests affected by every new change and full acceptance checks on the integration candidate. Preserve price confirmation, budget/Local First guards, reference validation and user approval of new results. Do not weaken tests just to pass.

On Windows, build the app and matching engine. Test a copied project through: new film/music project → assets/import sheet → choose art style → save exaggerated proportions → open candidate generation without spend → confirm cancellation leaves no jobs → mocked generation → inspect original image/pixel size → approve explicitly → views/version history → backup/restore → portable package/open → export with audio/subtitles. Check restart/recovery, 1280×720, normal desktop and increased UI scaling. Verify a real provider only if Victor separately approves the displayed cost of one test; never auto-regenerate approved shots.

## Integration plan

Continue on the existing fixes branch and update PR #34 and both handoff/QA docs. Keep it draft until blocking findings and installed-app checks are resolved.

Main currently reports 1.67.0 and development 1.90.0; their histories diverge. The last merge simulation was conflict-free and equal to the fixes tree, but refetch and verify again. Recommend a reviewed merge of PR #34 into `feature/asset-refine`, followed by a **separate** integration/release PR from updated development to main. Review the whole feature delta and test the exact proposed merge commit. Prepare those concrete PRs/checks for Victor; do not merge main or release without his approval.

Deliver a short summary: changes made, exact commit and PR, verified checks, unresolved blockers, installer test results, and the next recommended action. Preserve branch history and all newer features.
