# Port ledger

Features taken from FilmCrafter-2 (a sibling app that began as a copy of PULSEFRAME 1.36.0 and is developed independently). Each is ported by hand: renamed, mapped onto this app's own settings, with its tests brought across and adapted. Nothing is copied blindly and the two apps share no code or project database. One line each: what, from which FilmCrafter commit, what was changed, and the tests.

FilmCrafter source read: version 0.31.1, commit 88d8ef5 (read in a scratch clone, never run here).

| Date | What | Adaptation | Tests |
|---|---|---|---|
| 2026-10-31 | The creative preset engine (FilmCrafter `presets.py`) | Package and paths renamed. Settings re-mapped to this app: look, acting profile, the Performance Director's project-wide controls (new), delivery version, frame shape. FilmCrafter's grade, editing, length-to-aim-for, vertical reframe and series settings were left out (grade and editing arrive with the Colour Studio and editing phases and a preset asking for them is refused). The catalogue was rewritten for music videos (33 presets) and gained song-aware suggestions (`fits`, `recommend`), which FilmCrafter does not have. The record is read and written with this app's own helpers. | `analysis/tests/test_presets.py` (48), `src/__tests__/presets.test.tsx` |
| 2026-10-31 | The Cinematic Storybook 2.5D look (FilmCrafter `style_dna.py` and its looks file) | Not copied: FilmCrafter's wording names mud-brick, plaster and a desert palette, which the brief rules out. Re-written from the brief's own list of traits so it works in any setting, and added as an ordinary look. The structured Style DNA compiler is not ported yet. | `test_the_storybook_look_is_there_stylised_and_not_locked_to_one_setting` in `analysis/tests/test_presets.py` |
| 2026-11-01 | The left rail's inline More fold (FilmCrafter `Studio.tsx` rail) | The fold unfolds inside the rail and is remembered (`pf-rail-more`). Kept this app's rule of at most five tools per step; because this app has more tools under More, the middle of the rail scrolls and Check, Review, Export and Settings are pinned. | `e2e/studio.spec.ts` (More unfolds inside the rail), `e2e/a11y.spec.ts` |

Planned, not yet ported: colour grading and `.cube` LUTs, compositing (blend, mask, key), preview proxies, the structured Style DNA compiler. See `docs/CREATIVE_STUDIO_PLAN.md`.
