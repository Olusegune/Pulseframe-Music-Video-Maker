# PULSEFRAME: notes for Claude

Tauri 2 shell (`src-tauri/src/lib.rs`) + React/TS UI (`src/`) + Python engine (`analysis/pulseframe_analysis/`). Architecture: `docs/architecture/` (arc42). Security: `docs/SECURITY_REVIEW.md`. Tests: `docs/TESTING.md`.

## Before any release or "is it ready" answer: run `/ship-shape` (modes: check, audit, docs, release)
Commands: `npx tsc --noEmit` · `npx vitest run` · `npx playwright test` (Edge locally) · `cd analysis && python -m pytest -q` · `cd src-tauri && cargo clippy --all-targets -- -D warnings && cargo test` · `npm audit` · `npm run build` · `npm run audit:ui`.

## Rules that matter here
- Money: renders are billable. Never add a path that queues a render without a confirmation sheet showing the price. Keep the engine guards (`routing.guard`) intact. Paid batches need a `confirm_spend` token (S-01): call `api.queueRender` only from a confirming click and add the file to the list in `spendgate.test.ts`. The engine's follow-up renders (retry cheaper, hand fix, keyframe remake, Supervisor, motion take, overnight, reroute) get theirs from `spendplan.py` + `api.ts` `engine()`; a new engine module that calls `enqueue` needs a `spendplan.py` entry, a `spend_needed` arm in `lib.rs` and a line in `test_spendplan.py`.
- Keys live only in the OS credential store; pass the narrowest set to a process (`provider_env_only`). Never log or write keys.
- Names from outside go through `safe.py` before becoming paths. No `shell=True`, `eval`, `innerHTML`.
- Dialogs use the shared `Sheet`; disclosures use `Fold`. Change UI -> update the component/e2e tests and the guide screenshots (`scripts/docshots.mjs`).
- Architecture docs are tested for stale links/paths (`analysis/tests/test_architecture_docs.py`): when you move a file, fix the docs.
- Windows: write multi-line files via Python, not PowerShell `Set-Content -Encoding Byte`; commit messages without double quotes.
- Report test counts honestly, with a "Not checked" list.
