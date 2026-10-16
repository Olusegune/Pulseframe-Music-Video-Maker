# Pulseframe 1.36.0 — Independent Review

Scope of evidence. **Verified** = I read the code or measured the files myself. **Suspected** = follows from the code but I did not reproduce it. **Recommended** = my proposal.
Nothing in the application or in your project was modified. The only artefacts I made are this file and a read-only audit script.

---

## 0. What I could and could not check

| Question | Result |
|---|---|
| Does the installed app match the repo folder? | **Verified.** `%LOCALAPPDATA%\PULSEFRAME\pulseframe.exe` reports 1.36.0, and every `.py` file in the installed `engine\pulseframe_analysis` is byte-identical to `analysis\pulseframe_analysis` in this folder (0 differences). The Rust shell and the React bundle are compiled, so I compared versions only (1.36.0 in `package.json`, `Cargo.toml`, `tauri.conf.json`, and the .exe). |
| Is this folder the *latest* GitHub state? | **Not verifiable.** The folder is not a git repository, the GitHub connector failed to authenticate, and `api.github.com/repos/Olusegune/Pulseframe-Music-Video-Maker/releases/latest` returns 404 (private repo or different name). Please send `git log -5` or the release list. |
| Windows installation testing | **I did not run the installer.** I inspected the install it left: per-user, `%LOCALAPPDATA%\PULSEFRAME`, plus the `engine` folder and WebView2 data in `%LOCALAPPDATA%\com.pulseframe.app`. |
| Your "Exit Plan" project | Two folders exist under `Documents\Exit Plan`: `Exit Plan copy copy` (a full project: 624 files, 154 finished video takes) and `exitplan` (source art, script, a 1 GB `.pulse` package). **There is no `exports` folder and no rendered .mp4 in either**, so I did not see your rendered video. I measured the project's media against what the export code keeps (section 1). |

---

## 1. The cut-off footage — root cause (verified)

### What happens
`analysis/pulseframe_analysis/export.py` builds each shot like this (line 306):

```
ffmpeg -i <take.mp4> -vf scale/crop/fps=24 ,tpad=stop_mode=clone  -frames:v <slot_frames> ...
```

* The shot's *slot* is `round(end*24) - round(start*24)` frames, taken from the shot list.
* The take is read **from its first frame** and stopped after `slot_frames`. There is no in-point, no speed change and no choice of window.
* If the take is shorter, its last frame is frozen (`tpad`); if it is longer, **the rest is thrown away silently**.
* `_check_frames()` then confirms the *output* has the expected frame count. That is true by construction, so it cannot detect discarded source footage.

### Why takes are always longer than slots
`render._duration_value()` asks the video model for "the smallest allowed duration ≥ shot length + 0.5 s". Models only allow certain lengths, and this project's model returned **4.04 s for every short shot**. Your shots are 1.5–2.5 s. The planner writes several beats per shot, the model spreads them over its whole 4 s, and export keeps only the first 1.5–2.5 s. The "0.5 s handle" in that function's comment is never used for anything.

### Measured on your project (`Exit Plan copy copy`, 76 shots, 24 fps)
* **76 of 76 shots** have a take longer than their slot.
* **130.4 s of generated footage is discarded**, about 40% of everything generated, against a 191.4 s song.
* No shot in this project has an approved take (`shots.json` holds only one transition), so export used the *latest finished* take for every shot, including lip-sync passes, without anyone having chosen it.

### Your "young Sege hugs older Sege and disappears" scene = shot S08-05
* Slot: 143.797–146.293 s = 2.496 s = **60 frames**. Beats: *(1) close-up of Amara's hand with Sege covering it, (2) wide shot of the rusted gate opening, (3) adult Sege embraces Young Sege "as the child dissolves into light".* Three beats were requested for 2.5 s.
* The newest take (`S08-05__a234356a912b.mp4`) is 4.04 s. I extracted frames every 0.5 s: hands at 0–1.0 s, gate at 1.5 s, the child arrives at 2.0 s, the **embrace begins at ~2.5 s and is complete at 3.0–3.5 s**. Export keeps 0–2.5 s, so **the whole hug is in the discarded tail**. The dissolve-into-light is not visible in the frames I sampled (up to 3.5 s; the last 0.5 s was not sampled), so the model may be rendering it very late or not at all.
* Two earlier takes of this shot exist; I only inspected the newest one.

