# PR 3: agent coverage and timeline tools (stacked on PR 2)

**Problem.** The agent could not see or edit tracks and clips, create a B-roll shot, or keep an editable plan of what covers which part of the song.

**What it does.** 19 typed tools (`agent_timeline.py`, registered from `agentapi.py` so there is one tool table) over the same engine functions as the app. `coverage.py` stores an editable brief, a lyric-interpretation setting (literal/symbolic/mixed) and intervals (performance/B-roll/graphics/composite) in `coverage.json`, with `validate` for plan-vs-timeline disagreements and a revision check so a stale edit never overwrites a newer one. The proposal fingerprint now includes the timeline and plan revisions, so a proposal made before a hand edit is marked stale.

**Changed files.** new: `analysis/pulseframe_analysis/agent_timeline.py`, `coverage.py`, `analysis/tests/test_agent_timeline.py`, this file. edited: `agentapi.py` (registration, revision), `projectlock.py` (coverage.json guard), `docs/AGENTS.md`.

**Compatibility, rollback.** Additive. No coverage.json means an empty plan. Delete coverage.json to go back. Existing tools and tests unchanged (the "nothing that deletes is offered" rule still holds: the clip tool is `unplace_clip`).

**Tests.** 12 new: tools described/tiered/strict and none spends; reads change nothing; unknown fields and ranges refused; propose-then-apply through the same engine; stale proposal after a hand edit; lock and overlap refusals in the engine's words; apply-mode edits and unplace keep shot/takes; source-wide direction lists clips; creating a shot makes no job; coverage edit/validate/stale; instructions in text stay text (no proposal, no job); damaged plan refused. Existing agent tests (56) still pass.

**Limitations / Not checked.** Only the test harness called these tools: no external MCP client (stdio or HTTP) and no built-in-brain adapter was tried with them, so image-input and tool-call differences between clients are unverified. The coverage plan is not yet shown in the app (agents and the command line only); no tool turns an interval into shots and clips by itself (a deliberate, reviewed step); `model_inputs` shows only the prompt, not model, references or price; no estimate in dollars; no per-lyric interpretation beyond the plan setting; no UI screenshots (no UI changed).
