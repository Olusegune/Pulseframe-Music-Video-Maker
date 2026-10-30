# Emotional Performance Director and Seedream 5.0 Pro: Phase 0 audit and plan (v1.53.13)

Status: Phases 1 to 6 are implemented on branch `feature/performance-director-seedream-pro`, uncommitted, unpushed and unreleased. The audit and plan below are kept as written; the section "Implementation status" at the end says what was built and how far it has been verified.
Audited tree: GitHub `main`, commit `cfe5a3c`, `package.json` 1.53.13. This replaces an earlier audit of a stale 1.37.0 snapshot, whose gap list was partly wrong.
Not yet read in this audit: `docs/architecture/*`, `SECURITY_REVIEW.md`, `REMEDIATION_PLAN_2026-10-18.md`, `lib.rs`, `agentapi.py`, `src/` UI beyond file names. Read these before Phase 1.

## 1. What 1.53.13 already does (do not rebuild)

| Brief item | Existing module | What it really is |
|---|---|---|
| Emotional direction per scene | `direction.py`, `emotion.py`, `src/Direction.tsx` | Per-scene reading: dominant/secondary emotion, want, subtext, tension, vulnerability, music-loudness vs feeling-loudness, and a **mode** (naturalistic, restrained, expressive, symbolic, full). Has precedence rules and written reasons. Applies to Acting panel on request. **Method is keyword/regex over screenplay + shot text + energy**, not semantic reading of lyrics or vocal delivery. |
| No dancing by default | `emotion.dance_call()`, `dance_plan.py`, `choreo.py` | Dance decision per shot with precedence: user override, then screenplay, then acting profile, then story words, then song energy. Spoken lines are not danced. Quiet story moments are not danced. |
| Who sings / speaks | `singers.py`, `spoken.py`, `render.singing()`, `lipsync_check.py`, `videomotion.py` | Per-line singer and mode (sung, spoken, rap, adlib), voices, native dialogue, lip-sync timing check, "did dancers move" check. |
| Acting beats, arcs, gestures | `acting.py`, `performance.py`, `src/ActingDepth.tsx`, `Performance.tsx` | 1-6 timed beats per shot, per-character emotional arc by section, signature business, five profiles. |
| Continuity | `continuity.py` | Blocking, wardrobe, light; free rules and optional AI cross-shot check. |
| Style lock | `stylebible.py`, `lookcheck.py`, `styleguard.py` | Look, per-scene and per-shot look overrides, precedence rules, reference-vs-look check. |
| Clean image | `cleanimage.py`, `keyframecheck.py`, `colormatch.py`, `handfix.py`, `anatomy.py` | Prompt-side guard (yellow cast, waxy skin, grain) that relaxes for warm/film looks. Free local check for cast, noise, waxy skin, brightness drift. States it does not compare faces. |
| Spend safety | `spendplan.py`, `budget.py`, `routing.py`, `retrycheap.py`, `lib.rs` | Exact-batch plan bound to a one-use spend token; budget guard; REQ-02 acceptance tests. |
| Supervisor | `supervisor.py` | Finding queue with Accept/Ignore/Fix/Regenerate through the normal paid queue. |

Consequence: the brief's "Performance Director" is mostly an **extension and unification** of these modules, not a greenfield build. Duplicating `direction.py`, `emotion.py` or `acting.py` would violate the brief.

## 2. Genuine gaps

1. **Lyric-meaning emotion analysis.** `direction.py` finds emotion words in the screenplay and shots. A song with lyrics but no screenplay, or lyrics whose meaning is the opposite of their words or energy ("Exit Plan": fast Afrobeat about abandonment and hypervigilance), gets no reading from the lyrics. Needs a lyric-plus-context analysis (AI call, price shown first, editable, with a free keyword fallback that is clearly labelled weaker).
2. **Character psychology.** Nothing models inner vs outer state, motivation, fears, triggers, defenses, mannerisms, or deliberate contradiction. `acting.arc` holds one emotion + intensity per section.
3. **Beats linked to the song timeline, decoupled from the lyric.** `acting.beats` are timed text inside one shot. There is no beat that anticipates, trails, holds, or sits in silence across a lyric or shot boundary.
4. **Shot performance mode set** is narrower than the brief. Existing modes are an intensity scale. Missing as distinct: sing-to-camera vs sing-in-world, instrumental storytelling, stillness, dialogue as first-class kinds. Partly derivable from `singers`/`spoken`/`render.sing_setting`.
5. **Structured creative overrides** ("more vulnerable", "longer hesitation", "less dancing"). Today overrides are a mode or an on/off dance flag.
6. **Stylised-acting rules** per medium (clay, 2D, anime, robot...) and a guarantee that emotion does not push a stylised look photoreal. `stylebible` holds the look; the acting compiler does not yet adapt to it.
7. **Seedream 5.0 Pro** (section 3).
8. **Rehearsal** (timed stills + audio animatic before paid video) and the Performance Director screen with Emotion Map.
9. **Performance review**: emotional continuity across shots, held-reaction checks, gesture/pose discontinuity, mouth movement outside vocal segments. Supervisor has none of these findings.
10. **Face/identity drift detection** is explicitly absent in `keyframecheck`. It must stay labelled as unmeasured unless a verified method is added.

