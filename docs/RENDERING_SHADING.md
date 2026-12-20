# Rendering & Shading

How light and surfaces look in generated pictures, chosen on its own beside Art Style. Added in 1.134.0.

![Rendering and Shading](img/rendering.png)

It is a set of creative weights that become descriptive words in a picture request. **No renderer, 3D engine, SDK or geometry system is used or installed**, nothing physical is simulated, and results vary by model. Art style, proportions, identity, composition, camera and colour grade stay independent of it.

## For the artist

1. Open the command palette (`Ctrl+Shift+P`) and choose **Rendering & Shading**.
2. Pick a look from the fourteen cards. Looking at a card, or opening **Larger**, changes nothing and sends nothing. The pictures show the idea of a look; they are never sent to a model.
3. Set **Strength**. Open **Adjust this look** to change a slider (0 leaves that effect out; a changed slider is marked and has its own Reset). **Reset to the look** puts every number back.
4. **What gets added to a request** shows, for a sample description, the words that would be added and what was left out and why. It is free.
5. **Keep it consistent:** *Lock this look* keeps the treatment the same for every picture queued from now on until you unlock it. *Save as my look* keeps your numbers as a look of your own; *Copy* puts one on the clipboard to paste into another project's *Import a look*.
6. **Exceptions:** a scene (its number), a shot (its id) or a picture (an asset id) can follow the project, be Off, or use another look. An explicit Off is not the same as following a project that is Off.
7. **Re-render a keyframe in another look:** choose the shot and look, press **Show price**, read the words and the limits, then confirm. The approved keyframe stays; the new pictures wait beside it, and *Use* (in Keyframe tools) swaps one in as one undoable step. For a character, outfit, prop or place, the same treatment is chosen in its picture's *Describe it* box (`rerender` in the prompt request).

Off is the default. A project made before 1.134.0 has no `rendering` entry, which is the same as Off, and its requests are byte for byte what they were.

## How it works

- `analysis/pulseframe_analysis/rendering_presets.json` holds the fourteen looks (from the supplied package, schema version 1), the control phrases, the bands (omit, subtle, moderate, pronounced, strong) and the plain-language help. It is bundled with the engine (`tauri.conf.json`). The pictures are in `public/rendering/cards/`.
- Project state lives in `project.json` under `rendering`: schema version, mode, preset id, strength, explicit overrides (a stored 0 is an explicit zero), colour policy, the lock with the frozen treatment, scene/shot/asset levels, and your saved looks. Undo and redo are in `rendering_history.json`.
- **Resolution:** project, then scene, then shot (an asset: project, then asset). Inherit keeps the parent's treatment and may change numbers; Off is explicit; a lock freezes the project level.
- **Compiler** (`rendering.compile_text`, deterministic): slider x strength / 100, rounded once, put in a band, written as one short phrase; effects with no meaning for the subject are skipped (skin cues on a prop, caustics and bending light without glass or water, fabric sheen without cloth, hair without hair), anything your own words rule out is skipped, the lighting you already described is kept ("within the lighting already described"), identity, skin tone and clothing colours are protected for people, and the text is capped at 380 characters (the weakest parts go first). A look's own negative phrase goes only where the model has a negative field, otherwise into the Avoid line. Strength 0 or Off adds nothing.
- **Snapshot:** when a picture is queued, the resolved treatment and the exact words are written onto the job (`job["rendering"]`). Sending reads that, never the current settings, so a retry or a later change cannot alter what is sent. The price confirmation for asset pictures covers it too.
- **Where it reaches a request:** shot keyframes and stills (`render.enqueue` -> `compile_request`, a block next to the Look), asset, view, sheet and own-words pictures (`refgen.queue` -> `refgen.build_payload`). Videos start from the approved keyframe and are not given a second treatment, so lip movement, beats and timing are untouched; nothing here changes audio, the timeline or existing media.
- **Re-render:** keyframes through `rerender.py` (the hand-fix route: a whole-picture "crop", `_swap_in`, new pictures waiting beside the old, the price gate `spendplan rerender`, `lib.rs rerender`); assets through `refgen.prompt_candidates` with a `rerender` request (the current picture is the only reference, its label says to keep people, pose, costume, camera and setting, and the plain-background line is left out). A job records `rerender` (parent picture, look, strength). A model that cannot see pictures is refused; nothing falls back to text-to-image.
- **Safety:** the engine and shell commands are free and keyless (`rendering`); the paid one (`rerender queue`) needs a spend token like every other follow-up render. Imported looks keep only known fields, clamp numbers to 0 to 100 and clean text; nothing in one is ever run.

