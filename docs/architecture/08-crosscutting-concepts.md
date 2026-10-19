# 8. Cross-cutting concepts

Rules that apply in every part of the system.

## 8.1 The project: data and persistence

A project is a folder. `project.json` makes it a project (the shell refuses any folder without it); a small `<Title>.pulseframe` document file beside it makes it double-clickable.

| What | Files and folders |
|---|---|
| Identity and settings | `project.json` (title, song, aspect ratio, quality, look, onboarding stage, budget and mode) |
| The song | the audio file; `songmap.json` (tempo, beats, sections, energy, lyrics with timing); `stems/` |
| The plan | `production.json` (what the Producer or script import made) and `directed.json` (what the Director made from it): scenes and shots, each a *Shot Contract* |
| Choices per shot | `shots.json` (locks, framing), `keyframes.json` (the approved keyframe per shot), `endframes.json`, `choreography.json`, `camera.json`, `dialogue.json`, `sound.json`, `compose.json`, `overlays.json`, `captions.json` |
| Work in flight | `jobs.json` (every render, with its state, price estimate and provider id), `cache/` (rebuildable) |
| Results | `generations/` (every take, kept), `media/`, `assets/` (references), `exports/` (finished films and their reports) |
| Safety nets | `backups/`, a trash folder for clean-up, `versions/` (named snapshots of the cut), `agent/` (the agent log and proposals) |

Rules:

1. **Whole or not at all.** A file is written to a temporary name and renamed into place (`write_json` in the shell; the same idea in the engine), so a crash never leaves a half-written plan.
2. **One writer.** `projectlock.py` allows one writer per project across processes, so the renderer, an export and a screen never write the same file at once.
3. **Never replace what the person chose.** Renders are versions; the approved take is never overwritten (REQ-03); clean-up moves to the trash and only emptying it deletes (REQ-05).
4. **Undo where it matters.** Layers, lighting and several shot choices keep an undo history; named *versions* of the whole cut can be compared and restored; backups are taken automatically and can restore an earlier state.
5. **Readable and portable.** Everything is plain JSON or media; `packer.py` packs a project into one `.pulse` file and unpacks it on another computer.
6. **Names from outside are never trusted.** A shot id typed in the app, written by a language model or read from an imported package goes through `safe.py` before it becomes part of a path.

## 8.2 Cost control

Spending is controlled in layers (strategy S3): the UI shows a price and asks (`ask()` for questions, the Render confirmation sheet for batches); the shell refuses a paid batch without a one-use confirmation token (`confirm_spend`, bound to the batch, two minutes); the engine's routing mode and project budget refuse a batch that is not allowed, and a hard ceiling (`BATCH_MAX_SHOTS` 120, `BATCH_MAX_USD` $250 in `routing.py`) refuses an oversized one whatever the budget; blank-prompt and locked shots are skipped; a job is written before the billable call and is never re-sent after an interruption. Prices come from the provider's published price list where there is one, from what a provider actually charged before, from a starting figure, or from a stated assumption, and the screen says which. Provider balances and the project's total spend are shown in the Studio. Everything free (own media, layers, captions, export, checks) runs without a key or a network.

## 8.3 Concurrency and long-running work

- Each engine job is its own process; the UI never blocks on one. Progress arrives as `engine-progress` events.
- Renders run in a background worker per project (`ensure_renderer` in the shell): it drives every queued or in-flight job, including ones left running when the app was closed, then exits. It writes `cache/render.lock` every few seconds; a worker silent for two minutes is considered stuck and a fresh one is started (the engine makes sure a job one worker took is not sent by the other).
- On reopening a project, in-flight jobs are polled and finished takes downloaded; nothing is resubmitted without the person.
- Overnight mode (`overnight.py`) runs keyframes, videos and the export in sequence on ComfyUI.

## 8.4 Errors

- The engine ends a failed job with `{"event":"error","message":...}` in one plain sentence (REQ-07); if there is none the shell returns the last lines of stderr.
- In the UI every failure goes through `errorText()` (`src/api.ts`). A message from the engine or a provider is shown as it is. A fault in the program itself (a `TypeError`, say) is shown as "Something unexpected happened on this screen. Your project is safe..." and the technical text goes to the console.
- A screen that crashes is replaced by `ErrorBoundary`: a calm message, *Reload*, and *Copy error details* (the technical text, behind a fold). The project is never at risk because every change is already on disk.
- A failed render offers a cheaper model; nothing is retried at the person's cost without a click.

