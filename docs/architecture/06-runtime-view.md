# 6. Runtime view

Six scenarios that show how the blocks work together. Each is checked by tests named in section 10.

## 6.1 Starting the app and opening a project

```mermaid
sequenceDiagram
  participant W as Windows
  participant S as Shell (Rust)
  participant U as UI (React)
  participant E as Engine
  W->>S: launch (or a .pulseframe file was double-clicked)
  S->>S: show splash window, find the engine (dev env, or engine-env in local data)
  S->>U: main window loads index.html (hidden)
  U->>S: engine_status
  alt engine not installed yet
    U->>S: setup_engine (download about 2 GB, checksums)
    S-->>U: engine-progress events
  end
  U->>S: boot_step (interface, engine, projects), read by the splash progress bar
  U->>S: app_ready (after the first paint)
  S->>S: wait for the splash minimum, set the dark theme, show the main window, close the splash
  U->>S: list_projects, hidden_count
  S-->>U: projects, newest first
  U->>S: load_project (Continue)
  S-->>U: project.json, song map, plan
  Note over U: the Studio code loads now (lazy), not at start
```

## 6.2 Listening to a song

```mermaid
sequenceDiagram
  participant U as UI
  participant S as Shell
  participant E as Engine (analyze)
  participant D as Project folder
  U->>S: analyze_project(dir)
  S->>E: spawn python -m pulseframe_analysis.analyze (job "analyze")
  E->>E: waveform, beats, sections, energy (librosa)
  E->>E: vocal separation (Demucs) and lyric timing (Whisper), on the GPU if there is one
  E-->>S: stdout JSON lines {"event":"progress","stage":...}
  S-->>U: engine-progress events (the progress bar)
  E->>D: songmap.json (atomic write)
  E-->>S: {"event":"result","data":...}
  S-->>U: result
```

Free, local, repeatable. Nothing leaves the computer.

## 6.3 Rendering a shot: from price to take

The important sequence for goal 1 (trust with money).

```mermaid
sequenceDiagram
  participant P as Person
  participant U as UI
  participant S as Shell
  participant E as Engine (render)
  participant D as jobs.json
  participant V as Provider (fal.ai, Kie.ai, Google)
  P->>U: Render this shot
  U->>S: render_estimate(shot, model)
  S->>E: price (published price, or a stated assumption)
  E-->>U: about $X, and where that figure comes from
  U->>P: ask("Render? about $X")
  P->>U: Confirm
  U->>S: confirm_spend(shots, provider, kind)
  S-->>U: one-use token, bound to this batch, valid two minutes
  U->>S: queue_render(shots, provider, model, token)
  S->>S: refuse if the provider has no key or the token is missing, used, expired or for another batch
  S->>E: spawn the enqueue job
  E->>E: guard: Local First refuses paid work, a project budget refuses a batch that will not fit<br/>skip shots with no description or locked; never queue the same shot on the same model twice
  E->>D: job row: state "submitting" (intent first)
  E->>V: submit
  V-->>E: provider job id
  E->>D: state "submitted", provider id saved at once
  loop until done
    E->>V: poll
  end
  V-->>E: result file
  E->>E: download, check it is a real video, keep as a new version
  E->>D: state "ready" (the chosen take is not replaced)
  E-->>U: progress and result events
```

The price and the confirmation are the UI's part of this sequence; the shell and the engine enforce the rest (a key, the mode, the budget, no blank prompts). If the engine dies between "submitting" and "submitted", the job becomes `uncertain` ("may have been submitted"): the app looks the provider up or asks the person; it never sends the request again by itself. A failed job offers a cheaper model; a retry is always a new, priced action.

## 6.4 Exporting the film

```mermaid
sequenceDiagram
  participant U as UI (Export sheet)
  participant S as Shell
  participant E as Engine (export)
  participant G as Guardian and validator
  U->>S: export_project(dir, format, size?, folder?, name?)
  S->>S: check the size, the folder (a full path) and the name
  S->>E: spawn export
  E->>G: check the plan: errors stop the export before an hour is spent
  E->>E: segments on the song's clock in whole frames; slates for shots with no take
  E->>E: encode pieces (cached by content), add the song, draw layers and captions
  E->>E: write to a .part file, then rename; a taken name gets a number
  E->>G: eight checks on the finished film, report beside it
  E-->>U: path, length, loudness, the checks
```

## 6.5 An agent proposes a change

```mermaid
sequenceDiagram
  participant A as AI agent
  participant G as agentapi (MCP, one project)
  participant D as agent/ in the project
  participant U as UI (Agent suggestions)
  participant P as Person
  A->>G: tool call: set_take_window(...)
  G->>D: log the call; file a proposal (default mode)
  G-->>A: "filed, waiting for the person"
  U->>D: read proposals
  P->>U: Apply
  U->>G: apply(id)
  G->>G: refuse if the shots changed since (stale)
  G->>D: change the project as one undoable step marked with the agent's name
```

A render requested by an agent is a request that shows its price; only the person's *Apply* queues it. Over HTTP an agent can look and propose only.

## 6.6 First launch on a new computer

The installer (about 7 MB) puts the shell and the engine's code on disk. On first launch `EngineSetup` shows what will be downloaded and how much (about 2 GB, 3 GB with an NVIDIA card), then `setup_engine` downloads an embedded Python, installs the pinned packages (`requirements-engine.txt`, plus PyTorch chosen for the hardware) into `engine-env` under the app's local data folder, and registers the engine's code with a `.pth` file. The first song analysis downloads the lyric-timing model once. Everything is resumable and checksummed; nothing is used until it verifies.
