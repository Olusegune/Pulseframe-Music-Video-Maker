# Handover: continuing on another PC

Updated 2027-01-01, after PULSEFRAME 1.150.0 and FilmCrafter 0.79.0.

## Where things stand
| App | Latest release | Code to work from |
|---|---|---|
| PULSEFRAME | 1.150.0 (people in 3D sets, sets you can talk to and drag, one next step for people and agents) | `main` |
| FilmCrafter | 0.79.0 (the same set features) | `main` |
| Greenroom | 0.22.0 (Light mode) | `feat/agent-studio-presets`, not `main` |

- All three are published for Windows, and installed copies are offered the update. Each release page says whether its Mac files are there yet.
- PULSEFRAME 1.146.0 updated itself to 1.147.0 on a real PC, the setup file installed, and the program inside the .msi opened.
- FilmCrafter did the same twice: 0.76.0 to 0.77.0, then 0.77.0 to 0.77.1.
- **New in 1.148.0:** a master picture for a place (step 3a of the persistent sets plan). It keeps the look, not exact positions. Paid test on 2027-01-01 (6 pictures, 24 Kie credits, about $0.12): the room held together, but the camera did not move where the shots asked, whatever the wording.
- **New in 1.149.0:** 3D sets (step 3b): a box room with real cameras, and a shot's picture painted from one of them. The set code is one package, `setkit`, the same in both apps: change it in one and run `python scripts/setkit_sync.py <other repository>`.
- `main` needs passing checks and refuses force pushes.

## Set up the new PC
1. Install Git, Node 22, Rust (stable), Python 3.11 and the Tauri prerequisites for Windows (Microsoft C++ Build Tools and WebView2; see the Tauri docs).
2. `git clone https://github.com/Olusegune/Pulseframe-Music-Video-Maker`
3. `npm install`
4. `pip install -r analysis/requirements-engine.txt` (and `pytest`), ideally in a virtual environment.
5. `npm run tauri dev`, or `npm run tauri build` for installers.
6. Smoke test: open the File menu and open a copied project.

To only try the app, install the setup .exe or unzip the portable build from the release folder instead; no toolchain is needed.

## What does not come with the clone
- **Video projects.** They are folders on the old PC. Copy the whole project folder, or in the app use **File > Save as one file (.pulse)** and open that on the new PC. A .pulse file does not carry installed fonts or pictures kept outside the project.
- **API keys.** They live in the Windows credential store. Enter them again in **Settings**.
- **Update signing keys.** `%USERPROFILE%\.tauri\pulseframe-update.key`, `%USERPROFILE%\.tauri\filmcrafter-update.key` and `%USERPROFILE%\.greenroom\update-key`. Copy them privately. Without them, installed copies can never be updated again.
- **The persistent sets plan.** `docs/PERSISTENT_SET_PLAN.md` on the old PC was never committed.
- **Saved worlds.** `%APPDATA%\PULSEFRAME\worlds.json`; close the app, then copy it to keep them.
- **Built installers** on the old Desktop, and the coding assistant's own notes and settings. The parts that matter are below.

## Not yet checked
- No Mac installer has been opened on a Mac, in any of the apps.
- The .msi was unpacked and its program opened; it was not installed.
- Greenroom 0.22.0 was not installed or updated on a real PC; its checks passed and its update signature is valid.
- Light mode was not tried on an old or low-memory computer.
- Korean, Chinese, Spanish and Japanese have not been read by a native speaker.
- Windows builds have no code-signing certificate (`docs/CODE_SIGNING.md`), so SmartScreen warns.
- The online `rafter run` scan: the quota returns on 2027-01-21. A reminder task is set on the owner's PC for that day.
- No paid "Watch my film" run has been recorded as tested.

## What is left (in order)
1. 3D sets were tested with money on 2027-01-01 (6 pictures, 24 Kie credits, about $0.12, Kie nano-banana-edit). With the whole place photo along, the model returned that photo; with small close-ups of it, or words alone, the camera went where the set put it. The close-ups are now the normal way. A basket moved by a story event was drawn in its new place from the front camera, with the rest of the room unchanged. Shots with a person were tested the same day (2 pictures, 8 credits): the camera angle held, but the person was the wrong size, a basket was left out and the furniture looked like plain blocks. People can now be placed in a set as figures (`setkit/people.py`), the look wording no longer points at the set view, and the things in view are named; the same two pictures made again (8 credits) had the person at the right size and place and the basket present from both cameras. Still open: furniture is rather plain, and from the front the room photo beats the set where the two differ (door further left, a second armchair). Not tested: other models, more than one person.
2. Keep releasing both apps together when the set code changes, since they share it.
3. Back up the update keys (see below), or add them as GitHub secrets so GitHub can make signed files.
4. Real "Watch my film" run (about 2 cents per minute of film; needs the Google key in Settings and the owner pressing "Send and watch").
5. Owner only: code-signing certificate, trying a Mac build.
6. Film items: S02-04 lip-synced take not selected; overlay "Your text" at 65.5 to 69.5 s needs a decision before export.

## FilmCrafter, in short
- **Persistent sets work there.** A shot can use a camera in a set; the starting picture is painted from that view. Box rooms can be made from a form, and story events move things for every later shot.
- **Tested with money on 2027-01-01** (3 pictures, 12 Kie credits, about $0.06, Kie nano-banana-edit): a basket moved from the table to the floor by the door and the rest of the room stayed put.
- **Weak spot:** the pictures keep the boxy shapes of the set, and the app's own picture check marks them as not realistic enough. Next idea: more detailed furniture in box rooms, or a second pass that repaints for realism.
- Sets made of flat pictures only work from the front; the app now warns before a picture is paid for.

## Releasing, learned the hard way
- Build signed files here: `npx tauri build --config src-tauri/tauri.updater.conf.json`, with `TAURI_SIGNING_PRIVATE_KEY` set to the key file's path and an empty password.
- GitHub often has no Mac machine free, and then it makes no installers at all in FilmCrafter. Publish Windows from the local build first, then run the installer workflow from a branch named `build/mac-<version>`. It makes a separate draft, so it cannot replace the signed Windows setup file.
- Pushing a `v*` tag starts an installer build. If the release is already published, cancel that run for the same reason.
- PULSEFRAME and FilmCrafter both test on port 1420. Running both browser test sets at once makes one of them fail everywhere.

## In-app updates (on since 1.146.0)
The update key was made on 2026-12-30 at `%USERPROFILE%\.tauri\pulseframe-update.key`, with no password. Back it up privately; if it is lost, installed copies can never be updated again. GitHub does not have the key, so its builds make no signed update files until the owner adds the secret `TAURI_SIGNING_PRIVATE_KEY`. Until then, attach the locally signed setup file, its `.sig` and `latest.json` to the release by hand. See `docs/UPDATES.md`.

## Open work
- PRs 34, 35 and 75, and the Dependabot PRs, are untouched. So is the leftover draft release `build-1.146.0`, which can be deleted.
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
