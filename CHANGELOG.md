# Changelog

## 1.19.0 (2026-10-08)

- **Extend this take.** When a shot is longer than the video model can make in one go, the last seconds only hold the final frame. A new card on the shot's Video tab says so (shot 12 s, take 8 s) and offers **Extend by 4 s**: it renders a continuation that starts on the take's last frame (same people, set and light, no cut, action carried forward), shows the price first, and joins the two into one longer take. The old take is untouched and stays in your video until you swap the longer one in (Review → New versions ready, or Takes → Use this one). Works from the video under a lip-synced take; the joined take is lip-synced again afterwards. If the model's longest clip still leaves it short, it says so and you can extend again.
- **Transformations.** A shot whose description changes who or what is on screen ("young Sege turns into old Sege", "dissolves into") and has no end frame now gets a warning to set one: a model shown where the shot must end completes the change; extending alone does not. This is the golden path for a one-shot transformation: start frame, end frame, then extend only if the shot is longer than the model's longest clip.
- If the join fails, the billed clip is kept and the take says so, in plain words.
- Tests: the advice and its numbers, the last frame, joining clips of different sizes and rates (real ffmpeg), the whole path with a mock provider, the failure path, the card's wording (`test_extend.py`, `extend.test.tsx`).

## 1.18.2 (2026-10-08)

- **Swap in fixed shots without opening each one.** After **Fix**, you can wait in Review: when a re-render finishes (and its automatic check and any lip-sync pass are done) a **New versions ready** tab appears with the old take and the new one side by side, the check result for the new one, and **Use new version** / **Keep the old one**. A green banner on top offers **Use all N new versions**, and **Only the N that look good** when the check still found issues in some.
- **Nothing changes under you.** Fix now keeps the flagged take in your video until you swap the new one in (before, a finished fix could quietly become the video). Swapping never deletes the old take; it stays in the shot's takes.
- Tests: which take is in use, when a new version is offered (not while the shot is still rendering, never for keyframes), verdict wording and the summary sentence (`reviewswap.test.tsx`).

## 1.18.1 (2026-10-08)

- **Render queue.** While anything renders, a chip in the top bar ("2 rendering · 1 waiting") opens a queue that lists every render: what it is (keyframe, video, lip-sync), which model, a progress bar, how long it has been going and about how long is left, the estimated cost in flight, and the reason for any failure. Failed ones have **Try again** and **Dismiss**; ones not sent yet have **Cancel** (nothing is billed). Times come from this project's own earlier takes with that model; with none yet there is no bar, only the time so far.
- **Review shows renders as they happen.** A banner says how many shots are still rendering and about how long is left, the legend counts them, "Nothing has finished yet" replaces "Nothing rendered yet", and a shot being fixed shows *Fixing: re-rendering* instead of a Fix button you could press twice. New takes appear, already checked, as they finish.
- **A message when a run settles:** "Renders finished: 4 ready, 1 failed", with **Open Review** and **See the queue**.
- The renderer now saves the provider's progress text and fraction on the job when they change (new `detail` and `progress` fields).
- Tests: queue maths, rows, ordering, estimates, outcome message, chip, banner and sheet (`renderqueue.test.tsx`), progress normalisation and cancel (`test_render_queue.py`).

## 1.18.0 (2026-10-08)

- **Local AI without leaving the app.** Settings → Models on this computer now reads your graphics card, memory and free disk, and marks every model **Runs fast**, **Runs slowly** or **Too big**. The recommended list is re-ordered for your computer (models that plan *and* see first), has 12 models from 1.7 GB to 17 GB, and refuses a download that would not fit the disk before it starts.
- **Test buttons.** *Test the planning model* and *Test the vision model* (it is shown a small red-and-blue picture and must name the colours) prove the whole path works for Ollama and LM Studio. **Free memory** unloads an Ollama model so ComfyUI has the graphics memory to render.
- **ComfyUI for people who are afraid of it.** **Check health** shows the card, free memory, queue and what each ready-made workflow still needs, in plain words. **Make a test picture** renders one small keyframe on your own card, free. ComfyUI's errors (out of memory, a model file that isn't installed, a missing node, an unconnected box, a crash) now say what to do instead of showing the raw message.
- Tests: hardware reading and fit, model ordering, disk guard, both test buttons, error wording, ComfyUI health advice (`analysis/tests/test_local_ai.py`).

## 1.17.1 (2026-10-08)

- **Softly rounded buttons** (6 px) everywhere, including the splash window, instead of square corners.
- **A better picture on Home.** The dancers are gone. "Drop a song here" now shows a song turning into a film frame: a waveform shaped like a verse, a build and two choruses, inside viewfinder corners, with a playhead that lights each bar gold as it passes. It breathes on the beat, wakes up when you drag a song over it, stands still under "reduce motion", and stops drawing when the window is hidden.
- **Readable small text.** The quiet grey used for hints, notes and labels was 2.9 to 3.9 : 1 against the panels; it is now at least 4.5 : 1 (WCAG AA) on every panel colour.
- **Keyboard focus everywhere.** Links, project cards, chips, tiles, lane buttons, summaries and every other pressable thing now show a blue ring when you reach them with Tab.
- New checks: `scripts/ui-audit2.js` (contrast, focus, language, duplicate ids, cut-off text) and tests that keep the colour, ring and corner rules from drifting.

## 1.17.0 (2026-10-08)

