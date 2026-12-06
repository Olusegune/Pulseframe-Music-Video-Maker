# Edit my film: design

Status: **released in 1.83.0** (all six build steps). Baseline: Pulseframe 1.82.1. As built: the plan is `analysis/pulseframe_analysis/editpass.py`, the sheet `src/EditPassSheet.tsx`; the review sheet applies the ticked changes itself, and the assistant's suggestion has a Review button instead of Apply. Colour matching is switched on at Apply (the takes are looked at then, which can take a minute or two on a long film) and switched back off by Undo.

## The goal

Say "make this feel sleek and polished" (or press a button), and get one reviewed, undoable editing pass over the whole film: cuts that land on the music, transitions that fit each part of the song, footage that is no longer thrown away, and colour that holds together. Free to run. Nothing changes until you press Apply.

## What exists today

| Part | Where | Use |
|---|---|---|
| The song's beats, downbeats, sections with energy and mood, accents, lyric lines | `songmap.json` | The editor's guide: what the music is doing |
| Rolling edit: move the cut between two shots, snapped to the song's marks; film length and audio stay exactly as they were; undoable | `editing.py` | Tighten cuts onto the music |
| Which part of a take a shot shows, and the footage left over | `fit.py`, tool `set_take_window` | Land shots on the best part of a take |
| Transitions: cut, dissolve, dips, wipes, slides, whips, with a length | `transitions.py`, tool `set_transition` | Match each cut to the music |
| Pacing: how much a shot can hold | `pacing.py`, tool `focus_on_beat` | Find shots that are too busy |
| The Director's review: off-beat cuts, hard cuts at a change of section, a climax no faster than the verse | `directors_review.py` (already files some fixes) | Reuse its rules |
| Colour match between shots and a cast fix, applied at export | `colormatch.py` | A steady look from shot to shot |
| Check my video: every free check as one list | `checkup.py` | Where the pass starts |
| The assistant: typed tools, suggestions you apply | `directorchat.py`, `agentapi.py` | The way you ask for it |

What is missing: the assistant cannot move a cut or use colour matching, and nothing joins these into one considered pass with an editor's habits.

## How it works

1. **The edit is made by rules, not by the AI model.** A new engine module reads the song map, the shots, their takes and the checks, and writes a plan. Rules make it free, the same every time, explainable ("the chorus starts here, so this cut moves 0.12 s onto the downbeat") and testable. The AI brain only starts it, chooses the style you named and explains the result.
2. **Editing styles are data**, named for their craft and never for a person: **Sleek** (cuts on the beat, dissolves only where the song changes section, little else), **Kinetic** (cuts on downbeats, flashes and whips on accents in loud sections), **Cinematic** (longer shots, dissolves in quiet sections, takes end on their last frame so shots land), **Minimal** (fix only what is wrong, add nothing). A style is a short list of numbers and choices: how far a cut may move, which marks it snaps to, which transitions it may use for which energy, how many different kinds it may use.
3. **The plan is a list of small changes**, each one an existing free tool call with a plain reason:
   - take windows for shots that leave footage out
   - cuts moved onto the beat or downbeat (rolling edits, within a small distance)
   - a transition for each cut that needs one, chosen from the energy change between the two sections
   - colour matching across shots in a scene, and the film-wide cast fix
4. **What it will not touch:** locked shots; the song; the order of shots; the film's length; approved takes (only their window may change); anything that would make a shot show less than its take can fill; anything that costs money. A cut is not moved if a shot would fall under 0.5 s.
5. **Needs you** (listed, not changed): shots that hold too many actions, takes the review thinks show a different-looking character, shots with no take, and anything that would need a new render. A render appears only as the existing priced suggestion with its confirmation.

## What you will see