## 3. Seedream state (verified in this tree)

- `router.FAMILIES` has Seedream **5 Flash** (fal only) and **4.5** (fal + kie). **No 5 Pro on fal. No ByteDance direct. No "Auto" cost comparison** (`router.route()` takes the first configured provider).
- Kie: `seedream/5-pro-text-to-image` and `-image-to-image` appear in `modelinfo` regexes and test fixtures, and `Kie.submit()` is a generic `createTask` + `recordInfo` poller. So Pro is probably reachable on Kie through the dynamic catalogue, but **no real Pro render is recorded** in `router.VERIFIED`.
- fal: `Fal` is a generic queue client. Adding Pro is registry and manifest work after the docs are checked.
- The model IDs in the brief are hypotheses until read from current official docs (Phase 1 step 1), including the Ark/ModelArk model ID, endpoint, region, auth, resolutions and pricing. Nothing will be claimed from memory.

## 4. Design

- **Storage:** one new `performance_director.json` per project (same defensive read/bounded-text style as `acting.json`): `schema_version`, `emotion_map`, `profiles`, `beats`, `overrides`, `continuity_state`. Missing file means current behaviour, so old projects open unchanged. Never writes audio.
- **Extend, then feed the existing path:** new analysis writes into `direction.json` readings and `acting.json` beats/arcs where a field already exists, and the existing prompt compilers (`acting.beats_text`, `performance.direction`, `continuity.direction`, `stylebible`) stay the single place text reaches a model. The new engine adds structure; it does not add a second prompt path.
- **Dance gate stays authoritative:** performance modes feed `emotion.dance_call()` as one more precedence input; they never bypass it.
- **AI calls:** through `llm.py`, price first, consent through `spendplan` tokens like every other billable command.
- **Providers:** add `seedream-pro` family; typed capability record (modes, max refs, resolutions, `verified: docs|real-test`, date); `router.auto_image()` that only considers configured providers with a known price, returns its reason, and requires confirmation before choosing a dearer route. ByteDance class and key slot only if Direct is verified; otherwise a typed "unavailable: reason" entry.
- **Honesty:** UI shows "docs only, not yet tested with a real render" until a smoke test passes. Mocked-response tests are never reported as provider verification.
- **Seedream is image-only:** never offered as a video model; video routing continues to use manifest capabilities, not prompt wording.

## 5. Phases

| Phase | Work | Gate |
|---|---|---|
| 0 | This plan; set up venv and run baseline tests in the clone | Owner approves plan and open items |
| 1 | Read official docs (fal Pro, Kie Pro, Ark); fal Pro family; capability record; Auto routing; Direct if real; spend-token integration; mocked tests; keyframe/edit hookup | Mocked tests green; real smoke render per provider only with approved budget |
| 2 | Lyric+context emotion map (editable); psychology profiles; song-timeline beats | Unit tests; "Exit Plan" fixtures: no dance at "My mind dey pack bag" |
| 3 | Performance mode extension, structured overrides, stylised-acting rules, Director UI (Emotion Map, Character, Beats, Overrides) | vitest, manual UX review |
| 4 | Rehearsal: free timed stills + audio animatic from existing export code | Offline, zero spend |
| 5 | Performance-aware video routing with approved Seedream stills | Real tests only with approval |
| 6 | Emotional-continuity and performance findings in Supervisor, labelled objective vs subjective | Tests |
| 7 | Full regression (pytest, vitest, acceptance, security), Rafter review, installer | No push, release or spend without owner |

## 6. Open items for the owner

