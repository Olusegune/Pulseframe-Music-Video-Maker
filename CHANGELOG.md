# Changelog

## 1.150.0: sets you can talk to and drag

- New: **say what you want** in a set. Type "put Ada by the door, facing the camera", see the changed room, then press Do it. One Undo takes it back.
- New: **drag on the plan**. Move people, things and cameras by dragging, and turn them with the round handle or the keyboard. Every number box is still there.
- New: **the picture check compares a picture with its set**, so a person painted too big or a missing prop is caught. **Check again** repeats the check on a picture you already have.
- New for AI agents: they can read, look at and suggest changes to a set, and ask **what comes next** and who does it.
- When an AI agent has suggested something, PULSEFRAME now says so where it shows the next step.
- Fixed: the orange button offered to pay for more keyframes when some were already made and waiting for you. It now says **Approve** first, which is free.
- New: **people in a 3D set**. Stand someone from your film in the room, with a place, a direction and a height. They appear as a plain figure, and a shot they are in is painted with them at that spot and size. They can move during the story.
- Fixed: with a person in the shot, furniture could come out looking like the set's plain blocks. The model is now told to take the style from your pictures, not from the set view.
- The picture model is now told by name which things the camera sees, so a small one is less likely to be left out.
- Fixed: after an update the home screen went on offering the version that had just been installed.

## 1.149.0: 3D sets