- **Edit my film** in the assistant panel (and under Finish, once the menu is regrouped), or type "make this feel sleek and polished".
- A style choice, and optionally one part of the film (the whole film, one scene, one section).
- A review sheet in the shared **Sheet** style: the changes in groups (Cuts, Transitions, Footage, Colour), each with a tick, its reason, and its before and after in seconds. A line at the top gives honest numbers: *cuts on the beat 38% to 81%, seconds of footage left out 41 to 6, kinds of transition 5 to 2*. A short list **Needs you** below, each with a button that opens the right screen.
- **Apply selected** makes everything ticked as **one undo step**. Undo puts it all back. Apply, watch, undo is the preview in the first version.
- In the chat, the assistant says what it found in a few sentences and shows one card: "Edit pass: 14 changes. Review".

## Safety decisions

- The assistant never writes the plan. It supplies a style (from a fixed list) and a part of the film (a scene number or section from the project). The plan is made and stored by the engine (`agent/passes/<id>.json`, an id it makes); the suggestion carries only that id. A model cannot add, change or remove an item, so nothing a script, lyric or picture says can steer the edit.
- Always a suggestion, in either mode, like a render. A message with an attached file still only suggests.
- The plan records the state of every shot it touches. At Apply each change is checked again; a change whose shot has moved on is skipped and listed, and the rest are applied. A pass older than the cut it was made for is marked stale and made again.
- Free only. The tools used send nothing and cost nothing. Any render stays the existing priced, confirmed suggestion with its spend token.
- One undo step per Apply, marked as the assistant's, using the editing history already there.
- Project files are data from anyone: ids are checked against the project's own shots, numbers are clamped, and nothing from a pass file becomes a path.

## Security review (as built)

Walked with the LLM-feature and file-handling questions; offline checks only (no remote rafter scan).

- **Excessive agency:** `edit_my_film` is in `ALWAYS_PROPOSE`, so in either mode it only files a suggestion; the card's button is Review, and the sheet applies. `plan_edit` only reads. Tests: apply mode still proposes; a model cannot send a style outside the four, a scene under 1, text, or its own steps.
- **Prompt injection:** the model supplies a style from a fixed list and a scene number. The plan, its items and its numbers are made by the engine from the song map and the shots, so words in a script, lyrics, a note or a picture cannot become a change.
- **Stored plans are untrusted:** a pass is `agent/passes/<id>.json`, the id is ten hex characters, every item is checked again when read (known operation, shot ids in the plan, transition in the catalogue, take window through `fit.clean`, cut time a finite number), and each change is checked against the film as it is at Apply. Passes are left out of packages and shows. An older pass is refused when the cuts, a shot's settings, the song's marks or the colour switch have changed.
- **Money and network:** the module imports no renderer, no network and no AI client (a test reads its source). No spend token is involved because nothing is queued.
- **Locks and long work:** colour matching looks at every take and can take a minute or two; it is done before the project is held, never inside the hold.
- **Undo:** refuses, and changes nothing, if anything else was changed after the pass; a damaged count in a pass file is clamped.

## Honest limits

It can make the edit tighter, more musical and more consistent. It cannot judge whether a picture looks good, repair a weak take, or know what the story needs. The numbers it shows are about timing and settings. The first version has no live preview of the pass before Apply.

## Build order

1. The plan: read-only, from the song map and shots, with tests on fixtures (cuts on beat, transitions by energy, footage, colour). No change to any project.
2. The four styles as data, and the numbers for the top of the review.
3. Apply as one undo step, with per-change checks and the stale rule.
4. Assistant tools: `plan_edit` (read), and one suggestion that carries the pass id; plus the move-a-cut tool for single changes.
5. The review sheet, the button, the chat card, docs and screenshots.
6. Try on a real film (a throwaway copy), then the security review before release.

## Not in this design

Picking the best take, new shots, adding or removing shots, changing lyrics or the story, motion or text layers, a preview player for the pass, learning an editor's habits from video you supply, and anything named for a living editor.

## Decisions for you

1. **Styles to start with:** Sleek, Kinetic, Cinematic and Minimal (recommended), or fewer.
2. **May it move cuts?** Recommended yes, up to a quarter of a second and never into a locked shot or past what a take can fill. The other choice is transitions, windows and colour only.
3. **Include colour matching** in the pass (recommended), or leave colour to Colour Studio.
4. **Where it lives first:** the assistant panel (recommended), with the regrouped Finish menu later.
