# Stabilization plan

Started 2026-12-08. No new features. Allowed: reproducible bug fixes, tests and diagnostics, security and compatibility fixes, measured performance fixes, documentation that corrects behaviour.

## Baseline

| Item | Value |
|---|---|
| Starting commit | `1cac701` on `main` |
| Starting version | 1.109.0 |
| Working branch | `stabilization/1.109` |
| PR #35 | its content is already in `main` (squash `46c72c7`); the PR may still show as open |
| PR #34 | its branch is already contained in `main`; the PR still shows as a draft |
| Other open PRs | dependency bumps from Dependabot. Not taken: no demonstrated problem needs them |

Baseline checks: interface 1021 passed; Rust 25 passed, clippy clean; `npm audit` and `pip-audit` no known vulnerabilities; `cargo audit` no vulnerabilities (11 maintenance or unsoundness warnings, allowed); bandit clean; engine 3141 passed, 5 skipped. The engine baseline ran while the first fixes were being written, so it is not a pure measurement of `1cac701`.

## Order of work

1. Money and data: render queue, retry, restore, project packages, damaged files. **Done for the cases listed in BUG_REGISTER.md.**
2. Stress: 50, 200 and 600 shots. **Done for the engine and the screen drawing.**
3. Screen sizes. **Done in the browser preview.**
4. Remaining: see "Not done" in QA_REPORT.md.

## Rules for each fix

Reproduce, add a test that fails, fix, run the affected tests, then the whole suite before a release recommendation.
