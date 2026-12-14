# Handover: continuing on another PC

Written 2026-12-13, after 1.118.0.

## Where things stand
- `v1.118.0` is tagged at `9180bf2`. `main` is the PR 38 merge commit one step later (`b85fb91` when this was written), which also added this file. A release folder named `..._9180bf2` is the tag, not `main`.
- 1.118.0 added: a File menu inside the window (the native menu bar could be missing), a fix for lip-sync uploads that hung, exports that appear only when finished, a warning for shots hidden by cutaways, upscale list prices, a phone copy on export, motion rules per art style, and saved "worlds". See `CHANGELOG.md`.
- The tag starts GitHub's installer build into a **draft** release. Check that it finished; publishing it is the owner's decision.
- All local branches were on GitHub when this was written.

## Set up the new PC
1. Install Git, Node 22, Rust (stable), Python 3.11 and the Tauri prerequisites for Windows (Microsoft C++ Build Tools and WebView2; see the Tauri docs).
2. `git clone https://github.com/Olusegune/Pulseframe-Music-Video-Maker`
3. `npm install`
4. `pip install -r analysis/requirements-engine.txt` (and `pytest`), ideally in a virtual environment.
5. `npm run tauri dev`, or `npm run tauri build` for installers.
6. Smoke test: open the File menu, check whether the native File/View/Help bar is back, and open a copied project. This also settles the first item under "Not yet checked".

To only try the app, install the setup .exe or unzip the portable build from the release folder instead; no toolchain is needed.

## What does not come with the clone
- **Video projects.** They are folders on the old PC. Copy the whole project folder, or in the app use **File > Save as one file (.pulse)** and open that on the new PC. A .pulse file does not carry installed fonts or pictures kept outside the project.
- **API keys.** They live in the Windows credential store. Enter them again in **Settings**.
- **Saved worlds.** `%APPDATA%\PULSEFRAME\worlds.json`; close the app, then copy it to keep them.
- **Built installers** on the old Desktop, and the coding assistant's own notes and settings. The parts that matter are below.

## Not yet checked
- The merged 1.118.0 build has not been run. An earlier 1.118.0 build was installed and showed the new File button; whether the native File/View/Help bar is back was not confirmed.
- No paid render has used the new motion wording or the upscale price sheet.
- No paid "Watch my film" run has been recorded as tested.
- No macOS installer has been tried, and builds are unsigned (`docs/CODE_SIGNING.md`).
- The online `rafter run` scan did not run for 1.118.0 (quota used up); only the local secrets scan and a manual review.

## What is left (in order)
1. Free: run the merged 1.118.0 build and do the smoke test above.
2. Real "Watch my film" run (about 2 cents per minute of film; needs the Google key in Settings and the owner pressing "Send and watch").
3. Paid test render with the new motion wording and upscale prices. Quote the price first and get a yes.
4. Try the installers on a clean Windows user (SmartScreen wording, uninstall, the MSI) and on macOS.
5. Owner only: turn on in-app updates (steps below), code-signing certificate, publish the draft 1.118.0 release, re-run `rafter` when quota returns, run `pip-audit` (never run).
6. Film items: S02-04 lip-synced take not selected; overlay "Your text" at 65.5 to 69.5 s needs a decision before export.

## Turn on in-app updates (owner, once)
The updater is built and tested in code, but off until the update-signing key exists: `pubkey` in `src-tauri/tauri.conf.json` is empty on purpose, and a copy without it only offers the download page.
1. In the repo folder run `powershell -ExecutionPolicy Bypass -File scripts/make-update-key.ps1`. Choose a password when asked. The private key is saved to `%USERPROFILE%\.tauri\pulseframe-update.key` and the public key is written into `tauri.conf.json`.
2. Back up the key file and the password somewhere safe. If they are lost, installed copies can never be updated again. Never commit the key or paste it in chat; the script refuses to make a second key.
3. On GitHub, Settings > Secrets and variables > Actions, add `TAURI_SIGNING_PRIVATE_KEY` (the whole key file) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. The build then makes signed update files and `latest.json` by itself.
4. Commit the `pubkey` change and release the next version. Copies built earlier (including 1.118.0) lack the key and keep using the download page.
5. Releases stay drafts and the updater reads the newest *published* release, so nobody is offered an update until the owner publishes it.
See `docs/UPDATES.md`.

## Open work
- Draft PRs 34 and 35, and about 20 Dependabot PRs, are untouched.
- Blender Shot Bridge: all five steps are built and tested on Blender 5.2 only; no paid render with a reference has been made (`docs/BLENDER_SHOT_BRIDGE_PLAN.md`). Planned as a post-launch update.
- Unused art: 61 pose icons and five control illustrations.
- Before launch: `docs/LAUNCH_CHECKLIST.md` (written at 1.90.0, so some items there are out of date; this file wins).
- Possible next step for "worlds": they carry style, rules, palette and colour grade, not characters.

## Test notes
- Commands are in `CLAUDE.md` and `docs/TESTING.md`.
- `analysis/tests/test_claude_brain.py` needs the `anthropic` package; without it that file is now skipped (it used to stop the whole pytest run at collection).
- Linux CI uses wider fonts than Windows, so check top-bar changes at several widths.
- The asset-generation end-to-end test now writes screenshots to `test-results/docshots`; set `UPDATE_DOCSHOTS=1` to refresh `docs/img/asset-generation-*.png` on purpose.

## Working agreements
- Quote the price and get a yes before any paid render. Kie.ai first, fal.ai as backup.
- Never ask for or type API keys in chat.
- Merging into `main`, tagging and releasing need the owner's approval each time.
- Each new version's installers (setup .exe, .msi, portable .zip), source .zip and `SHA256SUMS.txt` go in a new Desktop folder; earlier ones are never overwritten.
- Paid scan tiers only after asking.
