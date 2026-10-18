# Remediation plan, 18 October 2026 (from version 1.51.2)

Phases 1 and 2 of the brief: what was inspected, what is verified, what already exists, and the staged plan. Nothing in this plan has been implemented yet; it waits for review.

## 1. What was inspected

- The real project *Exit Plan Uncle Sege 3* (read-only): its plan, takes, shot windows, choreography plan, export report and the exported draft film.
- The screenplay PDF in `Exit Plan -Club Version` (8 scenes, 14 sluglines, no numbered shots) and the lyrics PDF.
- The engine and UI source for every area of the brief, to find what exists before proposing anything.

Not reproducible from the files on this computer: a shot in which young Sege "embraces older Sege and then disappears". The screenplay's embrace (Scene 6) ends with the boy resting his head on the adult's shoulder and the bag slipping from his hand; it has no disappearance. The take for that shot does not contain one either. Which shot id is meant?

## 2. Verified findings (with the evidence)

**F1. The dance planner I built in 1.46 danced every shot of Exit Plan.** `choreography.json` in the project holds a plan from the Move Library with `dancing: true` for all 28 shots. The embrace shot S06-02 was given *Soca jump and wave, then Gqom stomp*; S06-01 (the quiet argument) *Soca jump and wave, then Zanku*; S04-02 (Sege, young Sege and the former partner) a *Bollywood hook step*. The project's own default is `performance: restrained` and the screenplay says "No flashy transitions. The music carries the moment." The planner chooses moves from tempo and song energy only and never reads the story. This is the clearest cause of "inappropriate dancing in scenes that required restraint", and it is my defect.

**F2. The embrace shot loses its action in generation, not in export.** S06-02 has a 12.96 s slot and a 14.04 s take (Seedance 2 Mini). Frames at 0.5, 5, 9, 11, 12, 12.9, 13.4 and 13.95 s are all the same embrace: the clip begins already embracing and holds. The walk down the hallway, the kneeling, the waiting and the child moving closer never appear. The shot's `beats` list holds about twelve actions for 13 seconds, but its `visual_prompt` describes only the last moment ("as the embrace deepens"), and its one keyframe shows that moment, so the video starts there. The export used 13.0 of 14.04 s (nothing frozen, 1.04 s of the model's extra footage left out), so no content was truncated by the export. The existing Start and End frames feature is the right tool, but nothing tells the filmmaker this shot needs it.

**F3. Footage and coverage.**
- 17 of the 19 rendered shots have 0.1 to 1.1 s of footage left out. That is the model's rounding up of the duration, benign, and the export report says so but calls it a warning.
- S01-01 is held on its last frame for 1.0 s: Kling 2.6 makes at most 10 s and the slot is 11.04 s.
- 9 of 28 shots have no take and are storyboard cards in the film.
- 15 of the 19 takes were made by Seedance 2 **Mini** (the Fast draft model) and one by Kling 2.6: a film assembled from draft-grade takes of two different models.

**F4. The project's art style is `live-action`.** Thirty-two style presets exist, but the choice is a small control in the Studio header and the wizard shows it only as a line of text.

## 3. What already exists (so nothing is rebuilt)

| Area | Exists | Gap |
|---|---|---|
| Emotion and acting | Per-character emotional arcs, an acting default (restrained is set here), Camera and lighting from the feeling, a per-shot dance on/off override | No single scene-level reading of the story that the dance planner, the prompts, the camera and the Director all share; no reasons shown |
| Render integrity | The Export Guardian, 8 export checks, take windows, frozen/unused footage figures, lip-sync timing | No intended-versus-source-versus-exported table, no black or frozen-frame detection in the film, nothing about whether a shot's actions reached the take |
| Art style | 32 presets in 5 groups, a style lock that rewrites photographic words, a per-project Look picker | No thumbnails, not a step of the golden path, no Style Bible with an order of precedence, a realistic reference is told to match "faces, hair and wardrobe" but not told to leave its rendering style behind, no impact preview on switching |
| Model advice | Five modes (Balanced default since 1.49), per-model real prices, blurbs, discovery of new models, cost to finish per mode | One model per project, not per shot; no recommendation by the kind of shot; no capability registry across shots |
| Batch keyframes | The Autopilot "Make keyframes" step, Select and review, Approve N keyframes, a keyframe check | No visible "Generate all keyframes" in the golden strip; the strip's Keyframes step opens one shot; no contact-sheet review board |
| Architecture | The same engine serves the app and the AI layer (agent API with read, local, write and spend tiers) | New services are not yet exposed to it |

## 4. The plan, in order