- **Review → Fix works.** Fixing a flagged lip-synced take re-renders the video under it, on the model that drew it (or one you pick, now led by Kie.ai's), instead of asking a lip-sync model to draw a shot. The sheet says how many were queued; the engine refuses a lip-sync model for a shot in plain words.
- **No drift to photorealism.** Two causes found and fixed: the script's style line and the Director's wording asked for realism next to a 3D look (now reworded, plus a never-dropped style lock), and Nano Banana 2, 2.1 and Pro were sent no reference pictures at all because their field is called `image_input`.
- **Kie.ai is first.** Premium routing tries Kie before fal, Google and OpenAI. All 56 Kie picture models and 61 video models were checked against Kie's published schemas (requests build, inputs fill, style lock present): all pass. Kling 3.0 was unreadable (a code fence inside its documentation cut the schema short) and now works.
- **Model pickers** show recommended models first (Nano Banana 2.1 leads), mark NEW, text-only (cannot see your characters) and clean-text models, filter for clean text, keep upscalers and other tools out of the keyframe list, and have **Refresh list**. Kling 4.0 is not listed by Kie or fal yet; it will appear when they publish it.
- **Upscale** keyframes and takes with Topaz, Recraft (Kie) or Topaz, Clarity, SeedVR, Recraft (fal), 2× or 4×, with undo and no lost paid runs.
- **OpenRouter** as the AI brain: one key, hundreds of cheaper models with their prices, plan cost shown, key in the keychain.
- **Fewer false alarms:** a project that had been copied showed 70 of 76 takes as "made from an older keyframe" (and offered to render them again); only a real change counts now. The Supervisor no longer takes the screen down when it gets an empty answer.
- **Splash** stays about 4.5 s with an X, Esc and **Open the guide**. Softly rounded buttons. **Pictures** on direction, look and idea cards. A drawn waveform on the Home card.

## 1.16.2 (2026-10-08)

- **Saving a project as a .pulse file no longer fails with "The system cannot find the path specified".** The cause: **Save As** into a folder *inside* the project copied the project into itself again and again, leaving folders like `...8 copy\...8 copy\...8 copy`, and the path grew past what Windows allows. Now **Save As** refuses a folder inside the project (and says why), a copy never copies into itself, and packing a project leaves out any copy of a project found inside it, even one that stopped part way, and any file Windows cannot read. Tested on the real failing folder (338 files, 1.2 GB, packed in 6 s). The copies already on your disk are untouched; they can be deleted.
- **The top bar no longer overlaps the inspector** ("Direct Again" over the shot number). It now folds its secondary buttons into **More** exactly when they run out of room (measured, so it also copes with extra buttons such as Approve keyframes or the Overnight chip), and unfolds when there is room again.
- **Lip-sync no longer syncs a mouth that is not singing.** A song told by someone who is not on screen (the grown man narrating shots of his childhood) was getting the child's mouth synced to his voice, and a paid lip-sync pass ran on it. Now someone other than the lead is not assumed to sing; you can say per shot *Yes, sync the mouth* / *No: a narrator or voice-over*, and set **Who sings** for the whole project. Guide section 28.

## 1.16.1 (2026-10-07)

QA pass: every screen was audited at the app's smallest window (1100 x 700) and a large one, with `scripts/ui-audit.js` (page scrolling, controls with no name, controls covered by another control, tiny controls).

- **Full screen: the "Exit full screen" hint no longer covers Export and the price.** It sits under the progress bar now, on a solid background, and can be reached with the keyboard. The test-shot note is hidden in full screen too.
- **The smallest window works.** At 1100 x 700 the top bar ran under the inspector (the orange *Direct my video* button sat on top of the Layers panel's Undo and Close), and the timeline left the player 83 px. Now the inspector slims to 340 px, the project title leaves the top bar, Autopilot, Approve keyframes, Select & review and Render fold into a **More** menu, and the timeline never takes more than about half the window.
- **The Continuity sheet no longer shows "Something went wrong"** when the engine answers with nothing.
- **Screen readers:** the show/hide and template tick boxes of each layer, the shot tick boxes in Review and the file tick boxes in Clean up now say what they are for.
- The timeline's drag-to-resize handle no longer sits over the bottom edge of the inspector.

## 1.16.0 (2026-10-07)

- **Since the last take.** The Video tab says what would be different if you rendered the shot again: model, keyframe, first frame or reference, the song's vocal, pictures, length, and each prompt sentence added or removed. If nothing changed it says a new render would look much the same, so you can skip paying for it.
- **How each model has done in your project.** Takes, failures and why, reviews, whether sung takes had sound in time with the song, and spend, from your own renders. The free sound check runs on sung takes automatically.
- **Quicker small actions.** Camera choices, camera suggestions and the dance check no longer load the rendering engine just to read the plan (about 0.2 s saved on each), and the camera suggestions are asked for once per project instead of on every click between shots.

## 1.15.1 (2026-10-06)

- **See what the model is given.** The Video tab shows the pictures that go with a render, in order: the first frame, each reference picture, the end frame and the song's vocal. A picture the model will not take (a first frame excludes reference pictures on the Seedance 2 family; every model has a limit) is dimmed and marked, so there is no guesswork.
- **Layer lanes above the shots.** Overlay tracks now sit above the video, as in an editor, and the transition handles sit on the shots' cuts.
- **Choosing a layer moves the playhead into it,** so it shows on the player at full strength and can be dragged into place.

## 1.15.0 (2026-10-06)

- **Acting in depth.** Timed acting beats per shot, an emotional arc per character across the song, signature gestures, feeling-specific micro-motion that follows the shot's intensity, and a Review that judges the performance from five time-labelled frames. The Director follows arcs. New projects start with the Natural style. See guide section 26.
- **Prompt budget view, and locks stated once.** A bar shows how the prompt is shared between acting, look, characters and the rest; a character's locked design and reference labels no longer repeat.
- **Layers on the timeline.** Text, picture, icon, shape and colour layers are bars in lanes above the shots: drag to move, drag an edge to trim, snap to beats, lyrics and shot edges (`Alt` turns snapping off), arrow keys to nudge, a dot to hide a layer (kept, but not shown or exported), **+ Layer** or `T` to add one at the playhead, `H` to hide the selected one. Keyframes show as diamonds. Same layers and Undo as the Layers panel. Guide section 27.
- **Transitions between shots.** A handle at every cut opens a picker: cut, cross-dissolve, dip to black, flash of white, four wipes, four slides, two whips and a zoom through, each with its own length (0.1 to 2 s), applicable to a scene or every cut. The film stays exactly as long as the song. New engine module `transitions.py`, tested on real clips.
- **Lip-sync you can trust.** A new **Auto** mode (default for new projects) follows the song's audio only where a mouth is watched (medium shots or closer with a second of vocal) and keeps wide shots' keyframes. A free **sound check** compares a take's sound with the song's vocal on your computer and reports in time, early or late by so many ms, or the model's own sound.
- **Danceable videos.** A free **dance-ready check** (close frame, no performer, shot too short or too long, cut off the beat), and a dance shot's prompt now carries its beat structure (beats, bars, downbeat, strong hits).
- **Camera and lighting from the feeling.** Each shot with an emotion gets a suggested lighting, camera movement, angle and focus (dread: low-key light and a slow push; joy: golden light and a floating camera), applied in one click and never over a choice you made.
- **Test one shot first.** Before the first render the Studio names the shot most worth testing (a mouth, a face, a dance move, a feeling).
- **Lip-sync that follows the song.** On the Seedance 2 family (first frame and audio cannot be sent together) a sung shot can now use **Follow the song's audio instead**: the keyframe goes as a reference picture and the isolated vocal is sent, so the mouth follows the music. Audio sent for lip-sync is the isolated vocal rather than the whole mix. Checked on requests only; try it on one real shot first.

## 1.14.1 (2026-10-05)

- **Prices in the Quality ladder are labelled.** The list showed dollars for a typical 5-second shot, and the line under it showed the price of this shot at its own length, so the two numbers (for example $0.70 and $0.56) looked like one price that disagreed with itself. The list now says "/ 5 s", the picked line names the shot's length and how its price was worked out, and a Kie price shows its credits with a rough dollar figure. The Routing model picker uses the same wording.
- **People who are not in a shot are not named in its prompt.** The Production Bible's world, always, palette and never rules were pasted unchanged into every shot, so the prompt of a close-up of one woman also gave colours to, and set rules about, six other characters. Any sentence or clause that names a character who is not in the shot is now left out of that shot's prompt (the set, light and style rules, and anything about people who are in the shot, stay). The continuity note still names who someone is looking at off screen, on purpose. `bible_all_shots: true` in `project.json` switches the filter off. In the guide, section 25.
- **Dance direction only where a shot dances.** Choreography notes written for a song section used to reach every shot of it where those people appear, so a shot of a woman unrolling a runner was also told to "enter in color order" and "carry no object". A shot whose own text is not about dancing now gets a short line saying its action wins (and no dance pose in its keyframe), and each shot's Acting panel has **Dance direction: Automatic / Always / Never**. A shot's Acting panel also says when the project has no acting style, because then prompts carry no blinks, breathing or weight shifts. New guide section 25.

## 1.14.0 (2026-10-05)

- **Sound of each shot.** A video model's own sound (voices, effects, music) is no longer all-or-nothing. In the Takes panel, **Sound** keeps it as layers for that shot: the song, and the sound from the model, each with a tick box, a volume and delete/restore. **Split voices from effects** separates the take's sound on your computer (Demucs, free) so you can keep one part and drop the other. The song turns down automatically under a shot's own sound unless you set a level. `Shift+M` turns a shot's own sound on or off. Nothing is rendered again and no take is changed; the layers are mixed in at export and in Preview. A spoken (native dialogue) scene works as before, and its shots can now be silenced or split too. See section 24 of the guide.
- **Keyboard shortcuts.** One list now drives the shortcut handler, the `?` sheet and the guide, with a test that the guide stays in step. New: `J`/`K`/`L`, `Home`/`End`, `Y` (Layers), `Ctrl+/`, `Shift+M`. Letter shortcuts no longer fire while `Ctrl`, `Cmd` or `Alt` is held (`Ctrl+R` used to open the re-render sheet), nor while a drop-down has focus, and `Space` on a focused button presses the button.
- **Guide with screenshots.** The in-app guide shows pictures. `node scripts/docshots.mjs` regenerates them from the browser preview.
- **Command palette.** `Ctrl+Shift+P` is one search box for every Studio action and every shot ("layers", "export", "01-04"), with the shortcut shown beside each.
- **Undo for layers.** Undo and Redo in the Layers panel, and `Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y` while it is open, for the last 40 changes to your layers (including lyric layers, templates and styles). Typing in a box still undoes typing.
- **Layers panel docked.** It now lives in the inspector column instead of floating over it. The orange button in the top bar is the next step (Direct, then Render), **Direct…** is **Ask the Director**, **Project** opens the project page, disabled buttons say what enables them, and the inspector button no longer covers the header title. Small text is larger (11.5 to 12 px) and the rail is compact and scrolls on a short window. With "reduce motion" on, the player shows layers still.
- **Loudness.** The Sound panel shows how loud each layer is under a shot (dB, with a thin meter) and the mix with its peak. After an export or a Preview, the result shows the film's loudness in LUFS and its peak. A mono song or take now keeps its level in the mix (it used to lose 3 dB when the sound mix was used).
- **Sound split, measured.** On a take made of synthesized speech with effects and music, 90 to 99% of the speech stayed in Voices and 1 to 2% leaked into Sound effects and music. `python -m tests.speech_check` repeats the check; the guide gives the numbers and their limits.
- **Smaller fixes.** The wizard's disabled Next says why; faults in the program are worded for people; the Documentation no longer reuses block keys (a repeated key could drop or double a block); the welcome card sits beside the inspector instead of over the player.
- **Interface.** The scrub and volume bars have a 24 px grab area and a visible focus ring; the Studio no longer shows "Something went wrong" if the engine answers a keyframe or layer query with nothing. See `docs/UX_AUDIT_2026-10-05.md` for what is still open.

## 1.13.0 (2026-10-04)

- **Preview.** A **Preview** button beside the time under the player makes a small, quick version of the next 5, 10, 20 or 30 seconds, with its layers, captions and the song, and plays it in a window. Only that part of the film is put together, at 640x360, so it takes seconds. Free; the file is kept under `exports/previews` in the project.
- **Layer templates.** Tick several layers in the Layers panel and **Save ticked as a template…** to keep them together with their looks, places and the timing between them. **Add a template at the playhead…** puts the whole set down at any moment of any project (the words stay editable); each use is its own group. Pictures cannot go in a template.
- **Pulse on the strong hits.** A new layer movement that swells a layer on every strong hit the song map found and settles before the next, as **Pulse to the beat** does for the tempo. The player and the export use the same numbers.
- **Colour match.** A **Colour match** button in the Studio rail looks at the take each shot uses, shows which shots stand out from the typical shot in brightness and colour, and, when turned on, has the export nudge them towards it (or towards a shot you choose, by an amount you choose). The takes are never changed, nothing is re-rendered, and it can be switched off or cleared at any time. Free and local.

## 1.12.0 (2026-10-04)

- **Saved layer styles.** Select a layer and press **Save as a style…** to keep how it looks and moves (colours, gradient, outline, shadow, size, scale, turn, opacity, font, fade, movement and keyframes) under a name, kept on your computer for every project. **Apply a saved style…** gives it to any other layer; sizes carry over only between layers of the same kind, and a font the project does not have is left out.
- **Lyrics as layers.** **Lyrics as layers…** in the Layers panel makes one text layer for every timed lyric line, each on screen for its line (typewriter, pop, wipe and so on), looking like the layer you have selected, a saved style, or the choices in the window. Making them again replaces the group; **Remove the lyric layers** takes them all away. They are ordinary layers afterwards.
- **Layer timeline.** While the Layers panel has a layer selected, a strip under the player shows when it is on screen, a diamond for each keyframe, and the playhead. Click it to move the playhead; click a diamond to go to that keyframe.
- **Export with many layers.** A dress rehearsal on a real project (a 3 minute film with a layer for each of 79 lyric lines) found two problems with an export that has many layers: on Windows it failed with "The filename or extension is too long" (the drawing instructions were longer than a command line may be), and drawing every layer for the whole film at once used about 17 GB of memory. The instructions now go in a file, and a film with more than 16 layers is drawn in short time slices that each hold only the layers that are up during them; the slices are joined without another re-encode, frame for frame, and the sound is kept. A drawing step that stops making progress is now given up on instead of hanging the export. Try it on your own project with `python scripts/rehearse.py "<project>"` (see `docs/TESTING.md`).
- **Consistent colour labelling in the exported film.** The opening of a film (the title slate, any card or moving still) was written without colour labels while the rendered shots after it were labelled HD (Rec. 709, studio range), so the picture settings changed part-way through the file and ffmpeg had to reset itself there. Every part is now labelled the same way, and pictures are converted with the HD colour matrix they are labelled with.
- **Continuous testing.** The build workflow now runs the engine tests by type (unit, regression, security, acceptance, integration, end to end), the Python code and package security scans, and `npm audit`.
- **Testing and security pass.** Every engine test is now marked as unit, integration, end to end, regression, acceptance or security (`python -m pytest -m security`, and so on), and `python scripts/test_all.py` (or `npm run test:all`) runs every kind plus the security scans and prints one table. New: an end-to-end journey from an audio file to an exported film that checks the exported file's length, sound and pixels; acceptance scenarios traced to requirements (`docs/ACCEPTANCE.md`); a security suite; screen tests for the keyframe editor and icon set; and a Rust test that only a real project folder is accepted. See `docs/TESTING.md`.
- **Security fixes found by that pass.** Importing your own clip or picture with a shot id such as `../../x` copied the file outside the project before refusing it; it is now refused first, and every file name built from a shot id is made safe. A package that is small to send but huge to open (a "zip bomb") is refused. Seven app-shell commands that take a project folder (`set_look`, `queue_render`, `render_estimate`, `resolve_job`, `render_preview`, `analyze_project`, `direct_project`, and the renderer starter) now check the folder is a real project. Layer settings that are not numbers are refused in plain words instead of crashing. Cache fingerprints are marked as not security-sensitive, and SVG signs with entity declarations are refused.
- **Keyframes (stage 4 of motion graphics).** A selected layer now has a **Keyframes** section: up to twelve moments, each with a position, scale, turn and opacity and how to get to the next one (smooth, steady, speeds up, slows down, or jump). Press **+ Keyframe here** to record the layer as it looks at the playhead; once a layer has keyframes, dropping it on the player at a new place sets a keyframe at the playhead. The layer follows its keyframes instead of its Movement preset. The player and the export use the same curves, and a test keeps the two copies of the formula in agreement.
- **More movements (stage 3 of motion graphics).** Layers can now **wipe in from the left**, **type in a letter at a time**, **bounce in** from above, **pop in** from nothing with a little overshoot, or **pulse to the beat** (they swell on every beat of the song and relax before the next). The player previews all of them, and the export draws them the same way.
- **Shapes, icons and lettering styles (stage 2 of motion graphics).** In the Layers panel, **+ Shape or icon** adds a rectangle, rounded box, circle or line (fill, outline, corner roundness) or one of twelve icons (star, heart, arrow, play, check, plus, cross, music note, lightning, diamond, triangle, crown). Every layer now has **Scale**, **Rotate** and **Opacity**. Text, shapes and icons can use a **gradient fill** (two colours and an angle), text has an **outline** (colour and width) and a switchable soft shadow, and text can use **any font installed on your computer or a font file you add**. The player draws all of it live and the export draws it the same way. Free. Sliders and colour pickers save when you let go instead of on every movement.

## 1.11.9 (2026-10-04)

- **Layers panel and live preview (stage 1 of motion graphics).** A new **Layers** button in the Studio rail opens a panel listing everything drawn over the film (text, pictures, signs, colour backdrops, title-card parts), top layer first. Show or hide a layer, bring it forward or send it back, duplicate or remove it, name it, and change its text, movement, timing, size, colour or width. Pick a layer and **drag it on the player** to place it. The player now also plays each layer's movement (rise, drop in, slide, zoom, push-in) with the same numbers the export uses, instead of only showing it after an export. Free: layers are drawn when you export.

## 1.11.8 (2026-10-04)

- **Insert a frame.** **My media > Insert a frame…** adds a new shot of your own length before or after a shot you pick: a generated frame (describe it, optionally start from your picture, choose the model and see the price when you render it), a colour or gradient card, your own picture with a camera move, or your own clip. It takes time the song already has (the empty stretch beside the shot first, then only what is still missing from that shot, which keeps a second), so nothing after it moves. It is an ordinary shot afterwards, with the prompt, camera, model, takes and review of any other. The same screen lists the frames you added, each with **Remove**: the shot goes, the time it took from a neighbour goes back, and its files stay until you use Clean up.

## 1.11.7 (2026-10-04)

- **Docs: your own clips and pictures.** A new section explains how to use your own footage and pictures as takes (one shot or many at once, supported files, how length is handled, transitions).
- **Lip-sync again.** On a lip-synced take the Takes panel now offers **Lip-sync again from the original take** instead of hiding the button.

## 1.11.6 (2026-10-04)

- **Kie lip-sync no longer fails with "Needs a value for mode".** The Kie / Volcengine lip-sync pass requires a service mode that PULSEFRAME never sent. It now sends `lite` for one person in a close-up and `basic` (with speaker detection) for two-shots and other scenes, and fills any other required setting from the model's own defaults. You can still pin a mode.
- **Clean up unused videos and pictures.** A new **Clean up** button in the Studio rail lists the videos and pictures nothing uses any more (older takes, keyframe versions you did not pick, leftovers), with a preview of each and the space they take. Removing moves them to a trash folder inside the project, where **Restore all** brings them back; only **Empty trash** deletes them for good, after a confirmation. Anything the film uses, an approved keyframe, a file named in your settings or made in the last ten minutes is never listed, nothing is removed while a render is running, and the engine re-checks every file at the moment of removal.

## 1.11.5 (2026-10-04)

- **Lip-sync follows the provider you picked.** The lip-sync pass used fal whenever a fal key existed, even with Kie selected. It now uses the selected provider, then the one that made the take, then whichever has a key.
- **Lip-sync button where you look.** **Lip-sync this take** now sits in the Takes panel beside **Use this take in the video**, acting on the take you are playing, instead of only inside Details and attempts.
- **Take sound on now asks for the words, not a hum.** When you switch a take's sound on for a sung or spoken shot, the prompt asks the performer to clearly voice the words with the lips matching, instead of saying "this video has no sound" (which made the model hum). The recorded song still goes over the shot at export. Docs now explain why a prompt alone does not lip-sync and how to use **Lip-sync this take…**.

## 1.11.4 (2026-10-04)

- **Mouths now move on sung lines.** A lyric nobody is named for, heard for at least a second under a medium or closer shot with a performer in it, is now voiced by that performer (the lead if present). Before, a shot whose own wording never said "sings" (a hand on a cheek during the chorus) told the model "performers do not lip-sync". Wide, establishing and insert shots are still left alone.

## 1.11.3 (2026-10-04)

- **Intro title card designer.** The black-stretch finding (and **Export > On-screen text > Intro title card…**) opens a designer: title, subtitle, font, colour, size, a movement (fade, rise, drop in, slide, zoom and settle, slow push-in), a backdrop (black, a colour or gradient, or a picture of yours that pushes in slowly) and a live preview. Optionally describe a **motion backdrop**, with an optional reference picture: it adds an ordinary intro shot you render like any other. The card itself is drawn at export and is free. On-screen text can now move in (`anim`), fill the frame (colour or cover picture) and be grouped.
- **Title cards for a black intro.** When a song starts before the first shot, the Supervisor's "Black stretch" finding now offers **Add a title card**: it adds your project's title, centred, fading in and out over the intro (change the words, font, size and colour under Export > On-screen text). A title, sign or logo that already covers the gap counts as filling it, so the warning goes away.
- **QA audit** (see `docs/QA_AUDIT_2026-10-04.md`): static scans, a crash test of every engine command, a check of every video model's request, interface checks and an integrity check of a real project. Fixes: the Supervisor now warns about stretches of the song no shot covers (the export shows black there); the treatment refuses to write an empty plan for a song with no sections; any unexpected engine crash is reported as one readable line; two interface flaws on the Continuity sheet and the lyrics step. 32 new tests cover the take reviewer, the three directions, the Director Command box, the timeline check and the whole Create from song path in one run.

## 1.11.2 (2026-10-04)

- **Kling 3 Turbo (and other models) that take one picture no longer get several.** A picture list whose documentation says "URL of the image" (singular) or "up to N images" is now limited accordingly, so the video gets the keyframe only, not the keyframe plus the cast sheet. If a provider still says a field "supports at most N files", PULSEFRAME remembers that for the model, reports that nothing was charged, and sends the right number on **Send again**.
- **Fixed "IndexError: list index out of range" on models that take a recorded voice** (Seedance 2 Mini and its family). The song clip under a voiced shot was uploaded as if it were a picture, left out, and the empty result crashed. It is now sent as audio, a file a model cannot be given is reported as "nothing was charged", and an unexpected error keeps its technical trace in the job for diagnosis.
- **A model that cannot combine a first frame with reference audio no longer has the prompt point at audio that is not sent.** For the Seedance 2 family with an approved keyframe, the prompt describes the words ("voices these words…") and the audio is not uploaded at all; lip sync is done afterwards with **Lip-sync this take…**.
- **A lyric line now belongs to the shot it is mostly heard in.** A 1-second shot was being told to voice two lines because the next line started 0.16 seconds before it ended; a line now counts for a shot when at least 0.3 seconds, or half of it, is heard there (a long held line still counts in every shot it spans). Lists in the Production Bible keep their own punctuation, and the recorded-voice instruction says "speaks along to" for a call and "sings along to" for a song.
- **The line a character says or sings is now in the video prompt, even on models that cannot take the recorded voice** (such as Seedance 1.5 Pro). Before, the prompt for a shot like "Children!" said nothing about it and ended with "Performers do not lip-sync"; now it says who voices which words and that the mouth shapes them in time, while the video itself stays silent and your song is laid over it. Words like "calls", "says", "shouts" and "speaks" in a shot's description now count as voicing, not only "sings".
- **The Production Bible goes into prompts as plain visual rules.** Markdown headings, the document title and notes meant for the editor ("Text to add in editing", SVG resources, insert cards) are left out, which saves room and stops invitations to paint written words into the picture.
- **Fixed an absurd fal.ai price** (a 4-second Seedance 1.5 Pro shot showed "$103,680"): a price quoted per million tokens was being applied per token. Token units are now read properly, an unknown unit is no longer guessed, and an estimate over $100 for one shot is never shown (it says the price could not be worked out).

## 1.11.1 (2026-10-04)

- **Choose between video takes.** The Video tab now has a **Takes** picker like the one for keyframes: every finished take is a thumbnail you can play, the one in the video is marked, and **Use this take in the video** puts the one you choose on the timeline. Failed attempts are folded into "Details and attempts" with **Dismiss all failed attempts**, so old error messages no longer crowd the tab.
- **Video models that failed or showed the character sheet, fixed.** Found in a real project: (1) *Seedance 1.5 Pro* and other models whose picture field means first/last frame were sent the cast sheet as the second picture, so the video ended on the sheet; now only the approved keyframe (and a chosen end frame) go there, and single-picture models such as Kling 2.6, Wan 2.6 and Happy Horse get the keyframe, not the first reference. (2) *Happy Horse* refused every request because Kie's documentation spells its field with a trailing space; names are now cleaned. (3) *Grok Imagine* failed with "text length cannot exceed the maximum": limits written only in a model's description (5,000 characters; 6 to 30 seconds) are now read and respected. (4) The whole *Seedance 2* family (Fast, Mini, 2.5) now follows the rule that a first frame cannot be combined with reference pictures, videos or audio; any other model that says so in its documentation is handled too.
- **A request Kie refuses is now reported as "nothing was charged"** instead of "Check needed".
- **Kie's video list no longer includes tools that are not video generators** (upscale, extend, edit, motion control, avatar and identification tools): 61 generators instead of 83.
- **New model audit** (`python -m pulseframe_analysis.model_audit kie|fal`): builds the request PULSEFRAME would send for every video model and checks it against that model's own rules, without rendering or spending anything. All 60 Kie generators with a published schema and the 50 fal models checked pass.

## 1.11.0 (2026-10-04)

- **Phase 8: more power.** (1) **Plan it all for me** on the first Create-from-song step designs the cast and world and plans every shot in one go, then stops where your decisions are: you review the cast and approve each section of shots. (2) **Pictures on your own ComfyUI, free:** the Pictures step has a *ComfyUI · free* provider (needs an image workflow in Settings → ComfyUI); it costs nothing, ignores the spend limit, is allowed in Local First, and can run overnight. (3) **Pictures used in this shot:** the Shot tab lists the people, outfits and props that have pictures, shows which are on and where each comes from (whole project, this scene, this shot only), lets you turn any on or off for just that shot, and puts it back to automatic.
- **Phase 7: updates and signing.** **Settings → Updates → Check for updates** asks the project's public release list on GitHub whether a newer PULSEFRAME exists and shows the notes and a link to the download page. It runs only when you press the button, or once a day if you switch on "Check once a day" (off by default; the only thing GitHub learns is that this computer asked). If the list is private or you are offline it says so plainly. The release workflow can now sign the Windows installer from two repository secrets (see `docs/CODE_SIGNING.md`); the Mac build and its signing were already in the workflow.
- **Phase 6: polish and trust.** Every remaining browser pop-up (removing a reference, replacing lyrics or a script, going back to a backup, voice and still prices, overnight renders, and more) now uses the app's own confirmation, with button words that match the question ("Remove", "Replace", "Continue") and red for things that discard. A short welcome tour of the Golden Path shows once on your first Studio visit and from the **?** on the strip. New automated tests render the Golden Path strip, the confirmation and the tour.
- **Warm amber primary buttons everywhere** (blue is kept for selection and links), and the three ways to continue at the end of setup are now cards that say what each one does: Direct my video (quickest), Create the production with AI (fullest) and Open Director Mode (hands-on).
- **Choreography files that could not be added now say why, and PDF / Word / text files work.** Choosing a PDF, .docx, .txt or .md on the choreography step reads its words into the movement notes (the first 4000 characters are kept); images, videos and audio are still imported as references. A file that fails now shows its own reason instead of one general message. More picture types are accepted (JFIF, TIFF, GIF, BMP).
- **Smaller, calmer setup wizard.** Tighter column, smaller title and type, and no scaling up on ordinary large windows.
- **Colour in the icons.** Each area has its own hue (side rail, shot tabs, Golden Path steps, headings, Home actions), so the app can be read at a glance.
- **Price and replace confirmations in the app's own style** (Create from song and Make missing pictures) instead of the browser's plain pop-up, with the price on the confirm button.
- Home's quick actions (Open Project, Import production package, Make a song, New show) are now icon chips.

## 1.10.0 (2026-10-03)

- **Golden Path strip in the Studio.** A slim bar under the title shows Song, Plan, References, Keyframes, Video and Export with how far along each is (for example Keyframes 12/43), marks the steps that cost money with a $, highlights the next one, and shows what the project has spent. Click a step to jump to it (for example to the first shot without a keyframe).
- **Create from song (Phase 4): review the shot list before building.** Approve the shots section by section (or all at once), edit any shot's action, framing, camera, light, place, people and props, and see each section's movement beside its shots. Building waits until every section is approved, and editing a shot takes its section's approval back.
- Number boxes, text boxes and scrollbars now share the app's look too.
- **Fix a keyframe from the Keyframe tab.** A new **See something wrong?** box (with quick fixes such as "No floating or disembodied hands") tells the next keyframe what to correct, and the button becomes **Fix and remake**; the picture viewer has a **Fix something…** button. **What the model is told** shows the exact prompt and the reference pictures for the shot, so you can see where a problem comes from.
- The setup wizard no longer scales up on ordinary large windows (only above about 2500 px wide), with a smaller title and subtitle.
- **Create from song (Phase 3).** Every character, place and prop card has an **Ask the Producer** box that changes that one card only (every other card is put back exactly as it was, whatever the model returned). **Export** saves the production, with all its pictures and dance sheets, as a `.pfproducer` file that opens with Import production package on this or another computer. Reopening a project returns you to the step you were on.
- **Saves no longer fail when Windows briefly locks a file.** A sync client or virus scanner holding `continuity.json` (or any project file) for a moment caused "PermissionError: WinError 32"; saves now retry for a couple of seconds first.
- **Form controls restyled everywhere.** Checkboxes, sliders, colour pickers, drop-downs and the expandable rows (for example in Export > Lyric captions) now match the rest of the app instead of the browser's own look; per-section caption styles are tidy cards.
- **Create from song (Phase 2): the Pictures step.** After Build, every character sheet, place, prop and dance sheet is a card in the app. Tick what to make, see the price, and make them; each result waits on its card to be approved, changed in plain words ("older, warmer"; the current picture is shown to the model so the design holds), discarded, or replaced with your own picture. People are made first and are then shown to the model when it draws their props and dance sheets, so they match. Dance sheets (eight numbered poses with motion arrows) are new and join the project's choreography once approved. A spend limit refuses a batch that would cost more, and Draft quality is the default where a model has it. Nothing is sent without a priced confirmation, and a picture only becomes the reference when you approve it.
- **The setup wizard is centred and clearer.** One centred column on every step, with the artwork as a soft band across the top, scaling up on large and high-resolution screens. The choreography choices are cards with a line of explanation, Skip and Quick start are real buttons, and the pictures step now says that you can skip it and let the Producer design the cast, props and places (Create the production).

## 1.9.0 (2026-10-03)

- **Create from song (Phase 1)**: the Producer, inside the app. A new first card on Home, and a choice at the end of New Project, plans the whole production from your song: three directions, then the cast (what never changes about each person, one fixed outfit), props, places with fixed layouts, movement for dancers, the world rules and palette, then a shot list laid on the song's real lyric lines. Edit any card, remove what you don't want, or ask for changes in plain words. It is saved at every step and resumable. Building writes the plan as a Producer package (a spec file with an image prompt for every character, prop and place, the bible, a QA report) and imports it with the same importer as the ChatGPT plugin, so both give identical projects; pictures you already supplied are kept and never remade. The planning calls cost cents (nothing on a local model); no pictures or videos are made. Pictures are made with the existing *Make missing pictures*, which prices them first.
- **The importer now reads a package's own bible fields**: `continuity.world`, `always`, `palette` and `never_show` (which the plugin writes) go to the Production Bible's World, Always, Palette and Never-show fields, kept short because they travel with every prompt. Before, only the rules and the bible file were read.

- **A 21:9 (or 2.39:1) project now gets 21:9 keyframes.** GPT Image 2 and 2.5 only offered three fixed sizes in PULSEFRAME, so the widest picture was 3:2 whatever shape you chose. They are now asked for your exact shape (sizes the models accept, scaled by your quality setting). Any keyframe that still comes back in another shape (GPT Image 1.5, or a model without your shape) is trimmed to the project's shape, with the original kept beside it. A 21:9 project also exports as Cinema by default instead of 16:9.
- **A redesigned shot sidebar.** Four icon tabs (Shot, Keyframe, Video, Media), the last one remembered. The main action of each tab is a glowing amber button pinned to the bottom with its price, and the shape, quality, detail, length and resolution choices sit right above it, so nothing needs scrolling to or back from. After you approve a keyframe the button becomes *Next: render the video*. Every model input is still there, folded under *Advanced*. The camera & lighting, acting, continuity, media and quality-ladder panels share one look with icons, and each camera and lighting control has its own icon.

## 1.8.0 (2026-10-02)

- **Camera & lighting picker**: a named choice for every shot's shot size, angle, movement, lens, lighting, focus (including rack focus and follow focus) and energy, in the Studio inspector. Each menu shows the term the Director already chose; picking another writes its wording into that shot's prompt in place of the Director's, without changing the plan. Movement and rack focus go to video models only. You can apply your choices to a whole scene, go back to the Director's, and see when a shot's camera changed after its last take. The Director and the Director Command now share the same vocabulary and are told to use a rack focus when attention moves between subjects and to vary sizes and angles across a scene. Not yet judged on real renders: models differ in how faithfully they follow camera words.

## 1.7.1 (2026-10-02)

- **Fixed**: the font choice in the lyric captions panel was wider than its row and pushed the Export sheet sideways with a horizontal scrollbar; it now fits at any window width.
- **Fixed**: in *Make a song*, if you edited the lyrics after the song was made, *Use this song* attached the edited lyrics to a song made from the old ones. It now keeps the lyrics the song was made from (a renamed title still carries over).
- **Documentation**: the guide, README and musical-mode plan now cover ElevenLabs voices and music, native dialogue, fonts and sending to Premiere Pro or DaVinci Resolve, with new costs and troubleshooting entries. The guide no longer says native dialogue and song-making are unavailable.

## 1.7.0 (2026-10-02)

- **Send to Premiere Pro or DaVinci Resolve**: after an export, *Send to Premiere Pro* / *Send to DaVinci Resolve* writes one Final Cut Pro XML import file (both editors read it) with a bin of two timelines: the finished film as one clip, and every shot's chosen take laid out at its place over the film's own soundtrack, ready to re-edit (without the drawn-in captions and text). The files are used where they are; nothing is copied. Checked against an independent FCP XML reader, not against the editors themselves.

- **Fonts for captions and on-screen text**: choose a typeface from the fonts installed on your computer, or add a `.ttf` / `.otf` file of your own (copied into the project, so the film still exports if the font is later uninstalled). Set it for all lyric captions, for a whole song section, for a single line, or for any piece of on-screen text. A font that has gone missing falls back to the default instead of failing the export.

## 1.6.1 (2026-10-02)

- **Native dialogue prompts, tuned to the models' published guidance**: a line's emotion now shapes how it is said ("Ada says angrily: …"), a shot with several speakers is told that each line is spoken only by the person named, in turn, with a restrained delivery and no subtitles or written words. The price sheet flags shots that hold more speech than fits (the model may rush or cut it off). Based on public prompting guides for Veo 3.1, Kling 2.6 and Seedance 2.0, not yet on real renders.

## 1.6.0 (2026-10-02)

- **Native dialogue**: in a spoken scene's Dialogue, *Let the video model speak this scene* skips generated voices. Each shot is rendered with sound on and told exactly what is said (and by whom), the Director cuts on timings estimated from the words, and the export uses each shot's own sound, cut to its shot, brought to one loudness and silent where a shot has none. Nothing is voiced or billed for the lines. A model that makes no sound is refused (before anything is sent) for any shot where someone speaks; the price shows a note that sound-on renders can cost more. Off by default; your own recordings can't be mixed with it. Not yet tried against a live render: try one shot first.

## 1.5.0 (2026-10-02)

- **ElevenLabs voices**: in a show's *Voices*, each character can use an ElevenLabs voice instead of MiniMax. Search the whole ElevenLabs library by name or style, choose a model (Multilingual v2, v3, Flash…), and tune stability, similarity, style and speed. A scene can mix both. ElevenLabs lines are shown in credits on your own plan, not dollars; MiniMax lines are priced as before and nothing already voiced is paid for again.
- **Make a song (ElevenLabs Music)**: *Make a song* on Home, or *+ Make a song…* in a show's act. Give it your tagged lyrics (each `[Verse]` / `[Chorus]` becomes a section that sings your words, with a plan shown first) or just describe it. You listen before anything is added. Optional: songs you bring still work exactly as before. The music API needs a paid ElevenLabs plan and its price can't be shown in advance, so you confirm first. Suno has no public API, so it isn't included; export a Suno song and use it like any other.
- **Director changes**: after a Producer package is directed, a card on the Supervisor lists every place the Director merged several planned shots into one, flags the risky ones (different people, separate lyric lines, under two seconds per action) and offers *Split back into separate shots* (a backup is kept). Dropped or uncovered shots are reported.
- **On-screen text in the Studio player**: titles and signs are drawn over the player as you scrub, where they will appear in the export.
- **Per-line and per-section caption styling**: size, position and colour can be set for a whole song section or a single line.

## 1.4.0 (2026-10-02)

- **Lyric captions**: Export → *Lyric captions* draws the song's words on the film as they are sung (one extra stream, so a long song costs about what one overlay does) and writes a matching `.srt`. Size, position, colour, capitals and speaker names are set once; any line can be reworded, hidden or reset, and your edits survive analysing the song again. A spoken scene's captions can show who is speaking. The Studio player's caption follows your edits.
- **On-screen text**: Export → *On-screen text* draws titles, signs, charts, captions and logos over the finished film, each between a start and an end or through a song section (`chorus1`, `verse2`, `final`…), with position, size, colour and fade, a soft shadow for legibility, and a preview. A Producer package's `overlay_map.json` signs are imported automatically and timed by the sections they name.

## 1.3.0 (2026-10-02)

- **Your own recorded dialogue**: any spoken line can use your own recording instead of a generated voice (*Use my own recording…* under the line). It is free, needs no voice for that character, is trimmed of silence at its ends and brought to the loudness of the voiced lines, and can be mixed with generated lines. Subtitles, lip-sync and timings work as for voiced lines.
- **Make missing pictures**: Reference library → *Make missing pictures…* makes the pictures a package only described (people who appear only in a group picture, props and places with none) with an image model such as the GPT Image models on Kie.ai, from the prompt the package wrote in each spec. The price is shown and confirmed first, Local First and the project budget are respected, and nothing replaces a reference until you press *Use this*. Props and places have no picture to edit, so they automatically use the chosen model's text-to-image version (editing models such as Nano Banana Edit refuse a request with no input picture).
- **Producer packages import properly**: written specs, PDFs and JSON listed in an asset's files are no longer sent to image models as pictures (this made renders fail with "file type not supported"); a picture shared by several characters is sent once, naming everyone in it; each shot's `expression` and place variant reach the prompt; the package's lyrics file is used (without it, shots placed by lyric cue could not be timed); the import review lists characters, outfits, props and places that have no picture. New: `docs/PRODUCER_PLUGIN_INSTRUCTIONS.md`, complete instructions for the plugin.
- **References PULSEFRAME can't send are converted or left out instead of failing the render**: simple text-sign SVGs are drawn as PNG; GIF, BMP and TIFF become PNG; anything else is skipped with a note.
- **Model picker**: models are grouped by family with GPT Image first and quick buttons for the GPT Image models that take reference images (keyframe and Render panels).
- Direction no longer stops with `KeyError: 'sync_accents'` on an imported Producer plan.
- **Import script reads screenplays**: a script with `# VERSE / # CHORUS / # SCENE` headings and CHARACTER NAMES above their words is imported without markers. Music sections (consecutive ones merged) become numbers with `[Section]`-tagged lyrics; everything else becomes spoken scenes with their dialogue and setting. A "my music is one recorded song" option puts all the music in one number.
- Anyone who speaks in a scene is now added to the show's cast when the dialogue is saved, so they can be given a voice and a costume (previously only the script importer did this).
- Names such as PASTOR'S WIFE are cased correctly (Pastor's Wife).
- **Subtitles and chapters (musical mode, phase 4)**: exporting a show also writes an `.srt` (spoken lines and lyrics) and a chapters list, and builds both into the film.
- **Intermissions**: title cards between acts or numbers, made at export, free.
- **Ambience and underscore**: an audio file loops under a spoken scene or an intermission at a set level, mixed at export.
- **Show budget**: a cap for the whole show, spend and a rough estimate of what is left on the show screen.
- **Render overnight for the whole show**: every directed number and scene in turn on ComfyUI, stopping at the budget, then exports the show. Not yet proven against a real ComfyUI run.
- **Script to show (musical mode, phase 3)**: **Import script…** turns a text, Markdown or PDF script into acts, numbers and spoken scenes (previewed first, add-only), adds its characters to the cast, and can match recorded songs from a folder by name. Numbers without a song wait for **Attach song…** and can't be opened or exported until they have one.
- **Costumes per act**: a character's image and note can change for one act, in every number and scene of it, without touching the cast.
- **Shows are more robust**: the show screen lists what would stop an item from exporting; export checks every item first and names all problems before any work starts; items made at different sizes or frame rates join cleanly; a damaged show file recovers from its last good copy; a show file can no longer point at folders outside the show; empty acts can be removed; a transition on the last item resets to a cut; voicing retries a dropped connection (but never a refused key).
- Documentation: the Shows guide (section 23) now covers the workflow, spoken scenes, checks, export, costs, safety and what is not available yet; the README lists musical mode.

## 1.2.0 (2026-10-01)

- **Shows (musical mode, phases 1 and 2)**: a show holds acts of numbers (each a normal song project) and spoken scenes, with one shared cast, Bible, look and routing synced into every item; reorder, move between acts, transitions (cut, through black, flow into the next item), export the whole show or one act as one film. Items are never deleted.
- **Spoken scenes**: write dialogue (character, words, emotion, pause), cast one MiniMax voice per character (17 voices, speed, pitch, preview), voice the scene (priced first; unchanged lines reused free). The dialogue becomes the scene's track with exact line timings and speakers, so the director cuts on the lines, puts the speaker on camera, and lip-syncs the right character.
- End frames proven on fal Wan 2.2 Turbo, Vidu Q3 Turbo and Hailuo 02 (via the automatic switch).

## 1.1.0 (2026-10-01)

- **Start and end frames for every shot**: start from the keyframe or continue from the previous take; end on nothing, an end still made for the shot (or your own image), or flow seamlessly into the next shot. Shots switch automatically to a model's start + end version when needed, shown and priced first; models that can't use an end frame are named up front. Proven with a real render on Hailuo 02 (Kie).
- Release builds always use their own engine; first-launch setup shows elapsed time and GB installed.
- Provider refusals from upload libraries are explained (e.g. a fal account with no balance) instead of "Unexpected error".

## 1.0.0 (2026-10-01)

The first public release.

### Direct
- Song analysis (tempo, beats, sections, energy, vocals, lyric timing), creative directions, treatment, and a shot list on the beat; or your own script, followed exactly.
- Director Mode with every model input, Director Command (`Ctrl+K`), Production Bible, Reference library with per-shot locked designs, choreography and acting profiles.
- Import packages from PULSEFRAME Producer (ZIP, folder, `manifest.json`, or a `.pfproducer` file opened by double-click).

### Render
- fal.ai, Kie.ai, Google and ComfyUI; routing modes Cheapest, Hybrid (keyframes on Kie, videos free on ComfyUI), Local First, Balanced and Premium; per-project model pins. Only models verified with a real render are chosen automatically.
- ComfyUI without the nodes: Find ComfyUI, ready-made keyframe and Wan 2.2 video workflows, and a model downloader.
- **Select & review**: choose shots (or whole song sections), make 1–3 keyframe options each, re-roll one with a note, reject or restore stills, and render video only for chosen keyframes, priced first.
- Compare two takes side by side and choose the one in the video; quality ladder; overnight rendering; Autopilot.
- Prompt view: the exact request a render will send, free.

### Review and export
- Supervisor (review findings, lip-sync checks, render recheck, package issues), keyframe check, Focus mode, scrub bar, keyboard shortcuts.
- Export presets for YouTube, cinema, vertical and square; dissolve transitions; short takes hold their last frame.

### Safety
- API keys only in the OS credential store; a price confirmation before any paid render; approved takes never overwritten.
- Automatic project backups (on open, every 10 minutes when something changed, on save; the last 20), with **File → Restore from Backup…**, undoable.
- A crash on one screen shows a recovery screen instead of a blank window; a strict content security policy.

### App
- In-app Documentation (`F1`) with contents and search; two alternating splash screens; micro-animations that respect "reduce motion"; `.pulseframe`, `.pulse` and `.pfproducer` files with their own icon.