### Things I ruled out or rate as secondary
| Candidate | Finding |
|---|---|
| Frame-rate conversion / timestamp drift | **Not the cause.** Slots are computed from absolute times, not sums, and the part-by-part frame check would catch drift. |
| Concat / mux | **Not the cause.** Parts are stream-copied by the concat demuxer, then the song is muxed with `-t`. |
| Transitions shortening clips | **Not shortening.** They are overlays on the head or tail. A dip-to-black (0.3 s) or dissolve (0.5 s) *hides* the first/last part of a clip visually but does not change length. Minor, suspected cosmetic. |
| Audio sync | Video is cut to the song length; the song is the clock. No effect on clip content. |
| Preview vs export | **Both look the same, which hides the problem.** `Clip` in `src/Studio.tsx` also plays the take from its start and switches at the slot boundary. Nothing shows the unused tail. |

### Permanent fix (recommended — not yet implemented)
The defect is a missing concept: **the take window**. Fix it in four layers, in this order.

1. **Model it.** Per shot, stored in `shots.json` (so it is undo-tracked by `shothistory`): `fit = {mode: head|tail|window|speed|auto, in_s, speed}`. Export reads it; today it reads nothing.
2. **Never drop silently.** Default policy `auto`: if unused footage > 0.25 s, mark the shot *"Clip is 4.04 s, shot is 2.50 s — 1.54 s unused"* in Review and in the timeline (a ghost bar showing the unused tail), and offer: *Choose the window* (scrub the take), *Speed up to fit* (auto-accepted only up to ~1.25×), *Lengthen the shot* (borrow from a neighbour, snapping to beats), *Regenerate with fewer beats*.
3. **Plan for it.** The Director should know each model's minimum/allowed lengths and a **beat budget** (≈1 beat per 1.5–2 s): merge shots shorter than the model minimum, cap beats per shot, and tell the model *"the action must finish within N seconds"*. Today a 1.5 s slot is paired with a 4 s model.
4. **Make preview truthful.** The in-app player should play exactly the window export will use.

### Reproducible test (recommended)
Create a 4 s synthetic clip whose colour (or burned-in counter) encodes time; make a 2.5 s shot; run `export.build`; sample the exported shot's last frame and assert the encoded source time equals `in_s + slot`. Add a case for a take shorter than its slot (assert freeze is *reported*), one for `speed`, and one for `window`. Today `export.build` is called by four tests (`test_media.py`, `test_transitions.py`, `test_editor_export.py`), but I did not read them closely enough to say whether any asserts which source frames survive.