1. Budget cap for real smoke tests, and whether you have a ByteDance Ark/BytePlus key.
2. Confirm the AI brain for lyric analysis is the existing OpenAI/OpenRouter route.
3. Work will happen on a new branch in the clone; nothing is pushed unless you say so.
4. Rafter: this touches secrets, outbound HTTP and file paths, so `rafter-code-review` and `rafter run` run before any phase is called done. `rafter run` needs `RAFTER_API_KEY`; `--mode plus` is paid and I will ask first.


## 8. Implementation status (30 October 2026)

### Built

| Phase | What exists | Where |
|---|---|---|
| 1 | Seedream 5.0 Pro on fal.ai and Kie.ai (pictures only): typed payload builders checked against each provider's published limits, listed prices, cost-aware Auto, fallback that never moves to a dearer route unasked, ByteDance Direct reported unavailable with the reason; routes in the model picker; Pro priced in the model list | `seedream_pro.py`, `router.py`, `routing.py`, `render.py`, `src/ModelChoice.tsx` |
| 2 | Emotion map (AI draft or weak free guess, editable, yours kept), character profiles with inner and outer states, beats on the song's clock (before, on, after a line, holds, silences), prompt text capped and replacing older beats | `performance_director.py` |
| 3 | Kind of moment per shot, ten structured creative controls at four scopes that also move the acting profile and dance choice, acting rules for stylised looks, the Performance Director sheet | `performance_craft.py`, `src/PerformanceDirector.tsx` |
| 4 | Rehearsal (song, approved stills, acting direction, words on one clock) and priced draft options | `rehearsal.py`, `src/Rehearsal.tsx` |
| 5 | Which video model suits a shot, from declared schemas, with acting quality listed as unknown | `video_fit.py` |
| 6 | Acting findings in the Supervisor (technical or artistic), per-shot emotional state across cuts | `performance_review.py`, `supervisor.py` |

### Verified, and how

- Python: full suite on the final code before the last UI and wording edits: 2478 passed, 2 skipped, 1 failed. The failure (`test_architecture_docs`) was already failing on the untouched clone because the docs name `analysis/.venv`, which a clone does not have. A final full run is recorded in the report that accompanied this file.
- Screen: `npx tsc --noEmit` clean; `npx vitest run` 719 passed; production build succeeds; `npm audit` 0 vulnerabilities.
- Shell: `cargo clippy --all-targets -- -D warnings` clean; `cargo test` 22 passed.
- Security: manual review twice (the second covered the whole feature) plus `rafter secrets`; findings were fixed and each has a regression test. The remote `rafter run` was not possible (the free scan quota was used) and `--mode plus` was not run.
- Screens were looked at in a browser through the screenshot harness (`docshots`), and `scripts/audit-ui.mjs` reported nothing for the new scene on every tab at both widths.

### Not verified, simulated, or not done

- **One route is proven by a real render; the rest are not.** The provider tests use mocked replies and prove this code, not the providers. But the owner made one real keyframe in the app with Kie.ai `seedream/5-pro-image-to-image` (Exit Plan, shot S05-01, 30 October 2026): it finished and charged 11.5 credits, exactly the listed 7 + 0.5 for each of 9 extra references. It is recorded in `router.VERIFIED`. Kie.ai text-to-image and both fal.ai routes are still "from the provider's documentation, not yet proven". No request was ever sent to ByteDance. That same job recorded its look as low-poly while the picture was photoreal, which is the shot-look bug fixed in `styleguard.py`.
- **ByteDance Direct is not implemented.** The BytePlus international pages could not be read. The Volcengine (China) pages name `doubao-seedream-5-0-pro-260628` at `ark.cn-beijing.volces.com`, but only from a summary of truncated pages. It needs a BytePlus or Ark key and a read of the live API reference.
- **Prices are listed prices** read from the providers' pages on 30 October 2026. fal marks its Pro price as not final. Kie's 10% top-up bonus is ignored (the estimate is the higher figure).
- **The AI drafts were tested with a stand-in brain.** How good a real model's emotion map, profiles and beats are has not been seen.
- **Acting, lip-sync and body movement on real video models were not tested** (Phase 5's real validation needs an approved budget). Face and identity drift is not measured anywhere and the screen says so.
- **Rehearsal playback with a real song and real keyframes** was seen only with sample data and no audio file.
- The Playwright end-to-end tests were not run (the upstream preview data they need is not in the repository), and no e2e test covers the new sheet.
- Not exposed to MCP agents (`agentapi.py` unchanged).
- No installer was built; nothing was committed, pushed or released.
- The Seedream keyframe path uses the generic live-schema route for these models (text or edit endpoint from the picture model chosen); a real keyframe has not gone through it.
