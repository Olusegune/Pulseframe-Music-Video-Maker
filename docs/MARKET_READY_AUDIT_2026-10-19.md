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
| CSS needed at startup | 242 KB | 243 KB (all of it, see the correction below) |
| Dev-server requests on first load | about 170 | 49 |
| Studio | in the first chunk | its own 450 KB chunk (126 KB gzip), loaded on opening a project |
| Guide | in the first chunk | its own 174 KB chunk (64 KB gzip), loaded on F1 / Documentation |

Installer size is unchanged (the 8.5 MB of guide pictures still ship, so the guide works offline). Next candidates: compress or downscale those PNGs (largest is 800 KB), and split `ask-*.js` (212 KB, shared code including React).

## Assets and scripted UI audit (done 2026-10-19)

- Guide screenshots: 9.2 MB to 3.2 MB (2x captures scaled to 1600 px, optimised 256-colour PNGs); the built `dist` went from 11.1 MB to 5.6 MB. Note: regenerating the pictures with `scripts/docshots` writes full-size files again; run a shrink pass afterwards (the script used is not in the repo yet).
- `npm run audit:ui` (every scene at 1000 and 560 px): one finding, seven overflows in the Review sheet at 560 px (issue text and the action buttons ran past the panel). Fixed in `polish.css` (action row wraps, text may break); the audit now reports nothing.
- Still to review by eye: Wizard, Export, Settings, Director Mode, keyboard order, contrast.

## Live review: Wizard, Settings, Export, Director Mode, keyboard, contrast (2026-10-19)

Method: the app in the browser preview with mock data at 1440x900, clicking through each screen, plus measurements run in the page. The Wizard needed a few backend answers stubbed from the browser console (file picker, audio probe, lyrics file), so Wizard checks are of the screens, not of real analysis.

### What is already good
- **Wizard:** six numbered steps with a progress dot row, Back, Skip this step, "Quick start", the song step shows the waveform and a project title, and a Production Review summarises everything before the work starts. Copy is plain and the pictures are strong.
- **Export:** one grid of 11 format presets with sizes, a clear draft warning ("2 of 70 shots have a take"), one primary button.
- **Keyboard:** 128 focusable controls in the Studio, none unnamed, no positive tabindex, and `focus.css` gives every control a visible ring unless it sets its own.
- **Contrast:** 163 text elements measured, none fail except two false alarms (dark text on the orange gradient buttons, which my check cannot see).
- **Crash handling:** when a mock answer was missing, the app showed "Something went wrong... your project is safe" with Reload and Copy details instead of a blank screen.

### Fix list, most valuable first
1. **Every dialog is hand-built (about 50 copies of `<div class="sheet" role="dialog">`).** Only one has `aria-modal`; about 14 files handle Escape; none trap or return focus. Observed: the Export dialog does not close on Escape, and focus stays on the page behind it. Build one `Sheet` component (Escape, focus trap, focus return, `aria-modal`, labelled title, backdrop click) and move the sheets onto it. Biggest quality and accessibility win in the app.
2. **First-run tour hint floats over dialogs.** The "This bar is your path" tooltip stays on top of the Export dialog and covers the presets. Hide the tour while any dialog is open (or show it only on the main screen).
3. **Director Mode squeezes the queue chip.** At 1440 wide the "2 rendering, 1 waiting" chip is 76 px wide and 90 px tall, with its text stacked over five lines. Give the chip a minimum width / `white-space: nowrap`, or collapse it to a count when the bar is full.
4. **Wizard review: the three ways to start are below the fold.** "Direct my video", "Create the production with AI" and "Open Director Mode" sit at 968 to 1166 px on a 900 px window, under nine summary cards and the render-mode row. The decision the whole wizard leads to needs a pinned footer (or move the summary into a collapsible).
5. **Render-mode cards do not show which is selected.** Free / Cheapest / Balanced / Premium are buttons with no pressed state, so neither sighted nor screen-reader users can tell the current choice; "Recommended" is only in the paragraph. Use radio semantics, a visible selected style and a "Recommended" badge.
6. **Settings is one 2,200 px modal titled "Connections"** holding six API keys, interface size, AI brain, ComfyUI, provider health, local models, model downloads and updates. Split into tabs (Accounts, AI brain, This computer, Updates), say how many keys a beginner needs ("one is enough: ..."), and rename the dialog "Settings". Also, the dialog background is translucent enough that the Home screen shows through behind it; raise the opacity or blur.
7. **Raw error text reaches users.** Provider health showed "TypeError: Cannot read properties of null (reading 'providers')" when the answer was empty (the mock caused it, but a real empty answer would too). Guard the result and show a friendly "could not check, try again". Same family: `Wizard.tsx` assumes file text is never null.
8. **Export has no output details.** No destination folder, file name, duration or estimated size before pressing Export; 11 presets with no "recommended for" labels (YouTube, TikTok...) beyond the names.
9. **Small type.** 41 of 163 text elements are 10 to 11 px (labels, chips, timeline). Raise the floor to 12 px and let the 100% to 250% interface scale do the rest.
10. **No skip link / landmarks.** The 10 rail buttons come first in tab order, before the top bar and the picture. Add a "Skip to the video" link and `main`/`nav` landmarks.
11. **Smaller:** `.wiz-back:focus-visible { outline: none }` (check it has another visible style); inline styles (317) and `!important`-style overrides across 11 CSS files should move to tokens; the Wizard review "Edit" links are underlined text rather than buttons.