### Stage 0: stop the damage (version 1.51.3, small)
1. The dance planner decides per shot whether dancing is right: the project's performance default, the shot's own words (kneels, embraces, argues, cries, remembers, listens, waits count against; dance, groove, steps for), whether the words under it are spoken, the section's energy, and explicit screenplay instructions ("no flashy…", "hold on…"). With a *restrained* default only an energetic chorus or an explicit dance cue gets a dance.
2. Every shot in the plan carries the reason it was or was not given a dance.
3. A dance plan that was already made is checked: Check my video lists dance moves given to shots that read as restrained, with one button to clear them.
4. **Acceptance:** on Exit Plan, S06-01, S06-02 and S04-02 have `dancing: false` and the chorus shots keep a dance; unit tests for restrained, dance and mixed sequences.

### Stage 1: Render Integrity Inspector
1. A per-shot table: intended seconds, take seconds, seconds used, seconds in the exported file.
2. After export, black and frozen stretches are found in the film (ffmpeg detectors) and matched to the shots; a film longer or shorter than the song is reported.
3. **Action coverage (free):** a shot with many actions and one keyframe is flagged before anything is rendered (this shot has 12 actions for 13 s; the clip will start from the last moment) with two repairs: **Use Start and End frames** (start from the first beat, end on the last) and **Split by beats** (a shot per two or three actions, keeping all text and order).
4. **Action coverage (with a vision model, optional, cost shown):** a few frames of a finished take are read against the shot's beats. Local vision models are free; cloud is priced first.
5. Deliberate choices (a window you chose, a held frame) are never repaired without asking.
6. **Acceptance:** S06-02 is flagged before rendering with the repairs offered; a deliberately frozen test film and a film with a black gap are caught; the Exit Plan export gets a correct table.

### Stage 2: Emotional Direction Engine
1. One reading per scene (dominant and secondary emotion, motivation and subtext, restraint, vulnerability, movement intensity, the mode: naturalistic, restrained, expressive, symbolic dance or full choreography), built from the screenplay, lyrics, music and the existing acting arcs; kept as a project file.
2. Precedence: explicit screenplay instructions and filmmaker overrides, then the scene reading, then the project's performance default, then the song.
3. Read by the dance planner, the movement and acting text in every prompt, the camera suggestions and the Director; shown as a short "Why" on each scene without clutter.
4. **Acceptance:** regression scenarios for restrained, dance and mixed-emotion sequences, including the Exit Plan embrace, argument and club performance scenes.

### Stage 3: Art Direction and Style Bible
1. *Art style* becomes a step of project setup and a labelled place in the Studio; presets get thumbnails. Real thumbnails need pictures: either a fixed set drawn once, or a *Make previews* button that renders a few for cents with the cheapest model, price shown first.
2. A Style Bible: look, proportions, palette, lighting, materials, animation rules, with the order: locked instructions, scene override, project style, references, model defaults.
3. A reference is used for identity only (face, hair, clothes, build) and never for rendering style when the project style is stylised; the sentence is added to every reference tag.
4. Switching style shows which keyframes and takes were made under the old style; nothing is overwritten; mixed-style productions are allowed per scene (a realistic flashback inside a stylised film).
5. **Acceptance:** real references for young and adult Sege through stylised 3D, comic-book and clay presets, judged by eye on the generated keyframes (this needs paid renders, so each is shown with its price first).

### Stage 4: Production Model Advisor
1. A registry of what each model can do (references, end frames, audio, durations, resolutions) built from the manifests the app already reads, with the date of the price and capability information.
2. Per-shot recommendations by the kind of shot (quiet close-up, dance, transformation, wide establishing), the art style, consistency needs and budget; three plans (Economy, Balanced, Premium) with totals, per-scene costs, retries and what can be reused.
3. Quoted prices and estimates are labelled differently; nothing is invented; a more expensive fallback never happens without approval within the budget.
4. **Acceptance:** the three plans for Exit Plan side by side, with the reasoning.

### Stage 5: Golden-path keyframes
1. A visible **Generate all keyframes** (whole project or selected scenes) in the golden strip with progress, cost, retry of failures, selective regeneration, approve and lock, and resume.
2. A contact-sheet review board of every shot's keyframe with its description, style, emotion, status and approval, built on the existing Select and review rather than beside it.

### Stage 6: QA programme
Test projects in photoreal, stylised 3D, comic-book and clay looks (as plans and prompts; renders only where you approve the spend); visual regression of the new screens; render validation on real files; an evidence-based QA report.

### Stage 7: One engine for people and agents
Every new service (emotion reading, integrity report, model plan, keyframe batch) is a function of the engine first and then exposed through the existing agent layer in its read or local tier; spending stays a request that waits for you. No rewrite is needed: the structure already supports this.

## 5. Order, dependencies and risk

0 first (a bug of mine, small, independent). 1 and 2 next (2 makes 0 permanent: the planner reads the scene reading). 3 before 4 (the advisor needs the style). 5 needs 3 and can start in parallel with 4. 6 runs through every stage. 7 closes each stage.

Risks: the screenplay's explicit instructions are free text, so reading them is a judgement (the reader shows its reasons and always yields to the filmmaker); vision checks and style thumbnails cost money and are optional and priced first; automatic checks cannot judge artistic quality, which stays a human decision.
