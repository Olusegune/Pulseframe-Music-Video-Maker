# PULSEFRAME

**Direct music into motion.** PULSEFRAME turns a song into a directed music video. It listens to the music, plans every shot on the beat, renders the shots with the AI models you choose (or for free on your own ComfyUI), checks them, and exports the finished video with your song as the soundtrack.

You stay the director. Nothing is charged to your accounts without a confirmation that shows the price first.

## Install

Windows 10/11 (64-bit): run `PULSEFRAME_<version>_x64-setup.exe`. On first launch PULSEFRAME sets up its engine once (about 2 GB, or 3 GB with an NVIDIA card).

## Documentation

**Language.** The screens are available in English, Korean (한국어), Simplified Chinese (简体中文), Spanish (Español) and Japanese (日本語): press the globe at the top of the Home screen.

The user guide is built into the app: **Documentation** on the Home screen, in Settings, or press `F1`. The same guide is at [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md). Importing packages from PULSEFRAME Producer is described in [docs/PRODUCER_IMPORT.md](docs/PRODUCER_IMPORT.md), and the instructions for making one are in [docs/PRODUCER_PLUGIN_INSTRUCTIONS.md](docs/PRODUCER_PLUGIN_INSTRUCTIONS.md).

For developers: the architecture in the twelve [arc42](https://arc42.org) sections is in [docs/architecture](docs/architecture/README.md); the security review is [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md); how the project is tested (engine, components, browser, accessibility) is [docs/TESTING.md](docs/TESTING.md); the requirements the product promises are [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md).

## What it does

- **Two ways to work**: **Simple Mode** takes you from story to finished video on one page of shot cards; **Director Mode** opens every tool.
- **Your choice of AI brain**: Claude, OpenAI, Google Gemini, OpenRouter, or a free model on your own computer.
- **Upscales with Topaz**: through Kie.ai or fal.ai, or with your own Topaz key and your choice of model, for pictures and video.
- **Understands the song**: tempo, beats, sections, energy, vocals and lyric timing.
- **Directs**: creative directions, a treatment, and a shot list timed to the music; or follows your own script.
- **Create from song**: the Producer plans the whole production inside the app: cast with locked looks and one outfit each, props, places, movement and a shot list laid on your song's lyric lines. You approve and reshape each step ("make the mother more theatrical"), and it imports exactly like a package from the Producer plugin.
- **Camera and lighting by name**: shot size, angle, movement, lens, lighting and focus (including rack focus) for every shot, chosen by the Director or by you.
- **Renders** on fal.ai, Kie.ai, Google, or free on ComfyUI, in five modes: Cheapest, Hybrid, Local First, Balanced, Premium.
- **Select & review**: pick shots, choose between keyframe options, and pay for video only where the still is right.
- **Keeps your characters consistent** with a Reference library, a Production Bible and per-shot locked designs.
- **Makes musicals**: a **Show** holds acts of songs and spoken scenes with one shared cast, look and Production Bible. Dialogue is voiced per character (MiniMax or any ElevenLabs voice), recorded by your own actors, or spoken by the video model itself (native dialogue), and timed so the director cuts on the lines. Import a whole script into acts, numbers and scenes, give characters a costume per act, add intermission cards and ambience, set a show budget, render the whole show overnight on ComfyUI, and export it as one film with subtitles and chapters.
- **Makes songs** (optional): compose one with ElevenLabs Music from your tagged lyrics or a description, or bring your own.
- **Imports production packages** from PULSEFRAME Producer, generates pictures for assets the package only described, and shows what the Director merged, with a one-click split back.
- **Directs the performance**: an emotion map read from your lyrics (not the tempo), what each character feels inside and shows outside, acting beats timed on the song, and creative controls (more restrained, longer hesitation, less dancing). Nothing dances unless it was asked for. A free rehearsal plays the song with your approved pictures and the acting direction before you pay for video.
- **Makes pictures with Seedream 5.0 Pro** through fal.ai or Kie.ai, with Auto picking the cheaper route and showing its price.
- **Supervises**: review findings, lip-sync checks and render problems in one place.
- **Exports** for YouTube, cinema, vertical and square, with editable **lyric captions** and **on-screen text** (titles, signs, charts) in the fonts you choose, plus a matching subtitles file.
- **Plans for the time a shot has**: each video prompt says how much of its clip the film keeps, the Director gives every beat room to read, and Export lets you keep the one beat that matters when a shot holds too much.
- **Open to AI agents, on your terms**: an MCP server (Claude Desktop, Claude Code) and a local-only HTTP server (web programs through a tunnel you open). Agents can look and suggest; every change and every render waits for your Apply, with its price. See `docs/AGENTS.md`.
- **Checks every export** with eight pass/warn/fail checks (length, frames per shot, footage left out, right picture, black, frozen picture, missing media, sound sync) and a saved `export_report.json`; a shot whose action resolves at the end of its take shows that end by default. See `docs/EXPORT_VALIDATION.md`.
- **Shows what the film keeps**: choose which part of a take each shot shows (start, end, from a second, or fit by speed), see it on the timeline, and an Export check says what was left out before and after the film is made.
- **Reviews the whole cut** (beat, high point, crowded shots, footage left out, continuity), with fixes you accept one by one; keeps **versions** of your choices and compares two cuts side by side; shows the **sound and words** and the **cast's wardrobe** on one board each.
- **Works with AI agents** through the Model Context Protocol, under rules you control (one project, suggestions only until you apply them, no spending, no deleting): see [docs/AGENTS.md](docs/AGENTS.md).
- **Sends to Premiere Pro or DaVinci Resolve**: one import file with the finished film and every shot as timelines.
- **Protects your work**: approved takes are never overwritten, and automatic backups can restore any earlier state.

## Security and privacy

API keys are stored only in the operating system's credential store (Windows Credential Manager, macOS Keychain), never in projects or logs. Projects stay on your computer; material is sent only to the services you set up, when you use them. The full list is in [docs/PRIVACY.md](docs/PRIVACY.md).

## Problems and suggestions

Open an [issue](https://github.com/Olusegune/Pulseframe-Music-Video-Maker/issues). Leave out keys and private material.

## Development

Requirements: Node 20+, Rust (stable), Python 3.11.

```bash
npm install
npm run tauri dev
```

Tests:

```bash
npx vitest run
```

```bash
cd analysis && python -m pytest -q
```

Release build (installer in `src-tauri/target/release/bundle/`; signing setup in [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md)):

```bash
npm run tauri build
```

Layout: `src/` (React UI), `src-tauri/` (Tauri shell and commands), `analysis/pulseframe_analysis/` (the Python engine: analysis, direction, rendering, export), `docs/` (guide and release notes).

See [CHANGELOG.md](CHANGELOG.md) for what changed in each release.

## License

Proprietary. Copyright (c) 2026 PULSEFRAME. All rights reserved. See [LICENSE.txt](LICENSE.txt). Not for redistribution.