Not reviewed: Show view, Produce (Create from song), Analysis, the many Studio sheets (most are covered by `audit:ui` for overflow and unnamed controls), real-device scaling above 100%.

Correction to the startup table: the first lazy-loading pass let `wizard.css` and four other shared stylesheets load only with the screen that imported them. `wizard.css` also styles the Studio's top bar, so the Studio's queue chip lost its `nowrap` (this was the "squeezed chip" seen in the Director Mode review: a regression from the lazy loading, not an original bug). The five stylesheets are now imported in `App.tsx`, ahead of `styles.css`, in the order the app always had; the JavaScript split is unchanged.

## Fixes done from the review list (2026-10-19)

1. **One dialog component.** `src/Sheet.tsx`: `aria-modal`, a label, Escape and backdrop click dismiss only the topmost dialog, Tab stays inside, focus goes to the dialog on opening and returns to the control that opened it, a form variant, and a `dismiss` that can be withheld while something is busy. 57 sheets across 38 files moved onto it (the Export, Settings, Help, Render and every Studio sheet), and `ask()` questions join the same stack so Escape answers the question and not the sheet under it. A test fails if a screen builds its own `sheet glass` panel again. Verified in the browser: 20 Tabs stayed inside Export, Escape closed it and focus went back to the Export button. Left as they were on purpose: the command palette and Director command (own arrow-key handling), the intro tour, picture lightboxes.
2. **Tour hint over dialogs:** hidden while any dialog is open (`polish.css`).
3. **Queue chip squeezed in Director Mode:** fixed by the stylesheet correction above (167 x 32 px now).
4. **Wizard review:** the three ways to start are pinned at the bottom in a row, visible without scrolling (top edge at 679 px on a 900 px window); the explanation moved into the header.
5. **Render-mode cards:** pressed state for assistive tech, a "Chosen" marker, a "Recommended" badge on Balanced, and a line when nothing is chosen yet.

Cosmetic follow-up: the bodies of the migrated sheets are indented two spaces deeper than needed.

## Settings (done 2026-10-19)

Settings is now four tabs: **Accounts** (keys, grouped as "to make pictures and video / to plan and direct your film / optional", with a "How many keys do you need?" note and two live lines showing what is covered), **AI brain**, **This computer** (interface size, ComfyUI, models on this computer) and **Updates**. The dialog is called Settings (it was "Connections"), always opens on Accounts, and the tabs work with the arrow keys. The tallest tab is 1,400 px instead of one 2,234 px column; the AI brain and Updates tabs fit without scrolling.

Beginner guidance, as written in the app: most people need two keys, one for pictures and video (Kie.ai is the usual first choice) and one for the AI that plans the film (OpenRouter costs little, OpenAI costs the most); one Google Gemini key can do both; ElevenLabs is only for voices and songs; with ComfyUI and a free AI on this computer you need none.

The backdrop: the "see-through" dialog in the earlier review was the preview tool pausing the fade-in animation; the panel was already 97% opaque. Settings now uses a darker backdrop (90%, more blur) and a fully opaque panel anyway. The guide (`GETTING_STARTED.md`) and the AI-brain hints that said "Connections above" now point to the tabs.

## Export details and friendly errors (done 2026-10-19)