- New: **3D sets** (in the command list, and on a shot's Keyframe tab). Make a simple room from a few measurements, look at it through cameras on every side, and give a shot one of them. The shot's picture is then painted from what that camera sees, so walls and furniture stay where you put them. Things can move during the story. Free to make; nothing is sent until you make a picture, at the usual price.
- Fixed: now and then a save waited 20 seconds and then said another action was still changing the project, when nothing else was. Nothing was lost, but that change was not saved.
- The instruction sent with a place's master picture no longer repeats a word.

## 1.148.0: a master picture for a place

- **A master picture for a place** (Assets, a place, **Details**, or the library): choose one picture of a place and it goes with every shot set there, in place of its other pictures, so the place keeps its look. It holds the look, not exact positions. When a model takes few pictures, it goes after each person's first picture and before everything else.
- Safer with projects from other people: a take that points to a file outside the project folder is no longer opened for previews and thumbnails. The export already refused it.

## 1.147.0: Light mode

- **Light mode** (**Settings → This computer**) drops blur and movement so PULSEFRAME runs more smoothly on laptops and older computers. **Automatic** turns it on for computers with little memory or few processor threads.
- **Faster export** uses the computer's video chip (Settings, under Light mode; Automatic follows Light mode). Much quicker, a somewhat larger file; the processor is used if the chip does not work.
- In Light mode, big clips get small preview copies for playback. The finished film never uses them.
- In Light mode, word timing uses a smaller, quicker speech model.
- Updated a building-block package with a known issue (it is used on Linux only, not in the Windows or Mac app).

## 1.146.0: updates from inside the app

- Updated a building-block package that had a known security issue.
- **PULSEFRAME can install a newer version itself.** It checks once a day (switch it off in Settings), and installs only after you press **Install and restart**. The download must be signed with PULSEFRAME's own key. Copies older than this one need installing by hand once.

## 1.145.0: Spanish and Japanese

- **Spanish (Español) and Japanese (日本語)** for the screens: press the globe on the Home screen, or **Settings → This computer → Language**.
- Still in English: what is sent to the picture and video models, your own writing, preset, look and dance names, the user guide, and most messages from the engine.
- The translations have not been reviewed by a native speaker.

## 1.144.0: fal as the backup for lip-sync

- **A failed Kie lip-sync can go to fal** from the Render queue: **Lip-sync with fal instead** sends the same take, after showing the price. It appears when a fal key is saved.

## 1.143.0: Korean and Simplified Chinese

- **Language button** (the globe) at the top of the Home screen, and **Settings → This computer → Language**: show the screens in English, Korean (한국어) or Simplified Chinese (简体中文). The app reloads.
- Still in English: what is sent to the picture and video models, your own writing, preset, look and dance names, the user guide, and most messages from the engine.
- The translations have not been reviewed by a native speaker.

## 1.141.0: see which take is which

- **Takes show a still** in Edit cuts, Cut on the beat: the one in use is named and the ticked ones are numbered in the order they play.

## 1.140.0: cut on the beat

- **Close-ups on the beat** (Edit cuts, Cut on the beat): a shot alternates between the full picture and a close-up, changing on each beat, bar or two bars. Free, drawn at export, and no take is changed.
- **Switch between takes of one performance:** make a new take that changes between two to six of a shot's takes on the song. Free; the other takes are kept.

## 1.139.0: clean cuts, a copy with no text, chapter titles

- **No more one-frame flashes at cutaways.** Some cutaways lost their last frame, and a cutaway ending a frame or two short of a cut showed the picture underneath. Both are fixed in the exported film; your timeline is not changed.
- **No text on the picture** (Export, Deliver) makes a copy without titles, on-screen text or captions.
- **+ Chapter title** adds a thin gold title under On-screen text.
- **The upscale window remembers** the tool, size and Topaz model you used last.

## 1.138.0: fixes found while redoing a film

- **fal prices are closer.** HappyWan estimates now count the resolution and any video you send with the request (they could be several times too low). Token-priced models count the seconds sent, and Kie's past costs are matched to the resolution.
- **An upscale that cannot be sent says so**, instead of staying queued.
- **fal's HappyWan Edit Video can be used.** It was treated as a lip-sync model and refused.
- **An expired upload link is not reused.** The next try uploads the file again.
- **Keys pressed behind an open dialog do nothing**, so a letter can no longer approve or re-render a shot.
- **B-roll:** your own prompt, a video to follow, and an Upscale button.
- **Replacing a character's picture warns** that other descriptions and pictures may still show the old clothes.
- **Nano Banana 3 makes 2K pictures by default** (about $0.05 instead of $0.03 each).
- **DaVinci Resolve gets the shot-by-shot timeline** as a second file.
- A project file is only uploaded when it is really inside the project folder.
- **Security:** pypdf (the PDF reader) 7.4.2 clears advisory CVE-2026-150312.

## 1.137.2: the Use the new picture button works

- The button on the keyframe panel failed with KeyError 'id'. It now switches the shot to the new picture.

## 1.137.1: a shot says when it is on an old picture

- **The keyframe panel now tells you** when an approved shot still uses an earlier picture of an asset you have since changed, with a button to use the new one. Switching is free; the keyframe changes when you make it again.

## 1.137.0: Meta Muse models, your choice over the picture lock, and picture model fixes

- **Models with a short prompt limit get the shot again.** Qwen Image Edit on Kie (800 characters) was sent only the look, with nothing about the shot.
- **Kling 2.6 on Kie (the default Kling model) is found again** when its saved description has expired or was never fetched.
- **The picture-lock message names the model**, instead of calling some of them just edit.
- **Ideogram V3 Edit is no longer recommended for keyframes:** it needs a mask.
- **Meta's newest models are in the list:** Muse Video 2 (fal and Kie, 720p) and Muse Image 2 (fal). No plan picks them by itself; neither has been rendered here yet.
- **Your choice over the recommendation:** when the picture lock refuses a model you picked, buttons right there let you use it for that shot or for the whole project. The price is still shown before anything is made.

## 1.136.1: workspace menu on every window

- **The Studio / Cinema / Editing / Director menu is now on every window.** It was hidden on windows narrower than 1320 pixels and beside the docked assistant; it now shows in both (the top bar still fits at the narrowest supported size). The list is easier to read: a solid dark panel, brighter text, a clear gold bar and tick on the layout in use, a visible highlight on hover and keyboard focus.

## 1.136.0: Anime, 2D Cartoon and Stylized 3D, pose pictures, animation feel and loops, restyle a take

- **Restyle a take.** A finished video take has **Restyle this take...** (Director Mode, Video tab): redraw the first seconds in another look, keeping the motion. Models: Kling 3.0 Omni and HappyWan (edit) on Kie. You see the price and the most it could cost, and confirm before anything is sent; the result is a new take and the original is untouched. Needs the Kie key; Local First and the budget guard still apply. New module `restyle.py` (`options` free, `queue` paid, with a spend-plan entry and a `restyle` command that checks the Kie key).
- **How does it move? (Animation feel).** In Art style, choose an Animation personality (Snappy, Bouncy, Rubbery, Deadpan, Frantic, Gentle) or set each control on its own: drawings on ones, twos or threes, squash and stretch, anticipation, overshoot, smear frames, held poses on the beat, face deformation. It adds words to the prompt of each video take (never to a picture). Held poses are counted in beats ("land each move on a beat, then hold for two counts"). The words are kept on the take when it is queued, so a retry cannot change them. Free; a video with no feel set reads exactly as before. New module `animationfeel.py` behind four new `stylebible` actions (`feel_options`, `feel_get`, `feel_set`, `feel_cycle`).
- **Walk and dance loops for one shot.** A shot's Pictures used in this shot now also has **Walk or dance loop**: eight walks (Walk, Sneak, Strut, March, Run, Skip, Tiptoe, Limp) and six dance loops (Bounce, Sway, Step-touch, Head nod, Two-step, Shoulder roll). The loop is set to the song's own tempo ("one step on every beat at 112 BPM"); with no tempo known no number is invented. Words only; nothing is rendered or charged.

- **Art style: what kind of video is it?** Choose Anime (16 looks), 2D Cartoon (24) or Stylized 3D and one look, once, for the whole video. It sets the art style and writes the look's words into the style rules' Also note (your own words there are kept), so every new keyframe and video prompt starts from it. Free; it never changes or remakes a picture or take already made, and says how many were made in another look. A video with nothing chosen reads as before. Ported from FilmCrafter, with its sample pictures. New module `artdirection.py` behind three new `stylebible` actions (`art_options`, `art_get`, `art_set`).
- **Pose pictures for one shot.** In a shot's Pictures used in this shot, **Add a pose picture…** attaches a picture of the body position the shot should show. It is checked by content, saved again from its pixels, and sent with that shot only as a pose reference (use only the pose, not the face, clothes or drawing style). Nothing is rendered or charged. New module `posepicture.py` behind three new `library` actions (`pose_attach`, `pose_remove`, `pose_status`).
- Tests: `test_artdirection.py`, `test_posepicture.py`, `test_animationfeel.py`, `artdirection.dom.test.tsx`, `posepicture.dom.test.tsx`, `animationfeel.dom.test.tsx`; the Rust allow-lists for both doors are checked against the new actions. Guide pictures `art-direction.png` and `pose-picture.png`; `visual-dna.png` retaken.

## 1.135.2 (2026-12-19)

- **Fix: the "Create the production" button text can be read.** A style meant for the banner's description also reached the button's own text and made it pale on orange (it looked disabled). The banner's rule now applies only to the description, and the button keeps its dark text.
- **Fix: the hint lines under "How should this song look?" are centred** in the same column as the introduction, instead of sitting at the left edge on a wide window.
- **The look's closing guard now names hair, outfit, props and accessories.** It said only to keep identity, skin tone and clothing colours. A live test of all 14 looks on one character (one picture per look, one model) showed some pictures without her backpack and notebook, or with different hair. The guard now reads: keep identity, skin tone, hairstyle, clothing colours and every prop and accessory unchanged (a look that drops colour on purpose, such as Clay, says: keep the hairstyle, clothing and every prop and accessory unchanged). Wording only; nothing else about how looks are sent changed. FilmCrafter must take the same change (the shared cases in `rendering_cases.json` were regenerated).

## 1.135.1 (2026-12-19)

- **Fix: the generation history no longer fails on a job with no model recorded.** A job from an early version, or a damaged one, that named a provider but not a model made the whole history fail to load; it now shows with an empty model.
- **More tests and the architecture notes.** A test that runs the free parts together on one real project (nothing sent, nothing changed), tests for the agent's budget tools and the generation history, and tests for Restore from backup. The architecture notes now describe the 1.126 to 1.135 parts and three decisions (the picture model lock, how a look is compiled and fixed when queued, and AI governance).

## 1.135.0 (2026-12-19)

- **Compare keyframe versions with a slider.** In a shot's Keyframe panel, choose a version that is not the one in use and press *Compare with the one in use*: one picture over the other with a handle to drag (arrow keys, touch and screen readers work too). Looking changes nothing and costs nothing; *Use this keyframe* is still the only way to swap. The one in use also has *Re-render in another look…*, which opens Rendering & Shading.

## 1.134.0 (2026-12-19)

- **Rendering & Shading, a new category beside Art Style.** Fourteen looks for how light and surfaces appear (Feature Animation, Architectural Daylight, Cinematic Portrait, Spectral Glass, Natural Bounce, Glossy Contrast, Volumetric Epic, Soft Interior, Atmospheric Detail, Precision Studio, Stylized NPR, Clay Render, PBR Cinematic, Miniature Diorama), each with its picture and name. Open it from the command palette (*Rendering & Shading*). It is **Off** until you choose a look, and an old project asks for pictures exactly as before.
- It only writes words into the picture request: eight sliders (bounced light, glowing translucency, contact shadows, light through glass and water, shiny highlights, surface detail, light in the air, glow) plus six more where the picture has them (roughness, fabric sheen, bending light, hair strands, skin texture, distance haze). A strength slider scales all of them. No renderer, 3D engine or SDK is involved, and results vary by model.
- Effects that make no sense for a picture are left out and the screen says why (no skin cues on a prop, no caustics without glass or water, nothing your own description rules out, and the lighting already described is kept). *What gets added to a request* shows the before and after words for free.
- Project look, then a scene, shot or picture exception (including an explicit Off). **Lock** keeps a look the same for every picture queued from now on. Undo and redo, reset to the look's own numbers, your own saved looks (copy one into another project), and a clear choice when a look cannot keep what you asked to keep (Clay Render with costume colours kept).
- Reaches character, outfit, prop and place pictures, reference sheets and views, and shot keyframes and stills. The treatment is written onto each job when it is queued, so a retry or a change of settings afterwards never alters what is sent. Videos start from their approved keyframe and are not given a second treatment. The preset pictures are for you to look at; they are never sent to a model.
- **Re-render a keyframe, or an asset's picture, in another look.** The price and what is only approximate are shown first and a yes is needed. The original picture is the only picture sent, with a request to keep the people, pose, costume, camera, framing and setting. The new picture waits beside the original (nothing replaced until you use it; Revert goes back). Preservation is attempted by the model, not guaranteed. Nothing falls back to a text-only request.
- Tests: the outgoing requests are inspected with a mocked provider (nothing sent, nothing paid). See docs/RENDERING_SHADING.md for the file map, test results and known gaps.
## 1.133.0 (2026-12-19)

- **AI governance in one place.** **AI: what it may do, and what it did** (command palette, or the link at the top of Agent suggestions) shows where the project stands (agreement and room left, unattended batches, suggestions waiting, last agent call), a plain table of every AI part (what leaves this computer, what it may change, whether and how it can spend, how you stay in charge, how to undo it, where it is logged) and one timeline of what they did, with prices where the provider reported them. Free and read-only; its engine command is given no provider keys.
- **The table is enforced.** A test fails if an engine module that can queue paid work, or that talks to a provider, is added without being listed in `governance.py`. The film leaves the computer in one place only (Watch my film), and a test pins that too.
- No change to how anything is queued, priced or confirmed.

## 1.132.0 (2026-12-18)

- **Export is now one Deliver workspace with four tabs:** Check (the cut, anything open, pacing, enhancement advice), Format (shape, captions, on-screen text, how a different shape is fitted), Deliver (where it is saved, name, quality, sound, phone copy) and Hand off (Premiere Pro, DaVinci Resolve, After Effects, open timeline files, portable package). One panel shows at a time instead of one long page; nothing was removed and every choice is kept when you change tab.
- A line under the tabs always says what will be made, and **Export video** stays in reach at the bottom. When a film can not be made yet, a notice above the tabs says so and links to the reason; the Check tab shows how many things need a look. When a film is made the window moves to Hand off.
- Arrow keys move between tabs. The window is still called Export and opens from the same rail button and `Ctrl+E`.

## 1.131.1 (2026-12-18)

Fixes from a read-only security review of 1.128.0 to 1.131.0 (no high or critical findings).

- **Video Director:** it now gets the providers you have keys for from the app, because the engine is given no keys, so it can name a better-fitting model again. The model in use is read from the project's pin; with Auto it says no model is pinned.
- **Checking editor files:** XML that is not plain UTF-8 (for example UTF-16) is refused before parsing, so the entity-declaration check cannot be skipped; entity declarations are refused in any letter case; a package manifest that points outside its folder is reported, not followed; an .otio over 64 MB is refused unread.
- **Limits:** the media probe times out after 60 seconds; the enhancement advice stops after four minutes and says how many shots were left.
- **Spreadsheet safety:** marker names in the package's `markers.csv` that start with = + - or @ are written as text, so Excel does not run them as formulas.

## 1.131.0 (2026-12-18) preview build

- **Enhancement advice.** On the Export sheet, **Enhancement advice** looks at each shot's take (or keyframe) on a click and says which would gain from a larger, sharper or cleaner copy: smaller than the export size, much softer than the film's median shot, or much grainier. Sharpness and noise are measured on three frames of each take and compared with the film's own median, so a painted look that is soft on purpose is not flagged as a whole. A film with fewer than four shots measured gets only the size check, and the answer can be that nothing needs it.
- It names the tool (only among those you have a key for), the factor, and the published price where the provider publishes one; it adds them up and counts the rest as priced when you start. It sends nothing, costs nothing, is given no keys, and hands each shot to the existing upscale sheet, which shows the price and waits for your click.
- It also checks that the original of every earlier upscale is still there, so **undo** is known to work. Upscales were already added beside the original rather than over it.

## 1.130.0 (2026-12-18) preview build

- **OpenTimelineIO.** Under **Edit it further**, **Timeline files (OTIO)** writes the film as OpenTimelineIO, an open published format: one file for the finished film and one for the shots in place, with the sound tracks and the song's markers. Each file is read back after it is written, and the result is shown.
- **Portable package.** **Portable package** copies the media into a new folder with the timelines (paths relative to it), the cuts (.edl), captions, markers and a manifest with the size and SHA-256 of every file. It says how much it will copy and waits for a click, never overwrites a folder, and checks the copy. The folder can be moved to another computer.
- **A check that reads files back.** Finds missing media, a clip longer than its source, overlapping clips, mixed frame rates, a damaged copy. It also reads the Final Cut XML the app already writes.
- **Tried for real in DaVinci Resolve 21.2.1 Studio:** both OTIO files and the portable folder imported with the right cut points (36 and 24 frames at 24 fps), sound, media online after the original files were gone, and the markers in the right place with their colours. Resolve silently refuses a `file://` address on Windows, so the files use plain paths. Not tried in Premiere Pro (not installed here) or After Effects (its program file could not be found here); see `docs/EDITOR_BRIDGE.md`.

## 1.129.0 (2026-12-18) preview build

- **Video Director.** In **Model plans**, a new fold judges every shot against what its video model is documented to take: the longest take, how many reference pictures, an end picture, your film's shape. It names what the model in use would leave out (for example the three reference pictures a model that takes none would not see), says which connected model fits better, and shows the price with where the figure comes from. It only advises: your model is never switched, and nothing is rendered or charged.
- **What providers document.** `analysis/pulseframe_analysis/video_capabilities.json` holds what each provider's own pages say, with the page and the date it was read. Nothing in it counts as proven: a model is marked verified only by a real render.
- **Kling 4.5 Preview** is added on fal and Kie, marked as a provider preview. It shows in the model picker but no plan ever chooses it for you. It takes a first and a last picture and takes no reference pictures. It has not been rendered here yet.
- **Not connected, and said so.** Meta's Muse Video 2 (up to 20 reference pictures, 21:9 natively, continuing a clip) and RunningHub are listed apart with what they would do better. They need their own key in Settings and their own request path, which this version does not add, so nothing can render with them.
- HappyHorse 1.1 on fal was read against fal's page (3 to 15 seconds, a first picture only, no reference pictures). A Kie page for it could not be found.

## 1.128.0 (2026-12-18) preview build

- **Visual DNA.** At the top of **Art style**, a new fold gathers what makes the film look like itself, read from what the project already holds: the look and style rules, the picture model, the people and their reference pictures (and whether those were drawn in the film's look), wardrobe, props and places, and the measured keyframe scores. It lists what is set and what is missing, each with the next step. It opens by itself when something needs a look, and changes nothing.
- **Drift findings in the Supervisor.** Three free checks, read from what is already on disk (no AI calls, nothing sent): a keyframe whose style score is under the threshold (with a fix on request), an approved keyframe made with a different picture model from the film's, and a person in shots who has no reference picture. They only flag: you accept or ignore, and a fix is a normal queued request with the price shown and the picture-model lock applied. A shot you allowed another model for is shown as a note, not a problem.

## 1.127.0 (2026-12-18) preview build

- **Picture look lock.** In Plan & budget, a new fold keeps every picture (keyframes, hand fixes, asset sheets) on ONE model, so a character is drawn the same way throughout. **Locked** (the default) holds to the model you pinned, or else the one that has made most of the project's pictures; **Controlled flexibility** adds models you list; **Adaptive** allows any. A request for another model is refused before it is sent or charged, and says how to allow it. You can allow another model for one shot, scene or asset; those exceptions are listed and can be stopped. Overnight and other background runs follow the lock too. It only refuses: it never switches a model or spends money by itself. Video models are not affected.
- **Generation history.** Under the lock: every request in order, with the model, which part of the app asked (you, overnight, a cheaper retry, the Supervisor...), whether it changed model from the shot's last request, and a warning when the same shot and model were made twice within minutes (a possible double charge). Projects from earlier versions show "not recorded" for who asked.

## 1.126.0 (2026-12-18) preview build

- **Quality, sound and where it is going.** Export has a new fold with four qualities: **Small**, **Medium**, **Large** (the film as it was made, not encoded again) and **Master** (ProRes 422 HQ with 24-bit lossless sound, in a .mov). It writes the extra file beside the film and never replaces anything. Nothing changes unless you choose one.
- **Your music is protected.** The sound is its own choice (AAC 128, 192, 256, 320 or lossless) and never depends on the picture's size or quality. Compressed copies are made from the soundtrack itself, not from the film's AAC. Nothing levels, compresses or limits the music. The soundtrack mix is now saved at 24 bits.
- **Made for.** Pick YouTube, Shorts, TikTok, Reels, Instagram feed, Facebook, cinematic widescreen, presentation or professional post: it sets the frame shape and quality, and says to check the site's current rules.
- **Crop or keep the whole picture.** For a shape that is not your film's own, choose to crop (and slide the crop left or right) or keep the whole picture over a blurred copy.
- The sheet shows what the file will be (codec, sound, container, size, a rough weight) before you press Export, and what was really made after.
- A written audit and roadmap for the wider upgrade is in `docs/UPGRADE_AUDIT.md`.

## 1.125.0 (2026-12-17) preview build

- **A much smaller .pulse file.** Save as one file now asks: "Only what the film uses" (the takes in the film, every picture and sound, your settings) or "Everything". It shows both sizes first. On a real project: 2.4 GB instead of 6.4 GB, with the same take in every shot.
- **The export check no longer raises false alarms under cutaways.** It was comparing a shot with whatever cutaway or title card was on top of it.
- **Export keeps its button in view**, however long the list of shapes.
- **Settings puts fal.ai first** and says plainly that Kie.ai is cheaper but fails more often.
- The guide gains pictures and steps for moving a project to another computer, picture detail, and sending to an editor.

## 1.124.0 (2026-12-17) preview build

- **Picture detail.** A 1K / 2K / 4K switch where keyframes are made, with the price beside it, "Use for every picture", and "Remake sharper". Nano Banana Pro now defaults to 2K, which costs the same as 1K.
- **4K is no longer asked for behind your back.** Picture models that offer 1K, 2K and 4K as a "resolution" were always sent 4K, whatever the Quality setting.
- **The keyframe price follows your settings.** Before, changing a setting beside the button did not change the price shown.
- **Saved versions list in order** even when two are saved within a few thousandths of a second.
- **The editor buttons stay after an export.** Open Export again and "Your last film" is at the top, with Show in folder and Send to Premiere Pro, DaVinci Resolve or After Effects. The command palette (Ctrl+K) has the same "Send to…" action.
- **A film saved to your own folder can be sent to an editor.** Before, only films in the project's exports folder were accepted.
- **Lip sync hears the words, not the music around them.** The audio sent for lip sync is silent outside the lyric lines, so mouths no longer follow a choir or instruments between lines; a shot with no line in it gets silence (a song with no timed lyrics is sent as it is). The price sheet says which shots get silence, and warns when the song has no separate voice track, because then instruments under the words still reach the mouth.
- **A take's trim window stays with its own footage.** Approving a new lip-synced or brought-in take clears the window, so it starts at the shot's start.
- **fal lip sync shows a price** when fal bills by the minute.
- **Long Kling prompts** are held to 2500 characters when the model states no limit.
- **Too-big Topaz upscales** are refused before anything is uploaded (4096 on the long side).

## 1.123.0 (2026-12-15) preview build

- **Messages are kept.** The notification centre has an "Earlier" list (newest first, up to twenty, this session only, with Clear) of what the pop-up messages said: a direction that stopped, a song that could not play, a note about your media. Pressing OK on a pop-up no longer loses it. The pop-ups themselves are unchanged. Not included: the warnings inside the inspector (shot notes, look changes) stay where they are, next to the shot they are about.
- **A calmer command palette.** With nothing typed, the palette (Ctrl+Shift+P) is grouped by what the commands are for (Ask and direct, Make and render, Check and review, Story and cast, Edit and finish, View and layout, App), and the ones you used last come first under "Recent". Once you type, it is one list ranked by match, each row tagged with its group. Every command is still there and nothing was renamed; a command that is not in a group is shown with App rather than hidden.
- **The inspector says where you are.** A line at the top of the inspector shows Project › Scene › Shot (or Project › Section for a song section). "Project" takes you back to the project page, and arrows step to the previous or next shot (with "4/23"), so you can go through the film without going back to the timeline. Nothing else in the inspector moved. Not included: a separate inspector for a cast member or a media asset (those still open their own sheets).
- **Notification centre.** An Alerts button on the left rail (with a count) and "Notifications" in the command palette open one list of what needs you: failed renders (with the first reason), shots the review wants you to look at, keyframes that failed their check, shots with plan notes, what the free look check found, and keyframes waiting for approval. Each line says what and where, and its button opens the place that deals with it. It is built from what the Studio already knows, so it makes no new calls and changes nothing by itself. The existing warning dots and banners are unchanged.
- **Workspaces.** A new menu in the top bar (and the command palette) arranges the panels in one click: Studio (balanced), Cinema (inspector away, timeline low), Editing (side panels away, full timeline) and Director (inspector open, Director Mode). You can save your own layouts by name (up to eight). A workspace only opens and closes panels; the project is the same in every one, and only Director changes the mode. The inspector now stays open or away between sessions. The menu icon steps aside on narrow windows and beside the docked assistant so the top bar still fits.
- **Timeline density.** A new menu beside Fit chooses what the timeline shows: Compact (song sections, music, shots), Standard (adds lyrics, spoken lines and transitions) or Professional (every track, including overlays; the default, so nothing you have disappears). Single tracks can be switched on or off from the same menu and the choice is remembered for each project. Compact is still Ctrl+Shift+J. Maximize gives the timeline most of the window until you restore it. The zoom buttons zoom around the playhead. The timeline's scroll area can now be reached and scrolled with the keyboard. Hiding a track only hides its row; the shots are always shown and nothing is deleted.
- **Acting redesign.** Each of the five acting styles is a picture card with its size meter (Restrained 1, Natural 2, Expressive 3, Dramatic 4, Energetic 5), and no card shows as chosen until you pick one. Overrides, Emotional arc and Signature gestures are tabs; the arc and gestures are read when first opened and keep unsaved edits while you switch. Each character and scene row says Inherited or Your override, with a one-click reset, and Saved appears only after the engine confirms. Music energy (Automatic, Maximum, Off), the priority order and the engine are unchanged. The pictures are illustrative only and never reach a model.
- **Calmer Studio.** The nine-step progress row is one line (the stage and the next step); click it for every step, and it remembers your choice. Ask the Director is a quiet icon in the top bar (Ctrl+K and the Actions menu still open it). The Materials list folds away when nothing is missing. When nothing is playing and no shot is under the playhead, the viewer shows the selected shot's keyframe or still, labelled as a preview, instead of black; a playing film is never replaced. Nothing was removed.
- **Scene direction redesign.** The scene list searches and filters by how a scene is played, and shows a picture beside each scene when the project already has a keyframe for it (nothing is generated). The chosen scene has a header with its time span and arrows to the previous and next scene, meters with icons, five approach cards with room for a picture (an icon until the pictures are added), and a footer with the song's tempo, the scene's section and the mood. The engine reading now also returns the song and each scene's section. Your choices, saving and "Use these in the acting" work as before.

- **Direction Library redesign.** The library is now a picture-led workspace: region tabs, filters for mood, genre, visual style and energy, grid or list, eight to a page with page buttons, a live count, and a panel with the director's brief (camera, lighting, editing, movement, design) and the colour palette. Each direction shows a 16:9 cinematic picture (30 of the 31 built-in directions; Country and Sky is held back until a cultural review, and your own directions show their palette), a slim palette strip, and a larger picture in the panel, marked as an illustrative concept, never a reference. Apply this direction does what Use this direction did, and Save to my library keeps an editable copy of a built-in direction. Nothing about how directions are matched, applied or saved has changed.
- **New and cheap models now also finds the newest Kling and Magi.** When fal.ai or Kie.ai list a later Kling than the one PULSEFRAME uses (for example Kling 4.0 or 4.5 Preview) or a Magi model, it appears in the list with a Newer version and a Flagship tag, new ones first. Choosing one only sets it as the project's video model; it renders nothing, the price is shown before any render, and PULSEFRAME's built-in Kling is never switched for you. Kling avatar, lip-sync and effects models and text-only models are left out. Magi is not built in because it has no real test render yet.
## 1.120.3 (2026-12-15) preview build

- **Bronze sculpture pictures for the 88 moves that only had a simple mannequin.** Every move except the four ceremonial ones now has a bronze illustration, all marked Illustrative. They are drafts no dancer has checked, never sent to any model, and not a movement reference. Some are cropped from larger sheets (358 px) and shown at 384 px, so they are slightly soft. The picture tags are a little larger.

## 1.120.2 (2026-12-15) preview build

- **Filter the Dance Studio moves** by energy (gentle, medium, lively, high energy) and by whether they suit one dancer or a group. The filters only change the list and the count; they never change which traditions the design uses.

## 1.120.1 (2026-12-15) preview build

- **Sharper move pictures** in the Dance Studio (the supplied 384 px files), and an at-a-glance list (BPM, energy, solo or group, counts) for the selected move.

## 1.120.0 (2026-12-15) preview build

- **A new Dance Studio.** The traditions are picture cards (all 16), the moves show as a grid or a list with search, and the move you pick opens beside them with how it starts, moves and ends, the tradition's background and any reference clips you attached. The design controls stay at the bottom. The design itself is unchanged: still free, local and instant.
- **A picture for each of the 100 moves**, marked Illustrative or Pose study. They are drafts no dancer has checked, they are never sent to any model, and the four ceremonial moves have none. A move you add or correct never wears a built-in picture.
- **Motion studies** for three moves (Shaku Shaku, Shoulder sway, Disco point): short silent loops that play only when you ask, only for the selected move, and stay off if your system asks for reduced motion. They are not timed to your song.
- A slow older search answer can no longer replace a newer one.

## 1.119.0 (2026-12-15) preview build

- **Import a finished video.** A music video that is already made can be brought in and edited. PULSEFRAME finds where the shots change (hard cuts, dissolves, dips to black), lets you untick a cut that is not one or add one it missed, and makes a project with one shot for each. The video is kept whole, nothing is cut or re-encoded, and a check proves every frame of it is in the project exactly once. Titles, effects and the colour grade of a finished video are part of its picture and stay. Free.
- **Create Director's Cut.** An edit of the whole film from the footage it already has, in a style (sleek, kinetic, cinematic or minimal). The film as it is now is kept first as "Before Director's Cut", the result is kept as a second version, and one press puts the original back. The song and the length never change. What the Director's Review noticed is shown, and its fixes wait in Suggestions. A film brought in as a video keeps its cuts and gets transitions and colour.
- **Talk to the film.** The chat can plan and ask for a Director's Cut (you press Apply), and `missing_shots` lists shots with no take with a price quote; filling them still shows the price and waits for your yes.
- **Send to Premiere Pro, DaVinci Resolve or After Effects from the File menu**, any time, using the newest exported film. The editors now open each shot on the part of its take the film shows (its take window), not at the start of the take.
- **On-screen text and pictures can no longer take an export down.** A damaged, huge or missing picture is left out and named, and the other layers are still drawn. A very long word fits the frame instead of running off it.
- **Faster film check for long takes**, and the last frame of a take read to its very end is no longer held.

## 1.118.3 (2026-12-14) preview build

- **No more flickering on smaller windows.** With a right panel dragged wider than usual, some window sizes made the screen redraw without stopping.
- **The player bar stays in place** on a small window instead of running over the side bar.

## 1.118.2 (2026-12-14) preview build

- **A project that lost its main file can be restored.** If `project.json` is gone (a copy that stopped part way), opening the project now offers to put the missing data files back from its own backups. Nothing that is there is overwritten, and renders that were waiting are not sent.

## 1.118.1 (2026-12-14) preview build

- **Worlds can carry characters.** Tick the characters to keep when you save a world; using it elsewhere adds them (existing same-name characters are left as they are).
- **Quieter tests and updates.** Claude-brain tests skip without `anthropic`, the asset-generation test no longer rewrites `docs/img` unless asked, Dependabot groups minor and patch updates.

## 1.118.0 (2026-12-13) preview build

- **A File menu inside the window.** The File, View and Help bar could go missing, leaving no visible way to save. It is fixed. File also sits next to Actions on wide windows, and at the end of the Actions menu on smaller ones.
- **Lip-sync uploads no longer hang.** A large take is shrunk for the upload, progress is shown, and a stalled upload stops with a reason instead of waiting for ever.
- **An export appears only when it is finished.** The file used to show under its name before cutaways and titles were added.
- **Hidden shots are pointed out.** When a cutaway or title covers most of a shot, you can show the whole take with one click (free).
- **Upscaling shows the list price** before you pay, and suggests fal.ai when Kie fails.
- **A phone copy** can be made with any export.
- **Movement matches the art style** (3D, anime, stop-motion, hand-drawn and others).
- **Worlds.** Save a film's style, rules, palette and colour grade, and use them in the next video.

## 1.117.3 (2026-12-12) preview build

- **Cutaways now go to your editor.** Send to DaVinci Resolve, Premiere Pro and After Effects left out every B-roll cutaway, title and end cards among them. They now sit above the shots, where the film shows them.

## 1.117.2 (2026-12-12) preview build

- **The Video tab keeps your latest model choice.** It could go back to the one you had picked earlier.

## 1.117.1 (2026-12-12) preview build

- **No more doubled lettering in the main player.** A text layer or cutaway changed outside the window stayed on screen as it was before. The player now reads them again when you come back to the window.

## 1.117.0 (2026-12-12) preview build

- **The main player shows your cutaways.** B-roll, including a title card built as a cutaway, used to appear only in Preview and in the exported file. The colour grade still shows in Preview and export.

## 1.116.0 (2026-12-12) preview build

- **Cutaways are colour graded.** The film's grade now goes on B-roll too (it used to stop at the main shots). Each clip has **Use the film's colour grade**, and Colour Studio can grade one cutaway.

## 1.115.0 (2026-12-12) preview build

- **B-roll is easier to find.** **Add B-roll** under the player and **Add B-roll over this shot** on a shot open the B-roll sheet already aimed at that shot.
- **Every cutaway is listed, videos first.** A rendered video that is not on the film yet now appears, can be played there, found by name, and shows where it already sits on the song.
- **The picked video model is remembered** for each project.
- **Export report:** a planned title cover is no longer flagged as a black or frozen picture, and shots whose lip-sync timing could not be checked say why.
- **Fixed:** replacing a title picture file now updates the film.

## 1.114.0 (2026-12-10) preview build

- **Performances follow the music.** A short line built from the song (tempo, how loud the section is, the words being sung) now goes with every video of a performer, so they move and emote with the track. It is never dropped when a model has a short prompt limit. Shots set to Restrained or asking for stillness are left calm. Not yet judged on a real render.
- **Fixed: Run by itself.** Two checks at once could send the same batch twice, and Halt, Pause or Stop pressed during a price check did not stop the send.
- **Fixed: copied projects.** A copied, packaged or restored project no longer keeps Run by itself switched on.
- **Fixed: B-roll with only a picture** exported as a card of words; it now shows the picture with a slow zoom, and the Export Guardian says so.
- Preview build for testing; not merged into main and not released. Windows files are unsigned.

## 1.113.1 (2026-12-10) preview build

- **Upscale is easy to find.** It is now a button under the keyframe, and each shot card in Simple Mode has **Upscale picture…** and **Upscale video…**.

## 1.113.0 (2026-12-10) preview build

- **Simple Mode and Director Mode.** A blue and a yellow switch. In Simple Mode, **Shot cards** takes you from story, cast and models to one card per shot, then pictures, video and export.
- **Claude as an AI brain.** Add your Claude API key and use Claude for planning, direction, the director chat and take review.
- **Topaz with your own key.** Choose the model: upscale, sharpen or remove noise from pictures, and upscale videos (with optional 60 fps), with Topaz's price shown first.
- **B-roll.** Upload your own picture or video, and choose the model, the shape and the motion for each batch.
- **Fixed:** a failed lip-sync no longer marks a shot that has a good video as failed; the lip-sync price estimate now matches what Kie bills; the project title and shot look are no longer cut off in the top bar; shot card thumbnails show.
- Preview build; since merged into main with 1.113. Windows files are unsigned. The Claude and Topaz connections are tested with stand-ins, not yet with a real key.

## 1.112.1 (2026-12-10) preview build

- **B-roll is easier to find.** A B-roll button on the timeline, and B-roll in the + Add menu.
- **Place from the pictures.** Every picture in the B-roll sheet has a button that puts it on the film at the playhead.
- **Production run:** new work goes to the project's chosen service, else Kie, instead of the first service on the list.
- The B-roll video note quotes fal's rate only when the video service is fal.
- Preview build; since merged into main with 1.113. Windows files are unsigned.

## 1.112.0 (2026-12-09) preview build

- **B-roll tracks.** the command palette (Ctrl+Shift+P) > B-roll: direct a cutaway shot, make it like any shot (price shown first), then place, move, trim, split, fade and layer it over your film on up to seven B-roll tracks. Hiding a picture never silences it, and the song is never cut. Old projects are untouched until you add B-roll.
- **Pictures and videos from the B-roll sheet.** Make the pictures for cutaways (price first), see them in a gallery with **Check again (no charge)**, then tick the ones worth animating and **Make videos**: each picture becomes the shot's keyframe, the price sheet shows, and nothing is sent until you confirm. The sheet also states the provider's listed rate when the app has no price for a model. Price sheets now open above the panel, so they are never hidden by scrolling.
- **Run by itself (pictures only, off by default).** In the Production run sheet you can let a few batches of pictures go on their own after you have approved the first batch yourself: set a daily limit, a number of batches and hours, and type RUN BY ITSELF. It stays inside your agreement, never retries, shows what it has used, and turns itself off at the first failure, unknown price, edit or expiry. Halt now stops it. It only advances while the sheet is open. Videos always wait for you.
- **Agent tools** for B-roll, the timeline and a coverage plan (a brief, how lyrics are read, and what covers each stretch of the song), as proposals you apply.
- **Production agreement and budget ledger.** A signed agreement (cap, batch limit, retries, allowed services, margin) and money reserved before work is queued, safe against two callers taking the last dollar.
- **Production run.** the command palette (Ctrl+Shift+P) > Production run: a restart-safe record of what is left to make and one reviewed batch at a time. It queues and charges nothing by itself.
- **Fixes found while testing (more):** B-roll shots are now found by the job runner and the picture check (they failed with "Shot not found" or, after billing, with an uncaught exit); a provider error that arrives as a list no longer leaves a job stuck.
- **Fixes found while testing:** two exports in the same minute with the default name no longer replace each other (a number is added); the Export Guardian now reports B-roll clips with no take or no shot; a damaged timeline is refused instead of read as empty.
- Preview build; since merged into main with 1.113. Not published as a release.

## 1.111.1 (2026-12-08)

- The price badge on a button stays on one line in a narrow panel.

## 1.111.0 (2026-12-08)

- Nano Banana 3 tools on a keyframe (Google): change only the area you box, split the picture into layers, or make a layered SVG from words. Each asks with the price first; your keyframe is replaced only when you press Use.
- Nano Banana 3 is also an upscaler for keyframes: up to 4K, or 8K from a picture that is already 2K.

## 1.110.0 (2026-12-08)

- Nano Banana 3. With Google: sizes up to 8K, wide and tall shapes, a transparent background, thinking level, and the price shown for each size. With fal: pick it from the list (press Refresh list). Kie has not published it yet.
- Not included yet: mask editing, splitting a picture into layers, layered SVG and Google's upscaling.
- Narrow inspector: long model names wrap, and labels and the look button are no longer squeezed or cut off.
- A copied or moved project folder no longer sends the renders that were waiting in it.
- No action saves over a damaged project file.

## 1.109.1 (2026-12-08)

- Retry, Try again and Send again now show the price and ask before sending, because each is a new paid render.
- Restoring a backup keeps the record of paid renders and never sends a waiting one again.
- Opening a .pulse project never sends renders that were waiting inside it. A package that cannot be opened leaves nothing behind.
- A damaged or locked project file is no longer written over. The app says which file and asks you to restore.
- A second renderer no longer marks a send that is still running as uncertain.

## 1.109.0 (2026-12-08)

- Left rail: every group has the gold dot that shows it opens a menu; the step the film is at is underlined.
- Changed pictures (under Shots, or the command palette): one list of every reference with a newer picture and the shots still holding the earlier one, with a way to choose which to move. Free.

## 1.108.0 (2026-12-08)

- Studio: the left rail is narrow and steady. Plan, Cast, Shots and Finish open their tools in a labelled menu beside it; Escape, a click elsewhere or choosing a tool closes it.

## 1.107.0 (2026-12-08)

- Home: carry on with your last project beside **Start something new**, with the other actions below, in one window.
- Home: project cards show the first approved keyframe, or a waveform until there is one.
- Home: projects with the same name show their folders.

## 1.106.0 (2026-12-08)

- Reference pack: add a single expression, vocal or pose panel to shot references; compare a panel with its master; stop waiting panels; contact sheets are labelled.
- A changed master, look or proportions marks panels and takes as from an earlier design, and a changed picture or price needs a new confirmation before anything is queued.
- Compare models shows what each model will be sent, and checks again before queuing.
- Watch my film: editing the part to send cancels the old quote.

## 1.105.1 (2026-12-08)

- Reference pack: **Use in shots** says when approved shots still use an earlier picture, and lets you choose which to move.
- Reference pack: expression, vocal and detail panels no longer ask for a new body shape, which could give a full-length figure.
- Reference pack: with changed proportions, a head panel is suggested for identity.
- Shots using an earlier picture: **Select all**.

## 1.105.0 (2026-12-08)

- Reference pack: **Use in shots** gives your shots an identity, a face and a full-length picture from the panels you approved, and can put the earlier pictures back.
- Mac: a Windows drive path in a project is refused.

## 1.104.0 (2026-12-07)

- Updates can be installed from inside the app (once the owner's update key is set up). A daily check is on unless switched off.
- A privacy page says what leaves your computer, and where to report a problem.

## 1.103.1 (2026-12-07)

- Long films are quicker: on a 600-shot test film the shot list loads in 2.2 s instead of 5.3 s, and the acting overview in 3.8 s instead of 7.5 s.
- The guide's pictures show the current layout.

## 1.103.0 (2026-12-07)

- The inspector stands the full height of the window, so far more of a shot is visible; the top bar no longer overlaps it.
- Simple mode is simpler: the specialist tools wait behind **More**, Compose is a Director Mode tab, and the Video tab folds its extras away.
- Finished takes are at the top of the Video tab.
- The timeline starts compact on a short screen.

## 1.102.0 (2026-12-07)

- Rough animation: **Describe its camera move** writes the move into the prompt, for models that take no video.

## 1.101.1 (2026-12-07)

- Side by side: a missing or damaged take no longer stops the other clips from starting again.

## 1.101.0 (2026-12-07)

- Compare models: render one shot on two to four models, with each price and the total shown first, then watch the takes side by side.

## 1.100.1 (2026-12-07)

- Only one rail group can be open, even with choices saved by an earlier version.

## 1.100.0 (2026-12-07)

- A calmer top: finished steps shrink to a tick, and the amount spent shows once.
- The left rail opens one group of tools at a time.
- Press `\` to hide both side panels, and again to bring them back.

## 1.99.1 (2026-12-07)

- **Try the free sample project** stopped with "list index out of range". It now opens.
- A song with lyrics of which not one line could be heard no longer stops the analysis; the sections found from the music are kept.

## 1.99.0 (2026-12-07)

- **One-row model picker**: the chosen model on one line; click for a search box, recommended models first, and a **takes video** mark with a filter.
- **Ask the director starts folded.** Open it from the tab at the right edge; the app remembers if you leave it open.

## 1.98.1 (2026-12-07)

- The reference pictures in the Project panel can be folded away; the app remembers it.

## 1.98.0 (2026-12-07)

- Rough animation as video reference: Wan 3.0 would have been sent the keyframe as a first frame beside the video, which its rules forbid; it now goes as a reference picture. Wan 2.7 reference-to-video and fal's Kling "video-to-video/reference" models are recognised.
- Kling 4 and Wan are told about the video by the name they expect (`@video_1`, `Video1`).
- When the chosen model takes no video (Kling 3.0, for example), the message names the one in its family that does.

## 1.97.1 (2026-12-07)

- Kie.ai could fail a Happy Wan render with "File fetch failed" when reference pictures had spaces in their names. Files now go up under names without spaces.
- Two files with the same name (every rough animation is `video.mp4`) no longer replace each other at Kie.
- A render that sends a rough animation now keeps its estimated price in the job history.

## 1.97.0 (2026-12-07)

- **Send the rough animation to the model**: per shot, choose planning only (default), its chosen frames or the video. The Video tab shows what goes; a model that cannot take it is refused before anything is queued.
- **Compare with a take**: the rough animation beside a finished take. No automatic comparison is run, and it says so.
- The price on the Render button and its confirmation now follows the resolution and length you chose, and includes the seconds of a video sent to Happy Wan.

## 1.96.0 (2026-12-07)

- **Blender add-on** (`blender/pulseframe_shotbridge.py`): pick the camera and range, tag objects, and export a `.shotbridge` package with a preview, the camera on every frame and your markers as cues. A range with a camera cut is refused. Tested on Blender 5.2 only.
- Happy Wan on Kie.ai now shows its list price before you render. Choose resolution and length first: left alone, it is 1080p at the shot's length.

## 1.95.1 (2026-12-07)

- The fal.ai model list no longer comes up empty when fal refuses the saved key for listing, and a list that cannot be loaded says why instead of staying on Loading models.
- The two Happy Wan models on fal.ai are named apart (image to video, reference to video).

## 1.95.0 (2026-12-07)

- **Happy Wan** (and Happy Wan Prime) on Kie.ai and fal.ai: listed and recommended. No real render with it has been made yet.
- Model lists are asked for again after six hours, and the saved list is used if a service cannot be reached. With your key, new OpenAI and Google picture and video models appear, and new ElevenLabs voice models after you browse ElevenLabs voices.

## 1.94.0 (2026-12-07)

- **Rehearse with the song**: play a shot's rough animation on the song's clock, with lyrics, cues and chosen frames, and see what does not line up. Free, and nothing in the project changes.
- A character Overview now says where expression, pose, vocal and detail sheets are (the Reference pack tab). The master picture preview in that tab is no longer cut off.
- The Reference pack now shows how many panels are being made, ready, failed and approved, with a progress bar, and opens a sheet that has something to review.
- The guide covers the Reference pack, rough animations and rehearsal, with screenshots.

## 1.93.0 (2026-12-07)

- A shot can have a rough animation: a `.shotbridge` package or a plain video (select a shot, **Rough animation**). It is checked and shown before attaching, objects can be linked to library assets, earlier versions are kept, and takes made before the version in use are counted. Free; it is not sent to any model. The Blender add-on is not built yet.

## 1.92.0 (2026-12-07)

- **Character reference pack** (Asset studio, any character, Reference pack tab): turnaround (5), expressions (8), poses (6), vocal performance (8) and details (6), together or one at a time.
- You approve a master picture first. You say whether it shows only that character (if not, cut them out) and what it shows; unseen parts are listed and the proposed design needs your approval.
- The character keeps their look and art style unless you ask for a change. The price is shown first; each panel is generated, approved or retried by itself; approved panels can be put on a sheet on your computer.
- Approved panels are kept with the character. They are not yet sent to shots, and the character's own pictures are not changed.

## 1.91.1 (2026-12-07)

- Character sheets now start on Nano Banana Pro and are asked for at 2K (it costs more per picture; the price is shown first and the model can be changed).
- Saved proportions lead the request, and "match the character sheet" sentences in the look notes are left out while they apply.
- Results in the Asset studio are shown larger.

## 1.91.0 (2026-12-07)

- Includes the two sections below (recovery and draft safety; asset stylization and candidate review).
- Layer export reads its filter graph with `-/filter_complex`, so it also works with FFmpeg 8 and newer.
- A frames answer without the shot now shows a message instead of failing; late answers for another shot are dropped.
- Dependencies: serde_json 1.0.157, filelock 4.3.0, av 18.1.1 and five other Rust packages that were flagged or withdrawn.
- The engine tests are offline: outside connections are refused and saved keys cannot be read.

## Unreleased — asset stylization and candidate review

- Asset generation now carries the project's art style and the character's saved body/face proportions into requests made from descriptions, imported specs, restyles and reference views. The description form has explicit opt-outs and a character-sheet/single-picture layout choice.
- Reference guidance reaches the image model's prompt, with target style/proportions taking precedence over the old sheet's rendering/anatomy. Missing references and models that cannot accept them are refused rather than silently generating without identity input.
- Proportions offers Save & generate a candidate, leading to the priced generation form without buying anything. Saving alone still redraws nothing.
- Generated results open the original file in a full-size viewer with pixel dimensions, fit/actual-pixel modes and keyboard dismissal. Redraw/view results and Use all are limited to the selected assets; model-estimate failures show a useful reason.

## Unreleased — recovery and draft-safety audit fixes

- Backup restore validates and stages the snapshot, removes later root state files (so an old production plan does not leave a newer directed plan active), and rolls back if replacement fails. Media stays untouched and the pre-restore backup remains available.
- Re-saving a `.pulse` inside its project no longer includes the previous destination or partial archive.
- Project locks serialize threads as well as processes while preserving same-thread nested calls.
- Leaving unsaved proportions or voice assignments asks before discarding. Editing and dismissal are blocked while their saves are in flight.
- The chat missing-reason regression uses a deterministic price fixture rather than the live Kie catalogue; a separate test preserves refusal for unavailable models. No paid-action guard was relaxed.

## 1.90.0 (2026-12-06)

- The Proportions sliders are redone as one tidy list: a Starting point card (starting point, stylization, rounded to angular), then Body and Face, each row the same four parts in the same four places (picture, name, slider, value) so nothing is out of line whether or not it has a picture. Numbers are in plain words (7.5 heads tall, 1 eye width, 50%, Neutral, Angular 40), a small mark on each track shows the Natural value, a control that has moved shows a button to put it back, and the less used controls fold away inside Body and Face. In a narrow panel each slider takes its own line below its name.

## 1.89.0 (2026-12-06)

- Voices: every lyric line with a time now shows the shape of its sound and a play button, and the selected line has a larger shape and Hear this line, so you can hear a line before giving it a person. It plays that stretch from the singing voice alone when it has been separated from the song, otherwise from the whole song, and says which. Free and local: it only reads the song file.

## 1.88.0 (2026-12-06)

- Shape traits are redone with the supplied pictures: 44 picture cards in three groups (Whole body, Body parts, Face & features) with a search across all of them, a strength for traits you switch on, and a Target summary listing what is on, counting changes not yet saved, with Reset to saved and Turn all off. Switching, searching and opening change no value; a trait that pulls against one that is on replaces it and says so. The older whole-body row pictures are gone from the app.
- Plainer words: "provider" is "service" on screen, and Review uses the same Fix first / Worth a look as Check my video.

## 1.87.0 (2026-12-06)

- New: **Watch my film** (Finish group on the rail, or the command palette). Pick a part of the film (up to two minutes) and an AI, Google Gemini with your own key, watches a small preview of it with its sound and writes notes by time: what looks or sounds wrong, cuts that feel off, what works. The sheet says who gets what, what is kept and the estimated price before anything is sent, and nothing is sent until you press the main button. The notes are words only and nothing in your film changes; each names its shots. Design and limits: docs/WATCH_MY_FILM_PLAN.md.

## 1.86.0 (2026-12-06)

- Check my video, Review and Continuity now share one list layout: the title with one sentence of what was found, the screen's buttons and Close at the top, a dim line of what it is, the list (groups with a count, rows with a dot for how urgent, the shots each is about as buttons, the thing to do), an empty state that says what was checked, and a foot with the main button last. Continuity now says in one line how many problems it found, and its problems look like the other two screens' rows. Nothing any of them does has changed.

## 1.85.1 (2026-12-06)

- More of the Proportions presets show your pictures, only where the picture is the same idea: the starting points Large-headed (Big head), Long-limbed (Long limbs), Compact (Stocky) and Elongated (Runway model), and the Fashion-tall trait (Runway model). Natural, Angular, Rounded, Custom, Child proportions, Heavy-set and the rest of the body-part and face presets have no supplied picture and show none; none is borrowed from a different shape.

## 1.85.0 (2026-12-06)

- The Proportions tab has a Character types section: eight cards (Cartoon villain, Brute, Imp, Gentle giant, Runway model, Sidekick, Gaunt noir, Elder) with the supplied sculptural pictures, each turning on the shape traits it stands for and off again, as a draft until you press Save. The six whole-body shape traits show their pictures too. The pictures are decoration only: not saved with a project and never sent to a model; each is matched to the engine's own preset by an explicit table.

## 1.84.0 (2026-12-06)

- The Studio's left rail is four groups: Plan, Cast, Shots and Finish. Every tool is in one group, always the same one; the group the film is at is unfolded and has a small gold dot, and a group you fold or unfold stays as you leave it. This replaces the changing list of tools plus the More fold. The guide, its rail picture and the tests are updated.
- The Proportions tab now has the supplied proportion art: an Illustration that follows the control you move (with an Illustration or Diagram choice, the diagram drawn from the numbers one tab away) and small pictures beside the controls. It is decoration only: it says it is not drawn from your numbers, is not saved with a project and is never sent to a model.

## 1.83.1 (2026-12-06)

- Security review of the assistant's files and pictures (offline). Fixed: an odd picture number from the AI brain (such as a superscript 2) stopped the whole chat turn with an engine error; it is now refused plainly. A stored suggestion is checked again when you press Apply (the tool must exist and its settings must fit), so a damaged or edited suggestions file is refused instead of run. Tests added for both.

## 1.83.0 (2026-12-05)

- Edit my film: a reviewed editing pass over the whole film in a style you choose (Sleek, Kinetic, Cinematic, Minimal). It moves cuts onto the beat, picks transitions from the song's sections, shows more of the takes and matches colour, then waits for your tick and Apply as one undo step. Free, made by rules on this computer, and the assistant can only suggest it.

## 1.82.1 (2026-12-05)

- Ask the director now knows the format and allowed values of every tool setting, so changes such as take windows and transitions are no longer refused because it guessed wrong.

## 1.82.0 (2026-12-05)

- Ask the director accepts pictures (PNG, JPG, WebP). It can suggest using one for a character, set, prop or wardrobe, or as a shot's start or end picture; nothing changes until you press Apply. Pictures are saved without camera or location details.

## 1.81.0 (2026-12-05)

- Ask the director accepts text files (TXT, MD, LRC): Add file or drop them on the panel. Nothing is sent until Send, what is in a file is treated as information and never as instructions, and a message with a file can only suggest changes.
- A suggestion to give the Director a note now shows the note's words.

## 1.80.0 (2026-12-05)

- The notes above the player are now one What's next area that shows one thing at a time. While Ask the director is open it sits at the top of the panel.

## 1.79.1 (2026-12-05)

- The assistant no longer writes a suggestion's internal code, and asked for a render without a model it uses the one the shot's take was made with instead of asking.
- A suggestion you have answered no longer reads as waiting, and a director style suggestion shows the name.

## 1.79.0 (2026-12-05)

- Ask the director is now a panel docked at the right of the studio, instead of a window you open and close. Suggestions are answered in the conversation, including those from a connected program.
- The conversation is saved with the project until you clear it, and is left out of project packages.
- A line under the message box says where your message goes.
- The assistant is no longer given your render or voice keys.

## 1.78.0 (2026-12-05)

- Redesigned Voices, Shot integrity and Scene direction: a list beside the thing selected, with search, filters and (in Voices) assigning several lines at once.
- The two notes above the player can be closed.
- The Asset studio has Create an image on each asset, and says when no pictures are missing.
- Agent suggestions says where to talk to a connected AI program, and opens the director chat.
- Fixed: edits made while an AI or slow step was running could be written over when it finished. Each now re-reads before saving. If you change the cast or world while the AI revises it, your changes are kept and the revision is not saved; shots planned from an older design are marked out of date.
- Fixed: other changes made at the same moment (text layers, looks, captions, camera, grading, show, voices, plan edits and more) could undo each other; they now take turns. In a test, 10 layers added at once used to leave 3.

## 1.77.0 (2026-12-05)

- Fixed: the Proportions tab shared style names with the prompt panel, which drew a stray line above it and could restyle it.
- The guide has pictures of the Proportions tab, the rehearsal's shot direction and the review evidence.
- Fixed: assets saved at the same moment could undo each other; asset, acting and performance saves now take turns.
- Fixed: a damaged project.json was replaced by an empty one when the library was opened. It is now left alone with a plain message, and any damaged settings file is copied aside before something saves over it.
- Faster on large projects: on a 600-shot test the direction overview went from 52 s to 6 s and the whole-song rehearsal from 53 s to 9 s.

## 1.76.0 (2026-12-05)

- Rehearsal shows what each shot is directed to do, who decided each value, and what nobody has given. The reviewer is told the same decided values.
- Review says what was and was not checked, and each picture finding shows when it was seen, what had been asked and how sure the checker is. The same number of frames is looked at, placed just after planned changes of action.

## 1.75.0 (2026-12-05)

- Characters have a **Proportions** tab: set body and face proportions apart from the art style. Their words go into that character's reference pictures, keyframes and video prompts.

## 1.74.0 (2026-12-05)

- The video panel says which model is recommended for the shot and why, with **Use it**. The price is still shown and confirmed before anything is sent.
- **Model plans** keep the picture model the film's stills were made with, and warn when shots send more pictures than it takes.

## 1.73.0 (2026-12-05)

- **Cut out a part** can save the cut as the asset's own main picture, or as another picture of it, as well as a new asset.

## 1.72.0 (2026-12-05)

- A shot with a character, where neither it nor its scene names a set or prop, is no longer sent every one in the library; the character's own picture is no longer crowded out. Add the set to the shot or scene to send it.
- **Cut out a part**: draw a box on any asset picture, such as a reference board, and make that part a new asset. Free; the original is not changed.

## 1.71.0 (2026-12-05)

- Under **What each picture is for**, a picture can be marked **Reference board**: the model is told not to copy its panels or text, and a video that starts from an approved keyframe is not sent it.

## 1.70.0 (2026-12-04)

- Asset studio: one **Import** button for your own pictures and ProducerOne packages, with a preview where you choose what comes in.
- **Merge a duplicate** asset into the one you keep.

## 1.69.0 (2026-12-04)

- The price window names singing shots that are going to a model that cannot hear the song, before you pay.
- New project setting **Failed keyframe**: make a still that fails its AI check again once (billed again, as before), or keep it and be told.

## 1.68.3 (2026-12-04)

- **Lip-sync this take showed an empty price box.** It now shows the estimate, or says plainly that there is no price yet, before you confirm.

## 1.68.2 (2026-12-04)

- Pricing what is left to render is given only the fal, Kie, OpenAI and Google keys, not every saved key.
- A very long paste in the lyrics is matched without using a large amount of memory.

## 1.68.1 (2026-12-04)

- **Kie video prices now follow clip length.** A shot longer than the short clip is billed more; the estimate and the budget limit now count that.
- The price window for keyframes says that a still failing the AI check is made again once and billed again.
- A shot that names no set or prop is sent only what its scene names, not every sheet in the film.
- Scripts: PDFs with one word per line are read, labels sharing a line are split, and a cast or set name inside another word is no longer matched.
- Lyrics: repeated choruses are timed in order. The new project steps show every section tag.
- The cards in Plan & budget no longer ask for a key you have already added.

## 1.68.0 (2026-12-04)

- An asset's own page now has the writing helper, reference pictures and shape choice, and **Refine** on a result makes a new one from it.

## 1.67.0 (2026-12-04)

- The Create asset window now does the whole job: description, a writing helper, up to three reference pictures, picture shape, provider and image model, with the price confirmed before anything is sent.
- Every art style card in Look now shows a preview picture of the same scene in that style. The pictures are for choosing only and are never sent to a model.

## 1.66.0 (2026-12-04)

- **Describe an asset and generate it** on its own page in the Asset studio. You see the price and confirm before anything is sent; results appear there, and one replaces the main picture only when you press **Use this**. Views and added pictures stay.
- **Bigger pictures:** assets show as large cards (or a list), and the main picture stays in view on every tab.
- **Delete assets** from their card or page, or select several. You are told which shots use them, and you can undo.
- **Create asset** is now a dialog that says what it is waiting for.

## 1.65.0 (2026-12-04)

- **The Asset studio has a new layout:** search and filter the list, a large main picture with zoom and full screen, tabs for views, versions and details, and the shots that use an asset grouped by scene, beside its locked and flexible rules.

- **A packed project (.pulse) no longer carries your folder paths** to the song and package it came from, only their file names. After saving one, you are told about anything it uses that is not inside it, such as an installed font.
- **Import from ProducerOne:** approved, current pictures go to the reference library, from the home screen or, for an open project, from the Asset studio (**Update from ProducerOne**). Importing again adds a new version, and approved shots keep theirs. Anything left out is listed with the reason. Free; nothing is rendered. Needs a package exported by a ProducerOne that lists its pictures.

## 1.64.0 (2026-12-04)

- **Views, one at a time:** make front, three-quarter, side, back and face pictures of a character (fewer for outfits and props), each shown the main picture. You see the price before anything is sent, and each is added only when you choose it.
- **View sheet:** put the chosen views side by side, free. Models are sent the separate views, not the sheet.
- **Asset studio** (left rail, Assets): each character, outfit, place, prop, lighting and style with its pictures and what each is for, earlier versions, and the shots that use it. The reference library opens from there.

## 1.63.0 (2026-12-04)

- **Approved shots keep their pictures.** Approving a keyframe or a take pins that shot to the pictures it was made with. Shots approved before this are pinned to the pictures they have now, marked as assumed. This changes what an approved shot sends when you replace a picture.
- **A queued render sends what it was queued with**, even if you change a picture while it waits.
- **See what a new picture affects:** the library lists the shots still on the earlier one, and moves only those you tick. Nothing is rendered.
- **Say what a picture is for** (face only, pose only, clothes only and so on). It is sent as an instruction, which most models follow.
- Every set of pictures a reference has had is kept inside the project.

## 1.62.1 (2026-12-04)

- **Fix, your pictures are kept:** choosing a new character picture or sheet no longer writes over the old file, and adding or importing a different file with the same name no longer reuses the earlier one.
- **Fix:** a picture chosen for a character on the Pictures step is no longer swapped back to the older Materials picture the next time the project opens.
- **Fix:** replacing a character's picture in Materials keeps that character's other pictures and written specs.

## 1.62.0 (2026-12-04)

- **Two opening screens.** A new one, "Direct music into motion", takes turns with "From song to screen". Settings, This computer, can keep one.
- **A real progress bar on the opening screen.** It moves when the interface, the engine check and the project list have actually finished, says so if one of them failed, and offers a click to open once all three are done. It replaces the countdown line.
- **Fix, Review:** a take that nobody looked at (no model that can see pictures) is now "Not checked visually", no longer "Looks good", including takes reviewed by earlier versions. Each new review records technical, visual and performance coverage separately.
- **Fix, prompts:** realistic skin pores are asked for only on photographic looks. Feature 3D, rotoscope, custom and "match my references" looks keep their own surfaces unless you choose otherwise under Look, Skin detail. This changes the prompts of existing projects using those looks.

## 1.61.2 (2026-11-02)

- **Fix, Colour Studio:** the LUT section (choose a look-up table, its strength, and Add a .cube file) was the last item in the sliders column of a height-limited panel, so it sat out of sight behind a scroll that was easy to miss and LUTs looked missing. It is now the first section, open when the sheet opens.
- **Test:** a browser test that the Add a .cube file button is in view the moment Colour Studio opens (it fails on the old layout); the browser preview gained sample Colour Studio data so the sheet can be tested.

## 1.61.1 (2026-11-02)

- **Fix, Ask the director:** a model that answered with two JSON objects, or added words after one, made the chat stop with `JSONDecodeError: Extra data`. The shared AI-brain layer now takes the first complete JSON object (this helps every AI feature on a local or OpenRouter model), and the chat reads the first complete answer, accepts arguments sent as an object or followed by words, retries once, and otherwise says in plain words that the AI brain did not answer in the form the chat needs.
- **Tests:** the double-answer, trailing-words, code-fence and thinking-trace cases for the shared layer and the chat, and a run on both the OpenAI brain and a local Ollama model (qwen3:8b).

## 1.61.0 (2026-11-02) - release candidate 1

- **Ask the director:** a chat (More -> Ask the director) that looks at the open project and acts through the agent layer's typed tools: set a director style, give the Director a note, check before export, ask for a render. Changes are suggestions by default, a render is only ever a priced suggestion, and project text is data, never instructions.
- **Agent layer:** five new tools (list and read director styles, set or clear one, give a direction note), available to outside agents over MCP too.
- **Tests:** engine tests with a scripted model (suggestions by default, a render never started, unknown tools and fields refused, bounded steps, hidden instructions ignored), 4 view tests and 3 browser tests, and one real run against the AI brain.

## 1.60.0 (2026-11-02) - release candidate 1

- **Art-style check:** Keyframe tools now scores every keyframe 0 to 10 for how fully it wears the film's look, picks the three best as anchors, shows the shots that drift, and can redraw them (priced and asked first, like any picture). Anchors also reach reference-picture redraws.
- **Director style:** 63 filmmaker treatments from across the world (craft traits only, never a name), grouped by region, or describe your own and review it first. The Director and Director Command apply the chosen style's traits; your look is never changed.
- **Safety:** words from a model that end up in a prompt (a described style, the vision check's note) are stripped of links, markup and control characters; a suggested look must be one of the app's own.
- **Guide:** sections 37 and 38, with what the art-style check found on Exit Plan and the model comparison that fixed it.

## 1.59.1 (2026-11-02)

- **Guide:** a second worked example, *Exit Plan* remade in 2.5D with fixed lip sync for about 12 dollars, and the first real run of Make my film (28 videos, 9.06 dollars of a 13 dollar limit, exported on its own).

## 1.59.0 (2026-11-02)

- **Make my film.** The golden path's long middle in one button, with a spending limit you set once: the keyframes and the videos on the cloud, the keyframes approved, the film exported. You see the price first; the limit is checked against what the project has really been charged (not only the estimate) before every batch, with a 25 percent margin, and a batch that does not fit is not sent: it stops, says so and keeps everything made. It never exports a half film. In the Actions menu, the command palette and under More on the rail. Decision recorded as ADR-14.

## 1.58.1 (2026-11-01)

- **Fix: choosing how a project renders could be undone by a late answer.** On the wizard's review step, the app asks what was chosen before; if that answer arrived after you had clicked, it put the old choice back. Your click now wins.
- **Fix: a damaged answer about Seedream no longer crashes the screen.** The picture-model chooser now shows no Seedream group when the engine's answer is incomplete, instead of "Something went wrong on this screen".
- **Fix (accessibility): the timeline's row of transition handles** now says what it is to screen readers (it had a label but no role).
- **The browser tests run again on a clean checkout.** The sample project they need is committed in `sample-data/` (it had been lost), and all 44 specs pass.

## 1.58.0 (2026-11-01)

Made by making a real film (see the guide's worked example, *Type 7 Civilizations*): 11 shots, 1080p, 48 seconds, 6.4 US dollars on real providers.

- **A paid video can no longer start from a character sheet.** A video model that starts from one picture now needs the shot's approved keyframe; without one, Pulseframe says so before anything is queued or charged. (A real clip had begun with the reference sheet.)
- **No more black flashes between shots.** A gap under half a second in the shot plan is held on the shot before it instead of being filled with black; longer gaps stay black. The Export Guardian no longer calls a held gap black.
- **Colour layers honour opacity**, and layer pictures drawn by an older version are not reused. The title card and end credits presets dim the picture behind the lettering so it can be read over any shot.
- **Undo of a cut is exact** (it used to move the cut to a whole frame).
- The remove button on a preset in the stack meets the 24 px touch target.

## 1.57.0 (2026-11-01)

- **Motion presets.** A **Motion** sheet (left rail under More, and the command palette) with recipes for animated lyrics (clean, typewriter, rise, pop, pulse to the beat, and one that follows the song's energy: quiet sections fade softly, middling ones rise, the loudest ones hit on the song's strong beats and are a little bigger), a title card, a lower third, end credits and section labels. You see what each would make first; they become ordinary, editable layers in a group of their own, drawn by the same engine as every other layer; Undo in the Layers panel takes a preset back. Free. Decision recorded as ADR-13 (per-word timing, a sound-drawn visualiser and sentence-to-composition are not offered yet).
- **Colour Studio shows the shot.** A large display of the shot follows the sliders (drawn through the same filter text as the export), with **Compare with before**, a choice of which shot to look at, and **Play 3 seconds** to play a short graded clip.
- **Splash screen balance.** The wordmark and tagline sit lower, with the version tag, so the picture is not top-heavy.

## 1.56.0 (2026-11-01)

- **Edit cuts.** Move the cut between two shots on the song's grid (a rolling edit: the film and the song keep their exact length, nothing ripples), by a beat, a bar, a phrase or a frame, or to a typed time that can snap to the song's marks; play a shot backwards or hold its picture still at the start or the end; undo and redo every change, which refuses to overwrite a cut that something else has since moved. Free; never changes a take. Decision recorded as ADR-12.

## 1.55.1 (2026-11-01)

- **Fix: the preset library showed "No such file or directory ... presets_builtin.json" in the installed app.** The presets data file was not packaged with the engine (only the Python files and the looks file were). It is now, and a test fails whenever an engine data file is left out of the package.

## 1.55.0 (2026-11-01)

- **Creative presets.** A new **Presets** sheet (under *More*): 33 built-in recipes for the look, acting, performance controls and delivery, in five kinds (production, music treatment, performance, visual, delivery). Stack them, **preview** what would change, apply, and **undo**. What you already chose is kept unless you tick *Replace mine*; a scene's or a shot's own look, approved pictures and takes, and your song are never touched; nothing is regenerated or charged. Music treatments only **suggest**: each says what tempo and energy it suits and the screen explains why it fits your song. Keep your own presets, favourites, and share a preset as a small file. Ported from FilmCrafter's preset engine and adapted (see `docs/architecture/PORT_LEDGER.md`).
- **Colour Studio.** A creative grade for the whole film, one scene or one shot (exposure, contrast, highlights, shadows, temperature, tint, saturation, vibrance, hue, lift, gamma, gain), strict `.cube` LUTs with a strength mix, saved looks, undo and redo, and a before-and-after frame made with the same filter text the export uses. Free; never changes a take; LUTs made for log or HDR footage are kept but not applied to Rec.709 pictures. Ported by hand from FilmCrafter-2's grading, kept in this project's own `grading/` folder.
- **A calmer left rail.** *More* now unfolds inside the rail (and is remembered) instead of floating over the shot; the middle of the rail scrolls, so Check, Review, Export and Settings never move, and labels no longer wrap. Ported by hand from FilmCrafter-2's rail.
- **Start from a preset on Home.** A third starting card opens the preset library before any song exists. Choose a stack, see what it would set, and it is applied once to the next project you make from a song (Home shows what is waiting, with Change and Clear). Nothing is made or charged; what you choose yourself afterwards is kept.
- **Cinematic Storybook 2.5D** look: angular expressive figures, simplified anatomy, matte painterly materials, graphic shadows, layered backgrounds, restrained texture and controlled motion, written to work in any setting. It is held by the existing strict-look and reference-redrawing behaviour.

## 1.54.0 (2026-10-30)

- **Performance Director.** A new sheet (left rail under *More*, or the command palette) for what the song feels and what each person does about it: an **emotion map** read from the lyrics and the story (not the tempo), character profiles with **inner and outer** states, and **acting beats on the song's clock** (before, on or after a line, holds and silences). AI drafts show their price first and never replace what you wrote; a free word-based guess is labelled weak. A shot's prompt gets the beats inside it and who feels what, capped to a few relevant details. Projects without the new file are unchanged.
- **Kinds of moment and creative controls.** Each shot is singing to the camera, singing in the story, acting, instrumental, dance, expressive movement, dialogue or stillness, with the reason, and yours wins. Dancing only happens where it was asked for, and the AI's beats are dropped if they add dancing nobody asked for. Ten controls (more restrained, longer hesitation, less dancing...) change real settings at the video, a character, a scene or a shot, and reach the acting profile and the dance choice. Stylised looks are acted with poses and timing and never turn photographic.
- **Rehearsal.** The song, your approved pictures, the acting direction and the words on one clock, free and sending nothing, with the cheapest real-draft prices beside it.
- **Which video model suits a shot.** Fits and gaps from each model's own request schema; acting quality, face and identity, body motion, interaction and drawn looks are listed as unknown, never assumed from a prompt.
- **Acting findings in the Supervisor**, each marked technical or artistic with a reason and a fix; faces are not compared and the review says so.
- **A shot's own look now really applies.** A shot or scene given its own look is held firmly even when the film's lock is subtle, and the keyframe prompt says the reference pictures decide only who is shown, never how it is drawn (they were made in the film's look and pulled the picture back to it). The look picker is now in the **Keyframe** tab, where the picture is made, and a note says when the keyframe on screen was made in another look and a new one is needed (before, only video takes were checked). Nothing is re-rendered for you.
- **The keyframe check no longer fails a shot for having its own look.** The automatic check compared every keyframe with the film's look. A correct low-poly keyframe in a live-action film was marked as failing, its suggested fix said render this as cinematic live-action footage, and the app then made a second keyframe automatically from that fix, which came out photoreal. That is why a shot with its own look produced two pictures and the second ignored the look. The check (and the take review) now judge a shot by its own look, and a correction that asks for the opposite of a locked stylised look (live-action, real actors, photorealistic, film grain) is dropped before it reaches the prompt.
- **A calmer Shot tab.** The top is now one time line, the people as name chips, a short *what happens* with *Show more*, one feeling line and the purpose; who they are in detail, acting, continuity and the Director's wording are folded away.
- **Obstacle and tactic on acting beats.** A beat can say what stops the person and how they work around it. The tactic goes into the video prompt (it is what the camera sees); the intention and the obstacle stay in the direction notes, because a feeling named in a prompt is not something a model can film. The AI draft writes both.
- **More restrained** now asks for the peaks to show in the body (a tightened grip, a held breath) rather than the face.
- **Seedream 5.0 Pro** on fal.ai and Kie.ai (pictures only), with listed prices, a cost-aware **Auto** that never moves you to a dearer route without asking, and **ByteDance Direct** shown as unavailable with the reason (its pages could not be verified). A route reads "from the provider's documentation, not yet proven" until a real picture has been made with it. Kie.ai's picture-from-references route is now proven by a real keyframe (11.5 credits, matching the listed prices); Kie.ai text-to-image and the fal.ai routes are not.

## 1.53.13 (2026-10-29)

- **A look for one shot.** The Shot tab has a *Look for this shot* choice below the scene look and above the film look, for a dream or a memory inside one scene. The order is the shot, then its scene, then the film. A shot whose look changed shows the existing note that its older takes were made in another look; nothing is re-rendered, and a new take shows its price first. Projects made before this are unchanged.

- **A quieter shot panel.** *Pictures used in this shot* is folded away until you open it (its header says how many are on), its pictures are smaller when open, and the "look changed" note reads as one paragraph.

- **Keys work after you drag the scrub bar.** The slider kept the keyboard to itself, so Space (play and pause), J, K and the other playback keys did nothing until you clicked elsewhere. They work now; the slider keeps its own arrow, Home, End and Page keys. Play, pause, back to start, to end, the scrub bar and dragging on the timeline now have their own browser tests.

## 1.53.12 (2026-10-29)

- **A calmer shot inspector.** The *Free* tags are gone from Camera & lighting, Continuity, Acting and Your own media (a price shows only where money is spent), the pictures panel's help is one line, and a picture that is on only says *this shot only* or *off*. A **Look** chip in the shot's header shows the video's look and opens the look picker; a shot whose finished video take was made in another look says so on the Shot tab, with a link to make a new take. Nothing is re-rendered automatically and the price is still shown first.

## 1.53.11 (2026-10-29)

- **Spoken lines in a music video.** Characters can talk, not only sing, and a narrator can speak. Write what is said and when, give each speaker a voice (a MiniMax preset on fal or one of your ElevenLabs voices) or your own recording. Each line is voiced once and reused when the words and voice have not changed, laid over the song with the song turned down while they speak, shown on the timeline (one row per speaker), added to the captions, and used as the audio a shot's lip-sync follows when the line is spoken on screen. Voicing a line is billed by the voice service only after you confirm its price.
- **Separate sound tracks for your editor.** Exporting for Premiere Pro, DaVinci Resolve or After Effects can also write the music, the singer, the dialogue (and one file per speaker) and the mix as separate WAV files that line up at zero.
- **The development server starts quickly again.** Its first scan no longer wanders through the engine's folder (`vite.config.ts`); this only affected people running the app from source and the browser tests.


## 1.53.10 (2026-10-26)

- **Security: engine dependency advisories.** Pillow 13.0.0, pypdf 6.21.2, filelock 4.2.1 and certifi 2026.10.19 clear 52 `pip-audit` advisories; the colour-picking `sha1` is marked not-for-security (bandit B324). 24 advisories remain in `torch` 2.6.0, which is installed separately and was not bumped.
- **Look check after the first keyframes (free).** In the keyframe review, PULSEFRAME now looks at the stills on this computer and says, in plain words, what is wrong before any video is paid for: a colour the whole film leans towards (the yellow of the "exit plan" film), heavy grain or noise, skin that looks waxy, and shots whose brightness or colour stands out. **Neutralise when exporting** and **Smooth when exporting** are free (they switch on Colour match's export options; no picture changes). **Make these stills again…** shows the price and asks first, with the advice as the note. Looks that want warmth or grain (the clean-image settings) are not flagged for them. Faces are not compared by the free check (no cheap local signal for that); the check says so. **Compare faces…** (opt-in, a few cents) sends small copies of each person's keyframes to your AI brain's vision model and names who looks like a different person or is dressed differently, with the same *make these stills again* route. It asks first, and renders nothing. It also shows beside the price when you are about to render video (in the price sheet and in Autopilot) as an item in **Check my video**, and as a one-line note under the progress strip with **See it**, so skipping the keyframe review does not skip the warning. Measured on test pictures only, not on a real provider's output.
- **Test one shot first.** The render price sheet, the Actions menu, the command palette and the *Test one shot first* hint now start a one-shot render: it proposes the shot the picker chose (a mid-song shot with a person), lets you choose another, shows that one shot's price and asks. When it finishes you see the video next to **Apply to all** (price shown again) and **Change the look**. Also offered in the video step of Select & review, and the test shot is remembered between sessions. Never renders anything without the price sheet; the spend-gate test lists the new screen.

## 1.53.9 (2026-10-26)

- **Security (S-01): every paid follow-up render now needs the confirmation, not only Render.** Retrying on a cheaper model, Fix a hand, remaking or moving keyframes to another model, the Supervisor's Fix and Regenerate (single or as a group), a Compose motion take, Overnight's cloud keyframes and the budget guard's move to another service all ask the program what exactly they would queue, and the shell refuses them unless a one-use token for exactly that batch was obtained at the confirming click. Free ComfyUI work is unchanged. *Continue on Kie / fal* in Autopilot, which moves waiting renders to another service at that service's price, now asks first.
- **Assets can be edited, replaced and removed (with undo).** In the Reference library, Edit used to open its form at the top of the sheet, out of sight for any card further down, so it looked broken. It now opens inside the card: name, kind, notes and pictures (add another, take one out). **Replace picture...** swaps the picture and keeps the name, id and every scene or shot it is used in; the old file stays in the project folder. **Remove** asks first and then offers **Undo**, which brings it back where it was with its assignments. The new-project asset manager has the same three, and a failed save is now shown instead of ignored. Picture layers (Layers panel and On-screen text) get **Replace picture...**, and model inputs get **Replace** per file.
- Fixed: a reference that came from the older Materials list was brought back as a copy after you renamed, replaced or removed it. A character can no longer be given the name of another character.
- **A calmer splash screen.** The opening picture now shows only the wordmark, its tagline and the artwork; the paragraph and the row of five steps are gone (the guide has them).

## 1.53.8 (2026-10-22)

- **Yellow, waxy and noisy pictures are now guarded against.** Every picture and video request carries a short clean-image line (neutral white balance, no yellow, golden or sepia cast, natural skin with visible pores and no beauty-filter smoothing, no heavy grain or noise), as a negative prompt where the model has one and as plain words where it does not (OpenAI's models, for one). Warm light is still allowed in the light itself, and the guard steps aside on its own for looks that want warmth or grain (sepia, vintage, nostalgia, film stock, live-action keeps its film grain) and leaves stylised looks' skin alone. A project can turn it off or keep warmth or grain with `clean_image` in its project settings.
- **Colour match now checks for a colour cast against neutral, not only between shots.** *Colour match, Colour cast and noise* reports a tint the whole film shares (a yellow film stays yellow when every shot matches the others) and, when it finds one, switches on **Neutralise colour cast when exporting** by default. It takes the cast out of every shot while the film is put together; your takes are never changed. An optional **Smooth noise and grain** (Light or Medium) is off by default. Measured on the shots' average colour, so it is a good guide rather than proof; checked on test footage only, not against real provider output.

## 1.53.7 (2026-10-19)

- **The timeline's Layers row is tidy.** With no layers the row is one line that fits its lane; before, a two-line hint and its button spilled over the first shots. With layers, the row's label and **+ Add layer** button show only while the pointer is on the row, so they no longer sit on top of the bars. (The + Add menu and **Y** still add layers.)

## 1.53.6 (2026-10-19)

- **Instruments are heard, not only listed.** The old check read stems that were never made (the separator only produced vocals), so it found nothing. The song can now be listened to (**Instruments, Listen to the song**: free, on this computer, a minute or two): drums, bass, guitar and piano are measured shot by shot, so a shot is recommended only where its instrument is really playing, and an instrument you did not list is found.
- **A cutaway instead of a prompt line.** Where the bass, saxophone or another instrument plays and nobody is shown playing it, PULSEFRAME suggests a short close-up of a cast member's hands playing it, placed next to the shot as an ordinary frame. It picks the cast member whose notes say they play it, else one person for the whole video (you can change who); a few per instrument, spread through the song. **Add the close-up** only creates the frame (made later like any frame, with the price shown first); **Not this one** is remembered.
- **Something else is playing.** When a sound that is not drums, bass, guitar or piano carries a shot, PULSEFRAME says so and asks which instrument it is, offering the ones your screenplay mentions first. It does not guess between a saxophone and a trumpet.

- **A strong look now sticks.** Choosing Claymation could still give smooth painterly pictures, because a reference picture is followed before the words. The Look sheet now has **How strictly** (Subtle, Standard, Strict) and **Your pictures and this look**, which says which reference pictures were not made in the look and offers to redraw them (or just your lead, as a cheap draft) in the look, with the price shown first.
- The style lock now carries the look's full wording and its never-list, not only its name, and keeps a short form when a prompt has no room. A retry after the review flags the look says outright that references are for identity only, and sends pictures made in the look first.
- Pictures made for a project without a written prompt now carry the chosen look's wording (before, only your notes). Choosing a look no longer wipes the style bible or a scene's own look.

- **Spending needs a confirmation the app can check** (security review S-01). The confirming click now gets a one-use token from the app (random, tied to that project, provider, kind and shots, valid for two minutes), and a paid batch is refused without it, as is applying an agent's request to render. Free ComfyUI work is unaffected. The keyframe re-roll and "remake" buttons in the keyframe review now ask with the price first, like every other render. The engine also refuses a single batch of more than 120 shots or about $250, whatever the budget.
- **Price checks hold only the key they need.** The cost estimate now starts with the one provider's key instead of all of them (security review S-06, first part).
- **Security scans run every week** (`weekly-audit.yml`) and Dependabot proposes dependency updates; a test keeps both in place.
- `CLAUDE.md` tells any Claude session how the project is checked (`/ship-shape`) and which rules matter (money, keys, paths).

## 1.53.5 (2026-10-19)

A quality and security release: no new features. The review behind it is `docs/SECURITY_REVIEW.md`; the architecture is now written down in `docs/architecture/` (arc42).

- **First launch is safer.** The installer script for pip (`get-pip.py`) is now pinned to one version and checked against its SHA-256 before it runs (it was fetched unchecked), and `curl` and `certutil` are started by their full Windows path instead of being looked up on the search path.
- **Opening a `.pulse` project checks the free space first**, so a damaged or hostile file cannot fill the drive; it says plainly how much is needed.
- **Accessibility fixes found by the new automated scans:** Home's drop area, the wizard's drop zone (a button inside a button), the Interface size selector (it had no name) and the More list (a menu role with no menu items).
- **Dialogs:** a dialog and one opened inside it in the same moment now stack the right way round (Escape closed the outer one first).
- **Tests:** 30 component tests with a DOM, 34 browser tests (behaviour of the Home, Studio, dialogs, Settings and wizard), and axe accessibility scans of every main screen, all run in CI; the CI workflow file itself is checked (one step name made the whole file invalid YAML).
- **Documentation:** the architecture in the twelve arc42 sections with diagrams, a test that keeps it true, a security review, and an updated testing guide.
- **Dependencies:** Vitest 3 to 5 (clears four advisories in test tooling; `npm audit` is clean for everything), `cargo audit` added to CI (no vulnerabilities; eleven maintenance notices from Tauri's own dependencies).

## 1.53.4 (2026-10-19)

Documentation for everything in 1.53.0 to 1.53.3.

- **The guide shows the new screens.** New pictures of the Home screen (a first visit, and with projects), Settings (Accounts and This computer), the Actions menu, the left rail with More open, the Project panel, a shot's four tabs, and Export with its folder, file name, length and size. The pictures of the Studio, the command palette, the shortcuts, the hidden timeline, Layers, the layers lanes, and the AI brain, local models and ComfyUI install parts of Settings were retaken so they match.
- **The guide says how the new parts work:** Home, the Settings tabs and the key guide, the top bar's one orange button and Actions menu, the rail and More, the inspector and its folds, and choosing the export folder and file name.
- The screenshot scripts (`scripts/docshots.mjs`, `scripts/docshots-edge.mjs`) follow the new layout: a tool that is under More is found there, and the Home screen can be photographed on a first visit and with projects. The new and retaken pictures are saved at about a third of their size.

## 1.53.3 (2026-10-19)

- **A calmer right-hand panel.** With nothing selected, the Project panel is a title and a one-line summary, the materials checklist, the look, and folded sections for *Frame & quality* and *Story and cast* (and *Director notes* in Director Mode): about half as tall, with the look no longer shown twice and the constant "Renderer: Auto" gone.
- **Four tabs for a shot instead of five.** The **Media** tab is now the last section of the **Video** tab (*Your own picture or clip*). In Director Mode, the set, wardrobe, prompt, script source and scene notes are one folded section at the bottom of the **Shot** tab.
- Folded sections remember whether you left them open.

## 1.53.2 (2026-10-19)

- **The menu bar under the title bar** (File, View, Direct, Help) was drawn white in the dark window. The window now asks for the dark theme explicitly and the menu is re-attached before the window is shown, so Windows paints it again. This is an attempt: it needs to be looked at in the real window.

## 1.53.1 (2026-10-19)

- **A Home screen with one clear way in.** *Create from song* and *New project* are now two tiles that say what each one does (the first is the orange one), instead of two near-identical orange buttons and a paragraph. Clicking the *Drop a song here* area opens the file picker, and the *free sample project* is a visible button rather than a small blue link.
- **Carry on where you left off.** When you have projects, Home opens with the most recent one as a large *Continue* card (its state, when you last worked on it, and the next step), and the rest are under *Earlier projects*. The page is shorter, so the projects are no longer pushed below the fold.
- **Plainer project cards.** Same height, titles on at most two lines, a coloured status dot, and "Today", "Yesterday" or "3 days ago" instead of a date. A project whose song was never fully listened to says *Song not mapped yet* instead of *Listening…* (it is not necessarily listening).

## 1.53.0 (2026-10-19)

A polish release, from a review of the whole app for a first-time user. The review and what was done are in `docs/MARKET_READY_AUDIT_2026-10-19.md`.

- **A calmer Studio.** The top bar has one orange button, always in the same place: the next step (Direct My Video, Generate all keyframes, Render N shots, Export video). Everything else (Ask the Director, Autopilot, Select & review, Approve keyframes, Render, Direct again, your own media, the overnight render) is in one **Actions** menu. The timeline has one **+ Add** menu instead of + Shot and + Layer. The bar no longer overflows at the narrowest window.
- **A shorter left rail.** It shows the tools of the step you are on (named above them) and nothing that cannot work yet; the others are under **More**, a list beside the rail. Every tool is still in the command palette.
- **Settings in four tabs** (Accounts, AI brain, This computer, Updates), renamed from Connections, with a short "How many keys do you need?" guide and a live line for what your keys already cover.
- **Export shows what it will make** (folder, file name, length, a rough size, and what each format is for), and you can **choose the folder** and **name the file**. A name that is already taken gets a number: an export never replaces a file.
- **One dialog.** Every sheet now closes with Escape, keeps Tab inside, and returns focus to where you were; the first-run tour no longer covers a dialog.
- **Wizard.** The three ways to start stay in view at the bottom of the review; the render-mode cards show the chosen and the recommended one.
- **Faster start.** The first screen loads about 300 KB of code instead of 1.25 MB; the Studio, the guide and its pictures load when first opened. The guide's screenshots are a third of their size.
- **Plain errors.** A fault in the program now says so in plain words and keeps the technical text out of the way; the provider health check no longer prints a raw error.
- **Fixed:** a test that read project files with the wrong text encoding on Windows; clippy now runs in the build checks.

## 1.52.7 (2026-10-18)

- **A calmer splash screen.** Only the version is written over the picture now (the "New:" line is gone; what is new is in the changelog), the close and guide buttons are smaller and fainter, and the picture is shown whole instead of being cropped to fill the window.

## 1.52.6 (2026-10-18)

- **Playback follows the playhead.** You can now **drag on the timeline's waveform to scrub** (it only jumped on a click before), and the picture and the song follow the pointer, playing or paused. The shot's video is kept in step with the song several times a second: a seek that was dropped, a play that the player refused, or a take that had not finished loading is put right within a fraction of a second instead of leaving the picture on one frame while the music plays. If the song stops moving (still loading, or waiting for data) the picture waits for it instead of running on alone, and past the end of a take its last picture is held rather than restarted.
- **A new splash screen.** The opening picture is now the new Pulseframe artwork, with the version and what is new in it written in its top-left corner. The version comes from `version.json`, and a test keeps it equal to the app's version.

## 1.52.5 (2026-10-18)

- **Lip sync: the sing instruction is protected.** The line that tells the model who sings which words now comes near the top of the prompt instead of after the dance, acting and reference notes, and says that any stillness or restraint in the prompt is for the body, never the lips or jaw (a restrained acting profile used to ask for "almost no gesture" and a "set jaw" in the same prompt).
- **Why the mouth may not sync.** The Video tab lists, in plain words, what is likely to defeat a sung shot: the singer's face is small in a medium or wide frame with others in it, many reference pictures (boards and other people) are sent, the singing instruction is buried in a long prompt, or the acting notes ask for stillness.
- **Reference pictures are numbered past six.** References beyond the sixth were all called "the sixth reference image"; they now run to the twelfth, so the model can tell them apart.

## 1.52.4 (2026-10-18)

- **Insert a shot anywhere, with words.** New **+ Shot** button on the timeline (next to + Layer) inserts a shot at the playhead. *At a moment* places a frame at any second of the song: between shots it simply takes the empty stretch; inside a shot it splits that shot (the shot keeps the part before, the frame follows, and what is left, a second or more, becomes its own shot with the same words). Removing the frame puts the shot back together when nothing was made for the second half. *Next to a shot* works as before.
- **Text card.** A new kind of inserted frame: your words (and a smaller line under them) over a colour, a gradient or a picture, with the colour, size and a still or slow zoom. Free, and an ordinary shot afterwards (for example, a card that reads "People get therapy.").
- **The rail keeps the main path in view.** The left rail had grown to 24 buttons, so Export and Settings were off the bottom of a normal window. Home, Project, Library and Studio stay at the top; Check, Review, Export and Settings are pinned at the bottom; the planning tools (Directions, Scenes, Art style, Acting, Continuity, Voices, Dance, Instruments, Model plans) and the polish tools (Integrity, Supervisor, AI, Layers, Lighting, Colour match, Clean up) fold under **Plan** and **Polish**, and each fold remembers whether it was open. The scene-direction button is now called **Scenes**, so it is not confused with **Directions**, and the tools no longer share icons.
- **Smaller fixes.** Recent projects sit centred under the Home actions. A long shot description stays inside the picture instead of running off the top and bottom. The project title in the top bar is never squeezed to a letter. The exact-prompt panel no longer fails when the engine leaves a part out.

## 1.52.3 (2026-10-18)

- **Silent shots.** Every shot's Video tab has a new choice, *Silent: no singing or talking*: no mouth is synced to the vocal, no spoken line is sent (even in a scene where the video model speaks the dialogue) and the prompt asks for closed, resting mouths. The choice is shown on every shot, not only where a vocal is heard.
- Documentation: who is taken to sing, the AI-brain mouth check and the player following the playhead are now in the Getting Started guide.

## 1.52.2 (2026-10-18)

- **Art style:** the *Choose another style…* button is yellow and stays on one line instead of wrapping into three; the description beside it uses the free width.

## 1.52.1 (2026-10-18)

- **The video follows the playhead again.** After you clicked a shot to change it, playing or scrubbing moved the music but left the picture on the clicked shot. Playing or scrubbing now returns the viewer to whatever is under the playhead; clicking a shot while paused still shows that shot. A clip that was just re-rendered or swapped also re-seeks once it has loaded, so it no longer shows its first frame.

## 1.52.0 (2026-10-18)

Built from an evidence-based review of a real project (*Exit Plan*). The plan and what was found are in `docs/REMEDIATION_PLAN_2026-10-18.md`; the checks are in `docs/QA_2026-10-18.md`.

- **A danceable song is not a dance video.** The dance planner used to give every shot a dance from the tempo and energy alone, so a quiet argument and an embrace were choreographed like the chorus. It now reads the story: the project's performance default, what each shot does (kneels, embraces, argues, listens count against; dance, groove, steps for), whether the words under it are spoken, the section's energy and what the screenplay asks ("no flashy transitions", "hold on the embrace"). Every shot carries the reason it was or was not given a dance. A dance plan made earlier is checked, and the moves given to restrained shots can be cleared in one press.
- **Scene direction.** A reading of every scene (its feeling, what the person wants, what is held back, tension, vulnerability) and the way it is played: naturalistic, restrained, expressive, symbolic dance or full choreography, with the reasons and your choice always winning. The dance planner, the acting text in prompts and the Director all follow it. New **Direction** button.
- **Render integrity.** A table of every shot: seconds intended, in the take, used by the film, left out, held, and the actions the shot lists. A shot that lists more actions than its time can show (twelve actions in thirteen seconds), or whose keyframe prompt describes a later moment than the start, is flagged before anything is rendered, with two repairs: **Start and End frames** and **Split by actions** (all text kept, in order). An optional vision check reads frames of a finished take against the listed actions (price shown first). New **Integrity** button.
- **Lip sync that knows who is singing.** A quiet story scene with the song's vocal over it is voice-over: "he begins to speak" no longer makes a mouth sing along to the lyrics. A band or a crowd is never taken for the singer. Where the free movement measure cannot read a take, **Look at the mouth with the AI brain** reads about a dozen frames (open, closed, hidden) against the vocal and suggests the nudge.
- **Hands guard for bands.** The "empty hands" rule no longer appears on shots of a pianist, bassist, saxophonist, trumpeter, violinist or a band.
- **Director Mode shows the exact prompt, for the keyframe image and the video.** Nothing is hidden: the words the model is given, the avoid list, what was left out to fit, the pictures it is shown. **Edit this prompt** keeps your own version with the shot; it is used by every later render exactly as written, and **Go back to PULSEFRAME's** undoes it.
- **Instruments follow the music.** Say which instruments the song plays and when; shots where one plays and the shot does not show it get a recommendation written for the shot's framing (hands on the keys in a close shot, the player at the instrument in a medium one), added to the keyframe and video prompts when you accept. Quiet story scenes are left alone, and the Director is told which instruments play in each scene. New **Instruments** button.
- **Art style and a Style Bible.** One place for the look of the whole video, with proportions, palette, lighting, materials and animation rules written into every prompt, and a different look for a single scene (a realistic flashback inside a clay film). In a drawn, modelled or crafted look, reference pictures are told to give identity only and never their rendering style. Changing the look shows how many keyframes and takes were made in another look and changes none of them. New **Art style** button.
- **Model plans.** The film made three ways, shot by shot: Economy, Balanced and Premium, with totals, per-scene costs, assumed remakes, the shots a plan cannot do properly (a sung shot, a shot that must land on an end picture) and where each price comes from (charged before, published, starting figure or assumed). Nothing is rendered or spent; choosing a plan sets the project's picture and video models. New **Model plans** button.
- **Generate all keyframes.** The golden strip's Keyframes step now has **Generate all keyframes**: every shot without one, the price first, then a **contact sheet** of all of them with their words, state and look, **Approve all ready**, **Retry failed**, **Make the missing**, lock and larger view. Nothing approved is ever replaced; work in progress resumes where it was.
- **For agents.** Seven new read-only tools: `scene_direction`, `render_integrity`, `model_plans`, `keyframe_status`, `instruments_plan`, `art_style`, `shot_prompt`.
- Tests: new suites for the emotional reading, integrity, scene direction, lip-sync decisions, the exact prompt, the Style Bible, instruments, the model advisor, the keyframe board, the agent tools and a four-look matrix (photoreal, stylised 3D, comic book, clay).

## 1.51.2 (2026-10-17)

- **Scripts are read the way they are written.** *Add a script* said "No scenes or shots were found" for scripts written in Markdown, with `SCENE 2` headings, camera notes or numbered shots on their own lines, because the reader only understood one exact layout (a heading followed by `LOGLINE:` on one line). It now reads scene headings (`INT.`, `EXT.`, `INT./EXT.`, `SCENE n`), numbered shots in any common form (`SHOT 1:`, `SHOT 01 —`, `Shot 7.`, `SHOT #3`, `(SHOT 4)`, `SHOT 2A`, `EP-014:`), camera headings (`CAMERA — BAND WIDE SHOT`) and plain action paragraphs, with Markdown marks ignored. A script the old reader could read is read exactly as before.
- **Shot fields stay inside their shot.** `CAMERA:`, `FRAMING:`, `PERFORMANCE:`, `EXPRESSION:`, `LIGHTING:` and `LYRIC:` lines belong to the shot above them, are kept on it (the camera note also sets its framing and movement) and never start a scene or a shot.
- **Information before the first scene is kept, not mistaken for a scene:** the title, logline, genre, notes on the music, the cast (a CHARACTERS section) and the end card.
- **Scene and shot order are kept,** including repeated locations (the same club heading in three scenes is three scenes) and scene time ranges (`00:12–00:36`); scenes without ranges share the song in proportion to their shots. Very short shots are joined to a neighbour on the song, in order, with every description kept as a beat.
- **A preview before you confirm.** *Add a script* shows how many scenes and shots were found, how many were numbered, the scenes with their first lines and times, the cast, and how the shots sit on the song, before anything is changed.
- **A real reason when nothing can be read,** with the counts of what was found (headings, numbered shots, camera notes) and an example layout that works, instead of one generic message.
- "Close on" now counts as a close-up when the framing is guessed from a shot's words. 17 new tests (short, long, repeated locations, 70 numbered shots in nine forms, the preview, the reasons, the real Exit Plan screenplay when it is on the computer).

## 1.51.1 (2026-10-17)

- **The Producer manifest now has a published schema.** A plugin that was never given the importer's format wrote its own "provisional" manifest (it started with `manifest_version` and listed assets as one flat list), and the import said only *No production manifest was found*. The format is now written down as three JSON Schema files in `docs/`: what the app **accepts** (`pulseframe_production_manifest.schema.json`), what a plugin **should write** (the `.strict.` one, the rules of the plugin instructions as a checkable schema) and the on-screen text map. `PRODUCER_PLUGIN_INSTRUCTIONS.md` has a new section with a paragraph to paste into the plugin.
- **A manifest the app cannot read now says why.** The import names the file it found, what it needs (`schema_version`, `project`, `assets`) and what the file has instead, and points to the schema, instead of "not found".
- 7 new tests check the schemas against the importer, the real plugin's example and the provisional manifest.

## 1.51.0 (2026-10-17)

- **The golden path tells you the next free step.** Under the golden strip a short line now says what is worth doing next, free: *name who sings each line* (when the song has lyrics and two or more people), *design the dance* (when there is a chorus and no dance yet), then *run Check my video*. It goes away when done. It never suggests anything that costs money.
- **What finishing would cost, before you choose.** Each mode card in *Plan & budget* now says what finishing the video would cost in that mode (Cheapest, Balanced, Premium, and free for the ones on your computer), from the real prices and only for the shots still to render. A price that could not be found is marked "at most"; a mode with no key says why.
- **Prepare my video (free).** One button (in the next-step line, in *Check my video*, and in the command palette) listens to the voices (suggestions only, nothing changed), designs the dance if there is none (a dance you made is left alone) and runs every free check, then shows what each step did. Nothing is sent or charged.
- **A free check before you spend.** The render confirmation now runs the free check first. If it finds something that must be fixed (unreadable takes, a missing song), it lists it above the price and the button becomes *Render anyway*. You can still render; it just cannot happen by accident.
- **A free sample project.** *Or try a free sample project first* on the Home screen makes a 24-second song on your computer, listens to it for real, cuts a shot plan on the bars with no AI, gives two people words to sing and puts a colour card on every shot. Voices, Dance Studio, Check my video, the free moving-still preview and a draft export all work on it; nothing is generated or sent. The pictures are plain colour cards and the song is a loop: it is for learning, not for showing.
- New tests: 15 Python and 1 UI.

## 1.50.0 (2026-10-17)

- **Free models for pictures, video and music, installed with a button.** In Settings, ComfyUI, each ready-made workflow now has its own **Install this one (N GB, free)** button (and the old *Download the missing models for me* installs all of them). Besides SDXL pictures and Wan 2.2 5B video there are now **LTX-Video 2B** (video from your keyframe, light on memory, 11 GB) and **ACE-Step** (**music**, a whole song from style words and lyrics, 7.7 GB). The download links were checked to exist; files come from Hugging Face, resume if interrupted and check the disk space first.
- **A workflow is checked against YOUR ComfyUI before it is offered.** Every node and every input of the new workflows is compared with the node list the running ComfyUI reports. A setting a newer or older node no longer takes is left out; a node that is missing, or a new required setting, is named (and the workflow is not offered) instead of failing in the middle of a render. Not verified: the LTX and ACE-Step workflows have not been run on a real graphics card here (nothing was downloaded), only checked against their own layouts and the checking above; the first real render will tell.
- **Songs for free.** *Make a song* has **Free on this computer (ACE-Step)** next to ElevenLabs. It uses no key and no credits, takes the lyrics' sections ([Verse 1] becomes [verse]) and the style words, and the first song loads the model and takes several minutes.
- **Lip-sync is measured for you.** On the Video tab, **Measure it for me (free)** lines the movement in the middle of the take up with the loudness of the isolated vocal and says how early or late the mouth is, with a one-click **Use +0.2 s**. It only suggests when the agreement is clear: a wide shot, a dance or a camera move can hide the mouth, and then it says so and leaves it to your eye. It measures movement, not faces.
- **Dance takes where nobody moved are found.** **Check my video** now measures how much each dance take moves (free, on this computer, no AI model) and lists the takes that are almost still pictures, so a model that held a pose is caught. It says nothing about how good a dance is. A vision-model review of dance quality is not built.
- **Two voices from the audio.** *Suggest from the audio* now also groups the sung lines by the usual pitch of the voice. When two voices are far enough apart (a man and a woman, a deep voice and a high one) you choose who each voice is and press **Give these lines their singer**. When the voices sound alike it says it cannot tell them apart and leaves it to you. Pitch is all it uses, so two voices in the same range stay two voices you mark yourself.
- **Signing the installer** needs a certificate, which only you can buy; the build is already wired for it (`docs/CODE_SIGNING.md`): set one variable and the installer, the app and the uninstaller are signed.
- New tests: 33 Python and 1 UI.

## 1.49.0 (2026-10-17)

- **Simple Mode no longer defaults to Seedance 2.** It rendered with Seedance 2, the most capable and about three times the price of the next choice (on Kie.ai about 164 credits a shot against 55 for Kling). Simple Mode, a project that never chose a mode, and Autopilot now start with **Kling** (Kling 2.6 on Kie.ai, Kling v3 Turbo on fal), which is close to Seedance in the pictures it makes at about a third of the price. That is my judgement from the app's own model list and prices, not a side-by-side test on your footage, so compare one shot if quality matters. **Balanced** now means Kling first, then Wan, then Hailuo.
- **Seedance 2 is one click away in Simple Mode.** The Video tab shows **Standard · Kling** and **Premium · Seedance 2**. Choosing Premium shows a plain warning that it costs about three times as much for every shot, and the price of the shot is shown before anything is sent. The choice is remembered per project. Autopilot's model list says the same. Projects that chose a mode (including Premium) keep it; the Premium choice in the setup wizard now says it costs about 3× more per shot.
- **Lip-sync stays in time with the voice.** The recorded voice starts at the start of a take, so showing the end of a take puts the mouth out of time. The 1.39 default of showing the end of the take for shots whose action resolves (a hug, a walk away) did exactly that to singing shots. Shots with a synced mouth now always use the start of the take. **Check my video** lists singing shots whose chosen window or speed puts the mouth out of time, with how far.
- **Lip-sync nudge.** For a mouth that is a little early or late, the Video tab has **Mouth too early or too late?** buttons (±0.1 s and ±0.3 s, up to half a second). It applies when the film is exported: a late mouth shows the take a little later, an early mouth holds the first picture a little first. The take is never changed. Not built: sending the voice early when a line has already begun before a shot (it would shift the alignment and cost extra seconds), and measuring the offset automatically from the mouth.
- **Empty hands unless the shot says otherwise.** Models were drawing instruments and microphones into hands (the Queen Bee, the children). When people are in a shot and the shot's own words and references name no instrument or microphone, the prompt now says the hands are empty and the negative prompt (on models that have one) lists instruments, microphones and held objects. A shot that names an instrument is left alone. A choreography move that mentions a drum does not switch the guard off.
- **Free local AI first for the words.** The AI brain (planning, directing, choreography, reviews) now **uses a model already running on your computer when you have never chosen one**: Ollama, then LM Studio, with a model picked for you (a Qwen, Llama or Gemma if you have one) and a note in Settings saying so. What you chose yourself is never overridden. The choices are listed free first and each carries its price: **Ollama and LM Studio: Free**, **OpenRouter: Low cost**, **Google Gemini and OpenAI: Paid**, with a plain warning under OpenAI and Gemini that they are much more expensive than a model on your computer. **Google Gemini is a new brain choice** (it uses your Gemini key; its models also see pictures for take review).
- **New and cheap models, found automatically.** *Plan & budget* has **New and cheap models**: it reads Kie.ai's and fal.ai's own model lists and picks out the families that are cheap or open (Wan, LTX, Hunyuan, CogVideo, Mochi, SkyReels, FramePack, Vidu, PixVerse, Hailuo, light Seedance, Kling Turbo, HappyHorse). New ones come first with a **New** tag, each with a real price where one is known (what it cost here, or the provider's price list) and a **Cheap** tag at or under about $0.40 a shot. A model PULSEFRAME has not yet proven in a real render says so. **Use for this project** makes it the project's video model. The free route is listed too: video models already installed in your ComfyUI, and which ones PULSEFRAME can already run. Looking costs nothing. It reads the lists the app already keeps (refreshed daily); **Look for new models** asks again now.
- Not built: setting up a ComfyUI workflow automatically for the latest Wan or LTX files (only Wan 2.2 5B has a ready workflow; other installed models are listed as needing one), and finding new Ollama models (use Ollama's own library).
- New tests: 27 Python and 8 UI.

## 1.48.0 (2026-10-17)

- **A frame you add no longer invents a family.** Looking at The Family Circus: a frame inserted with *Generate it* (S01-01c1) had nobody assigned and no references, so the video model drew a family of its own. A generated frame now takes **the same people, place, wardrobe, light and references as the shot it sits next to** by default. *Insert a frame* has a **Who and where** choice: the same as the neighbour, choose the people from your cast, or nobody (a place or an object). Frames you added earlier that have nobody assigned are listed in **Check my video** ("added frames have nobody assigned"), and **Frames you added** in Insert a frame has a one-click **Same people as S01-01** button for each.
- **Voices: who sings, speaks or raps each line.** Duets and a sung verse with a spoken bridge were all treated as one voice. The new **Voices** button on the left rail lists each lyric line with the cast as buttons and a mode (sung, spoken, rapped, ad-lib, together). You can also write it in the lyrics: `[Chorus: Amara + Sege]`, `[Bridge: spoken]`, `[Verse 2 (rap)]`, `(Sege, spoken) Yes, we know`, `(both) Come downstairs`. Ordinary lyrics in brackets, such as `(Oh oh)`, are never taken for a tag, and the words and their timing are never changed.
- **What uses it.** Lip-sync moves only the mouths of the people named for the line (a duet moves both, an off-screen singer moves none) and speaks what is spoken instead of singing it. The Director is told who voices each line, to show that person and to have spoken lines acted to camera or to another person. The dance planner does not dance a shot whose words are mostly spoken. **Check my video** flags a name in the lyrics that is not in your cast.
- **Suggest from the audio.** One button listens to the separated singing voice and suggests *sung* or *spoken* for each line (sung lines hold steady notes, speech glides). It is free and local, says when it is not sure, and only suggests: nothing changes until you press Save. Rap is ambiguous, so mark it yourself. Telling two similar voices apart from the audio alone is not built.
- New tests: 17 Python and 5 UI.

## 1.47.0 (2026-10-17)

- **The dance is written down: the 8-count sheet.** In Dance Studio, **Write the 8-count sheet** saves `dance_sheet.md` in the project folder: the tempo and the length of one 8-count, then each section's group shape, then each shot with when every move begins, what the body does and the start and end pose, plus any reference clips you attached. It is plain Markdown, so any editor or phone opens it and you can print it for dancers.
- **The song's hits are in the dance.** The planner now finds where the song's strongest hits land (counts 1 to 8 from the shot's first beat) and tells the move to land an accent there.
- **Reference clips for moves.** Attach a video, gif or picture to any move (a teacher, a pose). It is copied into the project (`moves_refs`), never changed or moved, shown with the move and listed in the sheet. Removing one deletes only the copy in the project.
- **Check my video looks at the dance.** When a dance was designed, the check now says if the song's tempo changed since, if chorus shots were added with no move, if dance shots are under two seconds, and if a chorus shot is missing the signature move. Free; the item opens Dance Studio.
- **Start a song from a genre.** In Make a song, a menu of twelve starting points (Afrobeats, amapiano, neo-soul, highlife, dancehall, hip-hop, Latin pop, Bollywood and bhangra, K-pop, house, funk and disco, kizomba and soukous) fills in the style words, the words to avoid and a description. Your own words are kept and everything stays editable.
- Not built: separating the song into drums, bass and vocals (stems) to follow the groove more closely, and a vision-model review of finished dance takes; both need models that are not part of the app yet. New tests: 10 Python.

## 1.46.0 (2026-10-17)

- **Dance Studio and the Move Library.** A new **Dance** button on the left rail (and *Dance Studio* in the command palette) opens a library of 104 dances and steps from 16 traditions: Afrobeats, Nigerian traditional, amapiano and South African street, West African social, Central African (soukous, kuduro, kizomba), East African, neo-soul, hip-hop, dancehall and soca, Latin, South Asian, K-pop, jazz and contemporary, swing, funk and disco, house and club, and Middle Eastern. Each move says where it comes from, the tempo it lives at, how much energy it has, what the body does and the poses it starts and ends in. Search it by a word or a tradition. **Be aware:** the descriptions were written from general knowledge and have not been reviewed by dancers of each tradition; moves described less surely say *draft description*. **Add a move** lets you add your own or correct a built-in one (yours always wins; nothing built in is ever changed).
- **Ceremonial and sacred dances are listed for reference only.** Moves that belong to ceremonies (for example bata, indlamu, adowa, adumu) carry a warning, are hidden unless you ask to see them, and are never picked by a design.
- **Design the dance for my song, free and instant.** Pick the traditions (or none), press the button, and PULSEFRAME plans every shot from the song's tempo, sections and energy: one **signature move** danced in every chorus, gentle grooves in verses, bigger moves as the energy climbs, never the same move in neighbouring shots, a phrase of two to four moves in a long shot (one move per 8-count at the song's tempo), the group's shape in each section (a line, a V, a circle, staggered rows) and whether they dance in unison, mirrored or as a canon. *Try different moves* gives another version; *Make signature* on any move chooses the chorus move yourself. It calls no AI and costs nothing.
- **Pose to pose.** Optionally, each move's last pose is set as the shot's end picture (never over one you already wrote or chose), so the video model moves from the start pose toward a named pose instead of improvising. Read it in the shot's Start and End frames.
- The design is written in the same plan the Choreography Engine uses, so every dance shot's prompt already carries it: the move, its counts and the beat line.
- New tests: 10 Python and 3 UI.

## 1.45.0 (2026-10-16)

- **Check my video.** One button (the **Check** button on the left rail, or the command palette) runs every free check at once and lists what to do, worst first: *Fix first*, *Worth a look*, *For your information*. It combines the Export check (missing song, unreadable takes, shots with no take, footage left out, held pictures, takes nobody approved), pacing (shots that hold more than their time can carry), the Director's review (jump cuts, cuts off the beat, a climax cut no faster than the rest, continuity) and the Supervisor's serious findings, without repeating one thing three times: the 12 crowded shots are one item, four jump cuts are one item, each with its shots and a button to the place that deals with it. Nothing is sent, charged or changed; a check that cannot run says so and the rest still run. On Exit Plan it takes about a second. Agents get it as the read-only tool `checkup`.
- **Tell me when it's done.** When a run of renders settles and PULSEFRAME is not the window you are looking at, you hear two soft notes (rising when all is well, falling when something failed), the taskbar icon flashes, the title says what happened until you come back, and Windows shows a notice where it allows one. The toast in the window is unchanged. One tick box in the Render queue (*Tell me when they finish*) turns it off.
- **What each shot has cost, on its timeline card.** A small price on each card (dollars, or Kie.ai credits, never added together; **≈** where the provider reports no price afterwards and PULSEFRAME's own estimate is used, as for fal), and the tooltip says what was bought and the project's total so far. Takes that failed before they were billed add nothing.

## 1.44.0 (2026-10-16)

- **A whole-app check.** Security: `bandit` (no findings at medium and above), `pip-audit` (none), `npm audit` (none), `cargo clippy` (one long-standing note); 1885 Python, 459 UI and 11 Rust tests. A new `scripts/audit-ui.mjs` checks every screen at two widths for overflow, clipped text, unnamed controls, pictures without a description, duplicate ids, tiny targets, tiny type and contrast: nothing was unnamed, undescribed or duplicated; what it found is fixed below. A new test checks that every picture and every link in the guide resolves (55 checks).
- **Easier to hit, easier to read.** Link buttons and chips get a larger hit area without moving anything (a 4 px margin around the link), small chips are at least 24 px, the 10 px labels (*proven*, *major*, *START*, *Layers*…) are 11 px, the direction library's *All* tab is no longer 15 px wide, and the export formats wrap instead of overflowing in a narrow panel.
- **The guide starts with the golden path:** ten steps from the song to the exported film, each with where it is and what it costs.

## 1.43.0 (2026-10-16)

- **The start picture of a performed section is caught mid-dance.** In a chorus, bridge or break, a shot's keyframe is now drawn with "caught mid-dance, on the beat, the performers already in motion (not standing still)" and the first move of each person's choreography (with The Family Circus: Beatrice's Mother Stamp, the aunties' Mama Salute), so the video starts moving instead of from a line of people standing. *Never* on a shot in the Acting panel still turns it off.
- **Bridges and breaks are performed like choruses** (when choreography is written for them): the video prompt gets the choreography whatever the shot's words say. Verses are unchanged: there the action wins.

## 1.42.0 (2026-10-16)

- **A music video where people perform.** Looking at The Family Circus: the chorus shot of four women, with a full choreography written for the chorus ("Mother Stamp", "Mama Salute"), came out as four women standing. Two causes. (1) The Director was told "Performance means acting, not dancing" and "Not dance unless scripted", and was never shown the choreography notes, so it wrote standing shots; (2) at render time the notes were held back from any shot whose own words did not describe dancing, leaving only "applies only if this shot's action is dancing". Now: the Director is told this is a music video (in a chorus, pre-chorus or hook people dance, move to the beat or sing to camera, in shots wide and long enough to show it; in a verse they still move with the music in small ways) and is given the choreography notes of the sections in each scene; and a **chorus shot is given the choreography whatever its own words say** (the staging stays, the dance is added to it), with the notes of people who share steps said once ("Auntie Mercy, Auntie Patience and Auntie Blessing (group dance choreography): …"), each cut to its first move, and the beat line. Verses and other sections are unchanged: the action wins there, and **Always / Never** per shot in the Acting panel still has the last word. Singing was already in the prompt ("X sings along to the reference audio"). Shots planned before this keep their wording, but a chorus shot now dances when it is rendered again; to have the Director rewrite the others, direct the scene again.
- **The model picker is tidier.** Recommended models in a tidy row of buttons, the list and **Refresh list** on one line, the typed model id folded under *Type a model id*.

## 1.41.1 (2026-10-16)

- **Fixed: "Reading model…" flashing above the Render button (1.41.0).** The Video tab's settings were rebuilt on every reading of the model, which started another reading, about twice a second, for as long as the tab was open. The settings are now compared by what they say, so a reading that finds nothing new ends it. Found by running the Video tab in the screenshot harness: 24 to 36 readings in 12 seconds before, 3 after.
- **A loop check for the whole app.** `node scripts/check-no-loop.mjs` (with `npm run dev` running) opens 15 screens in the harness, counts how often each asks the engine the same question, and fails if any keeps climbing. All 15 settle. See docs/TESTING.md.

## 1.41.0 (2026-10-16)

- **Fast draft.** In the Video tab's Settings, a switch: **Final quality** (as before) or **Fast draft**, a quick, cheaper look at a shot before you spend on the best version. Fast draft asks for the model's smallest picture size and, on Kie.ai, swaps Seedance 2 (and 2.5) for Seedance 2 Mini, which does the same job including start and end frames and, in this project, took about 2.3 to 3 minutes against 4 to 8. Where no quicker equal is known the model is kept and only the size changes; the price in the confirmation is the draft's. The choice is remembered on this computer; Final quality is exactly the old behaviour, and a pill beside the Render button says when a draft is on.

## 1.40.2 (2026-10-16)

- **A render that takes a while now says so.** While a video renders, the Video tab shows what it is doing (*in the provider's queue* or *being generated*), how long it has been going, how long this model usually takes **with the same kind of render** (a start-and-end video is timed against start-and-end videos), and a bar; and that you can leave the screen. Looking at Exit Plan: start-and-end videos took 3 to 10 minutes at the provider (Seedance 2 Mini about 3 min, Seedance 2 about 4 to 8 min), where start-only videos on the same model took about 2.5 to 6 min; nothing was stuck. Choosing the Mini model is the faster way to try an end picture.

## 1.40.1 (2026-10-16)

- **Start and end frames, tidied into a golden path.** Found by using it: the prompts were squeezed into slots, pressing the button seemed to do nothing, and the pictures were small. Now: three steps (Start picture, End picture, Render) with the current one marked; the two pictures side by side with **Upload my own** under each; the words for the end picture get the full width and grow with what you write (no scrolling inside a slot), starting as a copy of the shot's prompt with one-tap suggestions; **Create 2 end pictures from the start frame** first shows the price in the panel (no pop-up) with **Draw them** / **Cancel**, then shows **Drawing your end pictures… about a minute** until they arrive; the two newest pictures appear large to choose from (**Use this one**), older ones are folded away; when one is chosen the panel says what the video model will do and to press **Render video**. The Start → End tab's description box grows the same way.
- **Checked across the app:** all 29 guide scenes (review, queue, stalled queue, agents, export, checks, keyframe tools, hand fix, budget, select, compare, direction library, looks, lighting, clean up, models, library, supervisor, acting, layers, lanes, colour, compose, motion library, volume) render without error; all UI tests pass.
- Tests: the price wording per provider; the unchanged-prompt check; the card renders while it loads.

## 1.40.0 (2026-10-16)

- **Start and end frames side by side, in the Video tab.** Under the model settings, a card shows the **start picture** (your keyframe) on the left and the **end picture** on the right, each with **Upload my own…** and its own prompt box. The end picture's box starts as a copy of the shot's prompt, for you to change into what is different at the end (take someone out, move the light). **Create from the start frame** redraws the start picture with your changes (you see the price first); pick one of the two and render the video as usual. A box still identical to the shot's prompt is flagged, since it would draw the start again. The end box now holds up to 2000 characters (it was 600), so a whole copied prompt fits.

## 1.39.0 (2026-10-16)

*This is the version that was shared as 1.38.0 on the way, plus the Start → End → Move flow and the end-picture fixes below.*

- **Export validator.** After every export eight checks run on the finished film and are written beside it as `export_report.json` (and `<film>.export_report.json`): the film's length against the song (within one frame), a **frame ledger** (the frames planned for each shot against the frames its piece really has), **footage left out** per shot (take, shot, the part used, what is left out, and whether a decision records it), the right picture shown, unplanned black, frozen picture (a held last picture of a short take is not counted), missing media (shots that fell back to a storyboard card) and **sound sync** (the first sound of the song and of the film within one frame). Each is pass, warn or fail. The Export sheet shows one sentence and the checks behind *Show the checks*. It builds on the Export Guardian (the picture comparison, black and freeze detection are the Guardian's) and never fails an export. Also from the command line: `python -m pulseframe_analysis.export_validate <project> <film.mp4>`.
- **A safer default for which part of a long take a shot shows.** A shot whose last beat resolves (someone walks away, vanishes, dissolves, hugs, a lid falls shut) now shows the **end** of its take unless you chose a window, so the payoff is the part that stays. Every other shot still starts at the beginning, as before. A shot that still loses footage with no decision recorded is named by the validator. `"take_default": "start"` in `project.json` keeps the old behaviour for a whole project. On Exit Plan this changes 4 of 76 shots (S01-07, S05-06, S08-05, S09-10). The player shows the same part.
- **Video length asked for the shot plus about one frame**, not plus half a second (the half second was never used by the film; a model's own shortest clip still rules).
- **Getting complete shots, in plain words.** The footage panel now says how many shots show all of their take and how many show one part of a longer clip (for most the rest is spare), and how many of those have a choice of yours. For the crowded shots, **Use the suggestion for all N** keeps what each shot builds to (or its opening picture, when it opens on a match cut or a wide view followed by a detail), shows that part of the take you already have, and asks for it alone in the next take (nothing rendered or charged; each is one undoable step).
- **Connect an AI program.** *Agent suggestions* now has a **Connect an AI program** section with ready-made settings for Claude Desktop and Claude Code (Copy buttons) and a check that the engine answers. The MCP server speaks the current protocol versions, sends tool hints (read-only or not), and reads and writes UTF-8 on Windows.
- **Agents over HTTP, on this computer only.** `python -m pulseframe_analysis.agentapi serve-http <project>` serves the same tools to web programs (through a tunnel you open): 127.0.0.1 only, a secret bearer token with lock-out, no web page can call it (Origin and Host checks), propose-only, no film export, JSON up to 1 MB. See docs/AGENTS.md.
- **Agents can ask for renders, never make them.** `render_shots` files a request with its price; only your Apply queues it (the app works the price out and shows it first, checks the provider key, and starts the renderer). `estimate_render` prices without spending. Over 25 USD, 12 shots or three waiting requests are refused.
- **The render queue shows progress, and a stuck queue can be restarted.** One bar for the whole batch ("3 of 11 finished · 2 being made now"), how long each waiting render has waited, and, when nothing has been sent for two minutes, a notice with **Start rendering** (nothing waiting has been billed). Behind it: a running renderer now sees renders queued while it works and never sends one you cancelled; two renderers cannot both send the same render (a render is claimed first); and a renderer that has not shown a sign of life for two minutes is replaced. Found while looking at a queue that sat "Waiting its turn" for over an hour: the exact cause on that computer could not be confirmed (the app had just been reinstalled, which ends a running renderer), so these close every gap found.
- **Start → End → Move, as one flow.** On a shot's Start → End tab: the step names are *Start picture*, *End picture*, *The move, then render*. The end picture box asks "What is different at the end?" and starts with a suggestion from the shot's beats (for a vanishing: who is gone and who stays); tap another suggestion or write your own; a box as long as the whole shot is flagged. **Make 2 end pictures from the start picture** shows the two choices large; once one is chosen a **Suggested move** (the prompt that bridges the two pictures, written from the beats) is offered with **Use it, and let me edit**. Engine: `frames ideas`. Nothing is sent anywhere to make the suggestions.
- **End frames draw what you describe.** The end-frame picture is now made from your description of the end, with the start frame as the reference, and anyone you say has gone (a person vanishing) is left out. Before, the shot's whole text was added to it, which put the vanished person back. (Exit Plan S08-05: the end frame's box held the whole video prompt, so the end picture repeated the hug.)
- **The AI button.** A sparkle button on the left rail (under Supervisor) opens Agent suggestions and its Connect section.
- **The volume bar** is a softly rounded yellow bar.
- **Takes:** a take's small picture plays, muted, while the pointer is on it.
- Tests: the green-then-red footage-loss reproduction with real ffmpeg (an old-style export loses the red without any check failing; the new default shows it), the eight checks, the report, the command line, a transition covering (not shortening) the start of the incoming shot (measured: at most half a second of the incoming take's start is under the dissolve, no frame is shifted), the default window and the length asked of the model. Fixed a test that depended on directory order (`test_frames.py`). Agents get the validator's result from `export_film`. Documentation: `docs/EXPORT_VALIDATION.md`. The validator test also runs as its own step of the engine job in the build workflow.

## 1.37.0 (2026-10-16)

- **The Director plans for the time a shot has.** A video model spreads what a prompt describes over its whole clip, and the film keeps only the shot's own, shorter length, so the last thing in a crowded shot was often paced into the part that was cut away (Exit Plan S08-05: a hug and a child dissolving into light, in 2.5 s of a 4 s clip). Now (1) every video prompt whose clip is longer than its shot says *only the first N seconds are used, finish everything inside them*; (2) the Director is told a shot needs about 1.5 s for each thing that happens in it and about 2 s for a change such as someone vanishing, and to give a payoff its own shot; (3) the shot-list checks flag shots under 1.2 s per beat (was 0.75 and 1.0); (4) **Export** lists the shots that hold more than their time can carry and lets you choose the beat that matters ("Only: ...", suggested: the transformation): the next take of that shot is asked for that alone (your own words for the take, one undoable step, nothing rendered or charged).
- **Director's review.** A free, offline look at the whole cut (command palette): cuts that miss the beat, a hard cut where the music's energy jumps (a flash of white for a lift, a dissolve for a drop), a high point cut no faster than the rest, many shots in a row at the same framing, shots that hold too much, a payoff in the cut-away part of a take, footage left out, and the continuity rules. A finding with a fix offers it as a suggestion; **Suggest all** files them in *Agent suggestions*, where you accept each. On Exit Plan it found 12 crowded shots (S08-05 among them), 4 jump cuts, and a Final Chorus cut at 4.3 s a shot against 2.4 s for the rest.
- **Versions and A/B cuts.** Save the film's choices under a name (which take each shot uses, its window and transition, prompts, keyframes, layers, colour and sound, and the shot plan); go back to any of them (the choices you had are kept first, so going back is undoable); see what is different, shot by shot; and **make both films** for the same stretch and play them side by side on one clock. Only settings are kept: no take or picture is copied, changed or removed. A comparison puts your choices back exactly, even if the program is stopped halfway (the next look finishes the job).
- **Sound and words.** One view of the song's waveform with its beats and sections, the sung or spoken lines, which shots bring sound of their own, and your text and picture layers, on one clock; click to go to a moment.
- **Cast board.** Who wears what, scene by scene, read from the shots' wardrobe notes; marks where one person's clothes drift inside a scene (the model will draw two outfits) or change between scenes. Words only: it can miss what the words do not say.
- **Take bar on the timeline.** Each shot card shows how much of its take the film uses; the rest is left out (amber), or the last picture is held (red).
- **Faster checks and exports.** Take lengths are measured once and remembered in the project (checking 76 shots went from about 5 s to 1.1 s the first time and 0.1 s after). Pieces of the film are encoded two or three at a time (24 shots: 27 s to 20 s; x264 already uses many cores, so more than that does not help); transitions that start from the previous shot are still made in order. *Measured and decided against:* a long-lived engine process: a new engine process starts in 0.1 to 0.4 s, so it would save almost nothing for the risk.
- **Setup that survives a poor connection.** The engine's first-run download of Python is kept as a partial file and resumes where it stopped, is tried again, and is checked against its published checksum (a damaged download is thrown away and fetched fresh); a cut-off unpacking is redone; the package installs are retried with a longer timeout. What already arrived is kept.
- **Automatic checks.** The build workflow now runs on every push to main, every pull request and every version tag: TypeScript, the UI tests, Rust, the engine compiles, and the engine tests on Windows (and macOS too, except for pull requests).
- **Agents.** New tools: `pacing_report`, `focus_on_beat`, `set_transition`, `review_cut`. A proposal now also goes stale if the shot's own prompt changed. See docs/AGENTS.md.

- **Footage is no longer cut away without a word.** A video model makes a clip of a fixed length (often 4 s or more) and a shot may last 1.5 s; the export always showed the first part of the clip and discarded the rest, so action late in a take (for example a hug) could vanish. In the Exit Plan project all 76 shots had leftover footage, 132 s in all. Each shot now has a **take window** (from the start, to the end, from a second you choose, or fit by speed); the Export sheet says how much will not appear and lets you choose; the player shows the same part; the shot's own sound follows the picture. The default is still the start of the take, so existing projects export as before, but the loss is now reported. One undoable step, never touches the take, locked shots keep theirs.
- **Export check (Export Guardian).** Before exporting: song, every take readable, leftover and held footage, takes nobody approved (errors stop the export unless you tick *Export anyway*). After exporting: picture count and sound length against the song, unplanned black or frozen stretches, and every shot compared with the part of its take it should show. Result under the film; a report is saved beside it.
- **Render price sheet** now says when a model's shortest clip is longer than your shots and how much of what you pay for cannot appear.
- **More export formats and a custom size.** Added 21:9 ultra-wide (2560x1080, no longer the same as 2.39:1), 4:5, 4:3, 1.85:1, YouTube 4K, Cinema 4K and *Custom size*. Each project shape defaults to its own format.
- **Fixed:** the Export sheet said "70 of 76 shots rendered" when every shot had a take (it counted a shot whose latest job, such as a lip-sync try, had failed). It now counts shots that have a usable take.
- **Safer saving.** Two engine processes changing the same project at once could silently undo each other (in a test, 165 of 180 changes were lost); shot settings and the undo history are now written one process at a time, with a lock the operating system releases even after a crash.
- **Agents.** A shared agent layer on the same engine: typed tools with risk tiers, an MCP server (`python -m pulseframe_analysis.agentapi serve`), suggestions you apply or reject (*Agent suggestions*, command palette), per-actor undo, an audit log. An agent cannot spend money, delete work, or touch another project. See docs/AGENTS.md.
- Tests: take-window arithmetic and its parity with the player, a real-ffmpeg export of a time-coded clip (which fails on the old behaviour), the Export check, formats, the lock across processes, and the agent layer including hostile input.
- Review: `docs/REVIEW_1.36.0.md`.

## 1.36.0 (2026-10-09)

- **Compose pictures fixed.** The start, end and motion pictures were cropped to a thin 21:9 strip and the empty end box looked a different size; they are now shown whole, 16:9, at one size.
- **Reference library as cards** with large pictures; scene chips under the name; Edit / Remove on hover.
- **Takes** show larger pictures to choose between; the Shot and Video tabs and the Export sheet have calmer spacing.
- **Audit:** every screen of the screenshot harness renders (22 scenes); a rules-of-hooks lint over `src` found no hook-order faults (the 7 reports are API functions named `use…`, not hooks); the picture-drop path uses the same engine checks as the Picture button. `rafter run` can't scan a folder that isn't a Git repository, so the review was by hand.

## 1.35.0 (2026-10-09)

- **Supervisor with pictures.** *Director changes* shows each joined shot's picture, the beats as short lines, cautions as chips, the reason behind *Why*, and *Split back*; three at first with *Show all*. Each finding shows its shot. (Fixed: a hook declared after an early return could crash the sheet when it re-rendered.)
- **Acting, simpler.** Five size cards with a meter; per-character/scene choices, emotional arc and signature gestures are folded away until needed.
- **Shrink the timeline.** A height you drag to is kept, however short (cards shrink with it); the taller default still applies until you choose.
- Tests: hook order in Director changes, remembered chosen height (`supervisorpolish.test.ts`).

## 1.34.0 (2026-10-09)

- **Layers you can find and move.** The Layers panel opens with a short guide (choose when, add, find it, place it), says where a new layer went and offers to show it on the timeline, and shows each layer's start and end. The selected layer has *When it shows* at the top: Start and End, "at the playhead" buttons, a reminder that the bar can be dragged.
- **Add and move layers on the timeline.** A **+ Layer** button, right-click on the Layers row (Text, Picture, Icon, Shape, Colour tint at that time) and dropping a picture file onto the row. Lanes now mean stacking order: drag a bar up or down (or press Up / Down) to bring it in front of or send it behind the layers it overlaps. Empty row says what to do.
- **Bigger shot pictures.** The timeline starts taller (up to 60% of the window when you drag it) and keeps a minimum card height, so the shot pictures are no longer slivers.
- **Colour match** lists only the shots that stand out, with *Show all*; layer rows keep room for the name and show the template tick on hover.
- Tests: lane stacking (`lanestack.test.ts`): packing by drawing order, moving up and down, nothing to cross, the lane and time under a position.

## 1.33.0 (2026-10-09)

- **Directions you can see.** The Direction library, the three proposed directions and the Look picker show a direction by its colours: each card has a band of its palette (colour words such as *dusty orange*, *neon pink* and *ink black* are drawn as the colours they name; a phrase like *black and white* shows both), the name, the origin and a short summary, with a small pill for "fits your song" and "in use". Region tabs replace the row of chips; the detail panel shows the palette as swatches and the brief, with the rest behind *Suits, look and acting* and *What to apply*, and an empty state that invites a pick. The three directions keep their premise, hero frame, mood and look and fold the rest into *More about this direction* (the cards are no longer buttons with buttons inside).
- **Light the story, in runs.** Shots that share exactly the same mood and light are one row (shot range, mood, light), with the reasoning, the wording and the individual shots behind a click. A run's tick box selects all of its shots (with a "some" state).
- **Clean up, bigger and clearer.** Large pictures by default with Small / Medium / Large (remembered), the model and size under each one without cutting them off, a viewer (click a picture: a take plays with controls, arrow keys move through the list, keep or trash from there), and what you keep is dimmed instead of every picture ringed in orange. A destructive "Empty trash…" is now readable.
- **Compose and compare, calmer.** The Start → End tab drops its repeated heading and puts the six end ideas behind *Need an idea?*; side by side, Sound is one control (Off / Left / Right) and the details table is tidier.
- **Pictures in the guide.** New screenshots of Review, the Render queue (with the cheaper-model offer), Keyframe tools, Fix a hand, Plan & budget, the model picker, the take compare, Select & review, the three directions, the Direction library, Looks, Light the story, Clean up, Compose and the motion library; a harness (`docshots.html`, `scripts/docshots-edge.mjs`) regenerates them, and is also a quick way to look at a screen without the app (see docs/TESTING.md). They are made-up scenes, not real project frames.
- Tests: colour words (families, modifiers, phrases, unknown words, odd input, bands), light runs (what joins, what separates, held and chosen, naming, ticks) and Clean up (sizes, remembering, stepping, sizes in words) (`visualfamily.test.ts`).

## 1.32.0 (2026-10-09)

- **Fix only the bad hand.** Mark a hand on a keyframe (drag a box, or **Find the hands for me**, about two cents, then adjust) and only that part is redrawn; the rest of the picture stays exactly as it is. A crop with some context goes to a picture model that can see pictures with one instruction (redraw the hands correctly, change nothing else); the result is blended back through a soft edge and waits as a new keyframe beside the old one. **Use the new keyframe** swaps it in as one undoable step. From a flagged keyframe in Keyframe tools, or a shot's Keyframe tab. 1 to 3 versions, price shown first; the original is never touched; a fix that still fails its check is never re-made automatically. Locked shots, shots with no approved keyframe and models that can't see pictures are refused.
- **A calmer, more polished look** (new `polish.css`: one spacing scale, quiet status marks, one warm button per card). *Review:* the bar, the legend and the banner that all repeated the counts are gone (counts live in the tabs and one quiet sentence), the most serious issue shows first with the rest behind "more details", status is a dot and a word instead of a red capital label, the list scrolls with the sheet instead of inside it, and the footer stays in reach. *Render queue:* quieter headings and borders, aligned actions. *Plan & budget:* clear sections, a short mixed-models note with one button, shorter text. *Keyframe tools:* shorter copy and a "Worth a look" list with a Fix the hand button per shot. *Select & review:* shot numbers no longer wrap. Every action is still there.
- **Fixed:** `mediaUrl` no longer assumes a browser window (it failed when rendered outside one).
- Tests: boxes, crops, the model choice, blending, the whole journey through a fake provider (only the crop and the instruction are sent; the fixed part is laid in; the keyframe is untouched until used; undo), paths outside the project, the model's boxes, the flagged list (`test_handfix.py`, `test_keyframeset.py`); the box maths, the price line and the dialog (`handfix.test.tsx`); the Review headline, issue ordering, swap lines and that the removed clutter is gone (`reviewpolish.test.tsx`). The new layouts were also rendered and looked at before and after in a headless browser.

## 1.31.0 (2026-10-09)

- **Keyframe tools** (Plan & budget, or the command palette). *Check hands in all keyframes:* looks at every approved keyframe of a shot with people in it before any video is made (price shown first, about two cents a picture, needs an AI brain with vision), keeps each result with its picture, and marks shots on the timeline: red ✋ for hands that look wrong, amber for hands worth a look. Flagged shots join "shots may need attention" and the `.` / `,` jump. *Make new keyframes for the ones that failed* does them again on the same model with the correction.
- **Redo keyframes on one picture model.** Shows which models made your keyframes, lets you choose the one to bring everything to, shows the price, makes the others again on it, and pins it for the project. Your own pictures and locked shots are left alone; a model that can't see your character pictures is refused.
- **New pictures wait beside the old ones.** Nothing replaces an approved keyframe until **Use the new keyframes**, which is one undoable step (`Ctrl+Shift+U`). A new picture that itself fails the check is re-made once automatically and stays part of the same swap.
- **Safer:** keyframe paths come from project files that may be shared, so a path that leads outside the project folder is never read, checked or swapped in.
- Tests: the plan and the run for the hands check (what is looked at and skipped, cost, no vision brain, results kept by picture, no repeat, one failure not stopping the rest, a changed keyframe dropping the old result, the cards), making failures again, choosing the target model (most used, pinned, explicit, refused ones), redoing on one model, the status, using the new ones (newest, locked, failed check, subset, undo, a gone file), paths outside the project (`test_keyframeset.py`); the wording and the sheet (`keyframetools.test.tsx`).

## 1.30.0 (2026-10-09)

- **Choose your picture model and video model in the wizard** (optional, under *How it renders*), and in Plan & budget. Each model shows its real price, whether a real render has proved it, whether a picture model can see your character pictures, and a plain blurb: what it is good for, when to consider it, what to keep in mind. Choosing one fixes it for the project, which keeps characters consistent; the advice to use **one picture model for the whole project** is shown, and Plan & budget now warns when a project's keyframes come from more than one picture model and none is pinned.
- **Better handling of hands and anatomy.** *Prevent:* people in a shot add a line asking for correct anatomy (stronger when hands hold, touch or work), and models with a negative prompt are told to avoid extra, missing and fused fingers. *Flag:* the keyframe check and the take review now look at hands and limbs as a problem of their own (**Hands and body**), counting fingers and checking where hands hold each other, with a severity: clearly wrong hands fail a keyframe, soft ones pass with a "look at the hands" note. *Fix:* a failed keyframe is re-made once with a standard correction (five distinct fingers, one hand in front of the other); a flagged take carries it into Fix. This lowers the odds; it cannot remove them, and the checks need a vision-capable AI brain.
- **Retry a failed render on a cheaper model.** A failed render in the Render queue offers up to three cheaper, proven models with their prices; one click (after a price confirmation) queues the shot again. Never for content-filter refusals, key or credit problems, or renders that may already be billed; end-frame shots only go to models that take one; pictures keep their model. **Retry failed videos on a cheaper model automatically** (Plan & budget, off by default) does it by itself, once per shot, only for failures during the current render, only to a cheaper model, and inside the budget.
- Tests: blurbs for every model family, the picker list and the mixed-model warning (`test_model_choice.py`, `modelchoice.test.tsx`); the anatomy guard, negative prompt, prompt placement, checker schemas and verdict rules, and the keyframe check wording (`test_anatomy.py`, `keyframecheck.test.tsx`); what is offered, what is never offered, sending, once only, budget refusal, the automatic path and its limits (`test_retrycheap.py`, `cheaperretry.test.tsx`).

## 1.29.0 (2026-10-09)

- **Compare takes on one clock.** The side-by-side view in a shot used to play the two takes separately, so they drifted apart. Now there is one set of controls for both: Play/Pause, a slider, one-frame steps back and forward, speed (¼×, ½×, 1×, 2×), Loop, and **Swap** to switch sides. The longer take sets the clock; a shorter one holds its last frame. Sound can be turned on for one side at a time. A table under the pictures shows only what differs: model, length and price (and which cost less in the same unit).
- Checked in a real browser with two clips of different lengths: frame steps move both by 1/24 s, scrubbing past the shorter clip leaves it on its last frame, playback and 2× speed keep both together, and Loop and stop-at-end both work. Not checked: the look of the view in the app window, and drift while the window is drawing normally.
- Tests: the clock sums (clamping, one-frame steps, when to pull a drifting clip back, the end), the differences table (model, length, price, units, unknown values) and the view's markup (`compare.test.tsx`).

## 1.28.0 (2026-10-09)

- **Undo for changes to a shot.** Approving a take or keyframes, choosing a keyframe, changing a shot's start frame, end frame, motion or take prompt, and locking or unlocking a shot are recorded, and a note offers **Undo** right after. `Ctrl+Shift+U` undoes the latest (and again to go further back), `Ctrl+Shift+Y` redoes, and the command palette names the next one (*Undo: Approve take · S01-04*). Only small settings are put back, never a picture, video or take, so nothing is lost either way. A new change ends the redo trail; the last 100 changes are kept in `undo.json` in the project.
- **Removing a motion from the library can be undone** (note under the list); removed motions wait in a hidden trash, the last 20 are kept.
- **Safer:** the change history of a project may come from someone else's `.pulse` file, so it is never trusted: an entry is applied only if it names one of the five settings files, plain keys at the right depth, and a value of the right kind (a picture must be a `project:` path with no way out of the project; settings must be small), and a history with one bad entry is refused whole. The library and trash indexes now also refuse any entry whose file name is not a bare name.
- Tests: recording and putting back (approve, lock, end frame, start from the previous shot, keyframes in bulk, motion), no entry for a failed or empty change, redo, the cap, a damaged journal, 13 kinds of hostile entry, library trash and restore (`test_shothistory.py`, `test_motion_pack.py`, `compose.test.tsx`).

## 1.27.0 (2026-10-08)

- **Motion library: tags, search, preview, and moving it between computers.** Give a motion up to 8 tags (*Add tags*), find one with the search box or the tag buttons (name or tag), and see it play by hovering over its picture (or tabbing to it). **Export the library…** writes every motion, with its name and tags, to one `.zip`; **Import a library…** adds them on another computer. Motions you already have are skipped.
- **Prove a video model yourself.** Under a Start → End shot, **Check where the take landed** measures how close the take's last frame is to the end picture, against the start picture (free, local; the same measure as the table in docs/END_FRAMES.md). If it landed, **Mark this model as proven** takes away the "not yet proven" warning for that model on this computer; a missed take cannot be marked, and the check is repeated by the engine at that moment so the screen cannot claim a result. *Proven models* lists the built-in and your own, and **Forget** removes one of yours.
- **Timeline for each project.** Zoom, height and a new **Compact** mode (`Ctrl+Shift+J`, or the button by the zoom) are remembered per project instead of once for everything; a project with none of its own starts from the old shared setting. `.` and `,` jump to the next and previous shot that needs attention (also in the command palette).
- **Safe by design (Rafter secure-design walk, ingestion):** an imported library zip is never unpacked wholesale. Only `manifest.json` and files whose names it lists AND that match `<10 hex>.mp4|mov` are read; the entry count (601), the declared total (3 GB), the manifest (2 MB) and each video (100 MB, counted while copying, whatever the zip says) are capped; every video is re-checked as a real 3 to 30 second MP4/MOV; ids, pictures, sizes and fingerprints are made here, never taken from the file; names and tags are cleaned; nothing is written outside the library folder, and the temporary copy is always removed. The proven-models file ignores damaged entries and names that are not plain model names.
- Tests: tags and cleaning, export/import round trip, duplicates, path-traversal and wrong-type names, non-video files, missing members, entry/size limits, a full library (`test_motion_pack.py`); the measure, the verdicts, recording, forgetting, damaged and hostile record files (`test_proof.py`); the saved timeline layout, clamping, blocked storage and shot stepping (`timelineView.test.ts`); search, tag counts, tag typing and the proof wording (`compose.test.tsx`).

## 1.26.0 (2026-10-08)

- **Hide the timeline.** Like the inspector, the timeline can be put away to give the video the whole window: the button next to the inspector's in the top bar, `Ctrl+J`, or *Hide the timeline* in the command palette. A thin bar at the bottom (*Show the timeline*, with the playhead time) brings it back. The choice is remembered. Playback, the transport controls and full screen are unaffected.
- Tests: the remembered setting (a missing or blocked store is fine), the shortcut and its documentation (`panelstate.test.ts`, `shortcuts.test.ts`).

## 1.25.0 (2026-10-08)

- **Seedance chaining.** When the shot after this one picks up where it ends (this shot lands on the next one's start, or the next shot continues from its last frame), PULSEFRAME asks Kie's Seedance models for their true last frame (`return_last_frame`), downloads it with the take, and the next shot starts on exactly that picture instead of one read out of the compressed video. A lip-synced take uses the frame saved for the video under it. If the provider doesn't return one, or the download fails, nothing breaks: the frame is read from the video as before. The Start → End tab says which will be used.
- **Fixed:** reading the last frame of a take failed for clips with a slow frame rate (about 12 fps or less: the request for "the last 0.08 seconds" found no frame), which broke *Continue from the previous shot's last frame* and *Extend this take* for such clips. It now asks again for a little more each time.
- Tests: when the last frame is requested and when it is not, how Kie hands it back, keeping it, using it for the next shot, lip-sync and missing-file cases, and frame rates from 6 to 60 (`test_chaining.py`).

## 1.24.0 (2026-10-08)

- **Motion library.** Motions you use again and again (a rehearsal clip, a walk cycle, a dance move) can be kept once, on this computer, for every project. In Compose → Motion, **My motion library** shows each saved motion with a picture, a name and its length. **Use for this shot** copies it into the shot; **Add a video to the library…** saves a new one (MP4 or MOV, 3 to 30 seconds, checked first); **Save this shot's motion to the library** keeps the one you just chose; click a name to rename it; **Remove** deletes it from the library (shots that already use it keep their own copy). The same video added twice is kept once. Free and local.
- Tests: saving, de-duplicating, renaming, removing, missing files, a damaged index, ids from outside that must not reach other files, using a saved motion in a shot (`test_compose.py`, `compose.test.tsx`).

## 1.23.0 (2026-10-08)

- **Write the prompt for a start-and-end-frame shot, or be helped to.** In the Compose tab (Start → End and References), choose **I'll write it** and the prompt box becomes the real prompt of the take, not a note appended to PULSEFRAME's. Your words say what happens; the pictures show the look. Under the box:
  - **Write it for me:** say it in your own rough words ("little Sege is hugging older Sege, then a bright light comes out of his chest and little Sege disappears") and get a prompt that works: written by your AI brain when one is set up (free on a local model), otherwise put into order by a careful template. It says how it read your description and gives up to three tips ("make the shot at least 6 seconds").
  - **Recipes for shots like this:** ready-made descriptions of what two pictures make possible, with the shot's people filled in: dissolves into light and is absorbed (your example), ages in front of us, turns into particles, walks into the close-up, turns to face us, something appears, reaches out and touches, move smoothly to the last picture.
  - **Live checks while you type:** no change described (only how it looks), more events than the seconds can hold, a cut (one take can't cut), mostly "don't"s, words in quotes (models draw them as text), something vanishes with nowhere to go, over the model's character limit, and your description of the ending not reflected in the words.
  - **Use only my words:** also leaves out PULSEFRAME's camera, setting, light, wardrobe, character and continuity lines (the look, the style lock and the no-text rule always stay), for when your prompt says all of that itself.
  - **Show exactly what will be sent:** the final prompt, its length against the model's limit, and anything left out to fit.
  Your own words replace what the shot DOES (its beats and timed acting, arc, business and choreography, which would compete with them); the characters' locked designs, the look and the camera stay unless you choose *only my words*. The choice is kept with the shot.
- Tests: the checker, recipes, template writer, the writer with and without a brain, what the render sends and what the preview shows (`test_promptwriter.py`, `promptpanel.test.tsx`).

## 1.22.0 (2026-10-08)

- **Compose: three ways to make a shot, one tab.** Every shot's inspector now has a **Compose** tab (`E` opens it) with a switch for how the shot is made:
  - **Start → End:** a start picture and an end picture; the model animates between them. Bring your own pictures (Midjourney, Photoshop, anything) with *Use my image…* or by dropping them on either slot.
  - **References:** pictures of your people, places and things go to the model as references, with no start frame, so the model invents the opening. The shot's reference pictures are managed right there.
  - **Motion:** a video of a movement (a dance, a walk, a performance) and a picture of your character; the character performs the movement. This is Kling Motion Control (3.0 and 2.6) and Wan Animate on Kie.ai, which were in the catalog but hidden from every picker because they are not ordinary video models. Choose facing (follow the video or the picture), quality (1080p or 720p) and whose background; the video is checked (MP4 or MOV, 3 to 30 seconds, under 100 MB) and the screen says what will happen if its length differs from the shot's.
  - Each way has its own model list (only models that can do it), and **one line of direction for the take** that goes into the prompt for that take only.
- **Safer file handling:** a shot id is now checked against the plan before it is used in a file name when bringing your own start, end or motion pictures (a made-up id such as `../../x` could have written outside the project). ComfyUI is only ever downloaded from ComfyUI's own GitHub releases and only when GitHub publishes a checksum for it.
- **Security scan with Rafter:** `rafter secrets .` over the whole repository (patterns engine) found no secrets. Rafter's remote code analysis (`rafter run`) needs a Rafter API key, which this machine doesn't have; see docs/TESTING.md.
- **Other scans:** Bandit (medium and above) found one high-severity item, a SHA-1 used only to name a cache entry for a take (now marked as not a security use); pip-audit found no known vulnerabilities in the engine's pinned packages; npm audit found none.
- Tests: motion state, video checks, requests for Kling 3.0 and 2.6, motion/reference/note takes with a mock provider, the three modes' model lists, the tab and its helpers, shot-id and download hardening (`test_compose.py`, `compose.test.tsx`, additions to `test_frames.py` and `test_comfy_install.py`).

## 1.21.0 (2026-10-08)

- **One-click ComfyUI.** In Settings → ComfyUI, when no copy is found, **Install it for me** shows what will happen before anything is downloaded: ComfyUI's official portable build for your graphics card (NVIDIA, AMD or Intel) from its GitHub releases, about 2 GB to download and about 13 GB of room, where it goes (a folder of its own), and that deleting that folder removes it. Press **Install ComfyUI**: it downloads (resumable if interrupted), checks the file against GitHub's published checksum, unpacks it with the tar that ships with Windows (no extra program), registers it and starts it; **Find ComfyUI** then sets up the ready-made workflows. Refuses with a plain reason when there is no suitable card or not enough disk space, or the folder isn't empty. Windows only; Mac users are pointed to ComfyUI's official app.
- **Start and end frames now work on Kie.ai's models, which is where you render.** Seedance 2.0, Fast, Mini and 2.5 (first + last frame, with the references left out as Kie requires, and a last frame never sent alone) and Kling 3.0 (first and last frame through its one picture list, never a character sheet). Before, Kie's Seedance 2 was held back from end frames on a cautious assumption, and Kling 3.0's frame list was not recognised, so the Start → End tab would have said they couldn't. Also read from Kie's schemas: Kling 2.1 Pro and 2.5 Turbo Pro, Hailuo 02, Seedance 1 Lite, Wan 2.7 and 3.0, MiniMax H3, Gemini Omni Flash. Marked as not yet proven with a real render; Hailuo 02 is.
- Tests: the build chosen for each card, the plan and every reason it refuses, resumable and checksum-checked download, real unpacking of a 7z with Windows' tar, registering, the Seedance and Kling payloads (`test_comfy_install.py`, `test_frames.py`, `comfyinstall.test.tsx`).

## 1.20.0 (2026-10-08)

- **Start → End frames, first class.** Every shot's inspector has a **Start → End** tab (and `E` opens it for the shot under the playhead). Two big slots, a three-step guide (start frame, end frame, render) that always says what is next, and one **Render start → end** button that shows the price first. Bring a picture from Midjourney, Photoshop or anywhere by pressing **Use my image…** or by **dropping it on either side**; the start slot also continues from the previous shot's last frame or remakes the keyframe. End frames can be your own, the next shot's start (the two shots flow with no cut), or left to the model. Ideas for how a shot ends are one tap away, transformations first ("the same pose, now decades older"). The tab gets a dot when the shot has an end frame.
- **The Lighting Designer.** *Light the story* (rail button, command palette, or the link in a shot's Camera & lighting) reads the mood of every shot, from the Director's feeling, the sung words, the action, the performance intensity, and how loud the song is at that moment, across 17 moods. It plans the light for each: the kind of light, its direction, colour temperature, contrast, accent colour, practical lamps, haze and how the light moves. A scene keeps one light unless the mood really turns; night scenes are never lit as day; loud parts get more contrast and tender or grieving ones stay soft. A colour strip shows the film's emotional arc; apply to all, or only the shots you tick; lights you chose yourself are left alone unless you ask; one press of **Undo** puts everything back. Eight new light choices join the picker (soft window light, hard midday sun, dappled, warm/cool split, cold fluorescent, top light, under-lit, sodium streetlamp). Free; nothing is rendered or billed.
- **Midjourney, through Kie.ai.** Midjourney has no public API, so this goes through Kie.ai's Midjourney endpoint and is marked untested until a real render is run (it is built from Kie's published request; see the guide). Pictures you make in Midjourney itself work everywhere by dropping them on a shot's start or end frame.
- **Dance check fixed:** a damaged or absurd tempo in a song map (a billion BPM, for one) could make the Dance check build a grid of a billion beats and never return. Impossible tempos now mean "tempo unknown" and the check returns at once.
- Tests: the frames stage (own start image, locked shots, bad files), the mood reader, light design, planning, applying, undoing, the strip colours, the Midjourney request and polling shapes, the damaged song maps.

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
