# Upgrade audit and roadmap (December 2026, at 1.125.0)

Why this exists: a request to turn Pulseframe into a more reliable, professional production tool (consistent look, shot-aware model choice, proper delivery, editor handoff, enhancement, one set of rules for every agent). Most of it already exists in some form. The work is to join it up, close the gaps and prove it, not to start over. Each phase below is its own branch and pull request.

## What exists, what is partial, what is missing

| Area | Already there | Gap |
|---|---|---|
| 1. Video models and capabilities | `render.manifest` and `render.capabilities` read a model's real inputs from the provider's published schema. `router.py` records which models were verified by a real render. `discover.py` finds new models daily (fal.ai, Kie.ai). HappyHorse and Wan are in. | No Muse Video 2. Kling 4.5 is only found by discovery, not built in. No RunningHub. No single capability table the screen reads (sizes, durations, reference limits, price, preview or stable). Not every unsupported setting is refused loudly. |
| 2. Visual consistency | Style Bible, per-scene and per-shot looks, `styleguard.py`, `stylescore.py` (measured style score per keyframe), `continuity.py`, `supervisor.py`, saved worlds. An image-model pin exists in `routing.py`. | Three pieces of the idea are not there: Locked / Controlled / Adaptive image-model policy; one Visual DNA panel over the scattered settings; a guarantee that no background path bypasses the pin. |
| 3. Shot-aware video routing | Routing modes (Local First, Balanced, Premium), project budget, `advisor.py` recommendations, `retrycheap.py`. | No per-shot director that weighs acting, dance, lip sync, start/end frames, cost and time, with a second choice and a reason. |
| 4. Delivery | `export.py`: 11 frame shapes, a custom size, a phone copy, loudness measurement, export validator, Guardian. | Presets set only the size. Video is always H.264, audio always AAC (128 to 320k). No Small/Medium/Large/Master, no platform profiles, no lossless audio, no estimate of size by quality, no reframe control. |
| 5. Editor handoff | `editor_export.py`: Final Cut XML for Premiere Pro and DaVinci Resolve, and a script folder for After Effects (never run in a real After Effects). `stems.py` writes separate audio tracks, `captions` writes .srt. | No automatic launch or import. No OpenTimelineIO. Transitions, keyframes and clip fades are not carried (documented in the file). No portable folder with all media. |
| 6. Enhancement | `upscale.py` and `topaz.py`: picture and video upscaling, original kept, `revert`, runs survive a closed app. | No denoise, deblur, face restoration, flicker or interpolation. No advisor, no before and after, no scene or whole-film batch. |
| 7. Agent governance | `ledger.py`: reservations, idempotency keys, an uncertain state that is never repeated by itself. `spendplan.py` and the spend gate for every queued render. `shothistory.py` undo. | Model policy and visual-identity rules are not enforced at that same gate. No single per-asset generation history in one place. |
| 8. UI | Calm Studio, workspaces, notification centre, Fold and Sheet components. | Export is one long sheet; project-wide policies live in several places. |
| 9. Tests | 270 engine test files, 27 end-to-end files, component tests, mocked providers. | Real editor imports are not tested. |

## Corrections to what was first said
- After Effects handoff exists (script folder). It is untested in a real After Effects.

## Risks
- Two consistency systems would fight. Phase 3 builds one panel over what exists.
- Model claims go stale. Capabilities come from the provider's own schema and from this project's verified renders; nothing is hard-coded as "best".
- Frame rate is a constant 24 across the engine; sync depends on it. Delivery does not change it. Platforms accept 24.
- Any change to what is queued must pass the existing spend gate (`spendplan.py`, `confirm_spend`).

## Roadmap (all built; see CHANGELOG for each version)
1. **Delivery and audio protection**: quality presets, platform profiles, lossless master audio, estimates, reframe (1.126).
2. Model policy lock and one generation history, enforced at the spend gate (1.127).
3. Visual DNA panel over the existing look, bible and worlds; supervisor findings for identity and wardrobe drift (1.128).
4. Capability table for video models, the new models (verified against provider documentation first), and a per-shot Video Model Director (1.129).
5. Editor bridge: OpenTimelineIO, a portable package with all media (1.130). Real import tests in Premiere and After Effects are still not done.
6. Enhancement advisor, before and after, and batch processing (1.131).
7. One Deliver workspace (1.132) and AI governance (1.133).
8. Rendering and Shading (1.134) and the keyframe before and after slider (1.135).

## Phase 1: decisions
- The film is still built once at high quality (H.264, 24 fps); delivery choices are applied after that, so nothing about how shots are cut changes.
- Small, Medium and Large are H.264 with AAC. Large copies the film's own video without re-encoding.
- Master is ProRes 422 HQ with 24-bit PCM audio in a .mov, and the audio is taken from the soundtrack file itself, not decoded back from the AAC in the film.
- Nothing normalises, compresses or limits the music. The only level changes remain the ones the person chose (song turned down under spoken lines, a shot's own sound).
- Audio settings do not depend on video size or quality.
- File size estimates are estimates, shown as a range, and say so.

## Known limitations (Phase 1)
- Reframe offers a centre-crop with a sideways position and a blurred-fill fit. Subject-aware (AI) reframing is not in this phase.
- Frame rate stays at 24.
- Platform profiles describe commonly published limits; they are not checked against each platform's current upload page here.
