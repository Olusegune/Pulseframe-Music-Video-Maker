# Testing PULSEFRAME

One command runs every kind of check and prints one table:

```
python scripts/test_all.py            # everything that is installed
python scripts/test_all.py --quick    # skip the slow engine types (integration, e2e)
```

Set `PF_PYTHON` to the Python that has the engine's requirements installed. A step whose tool is not installed is reported as **SKIPPED** with the reason, never as passed.

## The six kinds of test, and where each lives

Every engine test carries one or more markers (`analysis/pytest.ini`, assigned in `analysis/tests/conftest.py`). Run one kind with `python -m pytest -m <kind>` inside `analysis/`.

| Kind | What it proves | Where | Run |
|---|---|---|---|
| **Unit** | one function or small module in isolation: parsing, clamping, curves, naming, price maths | most `analysis/tests/test_*.py`; `src/__tests__/*.test.ts` (movement and keyframe curves, helpers) | `pytest -m unit`, `npx vitest run` |
| **Integration** | several parts together: real ffmpeg, files on disk, a fake provider or local server, a project folder | `test_render`, `test_overlays`, `test_shapes`, `test_keyframes`, `test_title_motion`, `test_customframe`, `test_cleanup`, `test_producer_*`, `test_show*`, … | `pytest -m integration` |
| **End to end** | a whole journey, from an audio file to a finished film, with the paid services stood in for | `test_e2e_journey.py` (audio → listen → shot plan → rendered take, own clip, moving still → clean-up and restore → inserted frame → layers with keyframes → export → the exported file's length, sound and pixels are checked), `test_create_from_song_flow.py` | `pytest -m e2e` |
| **Regression** | a bug that really happened stays fixed: video-model failures from real renders, file-in-use errors on Windows, shared temp names, readable crashes, document reading | `test_video_models`, `test_render`, `test_replace_retry`, `test_tmp_names`, `test_crash_report`, `test_doc_text`, `test_stills` | `pytest -m regression` |
| **Acceptance** | the promises made to the user, written as scenarios and traced to requirements in [ACCEPTANCE.md](ACCEPTANCE.md) | `test_acceptance.py`, `test_golden.py`, the two end-to-end files | `pytest -m acceptance` |
| **Security** | hostile input, unsafe paths, leaked secrets, unsafe commands, oversized files, and the shell's gatekeeping of the engine | `test_security.py`, `test_fonts.py`, `test_updates.py`; plus the scans below | `pytest -m security` |

The screen has its own tests (`npx vitest run`: the Golden Path strip, dialogs, takes, the keyframe editor, the icon set, the movement and keyframe formulas) and the app shell has Rust tests (`cargo test` in `src-tauri`).

### A dress rehearsal on a real project

```
python scripts/rehearse.py "C:\path\to\My Project"
```

Copies a real project (yours is never written to), adds an intro title card, a layer for every lyric line, a travelling shape and a pulsing icon, exports the whole film, and checks that it is as long as the song, has sound and shows every layer; it writes a few frames to look at. It costs nothing and calls no service. It is the closest thing to a real run that needs no account, and it found a real bug the generated tests had missed (an export with about eighty layers failed on Windows because the command line was too long).

### What cannot be tested from the command line

- **The real window.** No automated test clicks through the app. Components are checked as markup and logic; layout, drag and drop on the player, and how it feels are checked by hand.
- **Real paid services.** Every provider is a stand-in in tests (a fake that returns a real short clip). That a model accepts a request, and how its output looks, is only learned from real renders; each such failure becomes a regression test (see `test_video_models`).
- **Installers on a clean machine** and the update check on a private repository.

## Security checks

| Check | What it covers | Run |
|---|---|---|
| `pytest -m security` | path traversal through shot ids and file names, zip entries that climb out of their folder, zip bombs, fonts chosen by path, pictures that are not pictures, oversized files, links, SVG entities, text and numbers that could become filter expressions, API keys written into a project, the update URL, clean-up deleting outside the project, and that every action the app shell allows is one the engine knows and every command that takes a project folder checks it is a project | `python -m pytest -m security` |
| `rafter secrets .` | secrets in the repository | `rafter secrets .` |
| `bandit` | Python code, medium severity and up | `python -m bandit -q -r pulseframe_analysis -ll` (in `analysis/`) |
| `pip-audit` | known vulnerabilities in the engine's pinned packages | `python -m pip_audit -r requirements-engine.txt --no-deps --disable-pip` |
| `npm audit` | known vulnerabilities in the screen's packages | `npm audit --omit=dev` |
| `rafter run` | remote SAST and SCA scan; needs `RAFTER_API_KEY` and, for a private repository, `--github-token` | `rafter run` (the deeper `--mode plus` is paid and needs approval) |
| `cargo audit` | known vulnerabilities in the shell's Rust crates | `cargo install cargo-audit`, then `cargo audit` in `src-tauri` |

## Adding a test

- A bug was found: add a test that fails without the fix, in the module for that area, and add the module to `REGRESSION` in `conftest.py` if it is not there. Put the real-world detail (the model, the message) in the test's docstring.
- A feature that draws something: check it on real video (see `test_title_motion.py` and `test_keyframes.py`), not only on the picture it makes.
- A number or name that comes from outside: add it to `test_security.py`.
- A promise to the user: add an `ACCxx` scenario to `test_acceptance.py` and a line to `ACCEPTANCE.md`.
