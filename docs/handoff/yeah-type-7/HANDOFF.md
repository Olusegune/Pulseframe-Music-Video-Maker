# Handoff: "Yeah type 7" music video and Pulseframe 1.114.0

State at the end of 2026-12-10. Written for another agent continuing on a different PC.

## 1. Move these to the new PC (they are NOT on GitHub)

| What | Where on the old PC | Size |
|---|---|---|
| **Current video project (required)** | `Documents\PULSEFRAME\Yeah type 7 v9` (whole folder; the app shows its name as "Yeah type 7 v8") | about 1.7 GB |
| Finished videos | `Desktop\Yeah Type 7 - music video\final\` | newest is `Yeah type 7 v9 - final 21x9 (moving B-roll).mp4` |
| App installers (optional) | `Desktop\Pulseframe_v1.114.0\` (.exe, .msi, portable zip, codebase zip) | about 180 MB |

On the new PC: install 1.114.0, put the project folder under `Documents\PULSEFRAME\`, use **Open Project**, and have the user paste their own API keys in Settings (Kie is the one that matters). Never ask for keys in chat and never type them for the user.

The user also has their own copy, `Desktop\Yeah Type 7 vs 8\Yeah type 7 v8 copy` (+ `.pulse`). It is older than v9. Leave it alone. Projects v1 to v8 are earlier versions; do not edit them.

## 2. The user's rules

- Use **Kie, not fal**.
- **Quote the price and get a yes before any paid render.** No spending is approved right now.
- Merging into main, tagging and releasing need the user's approval each time.
- Every app version built gets its own `Desktop\Pulseframe_v<version>` folder (installer, msi, portable zip, codebase zip; say that macOS cannot be built on Windows). Never overwrite an older one.
- Film is **21:9**. Keep earlier exports; use a new file name each time.
- Plain, short updates.

## 3. What the user wants from the video

Their words, summarised across the feedback rounds:
- Energy, emotion and movement that match the music. Slow or frozen characters are the main complaint.
- The hero must stay the same man in every shot: adult, short flat-topped hair, trimmed beard, charcoal high-collar coat with a large copper dragon.
- Good lip sync.
- Imaginative, dramatic visuals (spacetime bending, multiverse versions of the hero, ascension in white light, levitation).
- The pipa player is a woman; close-ups of the strings must show her hand.
- They said the result is "amazing" and welcome more improvement ideas.

## 4. Edits made (all in v9)

| Shot | Time | Change | Take in use |
|---|---|---|---|
| S01-01 | 0:00 | Fast pipa strumming with golden sparks (replaced a slow shot with an odd water drop) | `S01-01__c86bc345af69.mp4` |
| S03-01 | 0:15 | Moon-gate duet re-made, sings to camera | `S03-01__a09befe7ff18.mp4` |
| S04-01 | 0:25 | Ascends in glowing white robes in a burst of light | `S04-01__e4329b5701f7.mp4` |
| S08-01 | 1:12 | Water channel, now the correct face and coat, animated | `S08-01__a5f4ab2ec72f.mp4` |
| S09-01 | 1:17 | Courtyard with lantern galaxy, correct hair and coat | `S09-01__0118bf704086.mp4` |
| S11-03 | 2:00 | High-energy rap close-up; timing nudge -0.28 s | `S11-03__5b8a98dca3a5.mp4` |
| S16-01 | 2:22 | He wrenches spacetime with his fists; nudge -0.12 s | `S16-01__b93624bd518d.mp4` |
| S16-02 | 2:30 | Flight along the galaxy, face stays consistent | `S16-02__6c740adb1fc6.mp4` |
| S17-02 | 2:45 | Dances in the bending courtyard | `S17-02__8e5b0ee51413.mp4` |
| S18-01 | 3:11 | Levitates into the clouds while she watches | `S18-01__6c1cf1d9a49a.mp4` |
| S26-01 | 4:06 | Multiverse: Ink, Pure Energy and Quantum versions, then back (lip-synced) | `S26-01__1fdc1958981c.mp4` |
| S28-01 | 4:24 | Three "humanity" B-roll clips placed over "the many now One" (266 to 274.5 s) | B06, B07, B08 reused |
| S28-03 | 4:39 | The woman's hand on a glowing string | `S28-03__63e509a2abd4.mp4` |
| S28-03c1 | 4:44 | Second picture of her hand (still with slow zoom) | imported picture |
| B10 to B22 | various | All 13 still B-roll pictures animated | approved takes `B1x-01__*.mp4` |

Cost of the last two rounds: eight shots about $5.90, B-roll $4.60.

## 5. Open items

1. **Lip sync, S09-01 (1:17 to 1:22).** Its own audio only loosely follows the vocal. Kie `volcengine/video-to-video-lip-sync` answered "The server is busy" on every attempt all day. About $0.24. Use "Lip-sync this take" on the Video tab.
2. **Lip sync, S03-01 (0:15).** Timing check inconclusive (correlation 0.51); one lip-sync attempt failed the same way. About $0.44. Ask the user how it looks first.
3. **The user has not yet reviewed** the latest export with the moving B-roll. Get their notes.

## 6. Suggested next plan (ideas, none approved)

1. **Animate the remaining main shots that are still pictures** (slow zoom only): S04-02, S04-03, S04-04, S06-01, S10-01, S11-01, S12-01, S13-01, S17-01, S17-03, S17-04, S20-01, S20-02, S21-01, S23-01, S24-01c1, S24-02, S25-01, S27-01, S28-04, S28-05. Roughly 124 s, about $13 on Happy Wan 720p. Start with the ones with the singer in frame and the long ones (S04-03, S17-04, S21-01). Check each first for the right face: shots with an empty performer list got no character reference.
2. Upscale the final picks (Topaz is in the app) for a sharper master; Happy Wan takes here are 720p.
3. An end card with the song title (free).
4. After any change, watch the whole film once for cuts that land off the beat.

The `circle_*.png` shots (about 1:14 and 2:27) are intentional fast flash cuts, not missing videos.

## 7. How to render (what worked)

- Make a **picture first** (`seedream/5-pro-image-to-image`, about $0.04), check it, then animate. The AI keyframe check can remake a picture once and bill it again.
- Animate with **Happy Wan** (`kie` / `happywan/video`), $0.10/s at 720p: set `project.json` `"quality": "standard"` and pin the video model, then **restore `"high"` and `kie` / `kling-2.6/image-to-video`** afterwards (that is the current state).
- The app's added direction blocks can fight what you want. A full override in `compose.json[shot_id]["final"]["image" | "video"]` is sent exactly as written.
- Singing shots send the song audio as a reference; others send the picture as the first frame.
- Add the shot's `performers` in `production.json`, or no character sheet is attached.
- Happy Wan asks for `ceil(shot length + 0.05)` seconds.
- Its content filter refused wording like "erupts", "firing", "fierce".
- B-roll in bulk: B-roll sheet, tick pictures, **Make videos** (one price sheet).
- Pick the take with `library.approve(project, shot, job_id)`; picture with `library.choose_keyframe`.
- Timing check (free): `python -m pulseframe_analysis.lipsync_check timing <project> --data '{"shots":["S09-01"]}'`; nudge with `fit.set_nudge(project, shot, seconds)` (negative when the mouth is early).
- Export: `export.build(project, "ultrawide", folder=..., name=..., force=True)`; returns `["path"]`.
- Reopen the project in the app after editing its files from outside.

The `scripts/` folder beside this file has the scripts used, with the exact prompts. They contain old PC paths and job ids: read and adapt them, do not run them as they are (several send nothing themselves, but they change project settings).

## 8. The app

Repo: https://github.com/Olusegune/Pulseframe-Music-Video-Maker

| Branch | What |
|---|---|
| `main` (d0698ae) | 1.113.1 |
| `hardening/production-1.113.1` | **1.114.0**, built and installed, not merged: performances follow the music's energy; Run-by-itself race fixes; copied projects never run by themselves; B-roll with only a picture no longer exports as a text card. This handoff lives here. |
| `feature/simple-mode` | where the energy feature was first committed (already included above) |
| `feature/elevate`, `fix/video-stress`, `parked/google-omni` | older work, not in main; `fix/video-stress` has a fix for an under-quoted fal Happy Wan price |

Open a PR: https://github.com/Olusegune/Pulseframe-Music-Video-Maker/pull/new/hardening/production-1.113.1

Tests on 1.114.0: engine 3395 passed, 5 skipped; vitest 1068 passed; Playwright 79 passed; tsc clean.

Commands (engine tests run from `analysis`, about 17 minutes):

```
python -m pytest -q -p no:cacheprovider -W ignore::DeprecationWarning
npx tsc --noEmit
npx vitest run
npx playwright test
npx tauri build --bundles nsis,msi
```

After `playwright test`, restore `docs/img`. After a silent install, check the exe's version: if the app was still closing, the old exe stays and the installer must be run again.

### Hardening review still to do (from the brief the user passed on)

Not covered yet: B-roll end to end and export performance with many clips at full size; pricing and authorization checks across providers; the Claude and Topaz connections against official documentation (only tested with stand-ins, never a real key); agent tools through a real external client; the autonomy panel's wording; installed-app and accessibility checks (1280x720, 1440x900, 125% and 150% scaling, keyboard); CI results; final GO / NO-GO. No new features during that pass.

Possible app bug seen in screenshots: a selected title layer ("GALAXY") shows in the editor preview outside its time range. It is not in the exported video.
