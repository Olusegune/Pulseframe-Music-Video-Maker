# Production tracks and supervised AI production: design

Status: proposal for review. No feature code is written yet.
Branch: `feature/production-tracks`, in its own worktree, cut from `origin/main`.

## 0. Starting point (recorded)

| Item | Value |
|---|---|
| Repository | Olusegune/Pulseframe-Music-Video-Maker |
| `origin/main` | `4c41dc81555c83eca5e9ec40166988f6881e48ed` ("Merge stabilization/1.109 into main (PULSEFRAME 1.111.1)") |
| App version on main | 1.111.1 (`package.json`). It is the same commit as the last reviewed one, so no newer work needed preserving. |
| Working branch | `feature/production-tracks` (worktree `../Pulseframe-tracks`) |
| Other active work | Another checkout (`Pulseframe-QA`) is on `feature/elevate` (not merged), which sits on top of the unmerged `fix/video-stress`. None of it is in this branch. |
| PR #35 | Not touched. It was squash-merged to main as 1.106.0 (46c72c7). If the PR still shows open on GitHub, close or rebase it separately; nothing here depends on it. |

Not yet read in full: `CLAUDE.md` rules were followed from the repo (renders are billable and need a price confirmation; keys only in the OS credential store; outside names go through `safe.py`; no `shell=True`/`eval`/`innerHTML`; shared Sheet/Fold; UI changes need tests and guide screenshots; honest test counts with a "Not checked" list). The stabilization reports in `docs/stabilization/` (BUG_REGISTER, QA_REPORT, RELEASE_READINESS, STABILIZATION_PLAN, STRESS_TEST_REPORT, TEST_COVERAGE_MATRIX) must be read before PR 1 starts; this document does not claim to have absorbed them.

## 1. Existing behaviour and where it lives

Everything below was read in the code, not assumed. Unknowns are marked.

**One sequence of shots tiles the song.** `production.json` is `{schema_version, meta, characters, scenes[]}`; each scene has `shots[]`. A shot owns `start`, `end`, `beats`, framing, camera, lighting, performers, `visual_prompt` and more. Shots never overlap and cover the song with no gap (`editing.py` rolling edits keep that: `move_cut` changes one cut and the sum of the two shots is asserted unchanged).

**Per-shot state is separate** in `shots.json`: `{pins, approved, approved_at, transition, transition_s, locked, fit, ...}`. `keyframes.json` maps `plan -> shot -> picture`. `jobs.json` holds every generation (a "take"): `{id, shot_id, plan, provider, model, kind, media_kind, state, output, cost, ...}`. `library.chosen_take` = approved take, else newest ready take.

**Writes go through `projectlock.locked`** and, for JSON, `replace_keeping_damaged` (guard tests enforce it, and a temp-file-name rule).

**Export** (`export.py`): the song is the master clock. Each shot becomes a part of whole frames at a fixed `FPS = 24`, computed from absolute times so cuts never drift; parts are concatenated (`-f concat`) and muxed with the song. A take is cut to the slot by its window (`fit.py`: `head | tail | window | speed`). Transitions (`transitions.py`) hold the previous shot's last frame and take it away over the start of the next, so length never changes. Shots with no take become slates. Overlays and captions are a second pass over the finished picture (`overlays.py`, `captions.py`, `layerkit.py`).

**Overlays ("layer lanes")** (`overlays.json`, `src/LayerLanes.tsx`, `laneMath.ts`): text, svg, image, fill, shape, icon, each with start/end, position, fade; drawn by Pillow and an ffmpeg filter graph made only from validated numbers and file names. They are **not** shots: no inspector, no takes, no approvals, no generation. This is the existing "graphics" path and it stays.

**Preview** (`src/Studio.tsx`): one `<video className="clip">` (line ~1104) driven by the song's audio element clock (`audio.currentTime` in a rAF tick). There is no multi-layer picture compositor in the browser today. This matters: layered tracks need a preview that agrees with export (section 5).

**Render queue and spend:** one queue (`render.py` `Store`, `enqueue`, `_submit`). Money: `budget.spent(d)` sums `jobs.json` (fal estimated USD, Kie credits billed, counts for others). `spendplan.py` binds a one-use spend token to the exact batch. `overnight.py` ("Make my film") already checks a cap before every batch with a safety margin and stops without sending a batch that does not fit.

