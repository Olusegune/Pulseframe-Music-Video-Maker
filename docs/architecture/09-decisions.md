# 9. Architecture decisions

Each decision: the situation, what was decided, and what follows from it. "Status" is *accepted* when the code does it today. Where the reason is written down elsewhere (the original [PLAN.md](../PLAN.md) or the 1.36 review) it is named; where it is inferred from the code, that is said.

To change a decision, add a new entry that supersedes it; do not edit the old one.

---

## ADR-1: Tauri 2 with a React UI, not a browser-only or Electron app

**Status:** accepted (locked in PLAN.md at the start).
**Context.** A desktop program for Windows and macOS that needs file access, a native menu, the operating system's credential store and a small download.
**Decision.** A Rust shell (Tauri 2) that hosts the system web view, with the UI in React and TypeScript.
**Consequences.** The installer is about 7 MB (the web runtime is the system's, WebView2); the shell can use the credential store and file system directly and safely; the UI and the shell talk only through typed commands, which is what makes the UI testable in a plain browser against a mock (ADR-10). The cost is two toolchains (Rust and Node) and a web view that differs a little between operating systems.

## ADR-2: The engine is Python, run as a separate process per job, speaking JSON lines

**Status:** accepted (the "Python sidecar" in PLAN.md; the process model is as built).
**Context.** Audio analysis, separation, speech timing and ffmpeg-based assembly have mature Python libraries (librosa, Demucs, faster-whisper); AI provider SDKs are Python-first.
**Decision.** The film logic is Python modules. The shell starts `python -m pulseframe_analysis.<module>` for each job and reads one JSON object per line from its standard output (`progress`, `result`, `error`).
**Consequences.** A crashing job cannot take the program down; jobs can be run and tested from a terminal; the protocol is trivial. Costs: a process start per job; arguments and results are text; keys travel in the environment (section 11, R8); the engine's size (ADR-7).

## ADR-3: A project is a folder of JSON files and media, not a database

**Status:** accepted; **supersedes** the SQLite `project.db` in PLAN.md.
**Context.** PLAN.md chose SQLite in WAL mode. As the product grew (shots, jobs, takes, layers, versions, choices), plain files turned out to be enough, and they could be opened, diffed, copied and repaired by hand.
**Decision.** `project.json` plus per-concern JSON files and media folders (section 8.1), written atomically and guarded by a per-project lock.
**Consequences.** Easy to back up, pack (`.pulse`), inspect and test with a temporary folder. Costs: no queries or transactions across files (the lock and write-then-rename stand in for them); very large projects are many files; schema changes are the code's job (readers tolerate missing keys). *This entry records the change; the reason is inferred from the code, not from a written note.*

## ADR-4: Bring your own keys, stored only in the operating system's credential store

**Status:** accepted (PLAN.md: "Secrets: OS keychain only").
**Context.** No server of ours; paid services are the user's accounts.
**Decision.** The person pastes keys into Settings; the shell stores them under service `pulseframe` in Credential Manager or Keychain, and reads one only to give it to the engine process that needs it.
**Consequences.** No account system, no key escrow, nothing to leak from a project file. Costs: the person must obtain keys (the main onboarding hurdle); every render process gets all the provider keys, not only the one it needs (R8).

## ADR-5: Write the job before the billable call; never re-send after an interruption

**Status:** accepted (PLAN.md, "Job persistence rules").
**Decision.** The job row is saved as `submitting` before the provider is called and the provider's id is saved immediately after. A job found in `submitting` after a crash becomes `uncertain`; the app looks it up or asks. Nothing billable is retried without a person's action.
**Consequences.** Double billing is avoided at the cost of occasionally asking the person about a render that did go through. Jobs survive closing the app; a worker picks them up on reopening.

## ADR-6: Show the price and ask before any spend; Local First means no paid calls at all

**Status:** accepted.
**Decision.** Every path that can spend shows an estimate with the source of the figure and asks (UI); the confirming click obtains a token that `queue_render` requires. The engine independently refuses paid work in Local First mode, refuses a batch over a project's budget, and skips blank or locked shots (section 8.2).
**Consequences.** The person is never surprised by a charge. The confirmation is backed by a shell-checked, single-use, batch-bound token and the engine has a hard per-batch ceiling (S-01, R3). The weak point that remains: the token proves the shell was asked, not that a person looked, and engine-started follow-up renders skip it.

## ADR-7: The engine is installed on first launch, not bundled in the installer

**Status:** accepted; **supersedes** the per-platform PyInstaller bundle in PLAN.md.
**Context.** The engine with PyTorch is 2 to 3 GB and differs for CPU and CUDA.
**Decision.** Ship the engine's Python files with the installer; download an embedded Python and the pinned packages into the app's local data on first launch, with a visible size and progress, resumable and checksummed. Engine code updates with the app; the environment persists.
**Consequences.** A 7 MB installer and the right PyTorch for the machine. Costs: the first launch needs a network and minutes; it is the biggest point of drop-off for new users and the most likely place for a support request (R2).

## ADR-8: Agents use the same engine through typed tools and propose by default

**Status:** accepted (the 1.36 review chose "a shared engine with a hybrid interface").
**Decision.** `agentapi.py` offers tools in four tiers (read, local, write, spend) over MCP on standard input and output, or over local HTTP. Writes are proposals the person applies; spending is a request with a price; agents have no keys; one agent works on one project.
**Consequences.** There is one set of behaviour and one undo history, not a second product. An agent can be useful without being able to harm.

## ADR-9: Screens load on demand and every dialog is one component

**Status:** accepted (1.53).
**Decision.** `App.tsx` loads every screen except Home with `React.lazy`; all sheets are `Sheet` (modal, focus, Escape); the shared stylesheets are imported once, ahead of the main one, in a fixed order.
**Consequences.** First paint needs about 300 KB of code instead of 1.25 MB; dialogs behave the same everywhere and a test stops a screen from building its own. Costs: a "Loading..." moment when a screen is first opened; a stylesheet must be imported eagerly if more than one screen relies on it (this was learned the hard way: `wizard.css` also styles the Studio's top bar).

## ADR-10: The UI runs in a browser against a mock of the shell

**Status:** accepted.
**Decision.** `src/devmock.ts` answers the shell's commands with sample data when the page is opened with `?mock`; the screenshot scripts, the browser tests and the accessibility scans use it.
**Consequences.** Screens can be developed, photographed and tested without the desktop program, the engine or a provider. It cannot show anything native (the menu bar, folder pickers, drag from Explorer): those are checked by hand.

## ADR-11: The project is tested in layers, and the screen is tested through what a person sees

**Status:** accepted (1.53).
**Decision.** Engine tests by kind; screen tests as unit/markup, component (jsdom), browser (Playwright) and accessibility (axe); browser tests find controls by role and label, not by markup.
**Consequences.** A test that finds a control by its accessible name is also a check that the control has one. The suites are slow (the engine's takes about nine minutes), which is why CI runs them in parallel jobs.

## ADR-12: Editing happens on the song's grid, with rolling edits and no ripple

**Status:** accepted (1.56).
**Decision.** The song is the clock: every shot occupies an exact `[start, end)` of the master song, in whole frames. Editing therefore never ripples. A **rolling edit** moves the cut between two neighbouring shots (one's end and the other's start move together), so the film's total length and the master audio cannot change. Cut points snap, when asked, to the song's own marks (beats, downbeats, section starts, lyric lines) within a quarter of a second. Each shot may also carry a small **recipe** of free treatments inside its slot: play the take **in reverse**, or **freeze** the picture for a stretch at the start or the end. Every edit is recorded in `editing/editing.json` with the value before and after, so it can be undone; an undo puts back only what is still as the edit left it, and never touches a take. Nothing here costs anything. Anything that would change the song's length or move the audio is an explicit audio edit and is not offered here.
**Consequences.** Moving a cut changes the length of two shots, so a take made for the old length is now longer or shorter than its slot: the existing take window (`fit.py`) decides which part shows, and the sheet says plainly when a shot is now shorter than its take or longer than it. A shot keeps at least half a second. Speed already lives in `fit.py` and is not duplicated; speed ramps, slip and slide, clip grouping and preview proxies are deferred.

## ADR-13: Motion graphics stay on the ffmpeg overlay engine, and the music drives them from the song map

**Status:** accepted (1.57).
**Decision.** Animated text and graphics are drawn by the existing overlay engine (`overlays.py`: Pillow pictures, ffmpeg filter graphs, 14 movements, 5 easings, keyframes), the same in the preview and the export. No second renderer (a canvas drawing frames) is added: it would mean two drawings of the same layer that can disagree. What the music contributes is read **once** from the song map (beats, downbeats, hit accents, sections and their energy, lyric lines) and turned into ordinary layers, timings and choices when a motion preset is applied; nothing listens to the audio live. A motion preset is therefore a recipe that makes normal, editable layers in a group of its own: applying it again replaces only that group, and every layer can be edited, restyled, reordered or deleted afterwards. Undo is the layers' own undo.
**Consequences.** Kinetic typography is limited to what the movements and keyframes can say (no per-word timing, since the song map times lines, not words; no per-letter effects), and a real audio-driven visualiser (waveform or spectrum bars drawn from the sound) is not offered: it needs the song as a second input of every overlay pass, which is a separate piece of work. Turning a sentence into a composition with an AI model is also not offered yet: it would cost money and must show its price first.

## ADR-14: Make my film spends under a cap that is checked against real charges before every batch

**Status:** accepted (1.59).
**Decision.** "Make my film" is Overnight's cloud mode (`overnight.py`): the renderer already calls `advance` whenever its queue empties, so the same loop makes the keyframes, approves them, makes the videos and exports. The person sets one number, the most it may spend. The keyframes are the one batch confirmed up front, with the shell's one-use spend token bound to exactly those shots (S-01); every later batch is queued by the renderer process and is bound by the cap instead. Before **every** video batch the engine reads what the project has really been charged (`budget.spent`, which counts Kie credits actually billed) plus what is queued (`routing.pending_usd`), subtracts it from the cap, and sends a batch only if its estimate times a safety factor of 1.25 fits and the batch is at most about a third of the cap. A batch that does not fit is not sent: the run stops with `stopped: "cap"`, says so in plain words, keeps everything made and does **not** export a half film. A cap that cannot be read (a damaged or edited record) is no permission to spend: the run stops. One attempt is made per shot; a failure waits for the person.
**Consequences.** The estimate is an estimate: a clip priced at 73 credits cost 90 in a real run, so the safety factor and the third-of-the-cap batches (which re-read real charges between batches) keep a wrong estimate from running away. The most it can exceed the cap by is one batch's under-estimate, bounded by that margin. Starting again resets the baseline (`spent0`), which is what "raise the cap and carry on" means; the cap then counts from that moment. The mode needs a cloud route for both pictures and videos and refuses Local First plainly. It does not make the characters' reference pictures (they are a creative step); the sheet says when they are missing. **Hardening from the security review (before release):** the cap is checked against a ledger of *every* job made in the series (billed, billed-then-failed, uncertain, queued, and any price that is unknown, zero, negative or not a number at the high fallback, never at nothing), not only `budget.spent`; a batch is priced as a whole, in at most 12 videos; the record is signed with a secret made once on this computer (`~/.pulseframe/overnight_secret`) over the project folder, the series, the cap and the models, so a project copied from elsewhere, moved or edited by hand does nothing; a lock across processes makes one decision at a time and the record is read again under it; starting again after a stop continues the same series (a new limit is the new total, not a fresh allowance). A second review added: a job that was sent still counts after it is dismissed or fails (billed or not, with or without a cost, in credits or not); a job that is still billing counts whatever its date; an unreadable or damaged `jobs.json` stops the run (it is never read as nothing spent); keyframes need room under the cap on top of what the series already spent (with the same margin); the signature also covers where the run is (active, stopped, the shots tried), so a hand edit that resumes or resets it breaks it; the safety key is written atomically and, if it cannot be kept, nothing starts; any unexpected error while deciding stops the run instead of leaving it armed; and the videos just queued carry the batch price until they are sent. **Accepted limits:** the spend token covers the keyframes only and the cap travels as a separate argument from the screen, which is as trusted as every other screen; the engine's `--confirmed` is reachable by anything that can already run the engine as the person; automatic retries on a cheaper model are counted in the ledger but not stopped by it; Kie's dollar rate is fixed in code, hence the margin.

## ADR-15: The film's look is measured on the keyframes before video is paid for

**Status:** accepted (1.60).
**Decision.** `stylescore.py` scores each approved keyframe 0 to 10 against the look's wording and against anchor frames (the best three), stores the result in `stylescore.json`, and lists the keyframes below 7. A redraw goes through `keyframeset.style_remake_run`, which is in the spend table, so the shell prices it and asks first; the model's words are made plain before they reach a prompt. Anchors are added to the references of keyframe and reference-picture jobs, after the people, so a face still comes first.
**Consequences.** Scoring costs a few cents; the scores are strict and mean most when compared with each other. The real finding on Exit Plan is that the cause was the reference pictures and the picture model, not the prompt: the same reference through five models scored 3.0 to 7.0. So the check's honest advice is to test one reference on other models before redrawing the film. Costs: a redraw of 30 references plus 28 keyframes was about 3 dollars; the videos are not remade until the keyframes pass.

## ADR-16: A director's style is craft traits as data, and no name reaches a model

**Status:** accepted (1.60).
**Decision.** `director_styles.json` holds treatments as pace, cutting, camera, light, performance and motifs; `directorstyle.py` stores the chosen one in `project.json` and gives the Director and Director Command one paragraph of it (`text_for`). The name is removed from every trait, and nothing quotes a film. A style described by the AI brain is sanitised (bounded, links, markup and control characters removed, a suggested look must be a real look) and saved only after the person reads it.
**Consequences.** No provider name filter or likeness question arises, because only traits are sent. The built-in descriptions are general summaries written from broad knowledge and may be imperfect for lesser-known filmmakers. A style never changes the look, the story or the timing; it changes only how the Director writes direction.
## ADR-17: The chat assistant is a bounded client of the agent layer, not a second agent

**Status:** accepted (1.61).
**Decision.** `directorchat.py` runs a short loop (at most 4 steps of at most 5 tool calls) in which the model returns a reply and a list of tool calls as strict JSON, and each call goes through `agentapi.call` as the actor "chat". That layer already does what an unsafe agent needs: a tool allow-list, a schema check of every argument, risk tiers (a `write` tool is a proposal unless the person turns on making changes straight away; a `spend` tool is always a proposal with its price), one project, no deletion, a log of every call, and proposals that go stale when the shots change. The chat adds: no export tool; history accepted as plain user and assistant text only; every tool result shown back to the model labelled as data; a bounded message, reply and result size. Tool arguments are a JSON string in the schema so that any brain, including a local model without tool calling, can use it.
**Review against the LLM risks.** Prompt injection (LLM01): project text and results are data, and the worst a successful injection can do is file a proposal the person sees (tested with a hostile project title). Output handling (LLM05): the reply is shown as text and arguments are validated by the layer, not trusted. Excessive agency (LLM06): no tool deletes, exports or spends; proposals need the person's Apply, and a render needs the price confirmation and spend token. Cost (LLM10): a bounded number of model calls per turn. Disclosure (LLM02): the project's details go to the AI brain the person chose, as for the Director, and the screen says so.
**Consequences.** The assistant works inside an open project; starting a film from a pasted script remains the wizard. A weak local model may fill arguments badly; the layer refuses them with a reason and the model can retry within its steps. Rejected: giving the chat its own tools (a second, weaker rule set), and letting it apply spend with a spoken yes (a spoken yes is not a price confirmation).

## ADR-18: B-roll is a timeline of clips over an untouched main sequence, and spending is reserved before it is queued

**Status:** accepted for review (1.112, preview; not merged).
**Decision.** The main shots keep tiling the song exactly as before; a project without `timeline.json` is unchanged. B-roll shots are ordinary shot records kept out of the main sequence (`broll.json`), so takes, approvals, prices and consent use the existing paths; a clip is only a place on the song. One `resolve()` describes the picture and export reads nothing else. Money for supervised work is reserved in a ledger inside the project write lock, against a signed agreement, before anything is queued; the controller never queues, the app's confirmed price sheet does.
**Consequences.** Rollback is deleting the new files. Export composites B-roll in passes of 24 clips (measured only at small sizes). 24 fps only. Autonomous paid work exists only as a guarded engine module (4c, `autonomy.py`): off by default, needs a person-approved first batch, bounded by its own limits and time, and nothing in the app can start it yet.

## ADR-19: One picture model for the whole film, enforced where the money is spent

**Status:** accepted (1.127).
**Decision.** `modellock.py` holds the film's picture model (the baseline is the pinned model, else the one that has made most of the project's finished pictures) and decides, at the spend gate, whether a new picture may use a different one. The policy is Locked (the default), Controlled (the baseline plus models the person listed) or Adaptive (any model, every change still recorded); a person can also allow one other model for one shot, scene or asset, and the reason is written to the job (`lock`, `model_change`). `modelhistory.py` reads `jobs.json` and shows every job in order with who asked, and flags a repeat of the same shot and model within minutes as a possible double charge.
**Consequences.** A character is drawn the same way in every shot unless a person says otherwise, and the history can be read by a person or an agent without changing anything. The cost is that a model change takes one deliberate click. A job from an early version may not record its model; the history shows it with an empty model instead of failing.

## ADR-20: Light and surface looks are compiled to words, and the look is fixed when the job is queued

**Status:** accepted (1.134).
**Decision.** `rendering.py` turns a chosen look (14 built-in, plus the person's own) into at most 380 characters of plain words by a fixed rule: effects that do not apply to the subject are left out, the words never contradict the lighting already described, and identity is protected. The compiled look is stored on the job when it is queued (`job["rendering"]`), so changing a setting afterwards does not change a request already waiting. Videos get no second treatment. Re-render (`rerender.py`) makes one picture again through the hand-fix route with the whole picture as the area, so it needs a price and a confirmation like any other render and keeps the original.
**Consequences.** The same inputs always produce the same words, which is testable without a provider. The honest limit is that a model may follow the words only partly ("attempted, not guaranteed"), and the real effect per model is measured by looking, not by a test. 1.135 adds a before and after slider in the Keyframe panel (`CompareSlider`) so the original and the new picture can be compared before one is used.

## ADR-21: AI governance is a table that the code is tested against

**Status:** accepted (1.133).
**Decision.** `governance.REGISTRY` names every part that can spend or reach a provider (what it may do, what it sends, what it changes, whether and how it spends, how a person approves, how to undo, where it logs). Tests fail if an engine module calls `enqueue` or a network library and is not listed (`test_governance.py`), so the table cannot quietly fall behind the code. `standing` and `activity` only read the project's own records.
**Consequences.** Adding a part that can spend means adding a line to the registry, `spendplan.py` and the shell's `spend_needed`, or a test fails. The table says what a part may do; it does not itself stop anything (the spend gate does).

