# QA report

2026-12-08, version 1.111.1 on `stabilization/1.109`. Windows 11. No paid provider calls, no saved keys, disposable projects only.

## Checks

| Check | Result |
|---|---|
| TypeScript | clean |
| Interface tests | 1029 passed (136 files) |
| Browser tests (stand-in backend) | 74 passed |
| Rust tests, clippy | 27 passed, clean |
| bandit | clean |
| Engine tests | see "Final engine and CI run" in RELEASE_READINESS.md |
| `npm audit`, `pip-audit`, `cargo audit` | no known vulnerabilities at the baseline; dependencies unchanged since |

## Failures met on the way

| Failure | Kind | Outcome |
|---|---|---|
| A damaged song map test failed after the damaged-file fix | regression from this work | fixed; the test was not changed |
| macOS CI jobs on `main` cancelled: no runner was available | environment | passed on the next run |

## Security

Reviewed or covered by existing tests: keys not written into projects, hostile ids and paths, archives that climb out or expand hugely, files that are not what they claim, filter and shell input. New: restore, `.pulse` and copied-folder spending (STAB-04, 05, 08), retry consent (STAB-03), test key isolation (STAB-12). Open items and dispositions are in BUG_REGISTER.md.

Not re-examined in this pass: untrusted assistant replies and attachment instructions, the local agent interface's sign-in, installer and update handling. Existing tests for these pass.

## Added by the owner's request during stabilization

Nano Banana 3 (Google and fal), its tools (change one area, layers, layered SVG, upscaling; Google only) and the narrow-inspector fixes. Nano Banana 3 follows the providers' published pages read on 2026-12-08, the day it was announced. **No real picture has been made with it.** Kie had not published it.

## Not done

- Installed-app QA on Windows: first run, real credential store, close and restart, Windows scaling.
- macOS app by hand. Real providers. Real older project folders. Export of a very large film.
- Process clean-up of the installed app, a slow or nearly full drive.
- Line-by-line re-audit of the older tests behind the coverage matrix.