- **Export now shows what it will make before you press the button:** the folder (the project's `exports` folder, with a Show folder link), the file name as the engine will build it ("Exit Plan - Cinema - date time (draft).mp4"; the date and time are added at the moment of export), the length (the song's, with the frame rate) and the size of the picture with a rough file-size range (for example "1920x804, about 58 MB to 140 MB (a rough guess)", from the pixel count, 24 fps and the quality the engine encodes at). Tests keep the frame rate and the file-name pattern equal to `export.py`.
- **Every format says what it is for** ("Best for TikTok, Reels and Shorts"...), and the one that matches the project's shape is marked recommended.
- **Choosing the folder and the file name (done afterwards):** `export.py` takes `--folder` (a full path) and `--name`; the Tauri command passes them on after checking them; Export has a **Choose...** button (remembered per project, with a way back to the project's folder) and a file-name box that shows what the name will become. A typed name is cleaned (letters, numbers, spaces, - _ ( ); no path, no reserved Windows names, no .mp4 doubling), and a name already taken gets ` (2)`, ` (3)`: an export never replaces a file. 25 engine tests (including a real ffmpeg export into another folder), a Rust test for the argument check and a screen test sharing the same cases keep the three in step.
- **Friendly errors:** a fault in the program (TypeError, ReferenceError...) now reaches the screen only as "Something unexpected happened on this screen. Your project is safe. Try again..."; the technical text goes to the console. The same holds for a fault that was turned into text on its way (`String(e)`). The Provider health check showed a raw "TypeError: Cannot read properties of null (reading 'providers')" when the engine answered with nothing; it now shows an empty list or a plain message, and the two other places that read the same kind of answer, and the lyrics file reader, tolerate an empty answer.

## A calmer Studio top bar and timeline (proposal and what was built, 2026-10-19)

**The problem.** At 1440 px the top bar showed up to ten controls at once (mode switch, overnight chip, queue chip, route chip, My media, Ask the Director, Autopilot, Approve keyframes, Select & review, Render N shots, Direct My Video, three icon toggles), with a second orange button in the path strip underneath. Which one was "the" next step was a guess, and on a narrow window a measuring hook folded some of them into a More menu at unpredictable moments. The timeline header had two add buttons, a legend, a notice and four view controls.

**The rule.** One orange button, always in the same place, that is the next step on the golden path; everything else in one menu.

| State | The orange button |
|---|---|
| shots are only the song's own cut | Direct My Video |
| next step: keyframes | Generate all keyframes |
| next step: video, key connected | Render N shots (or "all") |
| next step: video, no key | Connect a renderer (opens Settings) |
| everything rendered or rendering | Export video |

**Built.**
- `src/primaryAction.ts` (pure, 7 tests) picks the button from the golden path's next step; `Studio.tsx` uses it. The path strip no longer has its own "Generate all keyframes" button, so there is one orange button on screen.
- **Actions menu** replaces My media and More and holds, in groups: Ask the Director; Make the film (Autopilot, Select & review, Approve N keyframes, Render N shots, Direct again); Your own media (Add images and clips, Insert a frame, Moving stills); While you sleep (Render overnight). Each item says what it does in one line. It closes with Escape or a click elsewhere (it used to close when the mouse left it).
- **Top bar now:** title, Simple / Director Mode, the render-queue chip when something is rendering, the route and spend chip, Actions, the orange button, three icon toggles. The fold-into-More behaviour is gone because nothing needs folding; at the narrowest window (1100 px) the label type tightens and the full-screen icon hides (F still works) and the bar no longer overflows.
- **Timeline header:** one "+ Add" menu (Shot, then Text, Picture, Icon, Shape, Colour tint) instead of + Shot and + Layer; the colour legend moved into the title's tooltip. Zoom and Compact stay.
- Guide text updated for the new names. The Studio screenshot in the guide (`docs/img/studio.png`) still shows the old bar and should be retaken.

**Not done:** the left rail (Plan and Polish groups, nine buttons that are disabled until a plan exists) and the inspector tabs are untouched; both are the next place to simplify.

## A shorter left rail (done 2026-10-19)

**Before:** sixteen tool buttons in two folds (Plan, Polish), nine of them greyed out until a plan existed, plus Check, Review, Export and Settings that were also greyed out. A new project showed about 24 buttons, most of them unusable.

**Now** (`src/railTools.ts`, pure, 7 tests): the rail shows the tools of the step the film is at, and nothing that cannot work yet.

| Step (the golden path's next step) | Shown on the rail | Everything else |
|---|---|---|
| no plan yet | Directions, Art style | nothing (the rest need a plan) |
| plan | Directions, Art style | under More |
| keyframes | Art style, Scenes, Acting, Continuity, Lighting | under More |
| video | Integrity, Supervisor, Model plans | under More |
| export | Supervisor, Layers, Colour match, Clean up | under More |

- A caption above the tools names the step. Voices or Dance move up to the rail when the free-prep guide recommends them. Check, Review and Export appear once there is a plan; Settings is always there.
- **More** opens a list beside the rail instead of growing it, so the buttons at the bottom never move; Escape, a click elsewhere or choosing a tool closes it. Every tool is also in the command palette, wherever the rail puts it.
- Result on the keyframes step: 15 rail items instead of 24, none greyed out. The rail stays the same height with More open.
- Not done: the rail does not yet let a person pin a favourite tool, and the inspector's four tabs (Shot, Keyframe, Video, Media) are untouched.

## Home screen (done 2026-10-19, 1.53.1; from a screenshot of the installed 1.52.7 app)

What the screenshot showed: two near-identical orange buttons (*Create from song*, *New Project*) needing a paragraph to explain them; three more ways to start in small blue underlined links; recent projects pushed to the fold under a 700 px hero, with uneven cards (titles on up to three lines, a stale "Listening..." state) and no way back to the last project in one click; and a bright white native menu bar (File, View, Direct, Help) across the dark window.

Done: one primary tile and one secondary tile that say what each does; the drop area is a button; the free sample is a visible button; a *Continue where you left off* card for the latest project (state, when, next step); uniform cards with a status dot and "Today / Yesterday / N days ago"; "Song not mapped yet" instead of "Listening...". Tested with a pure module (`homeInfo.ts`, 6 tests) and checked in the browser for a new user and for a user with six projects.

Not done: **the white menu bar.** It is the Windows native menu (muda 0.19, tao 0.35, Tauri 2.11) and does not follow the dark window. Options: (a) try `set_theme(Dark)` at runtime and look at the real window (cheap, uncertain); (b) hide the native bar and put File / View / Direct / Help in the app's own top bar (reliable, a day of work: the shortcuts have to be wired too); (c) leave it. I could not check any of these without seeing the real window.

**Update (1.53.2): the menu bar is now dark.** The fix was `dark_chrome` in `src-tauri/src/lib.rs`: before the main window is first shown it asks for the dark theme explicitly and takes the menu off and puts it back, so Windows paints it again. Confirmed in the real window on Windows. Not checked on macOS (the menu lives in the system bar there, so it should not apply).

## The inspector (done 2026-10-19, 1.53.3)

**Looked at, in the running app (mock project, Director Mode on and off):**

| Part | Before | Problem |
|---|---|---|
| Project panel (nothing selected) | 1,417 px of content in a 524 px window | a 7-row facts table (one row, "Renderer: Auto", is always the same), the materials checklist, six pickers, "Look" twice, then Story, Cast and Director notes, all open |
| Shot tab | about 2,160 px, 23 controls | read-only facts, then five Director-only blocks (set and continuity, visual description, dropped beats, script source, scene notes) always open in Director Mode; a constant "Renderer: Auto" chip |
| Keyframe tab | 928 px | fine: one picture, one docked action |
| Compose tab | 1,961 px | left alone: it is its own render path with its own docked button |
| Video tab | 2,700 px | already folds its advanced parts |
| Media tab | 472 px, one panel | a whole tab for one rarely-used section |

**Done:** a shared `Fold` (remembers open/closed; 2 tests). Project panel: a title and one-line summary, the materials checklist and the look stay visible, *Frame & quality* (hint: shape and quality) and *Story and cast* (one merged section, the duplicate Look text removed) are folded, *Director notes* folded in Director Mode: 1,417 px down to 684 px. Shot tab: the five Director-only blocks are one fold. Media: moved into the Video tab as the fold *Your own picture or clip*, so a shot has four tabs (Shot, Keyframe, Compose, Video). The constant "Renderer" row and chip are gone. Guide text updated.

**Not done:** Compose and Video are still long; merging Compose's start/end frames into Video would put two render buttons in one tab, which needs a redesign of the docked action, not a fold. The Shot tab's camera, acting and "face, eyes, hands, breath" panels are already folded when untouched.

## Documentation (done 2026-10-19, 1.53.4)

The guide (`docs/GETTING_STARTED.md`, also shown inside the app) and its pictures now match 1.53.3. Retaken from the app with sample data (`scripts/docshots.mjs`): home (first visit), studio, palette, shortcuts, notimeline, lanes, layers, openrouter, localai, comfyinstall. New: home-returning, settings, settings-computer, actions, rail-more, project, inspector-shot, and export-output (from the tall harness scene, so the whole Export sheet shows). The Export pictures export-validator and export-complete-shots were retaken from the harness scene, which now passes the project title and length.

Text added or changed: Home (first visit, and with projects), the Settings tabs and the key guide, the Studio's top bar, Actions menu, rail, More and inspector, Export's folder and file name, and the places that said "Media tab", "My media", "Select & review in the top bar" and "Settings ? ComfyUI".

The picture scripts needed three fixes because the layout moved: the rail helper opens More when a tool is not on the rail for the current step; the project is opened through the nearest button (the Continue card); and the Settings recipes click the right tab first. Remaining known gaps: the Wizard review and Settings AI brain tab have no picture of their own, and some older pictures were not retaken because nothing in them changed.
