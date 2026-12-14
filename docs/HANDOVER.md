# Handover: continuing on another PC

Written 2026-12-13, after 1.118.0.

## Where things stand
- `main` is at `9180bf2` (PR 38 merged), tagged `v1.118.0`.
- 1.118.0 added: a File menu inside the window (the native menu bar could be missing), a fix for lip-sync uploads that hung, exports that appear only when finished, a warning for shots hidden by cutaways, upscale list prices, a phone copy on export, motion rules per art style, and saved "worlds". See `CHANGELOG.md`.
- The tag starts GitHub's installer build into a **draft** release. Check that it finished; publishing it is the owner's decision.
- All local branches were on GitHub when this was written.

## Set up the new PC
1. Install Git, Node 22, Rust (stable), Python 3.11 and the Tauri prerequisites for Windows.
2. `git clone https://github.com/Olusegune/Pulseframe-Music-Video-Maker`
3. `npm install`
4. `pip install -r analysis/requirements-engine.txt` (and `pytest`), ideally in a virtual environment.
5. `npm run tauri dev`, or `npm run tauri build` for installers.

## What does not come with the clone
- **Video projects.** They are folders on the old PC. Copy the whole project folder, or in the app use **File > Save as one file (.pulse)** and open that on the new PC. A .pulse file does not carry installed fonts or pictures kept outside the project.
- **API keys.** They live in the Windows credential store. Enter them again in **Settings**.
- **Saved worlds.** `%APPDATA%\PULSEFRAME\worlds.json`; copy it to keep them.
- **Built installers** on the old Desktop, and the coding assistant's own notes and settings. The parts that matter are below.

## Not yet checked
- The merged 1.118.0 build has not been run. An earlier 1.118.0 build was installed and showed the new File button; whether the native File/View/Help bar is back was not confirmed.
- No paid render has used the new motion wording or the upscale price sheet.
- No paid "Watch my film" run has been recorded as tested.
- No macOS installer has been tried, and builds are unsigned (`docs/CODE_SIGNING.md`).
- The online `rafter run` scan did not run for 1.118.0 (quota used up); only the local secrets scan and a manual review.

## Open work
- Draft PRs 34 and 35, and about 20 Dependabot PRs, are untouched.
- Blender Shot Bridge: asked for, not started (`docs/BLENDER_SHOT_BRIDGE_PLAN.md`).
- Before launch: `docs/LAUNCH_CHECKLIST.md`.
- Possible next step for "worlds": they carry style, rules, palette and colour grade, not characters.

## Test notes
- Commands are in `CLAUDE.md` and `docs/TESTING.md`.
- `analysis/tests/test_claude_brain.py` needs the `anthropic` package; without it the whole pytest run stops at collection.
- Linux CI uses wider fonts than Windows, so check top-bar changes at several widths.
- The end-to-end run can rewrite `docs/img/asset-generation-*.png`; discard those changes unless that screen changed.

## Working agreements
- Quote the price and get a yes before any paid render. Kie.ai first, fal.ai as backup.
- Never ask for or type API keys in chat.
- Merging into `main`, tagging and releasing need the owner's approval each time.
- Each new version's installers (setup .exe, .msi, portable .zip), source .zip and `SHA256SUMS.txt` go in a new Desktop folder; earlier ones are never overwritten.
- Paid scan tiers only after asking.
