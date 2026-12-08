# Test coverage matrix

"Existing" names the test files (engine: `analysis/tests/test_<name>.py`; screen: `src/__tests__`, `e2e`). "Existing, passing" means the suite passes; it was **not** re-audited line by line in this pass. Browser tests use a stand-in backend, so they say nothing about the installed app.

| Workflow | Existing coverage | Type | Added now | Missing | Result | Bugs |
|---|---|---|---|---|---|---|
| First launch, setup, settings | onboarding, settings, e2e dialogs, wizard | unit, component, browser | none | installed-app first run, real credential store | existing passing; desktop NOT VERIFIED | |
| New project, song import, analysis | create_from_song_flow, pipeline, e2e_journey | integration, e2e | none | real long songs in the installed app | existing passing | |
| Open, save, reopen | saves_take_turns, projectlock, portable_projects | integration | stab_damaged | close and restart of the installed app | passing | STAB-07 |
| Backup, restore | packer, audit_recovery | integration | stab_restore | power loss part way through a restore | passing | STAB-04 |
| Portable packages (.pulse) | packer, packer_nested, packer_space, security | integration, security | stab_restore | opening on a second real computer | passing | STAB-05, 06 |
| Assets, styles, proportions | library, asset_*, stylebible, proportions, assetstudio | unit, integration, component | none | real model output quality | existing passing | |
| Character masters, packs, routing | charpack, refgen*, shot_pins, packtab, packuse, e2e reference-pack | integration, component, browser | none | close-framing check with a real render | existing passing | |
| Planning, shot direction, editing | director*, shot_direction, editing, editpass | unit, integration | none | | existing passing | |
| Blender / rough animation | previs, previs_routes, shotbridge, blender_addon, rehearsal | integration, security | none | real Blender run this pass | existing passing | |
| Keyframes, takes, approvals, compare | keyframes, keyframeset, library, versions, modelcompare | integration, component | none | | existing passing | |
| Voices, dialogue, music, SFX, mix | eleven_voices, spoken, shotsound*, split_speech, security_sound, e2e_sound | integration, e2e | none | listening checks by a person | existing passing | |
| Queue, cancel, retry, partial failure | render, render_claim, render_queue, retrycheap | integration | stab_queue, retry (screen), Rust retry gate | real provider failures | passing | STAB-01, 02, 03 |
| Director chat, proposals, undo | directorchat, chat_*, agentapi, agent_http | integration, security | none | late replies after switching shots | existing passing | |
| Review, export, reopen exports | review*, export_*, editor_export, e2e_journey | integration, e2e | none | long export in the installed app | existing passing | |
| Spend consent and budgets | spendplan, spendgate, Rust gate tests | unit, component | retry now in the audited list | | passing | STAB-03 |
| Screen sizes | e2e a11y, dialogs, home | browser | e2e sizes (1100x700, 1280x720, 1440x900) | real Windows scaling | passing | STAB-09 |
| Large projects | long_film, stress_findings | integration | scripts/stress_test.py, scripts/stress_ui.mjs | export of a 600-shot film | see STRESS_TEST_REPORT.md | |
| Older projects | library migration tests, portable_projects | integration | none | a set of real old project folders | existing passing; real old projects NOT VERIFIED | |