## 8.5 Security

Summary; the full review with findings is [SECURITY_REVIEW.md](../SECURITY_REVIEW.md).

- **Keys:** the credential store only. The shell reads a key to put it in the environment of the single engine process that needs it; keys are not written to projects, logs or settings.
- **The web view:** a strict content security policy (own scripts only, no `object`, no frames, forms disabled, connections only to the shell's IPC). The UI has no network access of its own.
- **The shell as gatekeeper:** the engine can only be asked for named jobs; actions that pass through a command are checked against a list (for example the library actions), a project path must contain `project.json`, sizes and names are validated before a process is started.
- **Hostile input:** names that come from outside go through `safe.py`; imported packages and scripts are parsed defensively; downloads are checked against a SHA-256 before use; the update check follows only HTTPS to `api.github.com`.
- **Agents:** one project per agent, propose-only by default, no keys, renders are requests with a price; the HTTP server listens on `127.0.0.1` only, needs a 256-bit bearer token, refuses any request with an `Origin` or another host name, and is read-and-propose only.
- **Supply chain:** dependencies are pinned; CI runs `npm audit`, `pip-audit` and `bandit`.

## 8.6 The user interface

- **One path.** The Golden Path strip (Song, Plan, References, Keyframes, Video, Export) shows where the film is; `primaryAction.ts` turns it into the one orange button; `railTools.ts` shows only the tools of the current step.
- **Progressive disclosure.** Advanced panels are folds (`Fold.tsx`, native `details`), remembered per person; Director Mode shows every model input; the command palette (`Ctrl+Shift+P`) reaches everything.
- **One dialog.** Every sheet is a `Sheet`: modal, Escape, backdrop click, Tab kept inside, focus returned; a question asked from inside a sheet answers on Escape without closing the sheet under it.
- **Plain words.** Prices before spending; status words a person would say; no raw error text.
- **Loading.** Screens other than Home are loaded when first opened, so the first paint needs about 300 KB of code.
- **State.** Local to components; per-person conveniences in `localStorage`, always optional.

## 8.7 Accessibility

Controls have names and roles; dialogs are modal with managed focus; tabs follow the arrow-key pattern; focus is always visible (a base rule in `src/focus.css`); the interface scales from 90% to 250%. An automated scan (axe-core, WCAG 2.1 A and AA) runs on every screen in CI and fails on any serious or critical finding (section 10). A person using a screen reader should still try the product: the scan cannot judge reading order or whether a label makes sense.

## 8.8 Testing

Described in [TESTING.md](../TESTING.md): engine tests by kind (unit, integration, end to end, regression, acceptance, security), screen tests in four layers (unit and markup, component with a DOM, browser, accessibility), and checks outside the suites (security scans, the UI audit script, a dress rehearsal on a real project).

## 8.9 Configuration

- Per project: `project.json` (mode, budget, look, quality...).
- Per computer: keys (credential store), the AI brain choice, ComfyUI address and workflows, interface size (all through *Settings*).
- Per person in the web view: open folds, last tab, last export folder (`localStorage`).
- No environment variables or configuration files need editing by a user. Model names and prices are data (manifests), not code.

## 8.10 Diagnostics and logging

There is no telemetry and no crash reporting that leaves the computer. What exists is local: the agent's `agent/log.jsonl`; the export's `.report.json` and `export_report.json`; the provider health check (a free sign-in and balance check per provider); the per-shot history; the console. A support request today means asking the person for these files (section 11, R6).

## 8.11 Performance and caching

Rendering and encoding dominate; the UI does little work. The export keeps encoded pieces by content in `cache/export/` and rebuilds only what changed. Analysis uses the GPU when there is one. UI start-up is kept small by loading screens on demand. Long lists use thumbnails made once.

## 8.12 Extending the system

- **A new model:** add or import a capability manifest; Director Mode shows its inputs without a new screen.
- **A new provider:** an adapter in `render.py` (compile a contract, submit, poll, download, price), a family entry in `router.py`, a key entry in the shell's `provider_env` and in `Settings.tsx`.
- **A new screen or tool:** a component built on `Sheet`; a command in `lib.rs` if it needs the engine; a function in `api.ts`; an entry in `railTools.ts` and the command palette; tests at the layers that apply.
- **Production packages:** the PULSEFRAME Producer format has JSON schemas in `docs/` and an importer.
- **Agent tools:** typed tools in `agentapi.py`, each with a tier (read, local, write, spend).
