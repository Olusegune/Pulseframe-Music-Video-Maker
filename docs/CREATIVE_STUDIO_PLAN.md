# Pulseframe Creative Studio 2.0: Phase 0 audit, capability matrix, reuse map and plan

Status: **plan only. No application code has been changed.**
Written 2026-10-31 on branch `plan/creative-studio-2`, from Pulseframe 1.54.0 (commit `1a6956b`, the Performance Director branch, not yet merged) and FilmCrafter-2 0.31.1 (commit `88d8ef5`, read in a scratch clone, never run).
Method: module docstrings and public functions were read, plus keyword probes of both trees. This is a first-pass audit, not a line-by-line one. Anything marked "not checked" was not.

## 1. The main finding

FilmCrafter is a **derived sibling** of Pulseframe (seeded from Pulseframe 1.36.0, developed independently, with its own `PORT_LEDGER.md`). Its presets, Style DNA, colour grading, LUTs, compositing and proxies are written in the same style, with the same file layout, tests and safety rules, and almost no coupling (the modules import only `safe`, `library` and their own package). So most of the brief's Phases 1, 4 and 6 are **ports**, not new builds. What is genuinely new is what only a music-first app needs: preset stacks tied to the song, editing that follows beats and lyric phrases, music-driven graphics, and an editing agent that knows the song.

## 2. Capability matrix

Verdicts: **Have** (exists in Pulseframe), **Partial**, **Port** (exists in FilmCrafter, adapt it), **New** (neither), **Defer**.

| Brief item | Pulseframe 1.54.0 | FilmCrafter-2 0.31.1 | Verdict |
|---|---|---|---|
| Creative Launchpad (Home) | `Home.tsx`, `homeInfo.ts`; a creative-directions library (`directions_library.py`) that ranks directions against the song | Home presets (`test_home_presets`), film pictures on Home | **Partial**, port ideas |
| Preset engine (typed, versioned, stackable, preview, undo, import and export, favourites, custom) | none; closest is the directions library and the cost modes | `presets.py` (613 lines, 237 test lines): stack, preview as a list, "your choice beats every preset", undo, share as a file | **Port** |
| Look hierarchy film, scene, shot | **Have** (`stylebible.py`, `styleguard.py`, per-shot look, strict lock, reference redrawing) | Style Bible with about 100 looks | **Have** |
| Style DNA and Cinematic Storybook 2.5D | 30 looks in `styles.json` including a plain "2.5D animation" | `style_dna.py` (130 lines): structured parts, compiled into the prompt fields; Storybook and six variations | **Port** |
| Emotional performance director | **Have** (this branch): emotion map, profiles, beats on the song clock, kinds of moment, controls, rehearsal, review | acting profiles only | **Have**, needs real-model validation |
| Singing, speaking, instrumental, lip-sync | **Have** (`singers.py`, `spoken.py`, lip-sync check, native dialogue) | voiceover, not music-first | **Have** |
| Editing: take windows, transitions, lanes, undo, versions and A/B cuts | **Have** (`fit.py`, `transitions.py`, lane math, `versions.py`, shot history) | Smart Editor | **Partial** |
| Editing: ripple, slip, slide, speed ramps, freeze, reverse, clip grouping, proxies | none (keyword probe) | `proxies.py` (preview copies) | **New** (redefined, see section 3) |
| Beat and lyric markers, snapping | markers and a beat grid exist (`laneMath.ts`, song map) | not music-first | **Have**, extend |
| Colour: cast fix, noise, neutralise | **Have** (`colormatch.py`, `cleanimage.py`, `keyframecheck.py`) | same, inherited | **Have** |
| Colour Studio: grades per shot, scene, film; curves-style controls; `.cube` LUTs | none | `grading.py` (716 lines, 345 test lines): non-destructive, the same filter text builds film and preview, strict `.cube` parser, undo and redo; `ColorStudio.tsx` | **Port** |
| Colour scopes and before/after | none | not checked | **Not checked** |
| Motion graphics: animated text, easing, keyframes, templates, lyric layers | **Partial, a good base**: `overlays.py` has 14 animations, 5 easings, keyframes; `layerkit.py` has templates and lyric layers | not checked | **Partial** |
| Audio-reactive and beat-driven graphics, music visualiser | none | not checked | **New** |
| Compositing: blend modes, masks, chroma key | none | `composite.py` (165 lines): blend list, mask, key, cached | **Port** |
| AI segmentation, rotoscoping, tracking, particles, object removal | none | none | **Defer** |
| Agentic editor | **Partial**: suggest-only agent tools (`agentapi.py`), Director's review, Supervisor | not checked | **Extend** |
| Provider routing, Seedream, render modes, spend approval | **Have** (this branch: Seedream 5.0 Pro, `spendplan.py` tokens) | inherited | **Have** |
| Editor hand-off | **Have** (Premiere Pro and Resolve XML, `editor_export.py`) | EDL, OpenTimelineIO, Final Cut XML | **Have** |
| Shared package with FilmCrafter | none | `FrameCore` idea, "not started by design" | **Later** |

