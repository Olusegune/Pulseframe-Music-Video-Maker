# Testing PULSEFRAME

One command runs every kind of check and prints one table:

```
python scripts/test_all.py            # everything that is installed
python scripts/test_all.py --quick    # skip the slow engine types (integration, e2e)
```

Set `PF_PYTHON` to the Python that has the engine's requirements installed. A step whose tool is not installed is reported as **SKIPPED** with the reason, never as passed.

## The six kinds of test, and where each lives

Every engine test carries one or more markers (`analysis/pytest.ini`, assigned in `analysis/tests/conftest.py`). Run one kind with `python -m pytest -m <kind>` inside `analysis/`.

| Kind | What it proves | Where | Run |
|---|---|---|---|
| **Unit** | one function or small module in isolation: parsing, clamping, curves, naming, price maths | most `analysis/tests/test_*.py`; `src/__tests__/*.test.ts` (movement and keyframe curves, helpers) | `pytest -m unit`, `npx vitest run` |
| **Integration** | several parts together: real ffmpeg, files on disk, a fake provider or local server, a project folder | `test_keyframecheck` (pictures made on the fly: cast, noise, waxy skin, outliers, the export fixes), `test_render`, `test_overlays`, `test_shapes`, `test_keyframes`, `test_title_motion`, `test_customframe`, `test_cleanup`, `test_producer_*`, `test_show*`, … | `pytest -m integration` |
| **End to end** | a whole journey, from an audio file to a finished film, with the paid services stood in for | `test_e2e_journey.py` (audio → listen → shot plan → rendered take, own clip, moving still → clean-up and restore → inserted frame → layers with keyframes → export → the exported file's length, sound and pixels are checked), `test_create_from_song_flow.py` | `pytest -m e2e` |
| **Regression** | a bug that really happened stays fixed: video-model failures from real renders, file-in-use errors on Windows, shared temp names, readable crashes, document reading | `test_video_models`, `test_render`, `test_replace_retry`, `test_tmp_names`, `test_crash_report`, `test_doc_text`, `test_stills`, `test_prompt_dedupe`, `test_acting_defaults`, `test_lipsync_mode` | `pytest -m regression` |
| **Acceptance** | the promises made to the user, written as scenarios and traced to requirements in [ACCEPTANCE.md](ACCEPTANCE.md) | `test_acceptance.py`, `test_golden.py`, the two end-to-end files | `pytest -m acceptance` |
| **Security** | hostile input, unsafe paths, leaked secrets, unsafe commands, oversized files, and the shell's gatekeeping of the engine | `test_security.py`, `test_fonts.py`, `test_updates.py`; plus the scans below | `pytest -m security` |

The screen has its own tests (`npx vitest run`: the Golden Path strip, dialogs, takes, the keyframe editor, the icon set, the movement and keyframe formulas, the shortcut list, the command palette, the sound panel, the documentation viewer, error wording) and the app shell has Rust tests (`cargo test` in `src-tauri`).

## The screen: four layers (1.53)

The engine has the six kinds above. The screen (the React app in `src/`) has four, from the quickest to the most realistic. Each catches things the one before cannot.

| Layer | What it proves | Tool | Where | Run |
|---|---|---|---|---|
| **Unit and markup** | a pure function (price, wording, which tool a step needs) and the markup a component produces, without a browser | Vitest, `renderToStaticMarkup` | `src/__tests__/*.test.ts(x)` | `npx vitest run` |
| **Component** | a component *behaving*: a click, a key, focus, a dialog opening and closing, a form being filled, with the backend faked | Vitest + jsdom + Testing Library + user-event | `src/__tests__/component/*.dom.test.tsx` | `npm run test:components` |
| **Browser (end to end)** | whole screens working together in a real browser: Home to Studio, the top bar, the rail, the inspector, dialogs, Settings, the wizard, at 1440 and 1100 px | Playwright (Edge locally, Chromium in CI) | `e2e/*.spec.ts` | `npm run test:e2e` |
| **Accessibility** | no serious or critical WCAG 2.1 A/AA problem on Home, the Studio, its menus, every Settings tab, Export and the wizard | axe-core through Playwright | `e2e/a11y.spec.ts`, `e2e/wizard.spec.ts` | `npm run test:a11y` |

How they are put together:

- A component test says `// @vitest-environment jsdom` at the top; the other Vitest tests run in plain Node. The backend is faked with `src/__tests__/component/backend.ts` (`fake.on("key_status", () => ...)`; a command nobody answered returns `null`, like an engine with nothing to say). Slow or separate panels are replaced with a stub (`vi.mock("../../Routing", ...)`).
- The browser tests run against the app's preview (`npm run dev`, opened with `?mock`: sample data, no engine, nothing sent anywhere). Playwright starts the preview itself, or reuses one that is running. Animations are switched off in the tests. The helpers in `e2e/helpers.ts` open the Studio, put a project list in front of the engine's answer, and select a shot. A screen that is loaded on first opening needs a wait for it, not a pause.
- A browser test does what a person does (`getByRole`, labels, keys), not what the markup happens to be, so the same tests are also a check that the controls have names. An accessibility test that fails prints the rule, the severity and the selector of each element. No rule is switched off; if one ever is, `e2e/a11y.spec.ts` lists it with the reason.
- axe finds what a machine can find. It does not replace a person using a screen reader and the keyboard; the keyboard behaviour that matters (focus goes in, Tab stays in, Escape closes, focus returns) has its own tests in `sheet.dom.test.tsx` and `dialogs.spec.ts`.
- What the browser tests cannot see: the native window (its menu bar, the file and folder pickers, drag and drop from Explorer) and anything that needs the engine or a provider. Those are in "What cannot be tested from the command line" below.

CI runs all of it on every push: the `checks` job (types, Vitest including the component tests, Rust, audit) and the `browser` job (`npx playwright install --with-deps chromium`, then `npx playwright test`; the report is kept when it fails). `analysis/tests/test_ci_workflow.py` checks that the workflow file itself is valid YAML, because GitHub refuses a whole workflow for one bad line.

Bugs these layers found when they were added (and which stay fixed): a dialog and one nested in it that open in the same render were stacked the wrong way round (Escape closed the outer one); Home's drop area had an accessible name that did not contain its visible text; the wizard's drop zone was a button containing a button; the Interface size selector had no name; the More list claimed to be a menu without containing menu items; and the CI workflow had an unquoted step name that made the whole file invalid.

### Where the newest tests sit, by kind

| Kind | Engine (`analysis/tests`) | Screen (`src/__tests__`) |
|---|---|---|
| **Unit** | `test_shotsound_unit` (clamping, damaged files, layer rules, the loudness reading, the history file's shape; no ffmpeg) | `shortcuts.test.ts` (keys and modifiers), `palette.test.tsx` (matching and ranking), `errors.test.ts` (wording), `layers.test.tsx` (reduced motion) |
| **Integration** | `test_shotsound` (layers, levels, mix, preview, native scenes), `test_layer_undo`, `test_split_speech` (the real separator on synthesized speech; Windows only) | `shotsound.test.tsx` (the panel and Shift+M), `help.test.tsx` (pictures and keys in the guide) |
| **End to end** | `test_e2e_sound` (song, shots, a take with sound, keep, split, trim, preview, layers and undo, loudness; no render repeated) | the browser tests in `e2e/` drive the screens (see "The screen: four layers")|
| **Regression** | `test_regressions_sound` (the mono 3 dB loss, a pristine shot marked changed, temp names) | `shortcuts.test.ts` (Ctrl+R, Ctrl+A, Ctrl+Z are not letter shortcuts), `help.test.tsx` (a repeated block key), `shotsound.test.tsx` ("Back to how it was" only after a change) |
| **Acceptance** | `test_acceptance` `ACC13` to `ACC16` (REQ-13 to REQ-16) | the shortcut table in the guide matches the list (`shortcuts.test.ts`) |
| **Security** | `test_security_sound` (hostile ids and layer names, a settings file or history from another project, nothing written outside the project); the shell/engine checks in `test_security` cover the new `shot_sound` command | none |

### The Performance Director and Seedream 5.0 Pro

| Area | Engine (`analysis/tests`) | Screen (`src/__tests__`) |
|---|---|---|
| Seedream 5.0 Pro | `test_seedream_pro`: payloads checked against each provider's published limits, listed prices, Auto and the fallback rule, hostile reference addresses, and the existing Kie and fal adapters against **mocked** replies | `modelchoice.test.tsx` (route notes, Auto's pick) |
| Emotion map, profiles, beats | `test_performance_director`: cleaning of a damaged file, beats before, on and after a line, stillness and silence, the prompt text and its cap, price first, what you wrote kept, the "Exit Plan" scenario (no dancing) | `performancedirector.test.tsx` (helpers, tab list, rail place) |
| Kind of moment, controls, look rules | `test_performance_craft`: bounded settings, scope order, controls that change beats, the acting profile and the dance choice, modes, stylised looks | |
| Rehearsal, model fit | `test_rehearsal` (files stay inside the project, nothing queued), `test_video_fit` (schema fits and gaps, unknown stays unknown) | `performancedirector.test.tsx` (the rehearsal clock) |
| Acting findings | `test_performance_review` (each rule, technical or artistic, the Supervisor items) | |

These use stand-ins for the AI brain, the providers' schemas and prices; they prove PULSEFRAME's code. **No real Seedream, Kie.ai, fal.ai or ByteDance request has been made by any test**, so no route is marked proven. A real smoke test needs the owner's approval and a budget.

### Creative presets

| Area | Engine (`analysis/tests`) | Screen (`src/__tests__`) |
|---|---|---|
| Catalogue, settings, stacking, preview, apply, undo, suggestions, files | `test_presets`: every built-in preset valid and resolvable, only real settings, no dancing switched on, precedence, a preview that touches nothing, apply that leaves everything else alone, undo that respects later choices, energy before tempo in suggestions, hostile preset files, a damaged or newer record, the shell's aspect list kept in step, the command line | `presets.test.tsx` (colours, wording, the stack, filtering and search, the sheet, its place under More) |

### Timeline, transitions, lip-sync, dance and camera (1.15)

| Kind | Engine (`analysis/tests`) | Screen (`src/__tests__`) |
|---|---|---|
| **Unit** | `test_dance` (the beat line, the dance-ready rules), `test_looks` (the right look for each feeling, never over a choice), `test_lipsync_timing` (early/late/own sound on synthetic vocals), `test_lipsync_mode` (Auto and the explicit modes) | `lanes.test.tsx` (lane packing, drag, trim, snap, bars, the transition picker, the list matching the engine's), `looks.test.tsx`, `dance.test.tsx`, `testShot.test.ts`, `lipsync.test.tsx` |
| **Unit** (1.16) | `test_changes` (prompt sentences, every kind of change, a real project before and after switching modes or editing beats), `test_track` (counts per model, only real dollars, junk records, the sound check run once and limited), `test_planio` (the light plan reader behaves exactly like the rendering module's and does not load it) | `changes.test.tsx` (the since-last-take strip and the per-model line) |
| **Integration** | `test_transitions` (all 14 transitions on real red and blue clips: where each side of the picture is, exact length, a longer one still under way), `test_lipsync_timing` (real takes with and without sound) | none |
| **Regression** | `test_lipsync_mode` (the Seedance 2 first-frame and audio conflict), `test_transitions` (the cache key includes the length) | the shortcut table in the guide matches the list (`T`, `H`) |
| **Acceptance** | `test_acceptance` `ACC17` to `ACC19` (REQ-17 to REQ-19) | none |
| **Security** | `test_security_timeline` (junk and out-of-range layer times, unknown transition names and lengths, nothing from the caller reaching an ffmpeg filter, unreadable project files, junk shot ids) | none |

Each fix was checked by undoing it and watching its test fail: the wipe direction, a person's choice being overruled, the sign of the sound lag, Auto applying to wide shots, the off-beat rule and the transition length in the cache key.

### Looking at the real screens (QA by hand, with a script)

No test renders real pixels, so layout bugs (a button on top of another, a squeezed player, a name missing for a screen reader) are found by looking. `scripts/ui-audit.js` and `scripts/ui-audit2.js` (contrast, keyboard focus, language, duplicate ids, cut-off text) does the looking for you: open the Studio in the browser preview (`npm run dev`, `http://localhost:1420/?mock`), set the window to the app's smallest size (1100 x 700) and to a large one, paste the script, and read `window.__audit()`: page scrolling, controls with no accessible name, controls covered by another control, tiny controls. Do it again with the Layers panel open and on each sheet. `layout.test.ts` keeps the specific layout fixes from coming back (it reads the style rules).

### Models, upscaling, OpenRouter, styles and the rest (1.17)

| Kind | Engine (`analysis/tests`) | Screen (`src/__tests__`) |
|---|---|---|
| **Unit** | `test_modelinfo` (what each Kie model can see, clean text, recommended, new; pinned to all 56 audited picture models; the `image_input` and code-fence parsing bugs), `test_styleguard` (words that ask for a photograph, the style lock, never dropped), `test_upscale` (the request read from each tool's schema, keyframe and take, undo, failure, resume), `test_openrouter` (settings, client, price list, estimates), `test_review_fix` (a lip-sync model is refused for a shot) | `glyphs.test.tsx`, `upscale.test.tsx`, `reviewfix.test.tsx`, `supervisor.test.tsx`, `splash.test.ts`, `dancers.test.tsx` |
| **Regression** | `test_styleguard`, `test_review_fix`, `test_modelinfo` (Nano Banana's `image_input`, Kling 3.0's fenced docs), `test_golden` (a copied project is not "stale"), `test_routing` (Kie first) | `supervisor.test.tsx` (an empty answer no longer crashes the sheet) |
| **Security** | `test_upscale` (a keyframe path that leaves the project, junk factors, junk run files), `test_openrouter` (https only, the key never in the settings file) | `splash.test.ts` (the splash can only ask for what it is allowed to) |

Run for real, not in the test suite: `python -m pulseframe_analysis.model_audit kie --kind image` and `--kind video` read every Kie model's published schema and build the request PULSEFRAME would send for it. As of 1.17: 56 of 56 picture models and 61 of 61 video models pass; 25 picture models are text-only (listed as "blind").

The screen tests have no markers, so the table above is how they are classed.

### The production upgrade, 1.126 to 1.135 (where each part is tested)

| Part | Engine (`analysis/tests`) | Screen (`src/__tests__`, `e2e`) |
|---|---|---|
| Delivery and audio protection | `test_deliver` | `export-deliver.dom.test.tsx`, `export-output.dom.test.tsx`, `e2e/a11y.spec.ts` |
| Picture model lock and generation history | `test_modellock`, `test_agent_ledger_and_history` (history order, model changes, possible double charges, filters, damaged or missing `jobs.json`) | `modelpicker.dom.test.tsx`, `modelcompare.dom.test.tsx` |
| Art direction (Anime, 2D Cartoon, Stylized 3D) | `test_artdirection` | `artdirection.dom.test.tsx` |
| Pose pictures | `test_posepicture` | `posepicture.dom.test.tsx`, `shotrefs.dom.test.tsx` |
| Animation feel, walk and dance loops | `test_animationfeel` | `animationfeel.dom.test.tsx` |
| Restyle a take (price, files, both models) | `test_restyle` | `restyle.dom.test.tsx`, `spendgate.test.ts` |
| Visual DNA | `test_visualdna` | `proportionsart.dom.test.tsx` and the Art style browser tests |
| Video Director and capabilities | `test_videodirector`, `test_video_models` (every model's request checked against its own schema, offline) | `modeladvice.dom.test.tsx`, `newmodels.dom.test.tsx` |
| Editor bridge (OTIO, Final Cut XML, portable package) | `test_editor_bridge`, `test_editor_export` | `editor-bridge.dom.test.tsx`, `sendtoeditor.dom.test.tsx` |
| Enhancement advice and upscale | `test_enhanceadvice`, `test_upscale` | `export-deliver.dom.test.tsx` |
| AI governance | `test_governance` (the registry is checked against the code: a module that can queue paid work or reach a provider must be listed) | `governance.dom.test.tsx` |
| Rendering and Shading, Re-render | `test_rendering` (20), `test_spendplan` | `rendering.dom.test.tsx`, an axe scan and an arrow-key test in `e2e/a11y.spec.ts` |
| Keyframe before and after | not an engine feature | `compare.dom.test.tsx` (slider clip and keyboard value, the compare button only for a version that is not in use, nothing sent or approved by looking) |
| Restore from backup | the backup and recovery tests (`test_audit_recovery`, `test_stab_damaged`) | `backups.dom.test.tsx` (list and empty state, a no restores nothing, a yes restores that one by name, a failed restore is shown in words) |
| The parts together | `test_upgrade_journey.py` (below) | the browser tests |

**`test_upgrade_journey.py` (integration).** On one real project folder with a real ffmpeg film and takes on disk, with sockets blocked: the model advice, visual-DNA findings and profile, generation history, standing and activity, budget, enhancement advice and the editor export's estimate all run, none of them opens a network connection, and none changes a byte of the project (after the one-time library migration that the first look at an older project performs). The editor export writes only new files and each reads back clean. An agent can read the budget and draft terms, and a draft never makes the terms binding. It also holds a regression: a job that names a provider but no model (an early version, or a damaged file) used to crash the whole generation history; it now shows with an empty model.

What these do not prove: that a provider's model follows the added words (the Rendering and Shading looks are "attempted, not guaranteed", and the one live look test on a real model, 14 pictures from one model and one character with no Off control, shows only that the looks are sent and that some change the picture clearly; see RENDERING_SHADING.md), that Premiere or After Effects open the editor files (not tried), or that the installer works on a clean computer (no automated install test yet).

### Checks outside the test suites

- `python -m tests.speech_check` (in `analysis/`, Windows): measures how well the voice/effects split works on synthesized speech with effects and music at known levels, and prints the numbers quoted in the guide. `test_split_speech` guards them.
- `node scripts/audit-ui.mjs` (with `npm run dev` running) opens every screen of the harness at a wide and a narrow width and reports what overflows or is clipped, controls a screen reader could not name, pictures without a description, duplicate ids, click targets under 20 px, type under 11 px and low contrast; `PF_STRICT=1` makes it exit 1 for the hard findings. (Found in 1.44: link and chip hit areas, 10 px labels, a 15 px "All" tab, and a preset grid that did not wrap.)
- `node scripts/check-no-loop.mjs` (with `npm run dev` running) opens 15 screens in the screenshot harness and fails if any keeps asking the engine the same question; a screen that flashes "Reading model…" is doing exactly that (found in 1.41.1).
- `node scripts/docshots.mjs` regenerates the guide's screenshots from the browser preview; `PF_OUT=<folder> node scripts/docshots.mjs export review settings ...` captures other screens for an audit, and prints any error the page logs. `node scripts/probe.mjs <scene> "<expression>"` measures something in the page (sizes, text) after a scene's clicks. The preview is `npm run dev`, then `http://localhost:1420/?mock`.

### A dress rehearsal on a real project

```
python scripts/rehearse.py "C:\path\to\My Project"
```

Copies a real project (yours is never written to), adds an intro title card, a layer for every lyric line, a travelling shape and a pulsing icon, exports the whole film, and checks that it is as long as the song, has sound and shows every layer; it writes a few frames to look at. It costs nothing and calls no service. It is the closest thing to a real run that needs no account, and it found a real bug the generated tests had missed (an export with about eighty layers failed on Windows because the command line was too long).

### What cannot be tested from the command line

- **The real window.** No automated test clicks through the app. Components are checked as markup and logic; layout, drag and drop on the player, and how it feels are checked by hand.
- **Sound from a real model.** The separator was measured on synthesized speech, not on what a video model makes, and no test spends money. Whether a real take's voice survives the split is learned by splitting a real take once and playing the Preview.
- **Real paid services.** Every provider is a stand-in in tests (a fake that returns a real short clip). That a model accepts a request, and how its output looks, is only learned from real renders; each such failure becomes a regression test (see `test_video_models`).
- **Installers on a clean machine** and the update check on a private repository.

## Security checks

| Check | What it covers | Run |
|---|---|---|
| `pytest -m security` | path traversal through shot ids and file names, zip entries that climb out of their folder, zip bombs, fonts chosen by path, pictures that are not pictures, oversized files, links, SVG entities, text and numbers that could become filter expressions, API keys written into a project, the update URL, clean-up deleting outside the project, and that every action the app shell allows is one the engine knows and every command that takes a project folder checks it is a project | `python -m pytest -m security` |
| `rafter secrets .` | secrets in the repository | `rafter secrets .` |
| `bandit` | Python code, medium severity and up | `python -m bandit -q -r pulseframe_analysis -ll` (in `analysis/`) |
| `pip-audit` | known vulnerabilities in the engine's pinned packages | `python -m pip_audit -r requirements-engine.txt --no-deps --disable-pip` |
| `npm audit` | known vulnerabilities in the screen's packages | `npm audit --omit=dev` |
| `rafter run` | remote SAST and SCA scan; needs `RAFTER_API_KEY` and, for a private repository, `--github-token` | `rafter run` (the deeper `--mode plus` is paid and needs approval) |
| `cargo audit` | known vulnerabilities in the shell's Rust crates | `cargo install cargo-audit`, then `cargo audit` in `src-tauri` |

## Proving the golden path with real providers (a recipe, last run 2026-11-01)

The suites above stand in for the paid services. Once a release, run the whole path once with the real ones, on a hard budget, and read the result with your own eyes. The last run made *Type 7 Civilizations* (the guide's section 34): 11 shots, 48 seconds, 6.4 US dollars.

1. **Set the cap first** (say 10 dollars) and keep a ledger: read the provider's balance before and after every paid step (`budget.balance`; Kie.ai reports credits) and stop at the cap.
2. **Free first:** make the song, create the project, analyze it, plan the cast and shots (cents), approve the sections, build, apply presets. Look at the Export Guardian's findings.
3. **Price before you pay, one step at a time:** `refgen estimate`, then `render estimate` for the pictures and the clips. Make **one clip first** and check its real cost and its first frame before queuing the rest (that is how the character-sheet start frame was caught).
4. **Approve keyframes before any video** (`library approve_keyframes`), then make the clips.
5. **Look at everything:** contact sheets of the references, keyframes and clips; then the exported film itself, frame by frame at the title, the cuts, the gaps and the credits. Open the newest export (re-exports are saved as numbered copies).
6. **Finish with the free tools** (Colour Studio, Edit cuts, Motion) and export; the export's own checks must pass.
7. **Write down what it found** in the guide and the changelog, fix it, and add a test for each finding.

Run it with the provider keys the app itself saved (never type or paste a key anywhere); the engine receives them through environment variables exactly as the shell does. A provider key that has been revoked shows up in the diagnostics as a plain sentence.

**The sample project for the browser tests** is committed in `sample-data/` (a small "Exit Plan": 23 shots in six scenes, the song's analysis, a short placeholder sound). `src/devmock.ts` answers the app's commands from it when the page is opened with `?mock`; it lives outside `public/`, so it never ships in the app. If you change it, run the whole browser suite (`npx playwright test`): several specs name its shots (`01-04`), its title and its length (3:11.44, which the scrub slider's 0.04 step needs to divide evenly).

## Adding a test

- A bug was found: add a test that fails without the fix, in the module for that area, and add the module to `REGRESSION` in `conftest.py` if it is not there. Put the real-world detail (the model, the message) in the test's docstring.
- A feature that draws something: check it on real video (see `test_title_motion.py` and `test_keyframes.py`), not only on the picture it makes.
- A number or name that comes from outside: add it to `test_security.py`.
- A promise to the user: add an `ACCxx` scenario to `test_acceptance.py` and a line to `ACCEPTANCE.md`.


### Security scan with Rafter (2026-10-08)

Installed with `npm install -g @rafter-security/cli`. `rafter -a secrets .` over the repository (respecting `.gitignore`, patterns engine): **no secrets detected**. `--history` needs Rafter's betterleaks engine, which could not be fetched here, so the git history was not scanned. `rafter run` (remote code analysis) needs a `RAFTER_API_KEY` (and a GitHub token for a private repository), neither of which was available, so it was not run. To run it: set `RAFTER_API_KEY`, then `rafter run`.

## Looking at a screen without the desktop app (the screenshot harness)

`docshots.html` and `src/docshots/` render one real screen of the app with made-up data, so a layout can be looked at (and the guide's pictures regenerated) without a project, a key or the desktop shell. Nothing there ships in the app: only `index.html` is built.

```
npm run dev                                     (the preview on http://localhost:1420)
analysis\.venv\Scripts\python src\docshots\make_samples.py     (once: the placeholder pictures and clips)
node scripts/docshots-edge.mjs                  (every scene into docs/img)    node scripts/docshots-edge.mjs review kt   (just those)
http://localhost:1420/docshots.html?scene=review     (the same screen in a browser, to click about in)
```

It needs Edge or Chrome and Node 22 or newer. Each scene is measured and then photographed at exactly its own size (`scripts/docshots-edge.mjs` lists them; `PF_OUT=<folder>` keeps a run out of `docs/img`). To cover a new screen, add a scene to `src/docshots/main.tsx` (and the answers it needs to `mockIPC`), a line to the script, and reference `docs/img/<file>` from the guide. The pictures are made-up scenes, not real project frames.
