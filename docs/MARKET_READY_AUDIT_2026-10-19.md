# Market-readiness audit (1.52.7), 2026-10-19

Method: static measurement of the repo, type check, the frontend and engine test suites, a read of the app shell, Home and the Studio rail. The app was not launched and no screen was reviewed visually; the UX points below come from the code and the changelog and need confirming in the running app.

## Health

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `vitest` | 62 files, 497 tests pass |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `pytest` (engine) | 808 passed, 3 skipped, **1 failed** before the remaining tests were run (see below) |
| `npm run audit:ui` | not run: needs `npm run dev` first |
| CI | `build.yml`: full gate (see architecture finding 4) |

Failing test: `tests/test_integrity.py::test_a_split_keeps_every_word_in_order_and_the_clock`. The split's first beat does not equal the first sentence from `I.sentences(TEXT)`; the text contains an em dash, and the changelog shows em dashes mangled to `â€”`, so an encoding or sentence-splitting difference on Windows is the first suspect. Not yet diagnosed.

## Size

- Frontend: 199 TS/TSX files, about 20.8k lines. Biggest: `Studio.tsx` 1340, `Wizard.tsx` 917, `api.ts` 512.
- Engine: 110 Python files, about 28.9k lines. `render.py` is 2823 lines.
- Shell: `src-tauri/src/lib.rs` is one file of about 2.6k lines with 120 Tauri commands.
- CSS: `styles.css` 1617 lines plus ten more files; 317 inline `style={{}}` uses.
- 84 TODO/FIXME/HACK markers.

## Architecture findings

1. **No shared state layer.** Navigation is a `useState` view union in `App.tsx`; `Studio.tsx` holds 76 `useState` calls and opens dozens of sheets from booleans. This is the main maintainability and bug risk. Move to a small store (one project store plus a UI store for open panels) and split Studio into feature modules.
2. **`render.py` (2.8k lines) and `lib.rs` (2.6k lines)** each mix many concerns. Split `lib.rs` by command group (project, engine, keys, export, agents) and `render.py` by provider and by stage.
3. **Heavy engine.** A pinned Python environment (torch, demucs, whisper, librosa, numba) installed on first run is about 2 to 3 GB. It is the largest onboarding cost and a support risk (GPU, drivers, antivirus, disk). Options: lazy-install per feature, a prebuilt signed sidecar, or moving analysis to a smaller model set.
4. **CI (corrected after a closer read of `build.yml`):** the gate already runs `tsc`, `vitest`, `npm audit`, `cargo test`, the engine tests by marker on Windows and macOS, bandit and pip-audit, a macOS bundle build and the installers. Added on 2026-10-19: `cargo clippy -D warnings`. Still missing: `cargo audit`, and the Rust shell has few tests.
5. **Project file migrations:** confirm there is a schema version and tested upgrade path before real users hold projects.

## Commercial gaps (nothing found in the repo)

- No licensing or activation.
- No crash reporting or opt-in telemetry.
- No real auto-updater: `Updates.tsx` checks GitHub and links to the releases page; a day-one install base needs signed in-app updates (Tauri updater plugin is not in `Cargo.toml`).
- Windows only; the config already has macOS bundle bits (`icon.icns`, keychain feature) but no mac build in CI.
- Code signing is scripted (`sign.ps1`, `docs/CODE_SIGNING.md`) but needs a real certificate.
- License file is "all rights reserved"; no EULA covering AI output, song rights and provider terms.

## UX findings (from code; confirm in the app)

What is already good: a built-in sample project that costs nothing, a first-run wizard, "Direct my video" autopilot, price shown before spending, backups and a first-run engine setup screen.

What to fix:
1. **Too many doors.** Home offers New Project, Create from song, Open, Import, Make a song, New show, Sample and Documentation at once; the Studio rail still carries about 20 tools under Plan and Polish. A new user cannot tell the golden path from the options.
2. **Planning tools are disabled until a plan exists.** Nine buttons show "Needs a shot plan first". Hide them until then rather than showing greyed buttons.
3. **Documentation is one 162 KB file.** Replace with in-context help, short videos and a searchable help site.
4. **Visual consistency.** Eleven CSS files and 317 inline styles suggest no single design system. Define tokens and a small component set, then migrate screen by screen.
5. **Copy and encoding.** Mojibake (`â€¦`) appears in the changelog and a "Choose another style…" button was fixed in 1.52.2; run an encoding pass over UI strings.
6. **Accessibility and scaling:** keyboard order, focus rings (`focus.css` is 6 lines), contrast, and the `uiScale` setting need an audit.