## File map

Engine: `rendering.py`, `rendering_presets.json`, `rerender.py`; edits in `render.py` (snapshot at enqueue, prompt block), `refgen.py` (attach, payload, re-render request), `handfix.py` (a re-render is not blended), `spendplan.py`.
Shell: `src-tauri/src/lib.rs` (`rendering`, `rerender`), `tauri.conf.json` (bundle).
App: `src/RenderingShading.tsx`, `src/api.ts`, `src/Studio.tsx` (palette entry, `pf-open-rendering`), `src/devmock.ts`, `src/polish.css`, `scripts/docshots.mjs`, `public/rendering/cards/*.webp`.
Tests: `analysis/tests/test_rendering.py`, `test_spendplan.py`, `src/__tests__/component/rendering.dom.test.tsx`, `src/__tests__/spendgate.test.ts`.

## What was tested, and what was not

Mocked provider, nothing sent and nothing paid: all 14 looks resolve and compile with no brand names and no demo subject in the words, and each card file exists; Off and old projects are unchanged; strength, bands and explicit zero; relevance skipping (prop, glass, courtyard, a dark-skinned singer under warm light, two cast in a wide shot); project/scene/shot/asset resolution; lock and unlock; unknown look ids (kept, reported, never replaced); undo, redo, reset, save, copy, hostile import; the asset request (the words are in the outgoing prompt, the references are unchanged, Off is identical to before, settings changed after queueing do not change what is sent); the negative field; a shot request; a keyframe job's snapshot; the keyframe re-render (price and limits first, colour choice, the original is the only picture, pending beside the old); the asset re-render (only the original is sent, parent recorded); the card selection and the larger preview make no call; arrow-key navigation; the price is asked before a re-render and nothing is queued when declined; the bundle lists the data.

Not checked: a live generation (no real provider was called, so the **visual** result of each look on each model has not been judged); the installed Windows build (cards and data are listed in the bundle and checked by a test, but the installer was not built or run for this change); Revert after using a re-rendered keyframe (it uses the existing swap undo, not re-tested here); cancellation and failure recovery of a re-render job beyond the existing hand-fix handling it reuses; per-model reference-strength controls (none of the current image models expose one, so none is sent).

## A live test of all 14 looks (2026-12-19)

One character, one picture per look, character-sheet layout, nano-banana-pro on Kie, about $0.09 each. Each job recorded its look, and the "Rendering and shading" words were in the prompt that was sent. What the pictures showed:

- Looks that change the medium work clearly: **Clay Render** (unpainted clay, colour dropped as designed), **Stylized NPR** (ink outlines, 2D) and **Spectral Glass** (faint coloured fringes).
- Feature Animation, PBR Cinematic, Precision Studio and Cinematic Portrait are good and close to each other. Architectural Daylight, Natural Bounce and Glossy Contrast were hard to tell apart from them.
- Soft Interior, Volumetric Epic, Miniature Diorama and Atmospheric Detail lost props (backpack, notebook) or changed the hair in some views.

What this does not show: there was **no look-Off control**, so how much of any difference is the look and how much is ordinary variation between runs is not known. The reference guidance in the same prompt also says to preserve the face, skin tone, hair and outfit "only", which could let a model drop a prop whatever the look is. Run Off controls before drawing conclusions about any one look. One model and one character do not say how another model behaves.

## Known gaps

- Looks do not yet reach stills made by the Supervisor's regenerate or the hand fix (a hand fix redraws a crop and keeps the picture's own look on purpose).
- The keyframe viewer has a before and after slider (1.135.0) and a *Re-render in another look…* link, but the link opens the Rendering & Shading sheet, where the shot is chosen from a list.
- FilmCrafter is not done (see the completion report).
