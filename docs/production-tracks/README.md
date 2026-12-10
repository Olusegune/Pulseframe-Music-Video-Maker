# Production tracks and supervised production: overview (1.112 preview)

Read in this order: `DESIGN.md` (the plan and the pushback), then `PR1.md` to `PR4b.md` (what each step built, its tests, its limits), then `QA.md` (what was checked and what was not), then `STABILIZATION_IDEAS.md`.

| Step | Branch | What |
|---|---|---|
| Design | `feature/production-tracks` | the plan |
| PR 1 | `feature/production-tracks` | B-roll source shots, clips, one track |
| PR 2 | `feature/production-tracks-2` | tracks, clip looks, one shared composition |
| PR 3 | `feature/production-tracks-3` | agent tools, coverage plan |
| PR 4a | `feature/production-ledger-4a` | agreement and budget ledger |
| PR 4b | `feature/production-controller-4b` | supervised run and dashboard |
| QA and docs | `feature/production-docs-qa` | screenshots, e2e, Guardian check, this folder |

Each branch is stacked on the one before. All of it is now merged into main (1.113.1); it has not been published as a release. User guide: `docs/GETTING_STARTED.md` sections 41 and 42. Agent tools: `docs/AGENTS.md`.
