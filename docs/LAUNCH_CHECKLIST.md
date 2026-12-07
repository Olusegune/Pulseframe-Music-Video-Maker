# Launch checklist (1.90.0, 2026-12-06)

What is done, what only the owner can do, and what is knowingly left out. Honest on purpose.

## Done and checked on 1.90.0

- `python scripts/test_all.py`: 12 steps passed, 1 skipped (pip-audit not installed). Engine 3000 tests across unit, regression, security, acceptance, integration and e2e; screen tests; app shell tests; bandit; npm audit (0).
- Playwright (58) and the single-screen UI audits for the screens changed since 1.86.0.
- Packaged portable build: version 1.90.0, engine files identical to the source, Watch my film included.
- Dress rehearsal on a copy of the SpaceLearnedToStretch film: 302 s, sound, 102 layers, 51 of 51 shots.
- Builds for every release since 1.83.0 are in `Desktop\Pulseframe_v<version>` with checksums.

## Installed-app test (2026-12-06, done by the owner at the PC)

Setup 1.90.0 installed over 1.35.0 and the owner reported all four checks fine: version shows 1.90.0, a new empty project starts the engine, Voices / Shape traits / sliders / Watch my film open with nothing broken, and the project survives a restart. Files on disk confirmed separately: exe 1.90.0 unsigned, engine identical to source. Oddity: after the wizard run Windows' installed-programs list still said 1.35.0; a silent reinstall fixed it, cause not found. Not covered: a clean Windows user, the Windows SmartScreen wording, uninstall, the MSI.

## Needs the owner

| Item | Why only the owner | Notes |
|---|---|---|
| Code-signing certificate | Identity and payment | `docs/CODE_SIGNING.md`. Until then the installers show "Unknown publisher" and SmartScreen warns. |
| First real Watch my film run | Needs the owner's Google key and spends a few cents | Tests so far use a stand-in for Google. |
| The $5 paid test render | Spends money | Shown price first, owner at the PC. |
| Merge PR 33 | Outward-facing | Open since 1.83.0; all releases since are on it. |

## Knowingly left out

- No fresh remote Rafter scan (quota used; see `SECURITY_REVIEW.md` 5c). Last full scan 2026-10-08.
- `pip-audit` not run.
- The full `npm run audit:ui` hangs on the build PC; run it per screen.
- Installers are unsigned and have not been launched on a clean machine.

## Film items still open

- S02-04: the lip-synced take is not selected.
- Overlay "Your text", 65.5 to 69.5 s: ask before export.

## After launch

- Blender Shot Bridge (`docs/BLENDER_SHOT_BRIDGE_PLAN.md`) as an update.
- Unused art: 61 pose icons, five control illustrations.
