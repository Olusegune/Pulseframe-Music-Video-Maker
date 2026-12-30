# Security review, 1.53.4 (2026-10-19)

A review of the whole product: the Rust shell, the React UI, the Python engine, the Tauri configuration and the build pipeline. It combines automated scanners with a reading of the code paths that matter most (anything that starts a process, reads a file or an archive, downloads something, spends money or accepts input from outside).

It is a review by the developer's assistant, not an independent penetration test. It finds what reading and scanning can find; it does not prove the absence of problems. A professional review before a commercial launch is still worth doing (see section 5).

## 1. What PULSEFRAME has to protect

| Asset | Why it matters | Where it lives |
|---|---|---|
| The person's **API keys** (fal.ai, Kie.ai, Google, OpenAI, OpenRouter, ElevenLabs) | they are money: a stolen key spends the person's account | the operating system's credential store |
| The person's **money** (renders are billable) | an unwanted render is a charge | the confirmation flow; the engine's guards |
| The person's **projects** (songs, scripts, pictures, films) | their work, possibly unreleased | folders on their computer |
| The person's **computer** | the program runs code, starts processes, downloads and installs packages | the shell and the engine |

There is no server of ours, no account system and no telemetry, so there is no central store of anything to breach. The threats are therefore: a malicious or malformed *file* (a project, a package, a script, a song), a malicious *network response* (a download, a provider's answer), a malicious *agent* or local process, and *mistakes* that spend money or lose work.

## 2. Method and results

| Check | Tool or method | Result |
|---|---|---|
| JavaScript packages, shipped and development | `npm audit` | **0 vulnerabilities.** Four advisories in the test tooling (Vitest's `tinypool`, `source-map-js`, `@vitest/mocker`) were cleared by upgrading Vitest 3 to 5; all 591 unit and component tests pass on it. |
| Rust packages | `cargo audit` (RustSec database), 493 crates | **0 vulnerabilities**; 11 maintenance notices (unmaintained or yanked crates such as `unic-*`, `proc-macro-error`, `zvariant`; `glib` and `zbus` are Linux-only). All are transitive through Tauri; nothing to do but follow Tauri's releases. Now a CI step. |
| Python packages | `pip-audit` on the pinned list | Pillow 13.0.0, pypdf 6.21.2, filelock 4.2.1 and certifi 2026.10.19 cleared 52 advisories (2026-10-26). **24 advisories remain, all in `torch` 2.6.0** (fixes need 2.7 to 2.13): torch and torchaudio are installed separately (CPU/GPU wheels) and the bump was not verified against the installer, so it is open (R9). Local-file inference only; no untrusted model files are loaded. `bandit -ll`: the one B324 (`sha1` picking a colour) is marked `usedforsecurity=False`. `cargo audit`: no vulnerabilities, 12 allowed warnings (yanked/unmaintained crates). |
| Accepted advisory (2026-12-21) | CI `pip-audit --ignore-vuln` | Pillow 13.0.0, CVE-2026-137940 (moderate): `ImageMath` integer divide or modulo can crash the process. No fixed release yet. The engine does not use `ImageMath`; other installed libraries were not checked for it. Only this ID is skipped. Remove the flag and bump Pillow when a fix ships. |
| Python code | `bandit`, medium severity and above | **No findings.** |
| Secrets in the repository | pattern search of the tracked files and a search of the history for key and certificate file names | **None found.** |
| Dangerous constructs | search for `shell=True`, `eval`, `exec`, `pickle`, `yaml.load`, `os.system`, `innerHTML`, `dangerouslySetInnerHTML` | **None in use.** (Two `__import__` calls are for fixed internal modules.) |
| Archive handling | read of the `.pulse` and Producer-package extraction | member paths are checked against the destination before writing; the package importer limits files and size; **one gap fixed** (S-09) |
| Process launches | read of every `Command::new` in the shell and every `subprocess` use in the engine | arguments are validated, ComfyUI's start path must be one of the detected installs; **two items fixed** (S-02, S-03) |
| Configuration | read of `tauri.conf.json`, capabilities, the content security policy | strong CSP; minimal capabilities; **one broad setting noted** (S-05) |
| Agent interface | read of the rules in `docs/AGENTS.md` and the tests (`analysis/tests/test_agentapi.py`, `analysis/tests/test_agent_http.py`) | propose-only by default, no keys, local-only HTTP with a token; sound |
| Spend gating | read of `queue_render`, `enqueue` and the routing guard | the engine's guards are sound; the confirmation is now a token the shell checks (S-01, fixed), including the engine's own follow-up commands; only renders the renderer queues by itself (automatic retry, one re-make of a failed keyframe) rely on the engine's guards |

## 3. Findings

Severity is the effect if it were exploited or went wrong, in this product's setting. **Status:** *fixed* (in 1.53.4, with a test), *open* (recommended, not done) or *accepted* (understood, not worth changing now).

| ID | Severity | Finding | Status |
|---|---|---|---|
| **S-01** | Medium | **The price confirmation was enforced only by the screens.** `queue_render` (shell) checked that a key exists; the engine refuses Local First, over-budget, blank-prompt and locked-shot renders and never double-queues. But nothing verified that the person confirmed: a screen that called `queue_render` directly would have been charged-before-asking. (Agents cannot: their renders are requests.) | **fixed** (unreleased). `confirm_spend` (shell) gives a random, single-use token that runs out after two minutes and is bound to one batch (project folder, provider, kind, the shots sorted). `queue_render`, and applying an agent's render request, refuse a paid batch without a matching token; free ComfyUI work is exempt. `api.queueRender` obtains the token at the confirming click, and `spendgate.test.ts` lists the only screens allowed to call it. The engine also has a hard per-batch ceiling (`routing.guard`: 120 shots, $250) that no mode or budget raises. Tests: Rust `a_spend_token_is_single_use_bound_to_its_batch_and_expires` and two more, `src/__tests__/spendgate.test.ts`, `component/spendgate.dom.test.tsx`, `analysis/tests/test_routing.py`. **Limits:** the token proves the shell was asked, not that a person looked at the screen (the UI is trusted code); and two kinds of render are still queued without a person's click, inside the renderer and only after a render the person already confirmed: the opt-in setting *Retry failed videos on a cheaper model* (`retrycheap.after_failure`, one try per failure, only on a model that costs less) and the single automatic re-make of a keyframe that failed its check (`stills.after_still`). They rely on the engine's mode, budget and ceiling guards. Not verified against real providers. **Follow-up commands (closed):** the engine's own follow-up renders also need a token now. The shell asks `pulseframe_analysis.spendplan` what the action would queue (it changes nothing), and the token must be for exactly that batch; the screen gets the same plan from `spend_plan`, so it cannot confirm one batch and run another. Covered: cheaper retry (`retry_cheaper` `retry`), Fix a hand (`hand_fix` `queue`, one entry per version), keyframe remake and remodel (`keyframe_set`), the Supervisor's Fix / Regenerate for one finding or a group (`supervisor`), Compose's motion take (`compose` `queue_motion`), Overnight's cloud keyframes in Hybrid mode (`overnight` `start`; its `confirmed` flag is gone, a token replaces it) and the budget guard's reroute to another service (`budget` `reroute`). Free ComfyUI work and every plan, list or accept action stay exempt. Tests: Rust `only_the_actions_that_can_queue_a_render_need_a_spend_token`, `a_plan_from_the_engine_is_read_strictly_and_binds_the_token`, `every_billable_command_calls_the_gate_before_the_engine`; `analysis/tests/test_spendplan.py` (including a scan that fails when a new module calls `enqueue` without an entry); `src/__tests__/spendgate.test.ts` (the api layer, the table matching `spend_needed`, the screens allowed to run each path); `component/spendfollowups.dom.test.tsx`. Hand fix's *Find the hand* (a few cents on the AI brain's vision model) and keyframe checks are model calls, not renders, and are priced on their screens only. |
| **S-02** | Medium | **`get-pip.py` was downloaded from `bootstrap.pypa.io` and run with no check** during the first-launch engine setup (the embedded Python itself was already checked against a SHA-256). A script that is downloaded and run is only as safe as the address. | **fixed.** Pinned to one commit of `pypa/get-pip` and verified against its SHA-256 before it runs; the live file was confirmed identical, and the download and digest were verified with the same tools the app uses. Test: `the_pinned_installer_script_has_a_commit_and_a_full_digest`. |
| **S-03** | Low | The shell started `curl` and `certutil` by bare name, so a folder earlier on the search path could stand in for them. | **fixed.** On Windows they are started by their full path in `System32` (`system_tool`). `nvidia-smi` (a read-only query) still uses its name. |
| **S-04** | Medium | **The engine's packages are installed without hashes.** `requirements-engine.txt` pins versions, but pip is not told to require hashes, so a compromised index or mirror could serve a different file under the same version. PyTorch comes from `download.pytorch.org`. On macOS, the Python build is chosen from the GitHub API's "latest" with no digest check (the Windows embedded Python is checked). | **open.** Recommended: generate a hashed requirements file per platform (`pip-compile --generate-hashes`) and install with `--require-hashes`; pin the macOS Python build and check its digest. |
| **S-05** | Low | **The asset protocol's scope is `$DOCUMENT/**` and `$HOME/**`.** The UI loads pictures and video through `asset:` URLs. If the UI were ever made to run attacker-supplied script (blocked today by the content security policy, which allows only the app's own scripts), it could read any file under the home folder through them. | **open.** Recommended: start with an empty scope and allow each project's folder when it is opened (`asset_protocol_scope().allow_directory`). Needs a careful pass in the real app so no media stops showing. |
| **S-06** | Low | **Every render process receives every provider key** in its environment (`provider_env`). | **partly fixed.** The price check (`render_estimate`) now gets only the key for the provider asked about (`provider_env_only`). The background renderer still gets all keys because one renderer serves a project's jobs across providers, with fallbacks and the visual review; narrowing it means reading the queued jobs first and needs a run against real providers. (Related: section 11, R8 of the architecture.) |
| **S-07** | Info | Development-tool advisories (a critical prototype-pollution gadget in `tinypool`, which is not shipped). | **fixed** by the Vitest upgrade; `npm audit` is clean for all dependencies. |
| **S-08** | Info | Eleven maintenance notices from `cargo audit`. | **accepted**; follow Tauri's updates. `cargo audit` now runs in CI, so a real vulnerability will fail the build. |
| **S-09** | Low | **A `.pulse` file could fill the drive.** Each member's path was already checked, but nothing compared the size it expands to with the free space. | **fixed.** The declared size is compared with the free space before anything is written, with a plain message. Tests: `analysis/tests/test_packer_space.py`. |
| **S-10** | Info | The agent's HTTP token is printed once to the terminal that started the server, and a tunnel the person opens makes the project readable to whoever holds it. | **accepted**; documented in `docs/AGENTS.md`; the server is read-and-propose only and local by default. |
| **S-11** | Info | The UI opens URLs and reveals files through the opener permission. Every URL is a fixed address or one the engine takes from a fixed constant (the releases page, the ComfyUI download page, the online guide); files revealed are ones the app itself made. | **accepted.** |
| **S-12** | Info | The installer is **not code-signed**. Windows warns on install. In-app updates are checked against PULSEFRAME's update key (1.146.0); the private key has no password and lives on the owner's computer. | **open** for code signing (architecture risk R4; `docs/CODE_SIGNING.md`). |

