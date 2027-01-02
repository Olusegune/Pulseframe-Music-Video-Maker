# 5. Building block view

## 5.1 Level 1: the whole system

```mermaid
flowchart TB
  subgraph ui["UI (src/): React + TypeScript, about 200 files"]
    views["Views: Home, Wizard, Analysis, Studio, Produce, Show"]
    sheets["Dialogs and panels: about 50 sheets on one Sheet component"]
    pure["Pure helpers: primaryAction, railTools, homeInfo, exportPresets, takeWindowMath, ..."]
    apits["api.ts: every shell command as a typed function"]
  end
  subgraph shell["Shell (src-tauri/src/lib.rs): Rust"]
    commands["Commands: projects, engine, keys, renders, export, agents, downloads"]
    proc["Engine runner: spawn, read JSON lines, forward events"]
    os["Window, native menu, file associations, credential store"]
  end
  subgraph engine["Engine (analysis/pulseframe_analysis/): Python, about 110 modules"]
    understand["Understand: analyze, lyrics, hardware"]
    direct["Direct: director, producer_plan, llm, command, performance, camera"]
    render["Render: render, router, routing, budget, comfy, overnight, upscale"]
    assemble["Assemble and check: export, guardian, export_validate, overlays, transitions"]
    review["Review: supervisor, integrity, checkup, review"]
    services["Project services: library, versions, projectlock, safe, packer, planio"]
    agent["Agent layer: agentapi (MCP)"]
  end
  store[("Project folder: JSON + media")]
  views --> apits
  sheets --> apits
  apits --> commands
  commands --> proc
  proc --> engine
  engine --> store
  commands --> store
  os --> commands
```

| Block | Responsibility | Does not do |
|---|---|---|
| **UI** | show the project's state; collect choices; show prices and ask for confirmation; never hold the only copy of anything | touch files or the network; know how a provider works |
| **Shell** | the window and menu; the credential store; start the engine and stream its progress; the few things that must be native (folder pickers, file associations, `.pulse` double-click); refuse to queue a render for a provider that has no key; hash-check downloads | understand film or media |
| **Engine** | everything about the song, the plan, the renders, the film and its checks; all provider calls; all reading and writing of project files | open windows; hold keys (a key arrives in the environment of one process and goes with that process) |
| **Project folder** | the only store; see section 8.1 | |

## 5.2 Level 2: the UI (`src/`)

| Group | Files | Notes |
|---|---|---|
| Entry and routing | `main.tsx`, `App.tsx` | `App.tsx` holds the current view and loads every screen except Home when first opened (`React.lazy`), so the first paint needs about 300 KB of code |
| Views | `Home.tsx`, `Wizard.tsx`, `Analysis.tsx`, `Studio.tsx`, `Produce.tsx`, `ShowView.tsx` | `Studio.tsx` (about 1,300 lines) is the main working screen: top bar, left rail, viewer, inspector, timeline |
| Dialogs | `Settings.tsx`, `Export.tsx`, `Help.tsx`, `Review.tsx`, `Supervisor.tsx`, `Render.tsx`, `RenderQueue.tsx`, and about 40 more | every one is built on `Sheet.tsx` (focus, Escape, aria-modal); a test fails if one builds its own panel |
| Shared UI | `Sheet.tsx`, `Fold.tsx`, `ask.tsx` (confirmation questions as a promise), `ErrorBoundary.tsx`, `icons.tsx`, `useDismiss.ts` | |
| Pure logic (testable without a screen) | `primaryAction.ts` (the one orange button), `railTools.ts` (which tools the rail shows), `homeInfo.ts`, `exportPresets.ts`, `takeWindowMath.ts`, `price.ts`, `shotCost.ts`, `kfBoardLogic.ts`, `paths.ts`, `panelState.ts` | most decisions the screens make are written as small pure functions with tests |
| The shell's face | `api.ts` | one typed function per shell command; `errorText()` turns any failure into a plain sentence |
| Preview support | `devmock.ts`, `src/docshots/` | a fake shell with sample data for the browser preview, the guide's screenshots and the browser tests |
| Styles | `styles.css`, `polish.css`, `wizard.css` and a few small files | one CSS bundle; tokens (colours, spacing) are CSS variables |

State is kept in React components (`useState`); there is no global store. Per-person conveniences (an open fold, the last tab) go in `localStorage` and the screens work without it.

## 5.3 Level 2: the shell (`src-tauri/src/lib.rs`)

One file of about 2,600 lines (see section 11) with these parts:

