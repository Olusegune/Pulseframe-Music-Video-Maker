# 3. Context and scope

## 3.1 Business context

PULSEFRAME is one desktop program. Everything the person makes stays in their projects folder; the program talks outward only to services the person has chosen, and only when they confirmed.

```mermaid
flowchart LR
  person([Filmmaker])
  agent([AI agent<br/>Claude, ChatGPT...])
  subgraph pf[PULSEFRAME on the person's computer]
    app[Studio, wizard, export]
  end
  person --> app
  agent -. "MCP: stdio, or local HTTP" .-> app
  app -->|"price confirmed first"| cloud["Render services<br/>fal.ai, Kie.ai, Google"]
  app --> brain["AI brain<br/>OpenAI, OpenRouter, Gemini<br/>or Ollama, LM Studio"]
  app --> voice[ElevenLabs<br/>voices, music]
  app <--> comfy["ComfyUI<br/>your own graphics card"]
  app -->|"one-time downloads"| hf["Model and engine downloads<br/>PyPI, Hugging Face, GitHub"]
  app -->|"update check"| gh[GitHub releases]
  app -->|"import file"| editors["Premiere Pro,<br/>DaVinci Resolve"]
  keys[("OS credential store")] --- app
  files[("Projects folder")] --- app
```

| Neighbour | What passes | Direction | When |
|---|---|---|---|
| Filmmaker | songs, scripts, pictures, choices; sees plans, takes, prices, the film | both | always |
| AI agent | tool calls (look at the project, suggest a change, price a render); suggestions come back for the person to apply | in (calls) | only if the person connects one |
| Render services (fal.ai, Kie.ai, Google) | prompts, reference pictures and a song excerpt out; pictures and video back | both | only after the person confirmed a price |
| AI brain (OpenAI, OpenRouter, Gemini; or Ollama / LM Studio on this computer) | the song's map, script text and shot text out; plans and reviews back | both | when directing or reviewing; free if the brain is local |
| ElevenLabs | dialogue text out; voices and music back | both | only when voices or a song are asked for |
| ComfyUI (local, or a server the person runs) | workflows and prompts out; pictures and video back | both | when the person chose free rendering |
| Engine, model and update sources (PyPI, Hugging Face, GitHub) | packages and model files down; the release list read | in | first launch, first use of a model, an update check |
| Premiere Pro, DaVinci Resolve | one import file and the finished film | out | when the person presses *Send to* |
| Operating system | credential store (keys), projects folder, file associations | both | always |

## 3.2 Technical context

```mermaid
flowchart LR
  subgraph ui[Web view: React UI]
    scr[Screens and sheets]
  end
  subgraph shell[Tauri shell: Rust]
    cmd[~120 commands]
    menu[Native menu, window, file associations]
    keyring[Credential store access]
  end
  subgraph eng[Engine: Python, one process per job]
    mods[~110 modules]
  end
  disk[("Project folder<br/>JSON + media")]
  scr -- "invoke(command, args)" --> cmd
  cmd -- "events: engine-progress, menu" --> scr
  cmd -- "spawn: python -m module, args, env" --> mods
  mods -- "stdout: JSON lines<br/>progress, result, error" --> cmd
  mods <--> disk
  cmd <--> disk
  keyring --> cmd
```

| Interface | Technology | Data | Notes |
|---|---|---|---|
| UI to shell | Tauri `invoke` (in-process IPC) | JSON arguments and results | the UI never touches the file system or the network itself; its content security policy allows only its own files and the local asset protocol |
| Shell to UI | Tauri events | progress lines (`engine-progress`), menu choices (`menu`) | |
| Shell to engine | a child process: `python -m pulseframe_analysis.<module> <args>`, with `PYTHONPATH` set to the engine's code | arguments on the command line; provider keys as environment variables for that process only; results as JSON lines on stdout (`{"event":"progress"}`, `{"event":"result","data":...}`, `{"event":"error","message":...}`) | one process per job; a failure's message is the last `error` line or the tail of stderr |
| Engine to services | HTTPS (REST and polling) | as in 3.1 | all provider code is in the engine, so the shell never sees prompts or media |
| Engine and shell to disk | files | the project folder (section 8.1) | writes go through a write-then-rename helper; one writer per project (`projectlock.py`) |
| Agent to engine | MCP over stdio (the agent program starts `python -m pulseframe_analysis.agentapi serve <project>`), or over HTTP on `127.0.0.1` with a random bearer token | typed tool calls | see section 8.5 and `docs/AGENTS.md` |
| Update check | HTTPS GET of the public release list on GitHub, address fixed in `updates.py` | one read-only request | off unless the person asks or turns on a daily check |

## 3.3 Scope

**Inside:** the desktop program, its engine and its documentation, test suites and build pipeline.

**Outside, and deliberately so:** the AI services themselves (their quality, prices and terms), ComfyUI, the editors that import the film, any server of ours (there is none: no accounts, no uploads to us, no telemetry), and the rights to the songs people bring.