## 4. What was checked and found sound

- **Keys** are only in the credential store. They are read to be put in the environment of one engine process; they are not written to projects, logs or settings. A search of the repository and its history found none.
- **The web view** has a strict content security policy: scripts only from the app itself, no objects, no frames, forms disabled, connections only to the shell. The UI has no network access of its own, and there is no use of `innerHTML`, `dangerouslySetInnerHTML` or `eval`.
- **The shell is a gatekeeper.** A project path must contain `project.json`. The engine is only asked for named jobs. Library actions are checked against a list. Export sizes, folders and file names are validated before a process is started (and again in the engine, which also never overwrites an existing file). ComfyUI is only ever started from an install the engine found itself.
- **Names from outside** (a shot id typed in the app, written by an AI, read from an imported package) go through `safe.py` before becoming part of a path; many tests in `analysis/tests/test_security.py` and its siblings cover hostile ids, layer names, settings from another project and writes outside the project.
- **Archives** (`.pulse` projects, Producer packages): every member's real path is checked against the destination; the package importer refuses too many files or too large a declared size; a `.pulse` file is never extracted over an existing project.
- **Downloads** that run code are checked: the embedded Python and (now) the pip installer against SHA-256; downloads resume and are discarded if damaged.
- **The update check** contacts only `api.github.com` over HTTPS and follows redirects only inside it; the address is fixed in the code.
- **Agents:** one project each, propose-only by default, no keys, renders as priced requests, local-only HTTP with a 256-bit constant-time-compared bearer token, rejection of any request with an `Origin` or a different host name (which defeats DNS rebinding), small request limits, everything logged.
- **Money:** a job is written before the billable call and is never re-sent after an interruption; Local First mode refuses paid work; a project budget refuses a batch that will not fit.
- **The look check** (`keyframecheck`, shell command `keyframe_check`, actions `check` and `fix` only) reads the project's own keyframe pictures with Pillow and numpy, sends nothing, queues nothing and spends nothing (`check`, `fix`, `faces_plan`). The opt-in `faces` action is the exception: it sends small JPEG copies (512 px, at most 8 per person, 4 people) of the keyframes to the AI brain's vision model, so the screen says what is sent and asks first; the shell hands that one process the OpenAI key only (`provider_env_only`), and a local model gets nothing. It is a model call, not a render, so it needs no spend token, like Hand fix's *Find the hand* and the keyframe checks. `fix` writes only two option fields of `grade.json` (`neutralise`, `denoise` set to `light`) and the colour statistics it measured; the strings it accepts are a fixed pair. "Make these stills again" and "Test one shot first" are ordinary renders: they go through `api.queueRender`, so each needs the price confirmation and a one-use spend token; `OneShotTest.tsx` is on the audited list in `spendgate.test.ts`, which also checks that it queues only from the price sheet. Tests: `analysis/tests/test_keyframecheck.py`, `src/__tests__/component/lookcheck.dom.test.tsx`, `oneshottest.dom.test.tsx`.
- **Python code:** no `shell=True`, `eval`, `exec`, `pickle` or unsafe YAML; `bandit` is clean at medium and above.

