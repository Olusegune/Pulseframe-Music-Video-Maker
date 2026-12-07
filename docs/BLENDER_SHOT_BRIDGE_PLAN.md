# Blender Shot Bridge: plan

Status: **steps 1 to 4 built (format, checker, import and attach, rehearsal, Blender add-on tested on 5.2 only; [shotbridge/](shotbridge/README.md)); step 5 not built.** Decided for now: Blender 4.4 and 5.2; no `.blend` in packages. Baseline: Pulseframe 1.76.0 (commit 22dea6b). Plan a shot's camera, positions and timing in Blender, bring the rough animation into Pulseframe, and use it as a reference. The song stays the master clock. A reference guides a model; it cannot make the model reproduce it.

## What exists (read from the code, not tried end to end)

| Need | Today |
|---|---|
| Blender or previs code | None found in the app, engine or docs |
| A video as a motion reference | The library has a video kind, and a render sends it when the model's own request schema has a video input (`render.py`) |
| Motion-control models | Listed from Kie.ai's catalogue (`render.py`, `motion_catalog`); used by Compose |
| Rehearsal on the song's clock | `rehearsal.py`, stills only |
| One direction per shot | `shot_direction.py` |
| Safe package reading | The ProducerOne import: size limits, hashes, preview before apply (`productionone.py`) |
| Price, confirmation, budget, queue | The existing spend plan and queue; reused unchanged |
| Blender on this computer | 4.4 and 5.2 folders are installed; neither has been run for this work |

## Build in five steps, each tested and released on its own

1. **Package format.** `.shotbridge`: a ZIP with a versioned `manifest.json` (ids, Blender version, resolution, pixel aspect, frame rate as a fraction, frame range, place in the song, camera per frame after constraints, assignments, cues, file hashes), the rough video and chosen frames. Schema, examples and fixtures, written by hand first. No Blender needed.
2. **Import and attach.** Inspect before applying, map ids to existing assets, attach to a shot, keep earlier versions, flag takes made with an older reference. A plain rough video is accepted too, and says it has no camera data. Free.
3. **Rehearse.** Play the rough video against the song (its own sound muted), with lyric cues and the chosen frames. Show timing mismatches; never stretch the song.
4. **Blender add-on.** Pick camera and range, tag objects with asset ids, check, render the preview, write the package. Camera cuts are detected and refused or split, never merged. Headless tests on the supported versions.
5. **Generation routes and compare.** Video reference, frame reference or planning only, chosen by the model's schema, showing exactly what will be sent and what is left out. No silent downgrade. Compare the take with the reference; review says "not run" when nothing looked.

Agent-controlled Blender comes after all five work, using a fixed list of operations and never model-written Python.

## Security decisions

- A package is untrusted: relative paths only, no links, caps on entry count, each size and total unpacked size, hashes checked, media probed before use, nothing from it run.
- A `.blend` file inside a package is stored, never opened automatically. Any open is with auto-run of scripts disabled, after asking.
- The app starts Blender only with its own script, as an argument list (no shell), with a time limit and cancellation, and without provider keys in its environment.
- Importing, inspecting, attaching and rehearsing never queue a render. A test proves it.

## Not claimed

Exact camera transfer, rigging, scene reconstruction, or that any model follows the reference. Which models accept a video, and what they do with it, has to be tried with paid renders, with your approval of each price.

## Decisions for you

1. Supported Blender versions: 4.4 and 5.2 (recommended), or 5.2 only.
2. Whether packages may include the `.blend` file in the first release (recommended: not yet).