## 3. Design constraints found in the audit (these shape everything)

1. **The song is the clock.** `export.py`: every shot occupies exactly its `[start, end)` of the master song, in whole frames from absolute times, so cuts never drift off the beat. So "ripple editing" (shift everything after an edit) would break Pulseframe. In Pulseframe, editing happens **on the song-clocked grid**: moving a cut point between two shots (a *rolling* edit, which keeps the total length), changing a take window, holding or extending a reaction, speed, freeze and reverse inside a shot's slot. Anything that would change the song's length or move the master audio is an explicit audio edit and never a side effect.
2. **Free recipe versus paid generation.** Treatment operations (cut points, grade, speed, graphics, masks) are free, instant, reversible and stored as a recipe. Generative operations (remake, extend, repair) are priced and go through the existing spend token (`spendplan.py`, `confirm_spend`). The studio can be one place, but the two kinds must look different. The agent may only propose; it never spends or overwrites an approved take.
3. **Non-destructive recipes, never touching takes.** FilmCrafter keeps `edit/edit.json` with `schema`, `revision`, scoped grades, imported LUTs by content hash and a history for undo. Pulseframe should adopt the **same file shape** (this is also the best candidate for a later shared schema).
4. **Preview equals export.** FilmCrafter builds the preview frame and the film from the same filter text. That is the model to follow for every effect; no CSS-only approximation for something the export does differently.
5. **Port by hand, with a ledger.** Never a blind copy: rename the package, replace FilmCrafter's `film_root` and library lookups with Pulseframe's project paths, bring the tests, log each port in `docs/architecture/PORT_LEDGER.md` here.
6. **Old projects open unchanged.** A new file (`edit/edit.json`, a preset state file) that is absent means the old behaviour, as with `performance_director.json`.

## 4. Reuse map

| FilmCrafter module | Goes to | Adaptation | Risk |
|---|---|---|---|
| `presets.py` | `presets.py` | its settings slots are look, acting, grade, editing, delivery, aspect, duration hint. Pulseframe maps: look to the Style Bible; acting to the Performance Director (profile, kinds of moment, controls); delivery to `exportPresets.ts`; grade to the Colour Studio; **editing** has no Pulseframe equivalent yet, so the slot ships empty and rejected until Phase 3 defines it; add song-aware slots (music treatment) | medium: the mapping, not the code |
| `style_dna.py` and DNA blocks in `styles.json` | `style_dna.py` | compile DNA into the fields `render.py` and `styleguard.py` already read; add Storybook and variants; keep strict-look and redraw behaviour | low |
| `grading.py` and `ColorStudio.tsx` | `grading.py`, a Colour sheet | applied after `colormatch.py` (as there); hook into `export.py` and the preview; `.cube` parser is a security surface; check Pulseframe's existing frame-accurate export matrix | medium |
| `composite.py` | `composite.py` plus a layer property | blend, mask, key on overlay layers; needs a look at how `export.py` composites layers today | medium |
| `proxies.py` | later, if scrubbing is slow | independent | low |
| `animation_principles.py`, `filmmakers.py` | not now | story-first; consider only the ones that help performance | none |

## 5. Dependency analysis (what must exist before what)

```
Merge current branch + real smoke tests            <- precondition
 |
Phase 1  Presets + Style DNA + Storybook + Home    needs: looks (have), performance (have), delivery (have)
 |        grade and editing slots stay disabled until their phases land
Phase 2  Emotional Director: finish and validate   needs: a real model run (budget), not new features
 |
Phase 4' Colour Studio + .cube                      needs: colormatch (have)   --> fills presets' grade slot
 |
Phase 3  Editing on the song grid                   needs: ADR on grid semantics --> fills presets' editing slot
 |
Phase 5  Motion Studio                              needs: ADR on renderer; overlays (have)
 |
Phase 6  Compositing basics                         needs: composite port; layer pipeline
 |
Phase 7  Agentic finishing                          needs: reversible recipe ops from 3, 4', 5, 6
 |
Phase 8  QA and release
```