## Recommended order

1. Diagnose the failing engine test; add the CI test gate.
2. Run `npm run audit:ui` and review each screen in the running app.
3. Decide the golden path and hide everything else behind progressive disclosure.
4. Introduce the state store and split `Studio.tsx` behind the existing tests.
5. Reduce the engine download or make it feature-on-demand.
6. Add licensing, updater, crash reporting (opt-in), EULA and a signing certificate.
7. Private beta with 20 to 50 AI filmmakers and indie music-video directors.

## Live review, first pass (dev preview with `?mock`)

Engine suite, full run: 2150 passed, 4 skipped, 0 failed (after the test fix).

Seen in the browser (Home, then the Studio of the mock project "Exit Plan"):
- **Home is clean and strong.** One headline, one drop zone, two buttons (Create from song, New Project), a sample-project link, secondary actions in a quiet row, recent projects. This is the right shape; the eight entry points are visually ranked, not equal.
- **Studio has a real path bar** (Song, Plan, References, Keyframes, Video, Export) with a first-run tour and a Simple / Director Mode switch. This is the golden path the audit asked for; it already exists. The work is to make Simple the default view of everything else, not to invent it.
- **Density is the problem, not structure.** At 1440 wide the top bar carries the project name, mode switch, queue status, "My media", "More", the main action, the path bar, a second action, a help button and a fullscreen button; the right panel and the timeline add Layers, Add layer, + Shot, + Layer, Fit, Compact, and a "7 shots may need attention" notice. Needs a hierarchy pass (one primary action per step; move the rest into menus).
- **Loading cost.** `Help.tsx` imports the whole 162 KB guide and about 50 PNG screenshots eagerly, and `App.tsx` imports every screen up front, so the first page needs about 170 module requests in dev (the first load took over a minute on this machine) and everything is in the main production chunk. Lazy-load the guide, its images and the heavy screens (Studio, Show, Produce, Wizard).
- Not yet reviewed: Wizard, Analysis, Export, Settings, Director Mode, narrow widths, keyboard use, contrast. `npm run audit:ui` (scripted, needs the dev server) has not been run.

## Startup bundle (done 2026-10-19)

Every screen except Home is now loaded when it is first opened (`React.lazy` in `App.tsx`), and the guide with its 52 pictures loads only when Help is opened. The two path helpers the shell needs (`showDirOf`, `isProducerPackage`) moved to `src/paths.ts` and are re-exported from their old files.

| | Before | After |
|---|---|---|
| JavaScript needed at startup | one 1,254 KB chunk (381 KB gzip) | about 300 KB (entry 44 KB + shared 212 KB + small chunks) |
| CSS needed at startup | 242 KB | 178 KB (Studio, Wizard and Board styles load with their screens) |
| Dev-server requests on first load | about 170 | 49 |
| Studio | in the first chunk | its own 450 KB chunk (126 KB gzip), loaded on opening a project |
| Guide | in the first chunk | its own 174 KB chunk (64 KB gzip), loaded on F1 / Documentation |

Installer size is unchanged (the 8.5 MB of guide pictures still ship, so the guide works offline). Next candidates: compress or downscale those PNGs (largest is 800 KB), and split `ask-*.js` (212 KB, shared code including React).

## Assets and scripted UI audit (done 2026-10-19)

- Guide screenshots: 9.2 MB to 3.2 MB (2x captures scaled to 1600 px, optimised 256-colour PNGs); the built `dist` went from 11.1 MB to 5.6 MB. Note: regenerating the pictures with `scripts/docshots` writes full-size files again; run a shrink pass afterwards (the script used is not in the repo yet).
- `npm run audit:ui` (every scene at 1000 and 560 px): one finding, seven overflows in the Review sheet at 560 px (issue text and the action buttons ran past the panel). Fixed in `polish.css` (action row wraps, text may break); the audit now reports nothing.
- Still to review by eye: Wizard, Export, Settings, Director Mode, keyboard order, contrast.