| Part | What it holds |
|---|---|
| Engine runner | find the Python (development: `analysis/.venv`; installed: `engine-env` in the app's local data), start a job, stream its JSON lines as `engine-progress` events, return its final result or a plain error |
| Engine setup | download and install the Python environment on first launch (`setup_engine`), with checksums |
| Keys | `key_status`, `set_key`, `delete_key` against the credential store; keys are read only to put them in the environment of the engine process that needs one |
| Projects | list, open, create, save-as, `.pulse` pack and unpack, recents, the write-then-rename helper |
| Renders and export | `confirm_spend` (a one-use token for a confirmed batch), `queue_render` (checks the provider's key and the token, then asks the engine to enqueue), `render_estimate` (a free price lookup), `export_project` (validates the size, folder and file name it passes on) |
| Agents | write the agent connection settings; start and stop the local HTTP server |
| Window | splash window, the native menu, the dark theme for the menu bar, single-instance, `.pulseframe` / `.pulse` / `.pfproducer` file associations |
| Tests | 12 Rust tests (path checks, argument checks, downloads, the credential round trip) |

## 5.4 Level 2: the engine (`analysis/pulseframe_analysis/`)

The 165 or so modules fall into groups. This is a map, not a list; each module's first lines say what it is for.

| Group | Modules (examples) | Purpose |
|---|---|---|
| Understand | `analyze`, `lyrics`, `onboarding`, `hardware`, `localmodels` | song to a *SongMap*; what this computer can run |
| Direct | `director`, `llm`, `producer_plan`, `producer_import`, `concepts`, `command`, `performance`, `camera`, `lighting`, `dance`, `acting`, `performance_director` (emotion map, character profiles, beats on the song's clock), `performance_craft` (kind of moment, creative controls, acting rules of the look), `shot_direction` (one resolved answer per shot, with who decided each value; stores nothing), `rehearsal`, `video_fit`, `stylebible`, `lookcheck`, `watchfilm` (a preview clip to Google Gemini on a confirmed press; notes only), `instruments`, `instrument_ear`, `script_import` | turn a song, a script or an idea into shot contracts; the AI brain |
| Render | `render` (manifests, requests, persistent jobs), `router`, `routing`, `seedream_pro` (Seedream 5.0 Pro routes, listed prices, Auto), `presets` (stackable creative presets with preview and undo), `budget`, `comfy`, `comfy_install`, `overnight`, `upscale`, `keyframeset`, `stills`, `refgen` | choose the provider, price, send, poll, download, keep versions |
| Assemble and check | `export`, `export_validate`, `guardian`, `fit`, `pacing`, `overlays`, `captions`, `transitions`, `shotsound`, `overnight` (Overnight on ComfyUI, and Make my film: the same loop on the cloud inside a spending cap checked against real charges; ADR-14), `motion` (Motion presets: animated lyrics, titles and section labels made from the song as ordinary overlay layers; ADR-13), `editing` (Edit cuts: rolling edits of the cut between two shots on the song's grid, snapping to its marks, reverse and freeze, undo; ADR-12), `grading` (the Colour Studio: creative grades per film, scene and shot and strict `.cube` LUTs, applied at export and in a preview frame by the same filter text), `colormatch` (also the colour-cast check and the optional neutralise/denoise at export), `keyframecheck` (free look check over the keyframes: cast, noise, waxy skin, outlying shots; its fixes only switch on colormatch's export options), `editor_export` | build the film on the song's clock and prove it matches |
| Review | `supervisor`, `performance_review`, `integrity`, `checkup`, `review`, `directors_review`, `handfix`, `lipsync_check` | find problems and decide what to do about them |
| Shows | `show`, `show_script`, `show_finish`, `voices`, `dialogue`, `singers` | musicals and multi-song productions |
| Project services | `library`, `versions`, `shothistory`, `projectlock`, `safe`, `packer`, `cleanup`, `planio`, `media` | storage rules: one writer, safe names, versions, trash, packing |
| Agent | `agentapi`, `agent_sets`, `agent_path` | typed tools over MCP; proposals; the local HTTP server; the tools for 3D sets; what comes next and who does it |
| Support | `updates`, `diagnostics`, `proof`, `sample`, `guide` | update check, provider health, the sample project |

Rules that hold across the engine: a name that comes from outside (a shot id typed in the app, written by an AI, read from an imported package) is never used as a file name without going through `safe.py`; a module that only needs the plan reads it through `planio.py` instead of loading the rendering engine; every module that changes a project file does so under the project lock.

## 5.5 Interfaces between the blocks

- **UI to shell:** the commands listed in `src/api.ts`. Adding a command means adding it in `lib.rs`, registering it in the handler list at the bottom of that file, and giving it a typed function in `api.ts`.
- **Shell to engine:** `python -m pulseframe_analysis.<module> <args>`; the modules print JSON lines (`emit(event=...)`). See 3.2.
- **Engine to project folder:** section 8.1.

**Production upgrade (1.126 to 1.135).** Each part is free to look at, and the ones that can send or spend say so in `governance.REGISTRY`. `deliver` (quality presets, platform profiles, lossless master audio, estimates, reframe; `delivery_profiles.json`), `modellock` and `modelhistory` (one picture model for the whole film, enforced at the spend gate, and one history of every picture and video asked for, with possible double charges), `visualdna` (the film's look, people and places read from what the project holds, drift findings for the Supervisor), `videodirector` and `video_capabilities.json` (what each video model is documented to take, judged shot by shot; `model_audit` checks a request against a model's own schema offline), `editor_bridge` (OpenTimelineIO and Final Cut XML, a portable package, and a reader that checks what was written), `enhanceadvice` and `upscale`/`topaz` (which shots gain from a larger copy, then a non-destructive enhanced copy), `governance` (what each AI part may do and what it did, read from the project's own records), `agent_ledger` (the agent's read-only budget tools and a proposal it can never sign), `rendering`, `rendering_presets.json` and `rerender` (light and surface looks compiled to words, and re-render of one picture; ADR-20). The screen side is `Deliver` (four tabs), `RenderingShading`, `CompareSlider` (before and after in the Keyframe panel) and the sheets for each part above.

**Production tracks (1.112).** `timeline` (B-roll source shots in `broll.json`, clips and tracks in `timeline.json`, `resolve()` as the one description of the picture, and the export composite), `coverage` (brief and coverage plan), `ledger` (production agreement and atomic budget reservations), `controller` (the supervised run), `agent_timeline` and `agent_ledger` (their agent tools). Design: `docs/production-tracks/DESIGN.md`.
