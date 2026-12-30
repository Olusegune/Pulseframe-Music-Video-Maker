# 7. Deployment view

## 7.1 On the person's computer

```mermaid
flowchart TB
  subgraph pc["Windows 11 computer"]
    subgraph install["Program Files: PULSEFRAME (installer, about 7 MB)"]
      exe["pulseframe.exe: the Tauri shell + the UI"]
      code["engine/: the engine's Python files, requirements-engine.txt"]
    end
    subgraph local["%LOCALAPPDATA%/com.pulseframe.app"]
      env["engine-env/: embedded Python and packages (about 2-3 GB)"]
      models["models: Whisper, Demucs (downloaded on first use)"]
    end
    subgraph roaming["%APPDATA%/com.pulseframe.app"]
      recent["recent.json: the Recent list"]
    end
    subgraph docs["Documents/PULSEFRAME"]
      proj["Project folders: project.json, songmap.json, jobs.json, media..."]
    end
    cred[("Windows Credential Manager: service pulseframe")]
    webview["WebView2: draws the UI"]
  end
  exe --> webview
  exe -->|"spawns"| env
  env -->|"imports"| code
  exe --> cred
  env --> proj
  exe --> proj
```

| Item | Where | Notes |
|---|---|---|
| Shell and UI | the install folder | the UI is the Vite build embedded in the executable; the guide and its pictures are loaded when the guide is opened |
| Engine code | `resources/engine/` beside the program | plain `.py` files; refreshed on every launch through a `.pth` file in the environment, so an app update never needs a new environment |
| Engine environment | `engine-env/` under the app's local data | created by `setup_engine` on first launch; PyTorch for CPU or CUDA is chosen for the machine |
| Projects | `Documents/PULSEFRAME/<Title>.pulseframe/` by default, anywhere the person chooses | a folder per project; `Save as One File (.pulse)` packs one for sharing |
| Keys | the credential store | never in a project, a log or a settings file |
| Recent list and window settings | the app's data folders and the web view's local storage | conveniences only: losing them loses nothing |

macOS is the same shape (`.dmg`, the Keychain, `~/Library/Application Support`); it is built and compile-checked in CI but not used by hand yet.

## 7.2 For development

`npm run tauri dev` compiles the shell and starts the UI with hot reload; the engine runs from `analysis/.venv` when that folder exists (the shell looks for it first). `npm run dev` alone gives the UI in a browser; open `http://localhost:1420/?mock` for the version with sample data and no shell, which is also what the browser tests and the guide's screenshots use. [SETUP.md](../../SETUP.md) has the steps for a new machine.

## 7.3 The build pipeline

`.github/workflows/build.yml` runs on every push to `main`, every pull request and every `v*` tag.

```mermaid
flowchart LR
  push([push or pull request]) --> checks
  push --> browser
  push --> mac["macos-compile<br/>(not on pull requests)"]
  push --> engine
  checks["checks<br/>tsc, vitest (unit + component),<br/>npm audit, vite build,<br/>clippy, cargo test,<br/>engine compiles"]
  browser["browser<br/>Playwright: behaviour<br/>+ axe accessibility"]
  engine["engine (Windows, macOS)<br/>install pinned packages,<br/>pytest by kind, export validator,<br/>bandit, pip-audit,<br/>analyse a generated song"]
  tag([v* tag, or run by hand]) --> installers
  checks --> installers
  installers["installers<br/>Windows x64 (.exe),<br/>macOS arm64 and x64 (.dmg)<br/>draft release"]
```

| Job | Proves |
|---|---|
| `checks` | the screens type-check; unit and component tests pass; no known vulnerability in shipped JavaScript packages; the production bundle builds; the shell passes clippy with warnings as errors; its tests pass |
| `browser` | the real screens work in a browser and have no serious or critical WCAG 2.1 A/AA violation |
| `engine` | the pinned Python packages install; every engine test kind passes on Windows (and macOS off pull requests); the engine's own security scans are clean; a generated test song is analysed to the known answer (120 BPM, six sections) |
| `macos-compile` | the shell compiles and bundles on macOS |
| `installers` | installers are built and attached to a draft release; if a signing certificate is configured as a secret, the Windows build is signed and the build fails rather than ship unsigned when one was expected (`PULSEFRAME_REQUIRE_SIGNING`) |

Releases are made by tagging; today the installers are unsigned (no certificate is configured), so Windows shows a SmartScreen warning. See [CODE_SIGNING.md](../CODE_SIGNING.md).

## 7.4 Updates

*Settings → Updates* (and a daily check that can be switched off) reads the public release list on GitHub. A build that carries the public update key can install a newer release after the person presses **Install**; the download is refused unless it was signed with the private key. Other copies get a link to the releases page. Engine code updates with the program; the Python environment persists across updates.
