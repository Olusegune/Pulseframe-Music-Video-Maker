# 12. Glossary

| Term | Meaning |
|---|---|
| **Actions menu** | the Studio's top-bar menu holding everything except the one next step (Ask the Director, Autopilot, Select & review, Render, own media, overnight) |
| **Agent** | an AI program (Claude, ChatGPT...) connected to PULSEFRAME through MCP to look at a project and propose changes |
| **AI brain** | the language model that plans, directs, choreographs and reviews: OpenAI, OpenRouter or Gemini in the cloud, or Ollama / LM Studio on this computer |
| **Autopilot** | a mode that takes a song to a finished video, stopping only for the person's decisions |
| **Capability manifest** | data describing one model: its inputs, limits, prices and reference slots; the basis of Director Mode's panels |
| **Compose** | the shot tab for start and end frames, references and motion control |
| **Contract** | see *Shot Contract* |
| **Director** | the part of the engine (`director.py`) that turns a plan into directed shots; also what the person is called: they are the director |
| **Director Mode** | the Studio view with every model input and reference visible, as against *Simple* mode |
| **Engine** | the Python modules in `analysis/pulseframe_analysis/` that do all film work |
| **Export Guardian** | the check of the plan before a film is made and of the film after (`guardian.py`) |
| **Export validator** | eight pass/warn/fail checks of the finished film, saved as `export_report.json` (`export_validate.py`) |
| **Golden Path** | the order of work: Song, Plan, References, Keyframes, Video, Export; free steps first, paid steps marked |
| **Job** | one render, kept in `jobs.json` with a state: queued, submitting, submitted, ready, failed, uncertain, dismissed |
| **Keyframe** | the still picture of a shot that the video then starts from, so faces and clothes stay the same |
| **Local First** | a project mode that refuses all paid cloud work; rendering is free on ComfyUI |
| **MCP** | Model Context Protocol: how an agent calls tools; used over standard input/output or local HTTP |
| **Overnight** | rendering keyframes, videos and the export on ComfyUI while the person sleeps |
| **Producer** | the planner that designs a whole production (cast, outfits, props, places, movement, shots) from a song; also a ChatGPT plugin whose packages PULSEFRAME can import |
| **Production package** | a ZIP, folder or manifest from the Producer, imported into a project |
| **`.pulse` file** | a whole project in one file, for sharing or moving |
| **`.pulseframe` file** | a small document that opens a project folder when double-clicked |
| **Rail** | the left column of the Studio: the main places, the tools of the current step, and *More* |
| **Sheet** | the one dialog component every pop-up is built on |
| **Shot** | one stretch of the song with one picture idea; the unit of planning and rendering |
| **Shot Contract** | the provider-independent description of a shot (what happens, camera, lighting, people, timing) that is compiled into a request for a particular model |
| **Show** | a musical or multi-song production: numbers and spoken scenes with one cast |
| **SongMap** | the result of listening to a song: tempo, beats, sections, energy, lyrics with timing (`songmap.json`) |
| **Supervisor** | the queue of every quality finding with a decision for each |
| **Take** | one rendered video of a shot; every render is kept as another take |
| **Version** | either another take, or a named snapshot of the choices that make the whole cut |
