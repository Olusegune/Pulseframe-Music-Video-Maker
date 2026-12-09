# PR 2: multiple tracks and composition (stacked on PR 1)

**Problem.** PR 1 had one B-roll track and no control over how a clip looks, and composited clips in passes of six.

**What it does.** Tracks can be added, renamed, reordered, hidden, soloed, locked and given their own sound (muted by default); removing a track needs it empty. Clips have opacity, size, place (x, y), fade in and out, and can move between B-roll tracks. `timeline.resolve()` is the single description of the picture (bottom to top, hidden/solo applied, a clip fully hidden by a higher opaque full-frame clip is marked `covered` and never decoded); `timeline.sounding()` lists the B-roll sound; `timeline.composition()` returns both for the screen. Export reads only those. Up to 24 clips are laid in one pass over the film (PR 1: six). B-roll sound is mixed under the song with the picture copied, not re-encoded. A rendered Preview goes through the same export, so Preview and film agree.

**Changed files.** `analysis/pulseframe_analysis/timeline.py`, `analysis/tests/test_timeline_tracks.py`, `src/BrollSheet.tsx`, `src/__tests__/component/broll.dom.test.tsx`, `src/api.ts`, `src-tauri/src/lib.rs` (six new actions allowed), `docs/GETTING_STARTED.md`.

**Compatibility, rollback.** A PR 1 timeline.json opens unchanged (new clip fields default: scale 1, x/y 0, no fades). Rollback as PR 1.

**Tests.** 10 new (real ffmpeg): track add/rename/order/remove and limits; main track protected; layer order and covered clip; opacity, size, place and fades read back from frames; refused looks leave nothing half-applied; hide vs solo vs sound (picture hidden, sound present, song elsewhere unchanged, length whole); the description equals what the film shows; locked tracks; preview window keeps looks and sound; 60 clips on 3 tracks (10.7 s at 320x180, 8 s song; a measurement, not a promise). Component: 2 more.

**Limitations / Not checked.** There is no live layered player in the app: the Studio player still shows the main film only, and Preview renders the real thing. Only fades (no dissolve or wipe between clips, so no handle checks yet). 24 fps only. Typed times, no timeline drag. Clips need 1 pass per 24 clips: long films with hundreds of clips are not timed at full size. Proxy use is not implemented (pieces are made at export size). No screenshots at 1280x720, 1440x900 or UI scaling; not tried in the installed app; B-roll sound with a take that has no audio stream is skipped silently.
