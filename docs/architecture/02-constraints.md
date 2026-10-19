# 2. Constraints

## 2.1 Technical constraints

| Constraint | Detail |
|---|---|
| Platform | Windows 10/11 x64 is the main target and the only one used by hand. macOS (Apple Silicon and Intel) builds are made in CI and compile-checked; Linux is not a target. |
| Shell | Tauri 2 (Rust) with the system web view (WebView2 on Windows). The UI is React 19 + TypeScript, built with Vite. |
| Engine | Python 3.11. The heavy parts (audio analysis, rendering, export) are Python modules in `analysis/pulseframe_analysis/`, run as separate processes. |
| Video | ffmpeg, supplied by the `imageio-ffmpeg` package (no separate install). |
| Audio and speech models | Demucs (vocal separation) and faster-whisper (lyric timing) download themselves on first use. PyTorch is installed separately (CPU, or CUDA with an NVIDIA card). |
| Accounts | Bring your own keys: fal.ai, Kie.ai, Google (Gemini, Veo), OpenAI, OpenRouter, ElevenLabs. None is bundled. ComfyUI, Ollama and LM Studio need no key. |
| Secrets | Keys live only in the operating system's credential store (Windows Credential Manager, macOS Keychain), service name `pulseframe`. |
| Size | The installer is about 7 MB. The engine (Python environment and packages) is about 2 GB, 3 GB with an NVIDIA card, and is downloaded once, on first launch. |
| Network | Everything free works offline. The network is used only for: the AI services the person chose, the one-time engine and model downloads, the update check, and ComfyUI's own downloads. |

## 2.2 Organisational constraints

- A single developer. The architecture favours few moving parts, plain files and tests over services and infrastructure.
- Proprietary licence (`LICENSE.txt`); the source is private. Third-party packages are pinned in `analysis/requirements-engine.txt` and `package-lock.json` / `Cargo.lock`.
- Releases are built by GitHub Actions on a version tag, or by hand (`.github/workflows/build.yml`). The Windows installer is not yet code-signed (section 11).
- The product is shown to its users as one program; the Rust shell and the Python engine are internal and not a public API (apart from the agent tools, section 3).

## 2.3 Conventions

- Every engine test carries a marker (unit, integration, e2e, regression, acceptance, security); see [TESTING.md](../TESTING.md).
- The UI says things in plain sentences; technical text goes to the console (section 8.4).
- Version numbers are kept equal in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `public/version.json`; a test keeps the splash version equal to the app's.

## 2.4 Where the build differs from the original plan

[PLAN.md](../PLAN.md) recorded decisions made at the start. Two of them were not followed as written; both are deliberate and are recorded as decisions in section 9.

| PLAN.md said | As built | See |
|---|---|---|
| Project format: a `.pulseframe` folder with `project.db` (SQLite) | a folder of JSON files and media (`project.json`, `songmap.json`, `jobs.json`, ...) plus a small `<Title>.pulseframe` document file that opens the folder | ADR-3 |
| Music intelligence: a Python sidecar built with PyInstaller per platform | the engine's code ships as plain Python files in the app; the Python environment is installed on first launch into the user's local app data | ADR-2, ADR-7 |
| Release: `.msi` / universal `.dmg`, notarised and signed | an NSIS `.exe` installer for Windows and `.dmg` files for macOS; signing is scripted but no certificate is configured | section 11 |