## 5. Recommended next steps, in order

1. ~~**S-01** a confirmation token for spending~~ (done).
2. **S-12** a code-signing certificate and a signed updater; opt-in crash reports so problems are seen.
3. **S-04** hashed, per-platform requirements and a pinned macOS Python.
4. **S-05** a runtime asset scope limited to open projects, tested in the real app.
5. **S-06** one key per render process.
6. An independent penetration test of the installed program, and a read of each provider's terms, before charging for it.
7. Keep the scans running: `npm audit`, `cargo audit`, `pip-audit` and `bandit` are CI steps, and `.github/workflows/weekly-audit.yml` runs them every Monday so a new advisory is seen even when nothing was pushed; Dependabot (`.github/dependabot.yml`) proposes updates weekly.

## 5b. Watch my film (1.87.0)

The one place the film leaves the computer. Decisions and limits: [WATCH_MY_FILM_PLAN.md](WATCH_MY_FILM_PLAN.md). In short: only a press of the button after a sheet that names the recipient, the part and the price; the engine also refuses without the confirm code made for that exact part; a small preview clip sent inline and deleted afterwards; only the Google key reaches the process, in a header; the answer is untrusted and checked field by field, with shots worked out from times and never taken from it; notes only, no edits. Tests: `analysis/tests/test_watchfilm.py`, `src/__tests__/watchfilm.test.tsx`, the e2e in `e2e/studio.spec.ts`. Not done: the remote Rafter scan, and a run against the real service.