### Evidence I would still like (to confirm on your actual render)
1. The exported .mp4 you watched, and its path (the app writes to `<project>\exports\`; that folder does not exist in the copy I found, so the render may be from another project folder).
2. Whether the real "Exit Plan" is `Exit Plan copy copy` or the 1 GB `.pulse` package.
3. The take you *approved* for S08-05 (Select & review), if any.
4. Settings → Diagnostics output, in case an older engine produced the render.

---

## 2. Export Guardian (automated validation) — recommended design

Runs **before** (cheap, no encode) and **after** (on the finished file), writes `exports/<name>.report.json`, and is shown as a single readable sheet before the file is delivered.

**Pre-flight (from project files + ffprobe, seconds):**
* every shot has a finished take file that exists, is readable, and has a video stream;
* per shot: take length vs slot → `unused_s`, `frozen_s`, `looped`, speed factor; flag unused > 0.25 s, frozen > 0.25 s;
* take resolution/aspect vs preset (crop loss %), source fps vs 24;
* approved vs "latest by default" take; locked shots; transitions covering > 20% of a short shot;
* song present, duration matches the song map, sample rate, overlays/captions pointing to missing fonts or files;
* timeline: gaps, overlaps, shots shorter than 0.5 s, cuts off the beat.

**Post-flight (on the output):**
* total frames = `round(duration*24)` and container duration within 1 frame of the audio;
* per shot: compare a perceptual hash of the exported first/middle/last frame to the source frame at the expected offset (this *would* have caught the defect, and also catches wrong take, wrong order and stale cache);
* `blackdetect` and `freezedetect` outside planned black/transition regions; reports unplanned black at the head/tail;
* audio: stream present, length, true peak/loudness (already measured), and a sync check correlating the song's onset envelope with the output's;
* cache safety: the segment cache key already includes mtime and settings (good); also record the source hash in the report.

**Gate:** errors block the "Export finished" state (override with an explicit *Export anyway*); warnings are listed. This reuses `supervisor.py`/`review.py` for display.

---

## 3. Application quality audit

### Verified strengths
* Clean seams: UI → ~70 typed Tauri commands → one Python process per command emitting JSON-lines events.
* Real safety design: keys in Windows Credential Manager; tight CSP (`default-src 'self'`); price shown before spending; approved takes never overwritten; **undo journal** (`shothistory`, 100 entries, inputs validated because projects may be shared); JSON writes use temp-file + `os.replace`; `JobStore` merges saves across processes; jobs are written before any billable call.
* Large test base: 114 Python test files, 51 UI test files, a screenshot harness for docs.
* Segment cache for export with a content-based key.

### Verified problems
| # | Issue | Impact |
|---|---|---|
| V1 | **Export silently discards unused footage** (section 1). | Critical, creative |
| V2 | **Export falls back to the latest take when none is approved**, including lip-sync passes, with no notice. In your project this applies to all 76 shots. | High |
| V3 | **No test or guard that checks which source frames survive export.** `_check_frames` is tautological for this defect. | High |
| V4 | CI is **manual-only** (`workflow_dispatch`), runs on Linux, and the README says `rafter run` could not scan this folder (not a git repo). Nothing runs on each change. | Medium |
| V5 | `assetProtocol.scope` allows `$HOME/**` and `$DOCUMENT/**`: the webview can load any file under the home folder as an `asset:` URL. | Medium (security hygiene) |
| V6 | Frame rate is fixed at 24 in `export.py`; source clips at 16/25/30 fps are resampled by frame duplication/drop. | Low–medium |

### Suspected risks (not reproduced)
| # | Risk | Why I suspect it |
|---|---|---|
| S1 | **Lost updates between processes.** Only `jobs.json` merges. Other files (`shots.json`, `project.json`, `keyframes.json`, ...) are read-modify-write with no lock; the Rust `update_project` does the same. Atomic replace prevents torn files, not lost edits. | No file locking found anywhere (`grep`). Becomes real with parallel renders, an overnight run, or an agent writing at the same time as the UI. |
| S2 | **Project size and portability.** `jobs.json` is 1.4 MB and rewritten per update; projects are folders of hundreds of files (this copy: 624 files). Copies like "Exit Plan copy copy" suggest people duplicate by hand. | No project-level version/schema field or lock seen. |
| S3 | **Repeated quality loss in export:** each segment is x264 CRF 18, then stream-copied, then re-encoded again when overlays/captions are burned, plus a third pass for previews. | Read from `export.py`/`overlays.py`. |
| S4 | **Serial segment encoding at `-preset medium`**; ~76 segments one after another. | Read from code; not timed. |
| S5 | **First-run engine setup** downloads Python (python.org embed zip) and ~2–3 GB of packages. A flaky network, antivirus or corporate proxy can leave a half-installed engine. | `lib.rs` `setup_engine`; no resumable/verified download seen. |
| S6 | **Python startup on every command** (spawn per call, import of numpy/librosa-class modules). Sluggish small actions. | Architecture; not timed. |
| S7 | Duplicated `target\debug` and `target\release` engine copies and a very large `src-tauri\target` live in the source folder (`.py` count 15,285 includes them). Risk of editing the wrong copy. | Directory listing. |

### Optional enhancements
Resume-able engine download with checksums; project "doctor" (verify files, repair indexes); schema version in every JSON file; per-shot `fps`/`speed` handling; GPU-accelerated encode (NVENC) as an option.

### Priority (impact on creative work and reliability)
1. V1/V2/V3 (the take window, Export Guardian, tests). 2. S1 (locking + revision counters) before any agent writes. 3. V4 (automatic CI on Windows). 4. S5 (setup robustness). 5. V5. 6. S3/S4.

---

## 4. Technology stack and Rust (verified, then evidence-based)

**Pulseframe already is a true Windows desktop app built on Rust.** It is not Electron.

| Layer | What it is | Size |
|---|---|---|
| Shell | **Tauri 2** (Rust, `src-tauri/src/lib.rs`), WebView2 on Windows, `keyring`, single-instance, dialog/opener plugins | ~2,300 lines, ~70 commands |
| UI | React 19 + TypeScript + Vite 8, plain CSS | ~19,000 lines |
| Engine | Python 3.11 (`analysis/pulseframe_analysis`), **ffmpeg via imageio-ffmpeg**, librosa/numpy/PIL, REST calls to fal.ai / Kie.ai / Google / ComfyUI | ~26,000 lines |
| Storage | A folder of JSON + media per project | — |

### Where time and memory actually go
Generation happens on remote GPUs or ComfyUI; analysis is numpy/librosa (native code); encoding is ffmpeg (native code). **Rust would not speed up any of those.** The remaining costs are process start-up per command (S6), serial encoding (S4), JSON read-modify-write (S1), and the first-run setup (S5).

### Options compared
| Option | Benefit | Cost / risk | Verdict |
|---|---|---|---|
| **Keep the current stack** | Nothing breaks; 26k lines of tested engine logic preserved | Python distribution/setup remains | **Recommended base** |
| **Selective Rust** | Persistent engine service, a project store with locking/revisions/schema, fast hashing and validation helpers | Two languages in the engine; need a clear boundary | **Recommended, targeted, later** |
| **"Migrate to Tauri"** | — | Already done | Not applicable |
| **Full Rust rewrite** | Single binary, no Python install | Re-implement librosa-class audio analysis, every provider client, all 114 test files; months of work; ffmpeg still external | **Not justified** |

### Recommendation
1. Keep Tauri + React + Python.
2. Replace spawn-per-command with **one long-lived engine process** speaking JSON-RPC over stdio (the JSON-lines protocol already exists), same Python code. This removes S6 and gives the agent API (section 6) for free.
3. Put project reads/writes behind **one store module** (locks, revision numbers, schema version, change log). Write it in Python first; move it into a small Rust crate only if profiling or cross-process locking demands it.
4. Make export an explicit pipeline: *plan (EDL with take windows) → render segments in parallel → mux → Guardian*.
5. Re-evaluate Rust for the engine only if a measured bottleneck remains after steps 2–4.

---

## 5. UX: ten highest-impact improvements

| # | Idea | Creative benefit | Feasibility | Complexity | Priority |
|---|---|---|---|---|---|
| 1 | **Take Window**: the timeline shows each take as a bar with the *used* part bright and the *unused tail* ghosted; drag to slide the window, one key to "fit by speed" | You see and control exactly what survives; fixes V1 | High (data in `shots.json`, export reads it) | Medium | **P0** |
| 2 | **Export Guardian sheet**: plain-language pre-flight ("3 shots lose >1.5 s of action") with one-click fixes | Trust before spending time or money | High (ffprobe + hashes) | Medium | **P0** |
| 3 | **Pacing-aware Director**: beat budget per shot, model-length awareness, "this idea needs 4 s — merge with the next shot?" | Fewer wasted generations (you paid for the 40% that was discarded) | Medium | Medium | **P0/P1** |
| 4 | **Next-best-step bar**: one quiet line that says what's blocking the film (failed renders, unapproved takes, unused footage, money needed) with a single button | Removes "what do I do now?" | High (state already exists in Review/Supervisor) | Low | **P1** |
| 5 | **Director's Review (assistant)**: *"Review my cut"* returns findings (weak transitions, continuity breaks, off-beat cuts, energy mismatches) as **proposals** with before/after previews; accept/reject each | A collaborator that never acts unasked | Medium (reuses `director_audit`, `continuity`, `supervisor`) | Medium–High | **P1** |
| 6 | **Versions / A-B cuts**: named snapshots of the pointer-level state (what `undo.json` already models), compare two cuts side by side on one clock (Compare already exists) | Safe experiments, fearless agent edits | High | Medium | **P1** |
| 7 | **Unified sound lanes** (song, dialogue, ambience, SFX, shot audio) with waveform, beat grid, ducking | One place for audiovisual sync; builds on layers and `shotsound` | Medium | Medium–High | **P1/P2** |
| 8 | **Continuity board**: cast × scene wardrobe/props grid with drift detection from keyframes (warns when a coat colour or prop changes) | Catches mistakes before video spend | Medium (needs a vision model; `continuity.py` exists) | Medium | **P2** |
| 9 | **Contextual panels and a cinematic shell**: tools appear for the selected thing; focus mode; motion that explains (a shot's tail ghost sliding into place) | Calm, filmic, beginner-safe | High | Medium | **P2** |
| 10 | **Agent/MCP access** (section 6) | Hands-off production under human supervision | Medium | Medium | **P2** |

### Original ideas worth considering
* **Ghost tail** (above): the discarded footage is always visible and recoverable.
* **Take splice**: join the best half of take A to the best half of take B inside one shot.
* **Contact-sheet rehearsal**: before paying for video, preview the whole film as stills on the beat (the Ken Burns path already exists) and let the filmmaker shuffle shots for free.
* **Emotion curve overlay**: plot song energy (already in the song map) against each shot's intended intensity; mismatches glow.
* **Climax tuner**: *"make the ending stronger"* proposes a bundle: slow the last cut rhythm, lengthen the key shot, add a flash/dip, with a one-click A/B.
* **Spend-aware suggestions**: every suggestion shows its price, and free alternatives are offered first.

---

## 6. Agentic architecture — recommendation: **a shared engine with a hybrid interface (Option C)**

Not a separate agent app (double maintenance), and not an LLM bolted on the UI. The existing code already has the pieces:

| Existing piece (verified) | Becomes |
|---|---|
| `command.py`, `actions.py` parse plain English into actions "nothing runs here" | the **action schema** |
| Tauri command + `action` strings (`library`, `camera`, `overlays`...) | the **tool surface** |
| `shothistory.tracked` + `undo.json` | **undo and audit** |
| Budget estimate + confirmation, locked shots, approved takes | **permission and safety** primitives |
| JSON-lines events (`progress`, `result`, `error`) | the **event stream** |

```
 Human UI (React)        CLI (pulseframe ...)        MCP server (stdio)        Agent SDK / scripts
        \                      |                           |                         /
         +---------------------+---------------------------+------------------------+
                                       |   same typed commands (JSON Schema)
                         +-------------v-------------+
                         |   Command layer           |  authz tier · budget cap · actor id
                         |   (validate, simulate)    |  dry-run → diff → apply
                         +-------------+-------------+
                                       |
        +------------------------------v------------------------------+
        |  Project store (locks, revisions, schema, change log, undo) |
        +------------------------------+------------------------------+
                                       |
          Engine modules (analyze, direct, render, export, Guardian, review)
```

### Safety model for agents working beside a human
* **Risk tiers**: *read* (always) · *reversible write* (allowed, undo-tracked, attributed to the actor) · *spends money* (needs a human confirmation or a pre-approved cap per session) · *destructive* (never offered to agents: no trash emptying, no overwriting approved/locked work).
* **Proposals, not edits, by default.** An agent produces a patch (the same pointer-level changes `undo.json` records). The human sees a diff and accepts, edits or rejects; accepted patches apply atomically as one undo step.
* **Conflict control**: every file carries a revision; a patch applies only if the revisions it was based on are unchanged (optimistic concurrency); otherwise it is rebased or returned. This also fixes S1 for the UI alone.
* **Locks**: locked shots and approved takes are untouchable; a human *selection* can be "claimed" so an agent does not edit what the person is working on.
* **Audit and rollback**: every action is logged with actor, reason, cost and result; *Undo everything the agent did* is one command.
* **Predictability**: a dry-run mode returns the plan and the cost before acting; hard limits on spend, shots touched and actions per run; no free-form shell or file access, only the schema'd commands.

### What an agent could do on day one with this design
Create and configure projects, import assets, run analysis, propose shot lists and fits, queue renders within a cap, run the Export Guardian, read its report, and propose corrections.

---

## 7. Human–AI collaboration ("review my whole video")

```
 Request ──► Perception ──► Findings ──► Proposals ──► Human decides ──► Apply (one undo step) ──► Re-check
              song map,     timing,       before/after     accept / tweak     attributed, logged        Guardian
              shots, takes, continuity,   preview + price  / reject
              keyframes,    transitions,
              Guardian      emotion curve
              report
```

* **Perception layer**: a compact "project digest" (song sections, energy, each shot's beats, the take window actually used, flags, costs). The assistant reads the digest and fetches pictures only when needed (cost control).
* **Findings** come from deterministic checks first (cut on beat, unused footage, black frames, continuity flags) and the model second (emotional pacing, weak transitions). Deterministic checks are cheap and testable.
* **Beginner vs professional**: beginners see "3 suggestions, accept all?"; professionals open the diff and per-item controls. Same data, different depth.
* **Principle**: the assistant proposes and explains, the filmmaker approves.

---

## 8. Roadmap

### Immediate (first release after this review)
1. Take window data model + export honours it (section 1, layer 1–2). 
2. Reproducible export test (synthetic clip) in CI. 
3. Export Guardian v1 (pre-flight + post-flight frame/length/black checks) and a visible report.
4. Warn when export uses a not-approved take; ghost tail on the timeline; truthful preview.
5. Automatic CI on push (Windows runner included).

### Medium term
6. Pacing-aware Director (beat budget, model-length-aware shot planning).
7. Project store with revisions/locks/schema version; long-lived engine process.
8. Versions and A/B cuts; Next-best-step bar.
9. Parallel segment encoding; single final encode pass where possible.
10. Engine setup hardening (resume, checksums, repair).

### Longer term
11. Director's Review assistant with proposals. 
12. Command layer + CLI + MCP server; agent permissions and audit UI.
13. Unified sound lanes; continuity board; cinematic shell polish.
14. Evaluate selective Rust only against measured bottlenecks.

### Dependencies and risks
* Guardian and the take window come first because the assistant and agents will *trust* them.
* The project store (locks, revisions) must exist before any agent write path.
* Changing export changes cache keys: bump `ENCODING`/key (the code already supports this) so old parts are rebuilt.
* Preserve existing projects: new fields are optional and default to today's behaviour (`head`) so old projects open unchanged; the first export after upgrade shows the Guardian report instead of silently changing the film.

### Success criteria
* On "Exit Plan": the Guardian reports every shot's used/unused footage; S08-05 either contains the hug or is flagged until the filmmaker chooses.
* Synthetic export test passes; it fails if the window logic is removed.
* Zero unplanned black or frozen frames; exported duration within 1 frame of the song.
* No silent loss: any export that drops more than 0.25 s of any take lists it.
* Two writers (UI + agent) editing the same project never lose an edit (revision test).

---

## 9. Constraints respected
Nothing was implemented; existing features and projects are untouched; no installation test was claimed; verified, suspected and recommended items are separated above.

---

## Addendum: what 1.37.0 did with this review

Each recommendation above, and what became of it. "Measured" means I tested it on real files before deciding.

| Recommendation | Status in 1.37.0 |
|---|---|
| Take window (`fit`), visible and honoured by export, preview and the shot's own sound | **Done.** Engine `fit.py`, Export sheet, player, timeline take bar. Default is still the start of the take, so existing projects export as before. |
| Reproducible export test | **Done.** `test_export_window.py` exports a time-coded clip with real ffmpeg; it fails on the 1.36 behaviour (5 tests fail with the window switched off). |
| Export Guardian (before and after) | **Done.** `guardian.py`: song, takes, leftover and held footage, unapproved takes; after the film: frame count, sound length, black or frozen stretches, and every shot compared with the part of its take it should show (checked on the real Exit Plan export: 65 shots, 0 wrong). Report saved beside the film. |
| Warn when export uses an unapproved take | **Done** (an info line, and counted in the Export sheet). |
| Pacing-aware Director | **Done in four places:** the video prompt (timing line), the Director's rules, the shot-list flags (1.2 s per beat), and Export's "Only: …" choice per crowded shot. The Director's own planning still rests on the language model following the rule; the checks catch it when it does not. |
| Price sheet says how much paid footage cannot appear | **Done.** |
| Project store with locks | **Partly done.** `projectlock.py` serialises the read-change-write of shot settings, the undo history and take windows across processes (verified: without it, 165 of 180 concurrent changes were lost; with it none). Other settings files (compose, camera, continuity ...) still write without it, and revision numbers on every file were not added. |
| Long-lived engine process | **Measured and decided against.** A new engine process starts in 0.1 to 0.4 s (even the largest module), so it would save almost nothing. The real cost was 76 separate ffmpeg length probes (5 s); they are now run together and remembered (1.1 s, then 0.1 s). |
| Parallel segment encoding | **Done, with an honest result:** 24 shots, 27 s to 20 s. x264 already uses many cores, so beyond two or three workers it stops helping. |
| Resumable, verified setup downloads | **Done** for the Python download (kept as a partial file, resumed, retried, checked against a pinned SHA-256 whose MD5 matches python.org's published value) and a retry with longer timeouts for the package installs. **Not done:** a resumable download of the large PyTorch wheels (pip does not resume; its cache keeps finished wheels, so each retry goes further). |
| Versions and A/B cuts | **Done.** `versions.py`: settings only, restore is undoable, diff, and side-by-side films of the same stretch of two cuts, crash-safe. |
| Director's Review assistant | **Done as rules, not as a language model:** beat, section changes, high point, same framing, crowded shots, payoff, footage left out, continuity. Fixes are suggestions you accept. It does not judge emotion; that would need a language model and a cost, and was left out on purpose. |
| Unified sound lanes | **Done as a read-only view** (song, beats, sections, words, shot sound, layers on one clock). It is not an editor: levels and ducking are still set per shot in Sound. |
| Continuity board | **Done as a wardrobe grid read from the shots' words.** It does not look at pictures, so it can miss what the words do not say. A picture-based drift check (comparing faces and clothes across keyframes with a vision model) is the next step and costs money, so it was not added. |
| Agent layer and MCP | **Done** (read, local, write tiers; proposals; per-actor undo; audit log; MCP over stdio). No tool spends money or deletes. |
| 21:9 and other export shapes | **Done.** |
| Automatic CI | **Done:** runs on push to main, pull requests and tags. |
| Picking apart the S08-05 disappearance | **Diagnosed, and the tool to fix it exists, but it is your decision per shot:** the disappearance is not in the minimax take at all. Export lists S08-05 with "Only: Medium shot of adult Sege embracing Young Sege as the child dissolves into light" suggested; pressing it asks the next take for that one action, slowly enough to read. Then render that shot again. Nothing in your project files was changed. |
| UI polish ("cinematic shell", motion, contextual panels) | **Not done.** Those need design judgement and screens I could not look at; the new sheets follow the existing look. |

### What I could not verify
* **I did not open the finished app and click through the new screens.** The interface was checked by type-checking, 436 UI tests (which render each new sheet) and by running every new engine feature on your real project data, not by watching them in the Windows app.
* The Windows installer was built here, but I did not run its setup on a clean computer.
