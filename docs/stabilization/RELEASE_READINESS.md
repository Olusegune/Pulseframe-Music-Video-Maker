# Release readiness: NO-GO for now

The reason is that nobody has tried the installed app. No release, tag or merge into `main` has been made.

| Gate | State |
|---|---|
| Required CI checks pass | see below |
| No unresolved critical or high defects | met: none open |
| Save, reopen, restore, older projects | tests pass; real older projects not verified |
| Queue, consent, duplicate-send protection | met in tests |
| Representative end-to-end journeys | engine and browser journeys pass; not in the installed app |
| Security findings resolved or dispositioned | S-04, S-05, S-12, STAB-11 wait for the owner |
| Stress results within budgets | within the proposed budgets, which the owner has not agreed yet |
| Windows desktop QA | **not done** |
| Limitations documented | QA_REPORT.md, BUG_REGISTER.md |

## Desktop check list (installer in `Desktop\Pulseframe_v1.111.1`)

1. Install, open, and confirm your settings and keys are still there.
2. Open an older project, change a shot, close the app, reopen, and confirm the change stayed.
3. Back up, change something, restore.
4. Press Retry on a failed render and confirm it asks with a price. Answer no.
5. Drag the inspector to its narrowest and open the model list.
6. Pick Nano Banana 3 with Google or fal. A test picture costs a few cents, so do it only if you want to.
7. Export a short film and play it.
8. If you want to try the Nano Banana 3 tools, start with **Change one area** (about 5 cents) and tell me if anything fails: they have never reached Google for real.

## Final engine and CI run

PENDING