**Agent** (`agentapi.py`, 975 lines): typed tools with tiers `read | local | write | spend`; arguments validated against a schema (unknown fields refused, size limits, `MAX_SHOTS = 200`); default mode `propose` files a proposal the filmmaker applies; `serve-http` is propose-only on 127.0.0.1 with a bearer token; a spend tool only files a priced request (`SPEND_CAP_USD`). Built-in chat is `directorchat.py`; the Producer plan is `producer_plan.py` (assets, shots on the song's real sections, package build).

**Observed in practice (this project's own test, 2026-12-09):** Kie bills in credits and shows no price before a render, only the app's own estimate (about 126 credits per 10 s Kling clip). Estimates are not final charges; some models return clips longer or shorter than asked; clips drift from their picture after a few seconds. The design must tolerate all of that.

## 2. Pushback and improvements to the brief (read first)

1. **Do not start with "tracks". Start with "clips".** A track bar is the least valuable part. The milestone you named, a B-roll shot that is directed, generated, approved, placed and exported over continuous main footage, is mostly a *data-model* and *export* problem. PR 1 should be built so that "main sequence" is just the lowest track, but should expose only one extra track.
2. **Keep the main sequence stored exactly as it is.** The riskiest thing is a migration that rewrites `production.json`. Instead: a new `timeline.json` that is **absent for old projects**, and an absent file *means* "one track whose clips are the shots exactly as today". Nothing is converted until a user adds a B-roll clip. Rollback is deleting one file.
3. **A B-roll source shot is an ordinary shot record that is not part of the tiling.** Reusing the shot record means the existing full inspector, takes, approvals, references, direction, model pins and spend paths all work with no second pipeline. The one new rule: a shot with `track != "main"` is excluded from "tiles the song" checks and from the old export loop.
4. **Frame rate.** Export is a fixed 24 fps. A rational timebase (num/den) is cheap to *store* at composition boundaries and is worth doing; supporting non-24 projects is a separate, larger change (every `FPS` use, transitions, captions). PR 1 stores times as integer frames at the project timebase `24/1` and refuses anything else with a clear message. Claiming 23.976 or 30 support before export is proven there would be the kind of overclaim this brief warns about.
5. **Preview/export agreement needs a shared resolved description, not shared code.** Define one pure function `resolve(project, t0, t1) -> Composition` (JSON: ordered layers, per-layer source file, source in/out in frames, rate, opacity, transform, transition). Export builds an ffmpeg graph from it; the preview builds an HTML layering from it. A test renders both for sample frames and compares (see section 5).
6. **PR 4 is a different kind of work.** It needs an atomic budget ledger, a persistent state machine, crash-safe resume and an authorization model. It also changes the product's spending posture. I would not start it until PRs 1 to 3 are reviewed, and would split it: 4a ledger + agreement (no autonomy), 4b controller that only *proposes and queues for approval*, 4c bounded autonomous paid work, each behind its own review. "Autonomous paid work" should ship disabled by default.
7. **Budget numbers will be wrong.** Because providers such as Kie show no price in advance, the ledger must treat an unknown price as "ask", reserve the *largest* price seen for that model plus a margin, and reconcile when the charge is recorded. It cannot promise to stay under a cap to the cent.
8. **No second ledger means extending `jobs.json` and `budget.spent`.** Reservations become jobs in a `reserved` state (or a sibling `reservations` list in the same file under the same lock), so one lock covers both reading spend and adding a reservation. That is the only way to make "reserve atomically" true.
9. **Adapter claims.** The agent interface (MCP over stdio or localhost HTTP) is the same for any client, but what a client can *do* depends on the client: some cannot see images, some cannot call tools reliably. The doc and tool descriptions will state what was verified with which client, and the capability report is a tool, not a promise.

## 3. Data model

New file, per project: `timeline.json` (absent = legacy).

```
{
  "schema": 1,
  "timebase": {"num": 24, "den": 1},          // PR 1 accepts only 24/1
  "tracks": [
    {"id": "T1", "name": "Main", "kind": "video", "role": "main", "order": 0, "visible": true, "locked": false, "audio": {"mute": false, "gain_db": 0}},
    {"id": "T2", "name": "B-roll", "kind": "video", "role": "broll", "order": 1, "visible": true, "locked": false, "audio": {"mute": true, "gain_db": 0}}
  ],
  "clips": [
    {"id": "C0007", "track": "T2", "source": "B01-01",        // source shot id
     "take": null,                                              // null = follow that shot's chosen take; or a pinned job id
     "at": 3120,                                                 // frames on the SONG timeline (master clock)
     "src_in": 0, "src_out": 96,                                 // frames in source-media time
     "rate": {"num": 1, "den": 1},                               // playback rate
     "opacity": 1.0, "transform": null, "transition_in": null,
     "name": "", "locked": false}
  ],
  "revision": 12
}
```

Three clocks, kept distinct: **song time** (`at`, frames), **clip-local time** (0 to the clip's length, derived), **source-media time** (`src_in/src_out`, frames of the take's file at its own rate, converted at the boundary through the rational rate).

**Main-track clips are virtual** until the user edits the main track in a way the old model cannot express. `resolve()` synthesises them from `production.json` (`at = round(start*24)`, `src_in = fit window`, etc.), so the old export path and the new one produce the same frames (tested on old projects).

**Source shot** = a record in `production.json` (a scene named "B-roll", or a per-track scene) with `track: "T2"`, plus its `shots.json`, `keyframes.json` and `jobs.json` entries, unchanged. **Timeline clip** = row in `timeline.json`. **Track** = row in `timeline.json`.

IDs: `B01-01` for source shots (cannot collide with `S..-..` ids; `safe.check_id` accepts the pattern), `C0007` for clips, `T2` for tracks; never reused.

### Invariants

1. Song is the master clock; the film length equals the song length; nothing on any track may extend past it (clips are clamped or refused, never silently lengthened).
2. Main track tiling invariant is unchanged for legacy shots.
3. A clip references exactly one source shot; deleting a clip never deletes the shot, its takes or its approvals (nondestructive). Removing the *source* shot is a separate, confirmed action and is refused while any clip uses it.
4. Editing a clip (move, trim, split, rate, opacity) changes only that clip. Editing the source shot (direction, references, approvals) changes every clip using it; the UI states that scope before it applies, and the agent tools say it in their descriptions.
5. "Duplicate placement" = new clip, same source. "Create independent copy" = new source shot (copying direction, references, pins; **not** takes or approvals unless asked) plus a new clip.
6. Generation never replaces an approved take: a new take is added and the old approval stands until someone approves the new one (already true for `approve`; tested for B-roll).
7. Overlapping clips on one track are refused; across tracks, the higher `order` covers the lower during its interval (opaque) and the lower track keeps its own clock.
8. A locked track or clip refuses edits from users and agents with the same message.
9. Missing media or a failed job leaves the clip in place showing a slate (like main-track slates) and is reported by the Export Guardian; it never removes the clip.

## 4. Compatibility and migration

- Old project (no `timeline.json`): opens and exports byte-for-byte as today (tested by exporting the same sample before and after and comparing frames; the existing export tests stay green).
- First "Add B-roll": writes `timeline.json` with the two tracks and the one clip, and one new shot record. Nothing else is rewritten.
- Older app opening a newer project: unknown file ignored; B-roll shots would look like extra shots without a timeline. To prevent a confusing half-view, B-roll source shots carry `"track"` and `schema_version` stays unchanged; the old export loop skips `track != "main"` shots (this guard ships in PR 1 so even a build with PR 1 but no later PR is safe). A project that has `timeline.json` gets a `min_app` field so an older build refuses with a clear message instead of misreading it.
- Rollback: delete `timeline.json` and the `B*` shot records (a documented, tested "Remove all B-roll" action does this and is itself one undo step).

## 5. Shared preview/export composition contract

`resolve(d, start_frame, end_frame) -> Composition`:

```
{ "timebase": {"num": 24, "den": 1}, "frames": [start, end),
  "layers": [   // bottom to top, explicit order
     {"track": "T1", "segments": [{"clip": "...", "at": f, "len": n, "file": "generations/..mp4", "kind": "video|image|slate",
                                    "src_in": f, "rate": {...}, "opacity": 1, "transform": {...}, "transition_in": {...}, "audio": {...}}]},
     {"track": "T2", ...} ],
  "audio": {"master": "song.wav", "extra": [ ... ]}, "overlays": [ ... existing graphics pass, unchanged ... ] }
```

- Export: a single ffmpeg filter graph per segment run, built only from validated numbers and project-relative files (existing rule). Lower layers are only decoded where visible (the resolver emits "covered" intervals so a fully covered lower clip is not decoded).
- Preview: the player layers one `<video>` per *visible* track, each seeked from the same song clock through `resolve()`; only the clips within a short window of the playhead are mounted; proxies (existing draft/preview renders) are used for hidden or distant layers.
- Agreement test: for a set of sample projects, render N frames through export and N through a headless preview, compare per-frame luma histograms/structural similarity within a tolerance; document that preview is an approximation (browser decoder, no colour matching) and that export is authoritative.
- Overlays/lyrics stay in the existing graphics pass over the composed picture. Nothing in them becomes a shot.

## 6. Agent capability gaps (today vs needed)

Today: read tools (summary, shots, takes, windows, prompts, assets), local/write tools that file proposals (transitions, take windows, approve take, notes, pictures for shots/assets, edit-my-film), and `estimate_render` / `render_shots` (priced request only). It has **no concept of tracks or clips**, cannot create a shot, and cannot read model *inputs* beyond `shot_prompt`.

Needed (PR 3), all as typed tools over the same engine functions the UI calls: `list_tracks`, `list_clips`, `get_source`, `create_broll_source`, `place_clip`, `move_clip`, `trim_clip`, `split_clip`, `remove_clip`, `set_clip_direction` (explicitly source-wide, says so), `estimate_work`, `model_inputs` (what is actually sent: prompt, references used, capability limits), `review_takes` / `propose_take_choice` (advisory), `coverage_plan` (get/edit/validate). Every write tool honours locks and files a proposal in propose mode.

Two routes, honestly separated: (1) external MCP clients via `serve`/`serve-http` (capabilities depend on the client; a `capabilities` tool reports what this server offers, not what the client can do); (2) built-in director through the adapters in `llm.py` (OpenAI, Gemini, OpenRouter, Ollama, LM Studio), where image input and structured output differ per adapter; the plan builder must degrade (text-only brief) when an adapter cannot see images, and say so.

## 7. Four staged PRs and acceptance tests

Each PR is small, reviewable and independently revertable. All tests use disposable projects and fake providers; none touches real keys or paid services.

### PR 1: source shots, timeline clips and one B-roll track
Behaviour: add a B-roll shot; open it in the existing inspector; import media or generate keyframes/video (priced, confirmed as today); choose and approve takes; place it over the main track; move, trim, split, remove a placement nondestructively; the main track resumes underneath; master audio continuous; "Duplicate placement" vs "Create independent copy".
Code: `timeline.py` (data + operations, locked/undoable), `resolve.py` (composition, main track virtual), export reads `resolve()` for the one extra layer, UI: one B-roll lane + inspector wiring, `agentapi` unchanged.
Acceptance tests: (a) legacy project exports identical frames before/after; (b) B-roll over a 6 s span: frames inside are B-roll, outside are main, song audio sample-identical across the span; (c) trim/split/move never change the source shot's record or other clips; (d) independent copy then edit does not change the original, duplicate placement shares one source (one generation); (e) delete clip keeps takes and approvals; (f) generating a new take leaves the approved take chosen; (g) overlapping clips on one track refused; (h) locked clip refused; (i) missing media shows a slate and a Guardian warning; (j) old build safety: shots with `track != main` skipped by the old loop; (k) 1280x720, 1440x900 and 125%/150% UI scale screenshots; (l) 200 placements: lane renders under a stated budget, export under a stated time (numbers recorded, not promised).

### PR 2: multiple tracks and composition
Add/rename/reorder/hide/lock/solo, opacity, transforms, supported transitions, explicit compositing order, separate picture-visibility and audio-mute, independent B-roll sound (muted by default), gaps/missing media/failed jobs handled. Preview and export consume `resolve()`. Overlays stay in the graphics pass. Tests: covered-clip not decoded, transitions at trim/overlap/handle edges (refused with explanation when handles are insufficient), hiding picture never mutes the song, preview/export frame agreement test, proxy usage, mixed tracks stress.

### PR 3: agent coverage and timeline tools
The tools in section 6, the editable brief and coverage plan (`coverage.json`: per interval purpose, performance/B-roll/graphics/composite, assets, camera/action, duration and anchor, estimated work, dependencies), literal/symbolic/mixed lyric interpretation setting, capability report. Tests: schema validation (unknown fields refused), lock enforcement for agent and user paths, prompt-injection fixtures (imported text and AI output never become tool calls or code), proposals revalidated at apply, estimate-only tools never spend.

### PR 4 (split 4a/4b/4c): supervised production controller
4a ledger + production agreement (limits, retry caps, allowed services, checkpoints) and atomic reservation in the existing lock; 4b persistent controller that proposes and queues work for the existing approval path, resumes after restart without duplicate submission (idempotency key per step; an uncertain submission is marked `uncertain` and never auto-retried), pause semantics explained, stale-plan detection, dashboard; 4c bounded autonomous paid work behind a new explicit authorization, off by default. Tests: concurrent jobs cannot exceed reserved budget (threaded/process race with a fake provider), restart mid-submission, unknown price stops, retry limit escalates, stale plan cannot overwrite a manual edit, existing consent/credential protections unchanged.

## 8. What I will report per PR
Problem and behaviour; changed files; compatibility, migration and rollback; tests and results with a separate "mock / real desktop / provider" column and a "Not checked" list; screenshots for UI; remaining limitations. Documentation (`docs/GETTING_STARTED.md`, agent tool descriptions, `docs/AGENTS.md`) is updated in the same PR as the behaviour.

## 9. Open questions for the owner

1. Is 24 fps-only acceptable for PR 1 to 3 (a rational timebase is stored, other rates refused)?
2. Should B-roll audio ever be mixed in PR 1, or deferred to PR 2 (my recommendation: PR 2, muted by default)?
3. Is splitting PR 4 into 4a/4b/4c, with autonomous paid work disabled by default, acceptable?
4. Which agent clients should be named in the verified-capability table (I can truthfully verify only the ones tested here)?
