# Stage 5: character proportions and lighting studies

Status: **proportions released in 1.75.0; lighting studies and the ProducerOne export are not.** Baseline: Pulseframe 1.74.0; ProducerOne `origin/main` at 15092d0 (0.121.0).

## The goal

Say what a character's body and face proportions should be, separately from the art style, and have every picture of that character asked for the same shape. Optionally check an approved photographic character under several lights.

## What exists today

| Fact | Where |
|---|---|
| Proportion profiles: 17 controls, 8 presets, stylization, exceptions, a schematic preview, and words for prompts | ProducerOne `src/domain/proportions.ts` |
| Shape traits (big head, long limbs and so on) at three strengths | ProducerOne `src/domain/shapePresets.ts` |
| Four-light skin test, tied to one skin revision | ProducerOne `src/domain/skinLighting.ts` |
| Pulseframe has no proportion profile; `shapes.py` draws graphic overlays and is unrelated | Pulseframe |
| Pores are asked for only in photographic looks | Pulseframe `cleanimage.py` |
| I found no proportion fields in ProducerOne's package contract | ProducerOne `src/domain/packageContract.ts` (searched, not read in full) |

## Design

1. **ProducerOne's own code, unchanged.** `src/proportions/` holds copies of its two modules and their tests, so preset ids, units, ranges and words are the same in both apps. The app saves the profile and the words it produces; the engine only reads the words.
2. **Where it is kept.** On the character's library item, as `proportions`. Absent means nothing changes: no words are added.
3. **Where it is used.** The words are added to the character's description in keyframes, reference pictures and video prompts. The art style is not touched.
4. **Screen.** A Proportions tab on a character in the Asset studio: preset, traits, the main controls, the schematic, and the exact words that will be sent. The schematic is labelled as a diagram, not a picture of the character.
5. **Changing a shape.** Approved pictures and takes stay. A shot's "what changed since the last take" shows the new words. A film-wide list of shots made with an earlier shape is not built.
6. **Lighting studies.** Only for photographic looks. Four head-and-shoulders pictures from the approved reference, each priced and confirmed first, kept as candidates apart from the character's pictures.

## Safety

- Imported profile values are clamped to their range; free text is length-limited and never used as a path.
- Paid lighting pictures go through the existing confirmation, spend token and budget guard.
- Old projects open unchanged.

## Build order

1. Copy the modules and their tests (done).
2. Words in prompts (done); the film-wide affected-shots list is not built.
3. Proportions tab (done).
4. Lighting studies.
5. Later, and in ProducerOne: export profiles in the package, then import them here.

## Not in this stage

Measuring a generated picture against the profile. Words ask a model for a shape; they cannot enforce it, and nothing here claims they do.

## Decisions for you

1. **Which first:** proportions only (recommended), or proportions and lighting studies together. Lighting studies help only photographic characters, and your current film is stylised 3D.
2. **ProducerOne change** to export profiles: now, or after Pulseframe's side works (recommended).
