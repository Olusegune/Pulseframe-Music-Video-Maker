# Claude review and conditional merge prompt

Review the PR from `feature/production-workflow-hardening` into main in
Olusegune/Pulseframe-Music-Video-Maker.

Read docs/PRODUCTION_HARDENING_HANDOFF.md and the actual diff first.
Baseline was main 586e5f4cbb66088417ab198de95f1f0cc810d3b3 (v1.103.1).
Fetch current refs; preserve newer work. Never reset main or force-push.

Treat this as an independent review, not approval of the author’s claims.

1. Verify the branch ancestry and scope. Reconcile newer main changes normally.
2. Inspect reference routing, content hashes, context tracking, role mappings,
   old-job revision preservation, stale estimate refusal, cancellation races,
   bridge action allowlists and key isolation. Verify actual mocked payloads.
3. Review the CI audio-model provisioning. Keep pytest offline and unable to read
   real credentials. A model download failure must fail setup, never disappear as
   a skipped integration test. Verify the previously failing real-separation tests.
4. Require TypeScript, full Vitest, relevant Python, Rust compile/Clippy/tests,
   dependency/security checks and browser/accessibility CI to pass. Do not merge
   on frontend success while the engine jobs are red.
5. With safe fixture projects, walk imported portrait → approved master → pack
   generation through a fake provider → review → Use for shots → shot input preview
   → mocked submission → approve → change design → Earlier warning. Test removal,
   old-job reproduction and corrupt/missing media. No paid renders.
6. Validate pending cancellation with two concurrent engine processes. Claimed or
   submitted work must not be falsely marked cancelled or submitted twice.
7. Test Blender add-on round trips on the supported local version(s), rational fps,
   offsets, coordinate interpretation, cuts and file restoration. The author ran
   only a six-frame fixture in Blender 4.3.2, not full animation/provider fidelity.
8. Check 1280×720, 1440×900, increased UI scaling, keyboard/focus and unsaved drafts.
   Inspect per-model inputs/omissions, changed quote confirmation and Watch range
   editing. Browser QA was blocked on the author’s machine, not passed.
9. Distinguish implemented work from the handoff’s follow-ups. This PR is not the
   whole long-term production roadmap. Track remaining features explicitly.
10. Report blockers with file/line, severity and reproduction. Fix blockers on this
    branch, rerun affected checks, then summarize remaining risks and test evidence.

If and only if the diff is sound, required CI is green, fixture QA passes and the
bounded scope is acceptable, mark the PR ready and squash-merge into latest main.
The user authorizes that conditional merge. Do not release or build a paid render.
If any condition fails, leave it unmerged and report the blocker. Never bypass
checks or silently reclassify a failed test as optional.

After merge, fetch main and start a NEW branch for the documented follow-ups.
Use updated main when transferring these improvements to FilmCrafter.