Colour moves ahead of editing (it is a port and unlocks the preset slot). Everything after the preset engine can ship as its own pull request.

## 6. Decisions to record before the phases that need them (ADRs)

1. **Motion renderer.** ffmpeg text and overlay filters (what exists, no new dependency, limited for kinetic typography) or one composition format drawn identically for preview and export (canvas to frames). Needs a small spike that compares the two on the same lyric reveal.
2. **Audio-reactive source.** Drive graphics from the existing song map (beats, sections, energy) and stems, computed once and stored, never from live audio in the preview.
3. **Editing grid semantics** (section 3, point 1), including what Undo covers.
4. **Preset thumbnails.** Hand-drawn or CSS cards first (free). Generated previews cost money: only as a small budget you approve.
5. **Shared schema package.** Only after presets, grade and edit recipes exist in both apps with contract tests; versioned JSON Schemas, not shared code or databases.

## 7. Phases, scope and exit criteria

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 | This document; merge and verify the current branch | plan agreed |
| 1 | Port `presets.py`; music-video presets in the six categories (production, visual, performance, editing, colour, delivery) as data; stack, preview diff, undo, import and export, favourites; Style DNA and Storybook; Home with preset cards; drag-and-drop audio | selecting or applying a preset spends nothing and regenerates nothing; "your choice beats a preset" tested; old projects unchanged; Home scenes pass the UI audit |
| 2 | Vocal phrasing and instrumental changes in the emotion map; relationship tension; run the Exit Plan scenario with a real model (approved budget) | acting findings and no-dancing rule hold on real output |
| 4' (done 2026-11-01) | Port `grading.py` and `.cube` LUTs; Colour sheet; film, scene and shot grades; before and after | preview frame equals export frame (test); LUT parser rejects hostile files; grade never touches takes |
| 3 (done 2026-11-01, speed ramps and proxies deferred) | Rolling edits on the song grid; hold, speed, freeze, reverse as per-shot recipe entries; beat and phrase snapping; undo for every one | total length and master audio unchanged after any edit (test); preview equals export |
| 5 (presets and energy-following lyrics done 2026-11-01; visualiser and sentence-to-composition deferred) | Motion presets built on `overlays.py`; kinetic lyrics; beat-driven graphics; natural-language to an editable composition | ADR 1 and 2 decided and spiked; every composition editable by hand |
| 6 | Port `composite.py`: blend, mask, feather, key, spill; background replacement | free, cached, preview equals export; AI segmentation and tracking stay deferred |
| 7 | Agent proposals backed by the recipe operations; each explainable, previewable, reversible, approval-gated | agent cannot spend or overwrite approved footage (test); suggestions go stale like today's |
| 8 | Old-project, audio, synchronisation, provider-cost, export, accessibility and security validation | no missing or truncated footage on export; full suites and audit clean |

## 8. Exit Plan as the acceptance scenario

Use a **copy** of the owner's real project (`Documents\PULSEFRAME\Exit Plan  Uncle Sege`), never the original. Of the twelve criteria, these can already be checked: no unnecessary dancing, restrained beats, style preserved (after the keyframe-check fix), lyric timing, exact soundtrack, approval before spending, export without truncation. Not yet checkable: non-destructive grading, accessible motion graphics and subtitle tools, and emotional keyframe quality with a real model.

## 9. Not verified, and risks

- FilmCrafter code was read, not run. Its own status says provider runs were done once, macOS is unproven, and the hand-off was checked only in DaVinci Resolve.
- FilmCrafter's scopes, before/after, motion graphics and agent were **not checked**.
- Scope risk: a full multi-track editor, After Effects and Resolve are out of reach and not the product. The Premiere and Resolve export is the answer for heavy finishing.
- The current branch is unmerged and the Kie.ai text-to-image and fal.ai Seedream routes are unproven. Both should be settled before this work touches the same files (`Studio.tsx`, `Home.tsx`, `export.py`).
