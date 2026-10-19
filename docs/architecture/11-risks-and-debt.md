# 11. Risks and technical debt

Ordered by how much each could hurt. "Mitigation" is what exists today; "Next" is what would close the gap. The security-specific items are worked through in [SECURITY_REVIEW.md](../SECURITY_REVIEW.md).

## 11.1 Risks

| # | Risk | Why it matters | Mitigation today | Next |
|---|---|---|---|---|
| R1 | **The first launch is long and can fail.** About 2 to 3 GB is downloaded and installed before the program is useful. | It is the point where a new person is most likely to give up, and the hardest to support remotely. | A clear size and progress screen; resumable, checksummed downloads; a visible error with a retry. | Measure the drop-off in a beta; offer a smaller "cloud only" engine that skips PyTorch for people who will not use local models; a test of the setup on a clean Windows machine. |
| R2 | **Provider and model churn.** Prices, input fields and whole models change without notice; terms of use differ (commercial use, reselling output). | A render that worked yesterday fails today; a term can forbid how the product is used. | Capability manifests as data; a provider health check; a "proven by a real render" mark per model; fallbacks to cheaper models. | Read each provider's terms before charging for the product; schedule a model audit; keep a per-provider success history in one place. |
| R3 | **The spend confirmation must not depend on every screen remembering to ask.** | The promise "nothing is charged without confirming the price" (REQ-02) must hold for every current and future screen. | **Mitigated (S-01).** `queue_render` and applying an agent's render request need a one-use confirmation token from `confirm_spend`, bound to the batch (project, provider, kind, shots) and valid for two minutes; the UI obtains it at the confirming click and a test lists the screens allowed to queue. The engine adds a hard per-batch ceiling (120 shots, $250) on top of mode and budget. | The token shows the shell was asked, not that a person looked: the UI is trusted. Follow-up renders started inside the engine (cheaper retry, overnight, supervisor, hand-fix, keyframe sets) bypass `queue_render`; give each its own confirmation or token. Unverified against real providers. |
| R4 | **The installer is unsigned, and there is no updater, licence check or crash reporting.** | Windows SmartScreen warns on every install; a user cannot be told of a fix; a bug is invisible until someone reports it. | Signing is scripted (`src-tauri/scripts/sign.ps1`); an update check links to releases; local reports exist. | A code-signing certificate; a signed in-app updater; opt-in crash reports; licensing, if the product is sold. |
| R5 | **Large files hold too much.** `render.py` (about 2,800 lines), `lib.rs` (about 2,600), `Studio.tsx` (about 1,300 with 76 `useState`s). | Changes are slower and riskier; a bug is harder to isolate; a second developer would struggle. | Many small pure modules already carry the decisions (`primaryAction.ts`, `railTools.ts`, `homeInfo.ts`); extensive tests. | Split `lib.rs` by command group; split `render.py` by provider and stage; move Studio state into a small store and feature modules. |
| R6 | **No telemetry.** | Good for privacy, but nobody knows how the product is used or why it fails in the field. | Local reports and logs a person can send. | Opt-in, explained, minimal diagnostics; a "copy a support report" button that gathers the local files. |
| R7 | **Only Windows is verified by hand.** macOS is built in CI and compile-checked. | A Mac user may hit paths, menus, the credential store or the engine setup in ways no test shows. | CI builds and analyses a test song on macOS. | A Mac for a manual pass; a macOS browser job; a macOS dress rehearsal. |
| R8 | **Every render process receives every provider key** in its environment (`provider_env` in `lib.rs`). | A key is visible to a process that does not need it, and to a same-user process that can read another's environment. | Keys are never written to disk or logs; processes are the person's own. | Pass only the key for the provider in use. |
| R9 | **Dependencies age.** Pinned Python packages, Rust crates and Node packages; the audio libraries use modules (`aifc`, `audioop`, `sunau`) removed in Python 3.13; a development-tool dependency (`tinypool`, through Vitest) has a published critical advisory. | Security fixes and platform changes need work to adopt. | `npm audit` (shipped packages: clean), `pip-audit` and `bandit` in CI; Python is pinned to 3.11. | Add `cargo audit`; a scheduled dependency update; move off the removed modules before moving past 3.11; update Vitest. |
| R10 | **The project folder has no schema version for most files.** | A future change to a file's shape must handle every older project. | Readers tolerate missing keys; `.pulseframe` documents carry a format version. | A version field in `project.json` and a tested migration path. |

## 11.2 Technical debt

| Item | Detail |
|---|---|
| Styles | 11 CSS files and about 320 inline `style={{}}`; some rules override earlier ones by order. Move to tokens and components screen by screen. |
| Indentation | The bodies of the dialogs migrated to `Sheet` in 1.53 are indented two spaces deeper than needed. |
| Hand-written engine glue | 84 `TODO`/`FIXME`/`HACK` markers across the code. |
| Long inline lists | The command palette and the rail registry in `Studio.tsx` are long literals; a table-driven definition would be shorter. |
| Dynamic import warning | `@tauri-apps/api/window` is imported both statically and dynamically, so the dynamic import does not split anything (a build warning). |
| Documentation drift | `docs/PLAN.md` still lists the original decisions (SQLite, PyInstaller); this folder is the source of truth, PLAN.md is history. |
| Test time | The full engine suite takes about nine minutes. |
| Screenshots in the guide | Made with sample data by `scripts/docshots.mjs`; they must be retaken when a screen changes (the scripts need updating with the layout). |
