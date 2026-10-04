# Acceptance: what PULSEFRAME promises

Each requirement is a promise to the people who use the app, with the scenario that checks it. The scenarios are in `analysis/tests/test_acceptance.py` (run with `python -m pytest -m acceptance`) and use the real engine and real ffmpeg, with the paid services stood in for.

| ID | Promise | Checked by |
|---|---|---|
| **REQ-01** | Everything that is free works with no internet and never calls a service: my own clips and pictures, inserted frames, layers (text, shapes, icons, keyframes), and the export. | `test_ACC01_…` (the network is switched off for the whole scenario) |
| **REQ-02** | Nothing is sent to a paid service until I have confirmed the price. A shot I have not described is never sent. A refused request sends nothing and charges nothing. | `test_ACC02_…`, `test_refgen`, `test_refgen_cards`, `test_golden` |
| **REQ-03** | Every render is kept as another version. A new render never replaces the take I chose. | `test_ACC03_…` |
| **REQ-04** | The film stays in step with the song. Inserting or removing a frame never moves the shots after it, and removing a frame gives the time back. | `test_ACC04_…`, `test_customframe` |
| **REQ-05** | Cleaning up is a step I can undo. Files go to a trash folder in the project; only emptying the trash deletes. | `test_ACC05_…`, `test_cleanup` |
| **REQ-06** | The film is always as long as the song, even before anything is rendered (slates stand in), so I can check the timing before I spend. | `test_ACC06_…`, `test_pipeline` |
| **REQ-07** | When something cannot be done I am told in one plain sentence, never a crash or a technical class name. | `test_ACC07_…`, `test_crash_report` |
| **REQ-08** | A whole song becomes a finished film: listening, a shot plan, rendered takes, my own clips, layers, export; the exported file has the song's length, its sound and the right things on screen at the right moments. | `test_e2e_journey` |
| **REQ-09** | The Golden Path holds: free steps come first, paid steps are marked, and the spend is shown against the budget. | `test_golden`, `src/__tests__/golden.test.ts` |
| **REQ-10** | On-screen text, shapes and icons are drawn exactly as I set them (position, size, colour, rotation, movement) in the export, and the player shows the same. | `test_overlays`, `test_shapes`, `test_keyframes`, `test_title_motion`; `overlayMotion.test.ts`, `overlayKeys.test.ts` |
| **REQ-11** | A preview of a few seconds is quick, small and honest: it is the part asked for, with its layers and the song's sound, and it never replaces or disturbs a full export. | `test_pipeline` (preview), `test_title_motion` |
| **REQ-12** | Colour match never changes my takes: it is off until I turn it on, leaves shots that already match alone, and the export shows the difference only while it is on. | `test_colormatch` |

Not yet covered by an automated scenario (checked by hand): the look and feel of the screens, dragging on the player, installer behaviour on a clean machine, and the quality of what real models return.