## 5c. Launch without a fresh remote scan (decided 2026-12-06)

The remote Rafter scan was attempted on 1.90.0 and refused: "Fast scan limit reached (1/1 used this billing period)". Nothing was scanned. The owner decided to launch without it. The last full remote scan is the one of 2026-10-08. Everything since (1.53 to 1.90.0) was covered by: the offline secrets scan (patterns only in the last run), `bandit` at medium and up (clean), `npm audit` (0), the security test group (416 passed), and the written reviews in sections 5b and in `ASSISTANT_PANEL_PLAN.md` ("Security review of steps 3 and 4"). `pip-audit` was not run (not installed). Run the remote scan when the quota resets or the plan is upgraded and record it here.

## 6. How to repeat this review

```
npm audit                                   # JavaScript packages, shipped and development
cargo audit --file src-tauri/Cargo.lock     # Rust packages (cargo install cargo-audit)
cd analysis
python -m pip_audit -r requirements-engine.txt --no-deps --disable-pip
python -m bandit -q -r pulseframe_analysis -ll
python -m pytest -m security                # hostile input, unsafe paths, leaked secrets
```

and read again: every `Command::new` in `src-tauri/src/lib.rs`, every `subprocess` and archive call in `analysis/pulseframe_analysis/`, `src-tauri/tauri.conf.json` and `src-tauri/capabilities/`. The earlier scan with Rafter (2026-10-08) is recorded in [TESTING.md](TESTING.md).
