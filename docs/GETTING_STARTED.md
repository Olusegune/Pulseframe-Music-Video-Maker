# Getting started with PULSEFRAME

PULSEFRAME turns a song into a directed music video. You bring the song (and, if you have them, lyrics, a script and character art). PULSEFRAME listens, plans every shot on the beat, renders the shots with the AI video models you choose, checks them, and exports the finished video with your song as the soundtrack.

You stay the director. Nothing is ever charged to your accounts without a confirmation that shows the price first.

---

## The golden path, in order

The short way from a song to a finished film. Each step says where it is and what it costs; **free** steps cost nothing and can be repeated. The cheap, local choice is the default at every step; the expensive one is always one click away and always says what it costs.

0. **Once: choose how it runs.** *Settings → AI brain*: a model on your computer (Ollama or LM Studio) is free and is used automatically when one is running; OpenAI and Gemini are paid. *Plan & budget*: **Balanced** (Kling video, about a third of Seedance's price) is the default; **Premium** is Seedance 2. *Settings → ComfyUI*: install free pictures, video and music models with one button each. *(free)* → sections 12, 29, *Free and cheap AI*, *Free models*
1. **Song and words.** Home → *Create from song* (or *New Project*): the song, its lyrics, a script if you have one. Name who sings what in the lyrics if you like: `[Chorus: Amara + Sege]`, `(Sege, spoken) Yes, we know`. No song yet? *Make a song*: free on your computer (ACE-Step) or with ElevenLabs credits. *(free, or your ElevenLabs credits)* → section 2, *Voices*
2. **Plan.** *Direct my video*: shots on the beat, every shot with something to do. In a chorus the Director has the people dance, and it knows who voices each line. *(a few cents of AI, or free with a local brain)* → sections 3, 25
3. **Voices.** Open **Voices**: who sings, speaks or raps each line. *Suggest from the audio* proposes sung or spoken, and a lower or higher voice, for you to accept. Spoken lines are acted and not danced. *(free)* → *Voices*
4. **Dance.** Open **Dance**: pick traditions, press *Design the dance for my song*. One signature move for the chorus, gentler moves in the verses, the 8-counts and each move's end pose are written into every dance shot. *Write the 8-count sheet* for rehearsal. *(free, instant)* → *Dance Studio*
5. **Check the video.** The **Check** button (left rail) runs every free check at once: the export check, pacing, the Director's review, the dance (tempo, chorus shots with no move, takes where nobody moved), added frames with nobody assigned, voices, lip-sync windows. It lists what to fix, look at or note. *(free)* → section 8
6. **References and keyframes.** Character pictures, then **Generate all keyframes** (the orange button at the top right while keyframes are the next step): every shot without one, the price shown first, then a contact sheet of all of them to approve, retry or lock. Frames you insert take your cast and place by default. *(a few cents each, or free with ComfyUI)* → sections 19, *Insert a frame*
7. **Try the shot.** On the Video tab, **Fast draft** gives a quick, cheaper look. *(cents)* → section 22
8. **Make the shot.** **Final quality** and **Render video**. Simple Mode uses Kling; **Premium · Seedance 2** is one click with a cost warning. For a shot that must end a particular way, use **Start and end frames**. *(the shot's price, shown first)* → sections 5, 22, *Which video model Simple Mode uses*
9. **Choose the take.** *Takes*: play them (they preview on hover) and press **Use this take in the video**. *(free)* → section 5
10. **Fix what is not right.** The quality ladder, hand fix, a different part of the take. A mouth early or late: **Measure it for me (free)** on the Video tab, then **Use** the suggested nudge. → sections 14, 16, *Keeping a singing mouth in time*
11. **Check the film.** Open **Export**: the footage panel says how many shots show their whole take; the crowded shots have one-click suggestions. Check again with **Check**. *(free)* → section 8
12. **Export.** Press **Export video**. The finished film is checked against the plan by eight checks, shown under it and saved as `export_report.json`. *(free)* → section 8

**Not sure what to do next?** The line under the golden strip names the next free step. **Prepare my video (free)** does the free preparation in one press (voice suggestions, the dance if there is none, every check). In *Plan & budget*, each mode card shows what finishing would cost. Before any render is paid for, the free check runs and lists anything that must be fixed first. New here? On Home, *try a free sample project first* makes a small project you can play with at no cost.

An AI program (Claude, ChatGPT) can look at the project and suggest changes from the **AI** button on the left rail; every change and every render waits for your Apply. → [docs/AGENTS.md](AGENTS.md)

---

## 0. First launch

**Language.** Press the globe at the top of the Home screen and choose **English**, **한국어** or **简体中文**, **Español** or **日本語**. The same choice is in *Settings → This computer → Language*. The app reloads in that language. What is sent to the picture and video models stays in English, your own writing is never translated, and preset, look and dance names, this guide and most messages from the engine are still in English. The translations have not been reviewed by a native speaker.

The first time PULSEFRAME opens on a new computer it sets up its engine (the part that listens to songs, times lyrics and talks to the AI renderers). This is automatic, needs an internet connection, and happens only once: about 2 GB, or about 3 GB with an NVIDIA graphics card, which PULSEFRAME then uses to analyse songs faster. The first song you analyse also downloads the lyric-timing model once.

---

![The Home screen on a first visit: drop a song, or choose Create from song or New project](img/home.png)

On a first visit Home asks one question: **Create from song** (the AI plans the cast, places and every shot, and you approve each step) or **New project** (you bring the song, script and pictures, and the Director plans from them). Click the *Drop a song here* area to choose a file instead of dropping one. **Try the free sample project** costs nothing: nothing is generated, sent or billed.

![The Home screen once you have projects: carry on with the last one, start something new, or open an earlier one](img/home-returning.png)

Once you have projects, Home opens with **Continue where you left off**: your latest project, where it stands and the next step, with its first approved keyframe as its picture (a waveform until there is one). Beside it, *Start something new* has the same ways in. Below are the other actions (open, import, make a song, new show) and, under *Earlier projects*, the rest, each with a coloured status dot and when you last worked on it (*Today*, *Yesterday*, *3 days ago*). A project whose song was never fully listened to says *Song not mapped yet*: open it to carry on. Hover a card to see its full title; the **×** on a card removes it from the list (the project stays on disk). Projects with the same name also show their folders.

### Dance Studio

![Dance Studio: choose where the dance comes from, design it for your song, browse the moves](img/dance-studio.png)

The **Dance** button on the left rail (or *Dance Studio* in the command palette) holds the Move Library: 104 dances and steps from 16 traditions around the world (Afrobeats, amapiano, neo-soul, highlife-style West African, Central and East African, hip-hop, dancehall, Latin, bhangra and other South Asian, K-pop, jazz, swing and funk, house, Middle Eastern). Each move gives its tempo, its energy, what the body does and the poses it starts and ends in.

The Dance Studio has three parts: the traditions on the left (each with a picture), the moves in the middle (as a grid or a list, with search), and the selected move on the right (how it starts, moves and ends, and any reference clips you attached). The pictures are illustrations of whole traditions, not of single moves, and are never sent to any model. The design controls stay at the bottom.

1. **Where should the dance come from?** Choose one or more traditions, or none for everything that fits the song's tempo. **Browse** under a tradition only filters the list; the tick is what the design uses. Optionally press **Make signature** on a move to choose the chorus move yourself.
2. **Design the dance for my song.** It is free and instant and calls no AI. It plans every shot from the song's tempo, sections and energy: one signature move in every chorus, gentler moves in verses, a phrase of moves in a long shot, the group's shape and whether they move in unison, mirrored or as a canon. **Try different moves** gives another version. The plan goes into every dance shot's prompt.
3. **Pose to pose** (on by default) also sets each move's last pose as the shot's end picture, unless the shot already has one. Open the shot's Start and End frames to see and edit it.

Add your own moves, or correct a built-in one, with **Add a move**. Moves from ceremonies are shown for reference only (tick *Show ceremonial moves*) and are never used in a design. The built-in descriptions are written from general knowledge and have not been reviewed by dancers of each tradition: correct anything you know better.

Once a dance is designed, **Write the 8-count sheet** saves it as `dance_sheet.md` in the project folder, for rehearsal or for dancers. Each move can carry reference clips (**Details**, then **Attach a reference clip**): they are copied into the project and listed in the sheet. **Check my video** also looks at the dance (a changed tempo, chorus shots with no move, very short dance shots). In **Make a song**, *Start from a genre* fills in the style words for twelve genres.

### Voices: who sings or speaks each line

![Voices: each lyric line with who voices it, how, and what the audio suggests](img/voices.png)

The **Voices** button on the left rail (or *Voices* in the command palette) says who sings, speaks or raps each lyric line. Press the names of the people who voice a line and choose *sung*, *spoken*, *rapped*, *ad-lib* or *together*. Lines with no one named are taken to be the lead's, as before. **Suggest from the audio** listens to the singing voice and suggests sung or spoken for each line; **Fill in the confident suggestions** accepts only the sure ones, and nothing is kept until you press **Save**. You can also write it in your lyrics before the song is listened to: `[Chorus: Amara + Sege]`, `[Bridge: spoken]`, `(Sege, spoken) Yes, we know`.

Unsaved voice assignments stay as a draft until **Save**. Closing, Escape or clicking the backdrop asks before discarding them; **Cancel** keeps editing. While a save is in progress, assignments and closing are unavailable so later edits cannot be accidentally cleared.

![An unsaved voice assignment is protected when closing](img/voices-unsaved.png)

It decides whose mouth moves in a shot, what the Director shows for the line, and that speech is acted and not danced.

**Hear each line before you give it a person.** Every line with a time shows the shape of its sound and a play button (Hear line); the selected line has a larger shape and **Hear this line**. It plays only that line, from the singing voice on its own when PULSEFRAME has taken it out of the song, otherwise from the whole song (the sheet says which). Starting another line stops the first. It reads the song file on this computer and sends nothing anywhere.

### Insert a shot anywhere: cards, pictures, clips

**+ Add → Shot…** on the timeline (or *Insert a frame* in the Actions menu) adds a new shot. Choose **At a moment** to put it anywhere in the song, even inside a shot (the shot is split there and put back together if you remove the frame), or **Next to a shot**. Choose what it shows: something generated, a colour card, a **Text card** (your words over a colour, gradient or picture, for example a card that reads *People get therapy.*), your picture or your clip. Everything but a generated shot is free. It is an ordinary shot afterwards.

### Insert a frame: who and where

When you insert a generated frame, **Who and where** decides who the video model is shown. The default is the same people, place and references as the neighbouring shot, so the cast looks like your cast. Choose *Choose the people* for someone else, or *Nobody* for a place or an object. Frames added with nobody show up in **Check my video**, and the **Frames you added** list has a button to give them their neighbour's people.

### Which video model Simple Mode uses

Simple Mode renders with **Kling**, which is close to Seedance 2 at about a third of the price per shot. On the Video tab, **Premium · Seedance 2** switches the shot (and the rest of this project) to Seedance 2, with a warning that it costs about three times as much. The price of a shot is shown before anything is sent. The setup wizard's *Balanced* is the same Kling choice; *Premium* is Seedance 2.

### Keeping a singing mouth in time

A singing shot always shows the start of its take, because the recorded voice starts there. If a mouth is still a little early or late, use **Mouth too early or too late?** on the Video tab to move it by tenths of a second when you export. **Check my video** lists singing shots whose chosen window puts the mouth out of time.

Who is taken to sing: in a quiet story scene (see **Direction**) the song is heard as a voice-over and no mouth is synced unless the shot says someone sings ("sings", "at the microphone", "lip-syncs"). A band or a crowd is never the singer when the lead is elsewhere. When a sung shot is likely not to sync, the Video tab says why under **Why the mouth may not sync** (a small face in a wide frame, too many reference pictures, a buried instruction). The best setup is a close or medium close-up of the singer alone with only their pictures as references. Under **Does this person sing this on screen?** you can always say yes or no for a shot, or choose **Silent: no singing or talking** for a shot where nobody sings or speaks (no mouth is synced, no spoken line is sent, and the prompt asks for resting mouths). When **Measure it for me (free)** cannot read the take, **Look at the mouth with the AI brain** sends about a dozen frames to your AI brain (free with a local one) and suggests the nudge.

### Free and cheap AI

**AI brain** (Settings): PULSEFRAME uses a model running on your computer (Ollama or LM Studio) for planning, directing and reviews when one is running, and tells you so. OpenAI and Google Gemini are choices too; they are paid per use and much more expensive than a local model, and the screen says so. **Plan & budget, New and cheap models** lists the cheapest and newest video models (the latest Wan, LTX and others) with prices, plus the free models installed in your ComfyUI, and **Use for this project** switches to one.

### Free models: pictures, video and music

In **Settings, ComfyUI**, press **Find ComfyUI**, then install what you want with the button on each ready-made workflow: SDXL for pictures, Wan 2.2 5B or LTX-Video for video, and ACE-Step for music. They are free and run on your graphics card; each shows its size. In **Make a song**, *Free on this computer (ACE-Step)* then makes the song with no credits. On a singing shot's **Video** tab, **Measure it for me (free)** suggests the lip-sync nudge, and in **Voices**, *Suggest from the audio* can tell a lower voice from a higher one.

### Scene direction, art style, instruments, model plans

Four free panels on the left rail shape the film before anything is spent.

- **Direction:** how each scene is played (naturalistic, restrained, expressive, symbolic dance, full choreography), read from your screenplay, lyrics and music, with the reasons. Your choice always wins. A quiet scene stays quiet whatever the music does.
- **Art style:** the kind of video (Anime, 2D Cartoon or Stylized 3D) and its look, a Style Bible (proportions, palette, lighting, materials, animation rules), a different look for one scene, a different look for one shot (a "Look for this shot" choice on the Shot tab; the shot's own look wins over its scene's and the film's), and what changing the look leaves behind. Reference pictures give identity only in a drawn, modelled or crafted look.
- **Instruments:** which instruments the song plays and when. Shots where one plays and the shot does not show it get a recommendation you can accept one by one or all at once.
- **Model plans:** Economy, Balanced and Premium for the whole film, shot by shot, with what each costs and why. Nothing is rendered or spent.

In Director Mode, **The exact prompt** under the keyframe and the video shows every word the model is given and lets you rewrite it. Your version is used exactly as written until you go back to PULSEFRAME's.

### Watch my film

**Watch my film** (Finish on the left rail, or the command palette) lets an AI watch a small preview of one part of your film, with its sound, and tell you what it saw and heard. Choose where the part starts and ends (up to two minutes). The sheet says who gets the clip (Google Gemini, with your own Google key), exactly what is sent, what is kept, and about what it will cost. Nothing is sent until you press **Send and watch**. The answer is a list of notes by time, worst first, each with its shots; it only writes notes and never changes your film. The preview is deleted from your computer when it is done.

![Watch my film: the part, who gets it and the price, then notes by time with their shots](img/watch.png)

### Check my video

**Check my video, Review and Continuity read the same way.** Each has the title with one plain sentence of what was found under it, its own buttons and Close at the top, a dim line saying what it is and what it will not do, the list, and a foot with a note on the left and the buttons on the right with the main one last. In every list a coloured dot says how urgent a row is: red for fix first, amber for worth a look, grey for information. A row's shots are buttons that take you to the shot.

![Check my video: what to fix, what to look at, and notes, each with its shots and the button that deals with it](img/checkup.png)

The **Check** button on the left rail (or *Check my video* in the command palette) runs every free check in one go: the Export check, pacing, the Director's review and the Supervisor. It lists what to do, worst first. Each item names its shots (click one to go to it) and has a button to the place that deals with it (Export, the Supervisor, the Director's review, the Render queue). It sends nothing, charges nothing and changes nothing, and takes about a second.

### When renders finish and what a shot cost

Leave PULSEFRAME while renders run: when they settle you hear two soft notes, the taskbar icon flashes and the title says what happened (switch it off with *Tell me when they finish* in the Render queue). Each shot card on the timeline shows what it has cost so far, in dollars or Kie.ai credits (**≈** marks an estimate, for providers that report no price afterwards); hover for what was bought and the project's total.

## 1. Connect your accounts (once)

Open **Settings** (the gear icon, or **File → Settings…**, `Ctrl+,`). It has four tabs: **Accounts** (your keys), **AI brain**, **This computer** (ComfyUI, models on this computer, interface size) and **Updates**. On **Accounts**, paste the keys you have. Most people need two: one to make pictures and video (Kie.ai is the usual first choice) and one for the AI that plans the film (OpenRouter costs little, OpenAI costs the most); one Google Gemini key can do both, and with ComfyUI and a free AI on your computer you need none. Keys are stored by your computer's secure credential store, never inside your projects.

![Settings, Accounts tab: how many keys you need, what is already covered, and the keys grouped by what they are for](img/settings.png)

The **This computer** tab holds what belongs to this machine: the interface size, ComfyUI (free renders on your own graphics card) and the AI models that run on it.

![Settings, This computer tab: interface size, ComfyUI and the models on this computer](img/settings-computer.png)

| Key | What it's for | Needed? |
|---|---|---|
| **OpenAI** | The Director Engine (creative directions, treatment, shot direction) and visual Review | Recommended |
| **fal.ai** | Video and image models (Seedance, Kling, Veo, Wan, Hailuo, Happy Horse, Sora, Nano Banana, Seedream, lip-sync…) | At least one renderer |
| **Kie.ai** | The same families of models, billed in Kie credits | Optional |
| **Google Gemini** | Veo 3.1 video and Nano Banana images directly from Google | Optional |
| **ElevenLabs** | Voices for spoken scenes, and songs from Eleven Music (the music API needs a paid plan) | Optional |

You can start without any keys: song analysis and planning from a script work offline.

---

## 2. Start a music video

1. On the Home screen, **drop a song** onto the window or click **Choose Music** (MP3, WAV or M4A). No song yet? **Make a song** composes one with ElevenLabs Music from your lyrics or a description (see *Making a song*, section 23).
2. Give it a title.
3. **Lyrics** (optional, but worth it): paste them with section tags like `[Verse 1]`, `[Chorus]`, `[Bridge]`. PULSEFRAME uses them to find the song's real structure and to time every line.
4. **Script** (optional): if you've written scenes and shots (PDF or text), add it. PULSEFRAME will follow it exactly.
5. **Characters** (recommended): add one image per character with their name, e.g. *Sege*. This is the biggest factor for keeping the same faces, hair and outfits in every shot. Optionally add a locations & props image. The sheet shows a **What gives the best results** checklist as you go.
6. **Look** (optional): pick an art or animation style, e.g. *Feature animation 3D*, *Anime-inspired*, *Claymation*, *Cinematic live action*. Leave it on **Auto** to match your character art.
7. Click **Listen to the song**.

PULSEFRAME analyses tempo, beats, bars, energy, sections, the vocal and lyric timing. When it says **"I understand the song."**, click **Enter the Studio**.

### Create from song: the Producer plans it all

The first card on Home, **Create from song**, does what the PULSEFRAME Producer plugin in ChatGPT does, inside the app. You give it the song (and, if you have them, lyrics, a script, and pictures of your characters, props and places), and it plans the whole production for you to approve. Your plugin workflow is untouched: both end in the same place, a normal project with its Reference library, Production Bible, choreography and shot plan filled in.

1. **Start.** The usual setup steps (music, lyrics, script, pictures, choreography). On the last step choose **CREATE THE PRODUCTION**. (From **New Project** the same choice is the second button; and in the Studio, a project with no plan yet offers **Create the production** at the top.) PULSEFRAME listens to the song first, free and on this computer.
2. **Direction.** Three different looks for the production, as cards. Pick one, or write your own notes. Choose the **cast size** (small 2 to 4 people, medium 4 to 7, large 7 to 12) and how much **dancing**.
3. **Cast & world.** The Producer designs the people (what never changes about each, and one fixed outfit), the props, the places (with their fixed layout), the movement for dancers, and the world rules and palette. Anything you supplied a picture for is kept exactly as it is and marked **Your picture**. Edit any card by hand, remove what you don't want, or tell the Producer what to change in plain words: *make the mother more theatrical*, *use fewer locations*, *smaller cast*.
4. **Shots.** A shot list laid on your song: each shot sits on the real lyric line it belongs to, using what PULSEFRAME heard (not a guess), with its action, framing, camera, light, people, props and place. It warns about shots that are too long or too short, and about any part of the song with no shots. Read each section against your song, press **Edit shot** to change anything, and **Approve section** (or **Approve all**). The movement for that section is shown beside its shots. **Build** waits until every section is approved.
5. **Build.** Writes the plan as a Producer package and imports it with the same importer as a package from the plugin. It is free and quick.
6. **Pictures.** Every character sheet, place, prop and dance sheet is a card. Tick what to make (people are made first, because props and dance sheets are then drawn next to the real person), see the price, and press **Make**. Each result waits for you: **Approve** it, **Change it…** in plain words (*older, warmer*), discard it, or **Use my own picture**. Then **Open in the Studio**.

Good to know:
- **Cost.** The planning steps use the AI brain: a few cents on OpenAI, nothing on a local model (Settings → AI brain). No picture or video is made, or billed, in these steps.
- **What is sent.** Planning sends your song's title, section structure and lyric lines, any script characters, the pictures' names and notes, and what you type, to your AI brain: OpenAI, or the local model you chose (then nothing leaves your computer). Audio and pictures are never sent. What comes back is only ever used as text in the plan, and you see and approve it before anything is built.
- **You can leave and come back.** Your plan is saved at every step; reopen the project and it returns to where you were. Changing the cast after the shots are planned asks you to plan the shots again, so they always match.
- **Edits to words are free.** Rewording a card never needs the shots planned again, and costs nothing.
- **Projects that already have renders.** Building replaces the shot plan (the old one is kept as a backup file), so you are asked to confirm.
- **Pictures are never sent without a price.** The Pictures step shows the total before anything is sent, and you can set a **spend limit**: a batch that would cost more is refused. **Draft** quality is the default where the model offers it (it is cheaper and enough to judge a design); choose **Full** for the final pictures.
- **Nothing is replaced until you approve it.** A new picture waits on its card. Changing a picture shows the current one to the model so the design holds, and the old one stays until you approve the new one. Pictures you supplied are never remade.
- **Dance sheets** (eight numbered poses with motion arrows) are made for each dancer and, once approved, join the project's choreography as direction for the video model.
- *Make missing pictures* in the Library still works and shows the same pictures.
- **Plan it all for me.** On the first step this button designs the cast and world and plans every shot in one go. You still review the cast and approve each section of shots.
- **Free pictures on ComfyUI.** In the Pictures step choose **ComfyUI · free** (it needs an image workflow, Settings → This computer → ComfyUI). Nothing is billed and the spend limit doesn't apply; the pictures are made one after another on your computer, so you can start them and leave PULSEFRAME and ComfyUI running overnight.
- **Change one card.** In Cast & world, open **Edit** on a person, place or prop and use **Ask the Producer to change…**: only that card changes; every other card stays exactly as it was.
- **Export.** **Export** (top right, once built) saves the production with all its pictures as a `.pfproducer` file. Open it later, or on another computer, with *Import production package* on Home.
- **Come back any time.** Reopening the project returns you to the step you were on; pictures you approved stay approved.

---

## 3. Decide what the video is

**If you added a script**, your scenes and shots are already on the timeline, placed on the song. PULSEFRAME reads scripts the way they are usually written: scene headings (`INT.`, `EXT.`, `INT./EXT.` or `SCENE 1`), numbered shots in any common form (`SHOT 1:`, `SHOT 01 —`, `Shot 7.`, `SHOT #3`, `SHOT 2A`), camera notes (`CAMERA — WIDE SHOT`) and plain action paragraphs, with Markdown marks ignored. Lines inside a shot such as `CAMERA:`, `FRAMING:`, `PERFORMANCE:`, `EXPRESSION:`, `LIGHTING:` and `LYRIC:` belong to that shot and never start a scene. A title, logline, notes on the music and the cast before the first scene are kept as information. A time range beside a scene (`00:12–00:36`) says when it happens; without one, scenes share the song in proportion to their shots. In **Add a script** a preview shows how many scenes and shots were found, how many were numbered and how they will sit on the song, before you confirm; if nothing can be read it says exactly why and shows a layout that works.

**If you didn't**, the Studio asks *"How should this song look?"*:

1. Optionally type a note (e.g. *"set in Lagos, no dancing, hopeful ending"*).
2. Click **Show me three directions**. You get three different concepts (performance-led, performance + story, story-led) with premise, mood, performance, camera, world, movement, palette and a suggested look.
3. Pick one and click **Direct "…"**. PULSEFRAME writes the treatment and plans every shot on the beat.

![Three directions, each shown by its palette](img/directions.png)

Then press **Direct My Video** (top right). The Director Engine gives every shot full direction: purpose, emotion and intensity, acting, expression, blocking, lens and camera move, lighting, wardrobe and continuity, while keeping your story beats.

---

## 4. The Studio at a glance

- **Viewer** (centre): the current shot at your project's frame, with the lyric as a subtitle. Rendered takes play in sync with the song.
- **Top bar** (above the viewer): one orange button, always in the same place, that says the next thing to do. It reads *Direct My Video* until the shots are planned, then *Generate all keyframes*, *Render N shots* (or *Connect a renderer* if no key is set), and finally *Export video*. Everything else is in the **Actions** menu: Ask the Director, Autopilot, Select & review, Approve keyframes, Render, Direct again, adding your own media, and the overnight render. `Esc` or a click elsewhere closes the menu.
- **Left rail:** Home, Project, Assets and Studio at the top; Check, Review, Export and Settings at the bottom (they appear once there is a shot plan). In between are four groups of tools. **Simple mode** keeps them behind **More** (they are also in `Ctrl+Shift+P`); **Director Mode** shows them always. Press a group and its tools open in a menu beside the rail; **Escape**, a click elsewhere or choosing a tool closes it: **Plan** (Directions, Art style, Director style, Scenes, Model plans, Make my film, Ask the director, AI), **Cast** (Acting, Performance, Voices, Spoken lines, Dance, Instruments), **Shots** (Continuity, Lighting, Presets, Integrity, Supervisor, Changed pictures) and **Finish** (Edit cuts, Motion, Layers, Colour Studio, Colour match, Clean up). Each group has a small gold dot to show it opens a menu, and the one the film is at is underlined. Each tool is always in the same group.
- **Inspector** (right): with nothing selected it is the **Project**: its title and a one-line summary, the materials checklist, the look, and two folded sections (*Frame & quality* and *Story and cast*; a third, *Director notes*, in Director Mode). With a shot selected it has the tabs Shot, Keyframe and Video, and in Director Mode also Compose: **Shot** (what happens, the camera, the acting, continuity; the Director's notes and the script source are folded at the bottom), **Keyframe**, **Compose** (Director Mode) and **Video** (your finished takes first; in Simple mode the checks, prompt, start and end frames and extend are folded under *More for this shot*, and each take's sound under *Sound*). The inspector stands the full height of the window; the timeline sits beside it, and starts compact on a short screen. A folded section remembers whether you left it open.
- **Timeline** (bottom): song sections in gold, waveform, lyrics and the storyboard. Each shot card shows a real picture: the version in use, else the approved keyframe, else a storyboard image, else a labelled placeholder. A coloured dot shows its status: Planned, Queued, Generating, Ready, Needs review, Failed or Locked. Hover a card to preview it; **double-click** to open the shot viewer. Zoom with **− / Fit / +** or `Ctrl` + mouse wheel; drag the timeline's top edge to make it taller. Click anywhere to jump there. `Space` plays and pauses.
![The Studio: the shots on the song's timeline, the player, and the inspector for the selected shot](img/studio.png)

The **Actions** menu in the top bar, with Ask the Director first and the rest grouped under *Make the film*, *Your own media* and *While you sleep*:

![The Studio's Actions menu](img/actions.png)

In Director Mode, or after pressing **More**, the left rail has four groups, **Plan**, **Cast**, **Shots** and **Finish**. Each has a gold dot because it opens a menu, and the one the film is at is underlined; press any group to open its tools beside the rail:

![The left rail with the Finish tools open beside it](img/rail-more.png)

With nothing selected, the inspector is the **Project**: a summary, the materials checklist, the look, and folded sections for the frame and quality settings and for the story and cast.

![The Project panel: a summary, the materials checklist, the look, and folded sections](img/project.png)

Select a shot and the inspector shows its tabs (here in Director Mode):

![A shot's four tabs: Shot, Keyframe, Compose and Video](img/inspector-shot.png)

**Find anything with `Ctrl+Shift+P`.** The command palette is one search box for every action in the Studio and every shot: type *layers*, *export*, *colour*, or a shot number such as *01-04*; `↑` and `↓` choose, `Enter` does it, `Esc` closes. The key for each action is shown beside it, so it is also a way to learn the shortcuts.

![The command palette, searching for an action](img/palette.png)

- **Which model?** The video panel of a shot says which model is recommended and why; **Use it** only picks it, and the price is still shown before anything is sent. **Model plans** (left rail) does the same for the whole film, keeps the picture model your stills were made with so faces hold steady, and warns when shots send more pictures than that model takes. The recommendations come from rules about what each model can do, not from comparing their output.
- **Assets** (left rail): the Asset studio. Find an asset by name or kind on the left, as large cards or a list. **Create asset** makes a new one: name it, describe it (**Help me write it** suggests wording, using your AI brain if one is set up), add up to three reference pictures, choose a shape, provider and image model, then **Create and generate** (the price is shown and confirmed first) or **Create without a picture**. The middle shows its main picture (zoom or full screen) and, under **Describe it**, your own words for it: **Generate** shows the price, and a result replaces the picture only when you press **Use this**. The same helper, reference pictures and shape choice are there, and **Refine** on a result makes the next one from it. If the same thing is in the library twice, **Merge a duplicate** on its page moves the other one's pictures and places onto it (you can undo; it is refused while approved shots are held to the other one). Mark a collage of many views as **Reference board** there: models are told not to copy its panels or text, and a video starting from an approved keyframe is not sent it. **Cut out a part** under the picture lets you drag a box round one character or outfit on a board and save it as its own asset, or as this asset's main picture (what you cut from stays, marked as a reference board) or another picture of it, free. Delete an asset from its card or its page, or press **Select** to remove several; you are told which shots use them and can undo. The **Views**, **Versions** and **Details** tabs follow (Details is where you say what each picture is for); the right shows the shots that use it, scene by scene, and its continuity rules. **Make views** makes single pictures of an asset from different angles (you see the price first), and **Put views on a sheet** sets them side by side for free. Its **Open the library** button gives the reference library. **Import** brings in your own pictures (pick several, then name each and say what it is; untick any you do not want) or a ProducerOne package. A package shows its approved, current pictures so you can choose which come in: a changed picture becomes a new version, approved shots keep theirs, and anything left out is listed with the reason. It is free. To start a new project from such a package, import it from the home screen and choose the song. See *References* below. For a place, **Details** also offers **Master picture of this place**: that one picture then goes with every shot set there and the place's other pictures stay home, which keeps its look the same. It does not hold exact positions.
- **Proportions** (a character in the Asset studio): say the shape the character should keep (starting point, stylization, sizes, shape traits). A supplied **Illustration** follows the control you move (legs show legs, eyes show eyes) with small pictures beside the controls; it is a concept picture of what the control changes, not drawn from your numbers and never sent to a model. **Character types** (Cartoon villain, Brute, Imp, Gentle giant, Runway model, Sidekick, Gaunt noir, Elder) are cards with a sculptural picture each: press one to turn on the several shape traits it stands for, press it again to take them off. They only change the draft until you press Save, and choosing one makes or pays for nothing. The sliders sit in three cards: the **Starting point** (with stylization and rounded to angular), **Body** and **Face**. Each row shows its name, the slider and its value in plain words; a small mark on the track is the Natural value, and a row that has moved shows a round arrow to put it back. The less used controls are under **More body controls** and **More face controls**. **Shape traits** are picture cards in three groups (Whole body, Body parts, Face & features), 44 in all. Press a picture to switch the trait on at the strength chosen above the cards (Subtle, Strong or Extreme), or pick the strength on the card; the search box looks across all three groups. Two traits that pull against each other (long legs and short legs, one head size) cannot both be on: choosing one replaces the other and you are told. The **Target summary** lists what is on with a strength each, counts the changes not yet saved, and has **Reset to saved** and **Turn all off**; both are drafts until **Save proportions**. The **Starting point** shows a picture when it is Large-headed, Long-limbed, Compact or Elongated. The **Diagram** tab draws the exact figure from the numbers, and the exact words are shown; **Save proportions** adds those words to that character's reference pictures, keyframes and video prompts. Saving is free and changes nothing already made. A shot set to send only your own words does not get them. A model is asked for the shape; it cannot be forced.

**Apply the shape to a new sheet:** use **Save & generate a candidate…**, then choose **Character sheet** in Overview. The project art style and saved proportions are on by default; turn either off to use your description alone. Keep the current sheet as the identity reference, choose a model that accepts images, confirm the price, and open **Inspect full size** on the result. Check the face and every view, then choose **Use this**. The quick **Try this look** action can use lower quality; a full redraw is the final-sheet route. [Generation and review walkthrough](ASSET_STYLIZATION_HANDOFF.md).

### 3D sets: the same place from every side

A picture of a place shows it from one side only, so a picture model has to guess the rest. A **3D set** is a simple room with real measurements and cameras. Give a shot one of its cameras and the shot's picture is painted from what that camera sees.

1. Choose a shot, open its **Keyframe** tab, then **3D set**, **Make a 3D set…** (or run **3D sets** from the command list).
2. Under **Make a box room**, type the room's size, choose where the door and window are, add the furniture, and press **Make the room**. The shapes are plain on purpose: they only say where things are.
3. Look through the cameras: front, left, right, opposite and above. **Add a camera** copies the one you are looking through; change its numbers to move it. For a low shot, lower the height.
4. Under **Which camera each shot uses**, give each shot its camera.
5. To have something move in the story, choose it under **Things in the room**, open **It moves during the story**, and say after which shot and where it goes.
6. To say where someone stands, choose them under **People in the room** and press **Stand … in the room**. Set where they are, which way they face (0 looks toward the front of the room) and how tall they are. They can also move during the story.

**Say what you want.** Type a sentence, such as *put Ada by the door, facing the camera* or *lower the camera and point it at her*, and press **Show me**. You see the changed room first; **Do it** makes the change as one step that **Undo** takes back, and **Not like that** leaves everything as it was. This sends the set's names and measurements, not pictures, to the AI brain in Settings, and may cost a fraction of a cent.

**Or drag.** On the plan beside the view, drag people, things and cameras to where they belong, and drag the round handle to turn what is chosen. The arrow keys move it too (Shift for bigger steps), and **[** and **]** turn it. The number boxes are still there for exact places. If someone ends up inside a piece of furniture, it says so.

A person in a set is a plain standing figure, each in their own colour. It tells the picture model where they are and how big; the model is told to paint the real person there, from their own pictures. A figure is sent only for shots that person is in. There is no sitting or lying figure yet: for those, leave the person out of the room and describe them in the shot.

Except for **Say what you want**, all of this is free and stays on your computer. The view is sent only when you make a shot's picture, at the usual price. Pictures already made are not changed; the shot says when its set has changed since. A shot with no set camera works as before, and you can switch the set off for one shot. The room's colours and materials come from your pictures and your words, so keep the place in the library too. When a shot looks from another angle, the place's picture is not sent whole, because the model would copy its angle: a film with a chosen art style leaves it out, and a film that matches its pictures sends small close-ups of it, for the colours and materials. Describing the materials in the shot's words helps too (a red woven basket, a patterned rug). The set guides the picture; the model can still get details wrong, so look before you approve.

**The picture check knows the set.** When a picture made from a set comes back, the check compares it with what the camera saw: who is there, how big they are, and whether anything is missing. **Check again** on the Keyframe tab repeats the check, for a picture made earlier or after you changed the set. It makes no new picture; it uses the AI brain, a cent or two at most.

![A 3D set seen from the front camera: a person standing by the door as a plain orange figure, with their place, direction and height, and the camera each shot uses](img/sets-3d.png)

### Reference pack: expressions, poses and more

**Generate** in a character's Overview makes one picture or one character sheet (usually the front, side and back with a head close-up). Expressions, poses, mouth shapes and details are made in the character's **Reference pack** tab.

1. Open **Assets**, choose the character, then **Reference pack**.
2. **Master picture:** pick the picture the pack is drawn from (a character sheet you like is fine), tick that it shows only this character and what it shows, approve anything that has to be inferred, then **Approve as master**.
3. **Sheets and panels:** tick **Turnaround**, **Expressions**, **Poses**, **Vocal performance** or **Details**, all together or single panels. The price is shown, and nothing is sent until you press **Make them**.
A line at the top of **Sheets and panels** counts what is being made and what is ready; pictures keep arriving while you do other things, so there is no need to press Generate again. A sheet with something to review opens by itself.

4. **Approve** or **Discard** each panel as it comes back; **Retry…** remakes one panel.
5. **Put approved panels on a sheet** sets a sheet's panels side by side, free.
6. **Use in shots** gives your shots three of the approved pictures: one for identity, one for the face and one full length. Change any of them first if you like. It is free, and **Put the earlier pictures back** returns the character to what it had. Shots you already approved keep their earlier picture; the card says how many, and **Choose which to move** changes the ones you pick. Panels and sheets are not used by shots until you do this. A character joins the shots whose performer has the same name; otherwise add it to scenes under **Open the library**.
7. A single expression, vocal or pose panel can be added beside those pictures with **Add to shot references**. **Compare with master** puts a panel next to the design it came from, and **Stop pending panels** cancels the ones still waiting.

![Use in shots: the identity, face and full-length pictures shots will be given](img/use-in-shots.png)

Each panel is a separate paid picture, so the whole pack is 33 pictures. The vocal shapes are for reference and are not timed lip-sync.

![The Reference pack tab: choosing and approving the master picture](img/reference-pack.png)

![After the master is approved: the five sheets, with their panels, the model and the price](img/reference-pack-sheets.png)

Leaving the Proportions tab, choosing another character or closing Asset studio asks before discarding unsaved proportions. **Cancel** keeps the draft. Save must finish before navigation or further editing.

![Unsaved proportions are protected when switching tabs](img/proportions-unsaved.png)

![The Proportions tab: the starting point and sizes, the illustration, and the exact words sent](img/proportions.png)
- **Golden Path strip** (under the title): Song, Plan, References, Keyframes, Video, Export, with how far along each is and which comes next. A **$** marks the steps that cost money (you always see the price first). Click a step to jump to it. The spend so far is on the right, with a **?** that replays the short welcome tour.
- **Inspector** (right): what you selected. Nothing selected shows the project: tempo, sections, story, cast, **Frame & quality** and **Look**. A selected shot has four tabs with icons: **Shot** (its details, camera & lighting, acting, continuity), **Keyframe**, **Video** and **Media**. The last tab you used is remembered. The tab's main action (**Make keyframe**, **Use this keyframe**, **Next: render the video**, **Render video**) is a glowing amber button pinned to the bottom of the inspector, with its price, so it is always in reach however far you have scrolled. The shape (aspect), quality, length and resolution choices sit in the same tab right above it.
- **Simple / Director Mode** (top): Simple shows only what you need. Director Mode reveals every control.

### Frame & quality (project-wide)

- **Aspect**: 2.39:1, 21:9, 16:9, 4:3, 1:1, 4:5 or 9:16. You can also change it from the **Keyframe** and **Video** tabs (**Shape**), right beside the button. GPT Image 2 and 2.5 are asked for your exact shape (a 21:9 project gets a 21:9 picture). A model that can't make your shape is shown with a note ("Model makes 3:2: trimmed to 21:9") and its keyframe is trimmed to your shape afterwards, with the untrimmed original kept next to it. A 21:9 project exports as Cinema by default.
- **Quality**: Draft (fastest, cheapest), Standard (720p), High (1080p) or Max (the best the model offers).
- **Lip-sync**: on **Auto**, shots where a character sings are rendered with the matching slice of your song so the mouth follows the vocal. **Close-ups get a dedicated lip-sync pass** also re-syncs every singing close-up with a lip-sync model and your isolated vocal once it's rendered (the extra cost is included in the render price). **Off** turns lip-sync off.
- **Singing shots on a model that cannot hear the song**: the price window names them before you pay.
- **Failed keyframe** (project settings): a still that fails the AI check is made again once and billed again, or kept for you to decide.

### What gives the best results

![The reference pictures in the Project panel, which can be folded away](img/reference-pictures.png)

In the Project panel, click **Reference pictures** to fold them away or open them again.

The **Materials** checklist (New Project sheet and the Studio's Project panel) shows what PULSEFRAME can use and what's missing:

| Material | | Why it helps |
|---|---|---|
| Song | required | The master timeline; every cut lands on its beats |
| Lyrics with section tags | recommended | Real song structure, line timing and lip-sync |
| Character images | recommended | Same faces, hair and outfits in every shot |
| Locations & props | optional | Consistent places, props and colours |
| Script or story | optional | Your scenes and shots followed exactly; otherwise three directions are proposed |
| Look | optional | One art or animation style for every shot |

Tips: one character per image (face and full body, plain background); **no text, labels, logos or collages** in reference images, because models copy them into the video; name characters exactly as in your script; tag lyrics with `[Verse 1]`, `[Chorus]`… on their own lines.

---

## 5. Render

### Picture detail: 1K, 2K or 4K

![Picture detail: 1K, 2K or 4K beside the keyframe settings](img/picture-detail.png)

Where the picture model offers it, **Picture detail** sits with the keyframe settings. 2K is the default on the Pro picture model; 4K costs more. The price on the button follows your choice, and **Use … for every picture** sets it for the whole project.

The recommended loop for each shot:

1. **Keyframe first.** Select a shot, open the **Keyframe** tab and click the amber **Make keyframe** button (the price is on it). You get a still of the shot in a few seconds for a few cents. Choose **Another** if it's not right. If something is wrong (a floating hand, an extra finger, the wrong outfit), type it into **See something wrong?** under the picture (or tap a quick fix, or open the picture and press **Fix something…**) and press **Fix and remake**: the next keyframe is told to correct it. **What the model is told** shows the exact prompt and the pictures it is shown, so you can see why something happened. When it is right, click **Use this keyframe**, then **Next: render the video**.
2. **Render the video.** In the **Video** tab click **Render video**. The confirmation shows the estimated price. The video starts from your approved keyframe, so characters and composition stay consistent. Every finished take appears under **Takes** at the top of the tab: play any of them, and press **Use this take in the video** to choose the one that goes on the timeline. Failed attempts are folded into **Details and attempts**; **Dismiss all failed attempts** clears them.
3. **Lip-sync (for singing shots).** On a finished take, click **Lip-sync this take…** to re-sync the mouth to the isolated vocal. It needs a fal or Kie key, costs by the second of video (about $0.13 per second on fal, so roughly $0.60 for a 4.5 s shot), and adds a **Lip-synced version** take next to the original, which stays. It works best with one clearly visible face; in a two-shot, check that the right mouth moved. If the mouth already matches and you only want to drop the model's own sound, do not run this: use **Sound** instead (section 24), which is free.

   **Why a prompt alone does not lip-sync.** Seedance 2 models cannot take your song's audio together with a keyframe, so they never hear the vocal. PULSEFRAME then puts the words into the prompt, so the mouth moves with them (for a lyric nobody is named for, heard for at least a second under a medium or closer shot, the performer in the shot is taken to be the singer), but timing and melody are only approximate. By default the take's own sound is left out of the film: the song replaces it. If you do switch the model's sound on, it is asked to speak the words clearly instead of humming, and you choose what to keep, shot by shot, under **Sound** in the Takes panel (section 24) without rendering again. It is still not a true sync. For exact sync, run **Lip-sync this take…** afterwards. The project setting **Lip-sync: Close-ups** does this automatically, but only for shots framed as close-ups.

**Compare models.** Not sure which model suits a shot? Press **Compare models…** in the Video tab's Settings, add two to four models (from any provider you have a key for) and read each price and the total. Nothing is sent until you press **Render 2 takes** (or 3, or 4); each is a real, paid render of the same shot and direction. Open it again and choose **Side by side** to watch the newest take from each model together, then press **Use this one**. They are ordinary takes, so they also appear under Takes.

![Compare models: each model's price and the total, before anything is sent](img/compare-models.png)

**What is never resent.** **Retry** and **Send again** are new paid renders, so they show the price and ask first (**Check again (no charge)** only asks the service for a result it already has). Restoring a backup keeps your list of renders as it is now. A project opened from a `.pulse` file does not send anything that was waiting in it. If a project file is damaged, nothing is changed until you restore it from a backup. If you copy or move a project folder, renders that were waiting in it are not sent: press **Retry** for the ones you still want.

**Nano Banana 3.** Choose **Google** or **fal** as the image service and pick **Nano Banana 3** (press **Refresh list** if it is not there). With Google you can also choose up to 8K and a transparent background. It has not been tried with a real render yet.

**Clean up unused files.** Every render is kept, so a project fills up with takes and keyframe versions you did not choose. The **Clean up** button in the Studio rail lists the videos and pictures nothing uses (never the take the film uses, an approved keyframe, a reference, or anything made in the last ten minutes), with previews and sizes. **Move to trash** puts the ones you tick in a `trash` folder inside the project; **Restore all** brings them back; **Empty trash** deletes them for good and cannot be undone. Nothing is removed while a render is running. Removed takes also disappear from the shot's attempts list until restored.

To render many shots at once, use **Render N shots** in the top bar (price shown before anything is sent).

### Versions: nothing you like is ever replaced

Every render of a shot is kept as a numbered **version**. Double-click a shot to open the viewer: play any version, see its model, cost and any error, and click **Use this version** to put it in the video. Until you choose, the video uses the newest finished version. Once you've chosen, a new render is added as another version (the shot shows **Needs review**), but the one in the video stays until you choose again. **Lock** a shot when it's final: it won't be re-rendered and its version can't change until you unlock it. Export always uses the version in use.

### Your own clips and pictures (free)

You can use footage you made elsewhere (a render from another tool, a phone clip, a still) instead of, or beside, a rendered take. Nothing here costs money, and your files are never sent to an AI service or checked by one.

- **One shot.** Select the shot in the Studio. Open the **Video** tab and the **Your own picture or clip** section at its bottom, and click **Use my image or clip** to make it a take of that shot and use it in the film right away. Click **Use my image as keyframe** instead if you want AI video to start from your picture (the keyframe must be an image).
- **Many at once.** In the Studio top bar, open **Actions**, then **Add images and clips…** and choose the files. They are placed one per empty shot, in the order you chose, starting from the selected shot (or the first shot with no take). Shots that already have a take or are locked are skipped, and anything left over is reported as not placed.
- **What you can use.** Video: MP4, MOV, WebM, M4V, MKV. Pictures: PNG, JPG, WebP.
- **A picture** gets a slow camera move (zoom or pan; change it under **Camera move**). **Moving still from keyframe** does the same with a shot's own approved keyframe.
- **Length.** The shot's length on the timeline decides how much of your clip is used. A clip longer than the shot is cut at the shot's end (it starts from the beginning of the clip), and a shorter one repeats to fill the shot. Trim the clip first if you need a different part. Your clip's own sound is not used; the song is the soundtrack.
- **Transitions.** **Into this shot** sets how the shot begins: cut, dissolve, dip to black or flash of white.
- **Like any take.** Your clip is a numbered take of the shot, so you can compare it with rendered takes, choose which one the film uses, and it exports and cleans up the same way. A locked shot refuses a new take until you unlock it.

**Insert a frame.** To add something that is not one of the planned shots (a card, a held picture, a logo, an extra generated moment), use **Actions > Insert a frame…**. Choose **before** or **after** a shot, a length (0.5 to 15 seconds), and what it shows: **Generate it** (describe it, optionally start from your picture; you choose the model and see the price when you render it, like any shot), **Colour card** (a colour or gradient), **My picture** (with a camera move) or **My clip**. The new shot takes time the song already has: the empty stretch beside that shot first, and only what is still missing is cut from that shot (it keeps at least a second; a locked shot is never shortened). Nothing after it moves, so the film stays in sync. Afterwards it is an ordinary shot: edit its prompt, camera and model, render takes, add title text over it, and review it. To undo it, open **Insert a frame…** again: the frames you added are listed at the bottom with **Remove**. Removing a frame gives back any time it took from a neighbouring shot (if that shot has not been re-timed since); its picture or video files stay in the project until you use **Clean up**. Planned shots cannot be removed this way.

This places clips into shots. It is not a free-form timeline: to change where a clip starts or ends in the film, change that shot's timing or cut the clip before adding it.

### Rough animation: plan a shot with your own video

Select a shot, open its **Shot** tab, then **Rough animation**. Choose a `.shotbridge` package or a plain `.mp4`, `.mov` or `.webm`. You are shown what is in it, and anything that does not match the shot, before you press **Attach**. Each attach is a new version; earlier ones are kept. Attaching is free. To plan the shot in Blender, use the add-on below.

![A shot's Rough animation section with a version attached](img/rough-animation.png)

**Rehearse with the song** plays it on the song's clock, muted, with the words sung under it, any cues and chosen frames, and says what does not line up. The song is never stretched and nothing in the project changes.

![Rehearsing a rough animation with the song (the picture here is a sample drawing)](img/rough-rehearsal.png)

### New models

The picture, video and lip-sync model lists come from Kie.ai and fal.ai themselves and are asked for again after six hours; **Refresh list** inside a model picker asks at once. With your own key, new OpenAI and Google models appear too, and new ElevenLabs voice models appear after you browse its voices. Music models, and models on this computer, change only with an update of PULSEFRAME. A newly listed model has not been tried here: check its first result before making many.

### Sending it to the model

On Kie.ai, Seedance 2, Kling 4 (reference to video), Wan 3.0 and Happy Wan take a video. Kling 3.0 and earlier image-to-video models do not: for those, use **Describe its camera move**.

Under **When this shot is rendered**, choose:

- **Planning only** (the default): the model is sent nothing of it.
- **Send its chosen frames**: they go as composition guides. Needs a `.shotbridge` package and a model that takes reference pictures.
- **Describe its camera move**: the move is written into the prompt in words, such as *The camera pushes in, then pans left.* It works with any video model, including those that take no video, and replaces the shot's own camera movement for that render. It needs a `.shotbridge` package (a plain video has no camera data), and the section shows the sentence before you choose. Only the camera is described, not where people stand, and a model follows words less closely than a video.
- **Send the video**: it goes as a motion reference. Needs a model that takes a reference video. Some services also bill the seconds of the video you send, so treat the price as a minimum.

The **Video** tab says what will be sent. A model that cannot take your choice is refused before anything is queued; nothing weaker is sent in its place. Some models cannot take a start frame and a reference together: then your keyframe goes as a reference picture, and the opening may differ from it. A model follows a reference as far as it can; it may not copy it.

![Choosing what a render is sent of the rough animation](img/rough-route.png)

**Compare with a take** puts the rough animation beside a finished take. Nothing compares them for you.

### The Blender add-on

The add-on is one file, `pulseframe_shotbridge.py` (in the `blender` folder of the source, and beside the installers). It was tested with Blender 5.2; it has not been tried with 4.4.

1. In Blender: **Edit > Preferences > Add-ons**, the arrow menu, **Install from Disk**, choose the file, and tick it.
2. In the 3D viewport press **N** and open the **PULSEFRAME** tab.
3. Type the shot id as PULSEFRAME shows it, and where the shot starts in the song. Choose the camera and the frame range.
4. To say what an object stands for, select it, type an asset name, choose the kind and press **Tag selected**. You match the names to your assets when you attach.
5. Named timeline markers become cues.
6. **Check**, then **Export for PULSEFRAME**. A small grey preview is rendered and saved as a `.shotbridge` file. Attach it under the shot's **Rough animation**.

A range with a camera cut is refused: export each side of the cut as its own package. The add-on uses no network.

### References

**Changed pictures.** When you give a character, set or prop a newer picture, shots you already approved keep the old one. **Changed pictures** (under **Shots** on the left rail, or the command palette) lists every reference this applies to and the shots holding the earlier picture. **Choose which to move** opens them so you can keep them, move them to the new picture, or have them always follow the latest. Locked shots stay as they are. It is free and renders nothing.

![Changed pictures: each reference with a newer picture, and the shots still holding the earlier one](img/changed-pictures.png)

Open **Assets** on the left rail, then **Open the library**. Add images, clips or audio (drop them on the sheet or click **Add files…**) and say what each is: character, set, prop, wardrobe, lighting, style, motion (video) or audio.

- **Characters** join every shot they perform in automatically. Name them exactly as in your script.
- Everything else starts **project-wide**. Click a scene number to override it for that scene (click again to go back to inheriting). In the shot viewer, tick or untick references for just that shot; **reset** returns it to the scene's setting.
- Models accept different numbers of references. PULSEFRAME sends the most important first (characters, wardrobe, sets, props, lighting, style). In Director Mode the render panel lists exactly what will be sent and anything the chosen model can't take.
- The older **Materials** checklist still works; what you add there appears in the library too.

**Change, replace or remove a reference.** Each card has three buttons. **Edit** opens a form inside the card: name (a character's name must match your script and cannot be another character's), kind, notes, and its pictures (add another, or take one out; the file stays in the project). **Replace picture...** swaps the picture for another one and asks first: the name, notes and every scene or shot it is used in stay the same, the old file stays in the project folder, and shots already made keep their look until you make them again. **Remove** asks first, then shows **Removed. Undo** so you can bring it back exactly where it was. Picture layers have **Replace picture...** in the Layers panel, and Undo there brings the old picture back.

![Editing a reference in its card](img/libraryedit.png)

Renders keep going if you close the app. When you reopen the project, PULSEFRAME reconnects to them. A shot is never sent twice by accident: if the app closed while a shot was being sent, it's marked **Check needed** and you decide.

---

## 6. Director Mode: full control

Switch to **Director Mode** and select a shot. The **Render** panel lets you:

- Choose the provider (fal.ai, Kie.ai, Google) and **any model** from their catalogues: Seedance, Kling, Veo, Wan, Hailuo, Happy Horse, Sora, Pixverse and more for video; Nano Banana, Seedream, Flux, GPT-image and more for keyframes.
- See **every input the model accepts**, grouped as Prompt, References, Format & quality, Motion & camera and everything else. Each shows whether PULSEFRAME filled it (**Auto**), you set it (**Pinned**) or the model's default applies.
- **Upload references**: images, videos and audio files from your computer (no links needed). They're copied into the project and sent to the model when you render. Models that use tags (e.g. `@Image1`, `@Video1`, `@Audio1`) show them next to each file.
- Change duration, aspect ratio, resolution, seed, camera controls: anything the model offers.
- **Show exact request** to see precisely what will be sent.

Pinned values win over PULSEFRAME's choices for that shot. **Reset** returns a field to Auto.

The **Look** picker in Director Mode also lets you edit the exact style wording and "avoid" list used for every shot.

**Making a strong look stick.** A picture is followed before words: if your character sheet is a painted portrait, a model shown it will keep painting, whatever the look says. Under the looks, the sheet has two helpers:

- **How strictly**: *Subtle* (the look is a flavour), *Standard* (held in every shot, wording that asks for a photograph is reworded) or *Strict* (the look wins over everything, including the reference pictures; best for strong styles like claymation or pixel art). It applies to the next takes.
- **Your pictures and this look**: for a drawn, modelled or crafted look, it says which reference pictures were not made in that look and how many takes the Director's review flagged for it. **Try *Claymation* on *your lead*** redraws one character as a cheap draft, so you see the look on your own cast before spending more. **Redraw N pictures** redraws the rest. Both show the price first, use your current picture only for who it is, and change nothing until you press *Use this*.

When the Director's review flags a take for its look, the retry says so plainly, and pictures made in the chosen look are sent first.

![The Look sheet with How strictly and Your pictures and this look](img/looks.png)

**Instruments you hear but do not see.** Open **Instruments** (left rail, Cast) and press **Listen to the song** (free, on this computer, a minute or two the first time). PULSEFRAME then knows where the drums, bass, guitar and piano play, shot by shot. Where one plays and nobody is shown playing it, the shot is recommended with two fixes: **Add to this shot** (a line in its prompt) or, better, **Add the close-up**: a short cutaway of a cast member's hands playing the instrument, put right after the shot as a normal frame. It chooses the player from your cast (whoever's notes say they play it, otherwise one person for the whole video; you can pick another), suggests only a few per instrument, and makes nothing and charges nothing until you make the frame yourself. If something else plays (a saxophone, say) PULSEFRAME asks you to name it, offering what your screenplay mentions first.

![Instruments: listened to the song, a suggested cutaway of the bassist's hands, and an added close-up](img/instruments.png)

### Director Command

Press **Ctrl+K** (or **Direct…** in the top bar) and give a note in plain words:

- *"Make the second chorus much more energetic"*
- *"Less movement during Verse 1"*
- *"Make this shot more intimate"* (with a shot selected)
- *"Warmer, golden light for the final chorus"*

PULSEFRAME works out which shots the note is about and re-directs them: acting, expression, movement, camera, lighting and the shot description. Your story beats, their order and the timing never change. A summary shows what changed, with **Undo**. Takes rendered before a change are marked so you know to render a new take.

---

### Camera and lighting

Every shot's camera and light come from the Director as plain wording. Under **Camera & lighting** in the shot's inspector you can choose them by name instead:

- **Shot size** (extreme wide to extreme close-up, insert), **Angle** (eye level, low, high, overhead, Dutch, over the shoulder, point of view), **Movement** (locked off, push in, pull back, pan, tilt, tracking, dolly, orbit, crane, handheld, Steadicam, whip pan, snap zoom, drone), **Lens** (16mm to telephoto, anamorphic, fisheye, macro, tilt-shift), **Lighting** (daylight, golden hour, blue hour, overcast, high key, low key, rim, silhouette, hard key, neon, practicals, firelight, moonlight, haze, stage spotlight), **Focus** (shallow, deep, soft, **rack focus**, follow focus) and **Energy**.
- Each menu starts on **Director: …**, showing the term the Director's wording already names. Pick another and its wording goes into this shot's prompt in place of the Director's for that one thing; the Director's plan is not changed. **Back to the Director's choices** undoes all of them, and **Apply these to every shot in this scene** copies your choices to the scene.
- Choosing a size or an angle replaces the Director's framing sentence (a part you didn't choose keeps what the Director named). Movement, rack focus and follow focus change over time, so they are marked *(video)* and sent to video models only, never to a still keyframe.
- The change is free. Render the shot again to see it; the panel tells you when a shot's camera changed after its last take. **See the prompt** (Director Mode) shows exactly what is sent.
- The Director and the Director Command use the same vocabulary, so a note such as "rack focus from the glass to her eyes" or "lower, moodier, low-key light" lands on the same terms. Your choices in the picker win over later Director Command notes for the same thing.
- Models follow camera words with varying faithfulness (rack focus in particular): try one shot on a couple of models.


### Render from Director Command

`Ctrl+K` also takes actions, in plain English:

- “Regenerate shot 12 using Kling” · “Render the second chorus on fal with Veo” · “Render shots 3-5 with Hailuo on Kie”
- “Keyframes for scene 4” · “Lip-sync this shot” · “Re-render all failed shots” · “Render the remaining shots”
- “Lock this shot” · “Use the latest version of the chorus”

You always see what will happen first: the shots, the model, whether that model has been tested with a real render, and a warning if it
would animate a reference image because a shot has no keyframe yet. Renders then show the price and wait for **Render**. Locked shots are skipped.
Notes that aren't actions (“make the chorus warmer”) re-direct the shots as before.

### ComfyUI: render on your own GPU

Settings → **This computer → ComfyUI**: start ComfyUI, enter its address (usually `http://127.0.0.1:8188`) and click **Connect**. Add workflows exported with
**Export (API)**. Put `{{prompt}}`, `{{image}}`, `{{seed}}`, `{{width}}`, `{{height}}` or `{{frames}}` in any field PULSEFRAME should fill; without
them the prompt goes to the positive text node and the start frame to the first Load Image node. Then pick **ComfyUI** in Director Mode, or say
“render this shot locally”. No provider is charged.

Settings also lists which model families each provider offers and how many were tested with a real render.

### Nano Banana 3 tools

With your Google key, open a shot's **Keyframe** tab and press **Nano Banana 3 tools**.

![Nano Banana 3 tools: a box drawn on a keyframe](img/nb3-tools.png)

- **Change one area:** drag a box and say what should be there. Only the box changes. Press **Use this keyframe** if you like it; you can go back.
- **Split into layers:** you get 3 to 6 separate PNG layers, saved in the project's `media/nb3` folder.
- **Layered SVG:** a new picture from your words, with editable text and named layers, for a design program.
- **Upscale** (the usual upscale window) also offers Nano Banana 3.

Every run is paid and shows a price first. These have not yet been tried with real Google renders.

## 7. Review

Every finished take is checked automatically:

- **Always** (free): long enough for its shot, no black or frozen frames, file readable.
- **With an OpenAI key**: frames are compared with your character sheet, the shot and your look for wrong faces, wardrobe changes, style drift, malformed hands, stray text or the wrong action.

Click **Review** on the left rail to see *"N shots may need attention"*. For each: **Fix** (re-render with the reviewer's corrections added) or **Keep this take**. **Fix all** handles every flag at once, after showing the price.

---

## 8. Export

Click **Export** on the left rail (`Ctrl+E`). The window is one workspace with four tabs, and the line under them always says what will be made (for example *YouTube 16:9 · 1920×1080 · Master*). **Export video** stays at the bottom whichever tab is open.

- **Check**: what is in the cut, anything serious still open (the tab shows a number when something needs a look), footage that will not appear, pacing, and **Enhancement advice**.
- **Format**: the shape of the picture, captions, on-screen text and what to do when the shape differs from the project's.
- **Deliver**: where it is saved and what it is called, the quality and sound, and a small copy for phones.
- **Hand off**: after the film is made (the window moves here by itself), and again later for your last film: Premiere Pro, DaVinci Resolve, After Effects, open timeline files and the portable package.

Choose a format: **YouTube 16:9** (or **4K**), **TikTok / Reels 9:16**, **Square 1:1**, **Feed portrait 4:5**, **Classic 4:3**, **Cinema flat 1.85:1**, **Cinema 2.39:1** (or **4K**), **Ultra-wide 21:9**, or **Custom size** (width x height). The format that matches your project's shape is marked *project*. Each shot shows its take from the part you chose (see below), placed on its exact frame; your song is the soundtrack. Shots not rendered yet appear as storyboard cards, so you can export a draft any time (the file name says *(draft)*). **Show in folder** opens the result.

Under the formats, **Export** says what it will make before you press the button: the folder (the project's `exports` folder unless you press **Choose…**, which remembers your pick for the project), the file name (type your own, or leave it empty for `Title - Format - date time`; a name that is already taken gets a number, so an export never replaces a file), the length and a rough file size. The film's report files are saved beside it.

![Export: the formats and what each is for, and below them where the film will be saved, what it will be called, how long it is and roughly how big](img/export-output.png)

### Anime, 2D Cartoon and Stylized 3D

Open **Art style**. At the top, **What kind of video is it?** offers Live action or other, Anime, 2D Cartoon and Stylized 3D. Choose one, pick a look (Anime has sixteen, such as Classic Cel, Shonen Action, Mecha and Cyberpunk; 2D Cartoon has twenty-four, such as Rubber Hose, Golden Age and Storybook; Stylized 3D uses the app's 3D styles), and press **Use this look**. It sets the video's art style and writes the look's words into the **Also** note of the style rules, so every new keyframe and video prompt starts from it. Your own words in that note are kept, and choosing another look replaces only the line it wrote. It is free, and it never changes or remakes a picture or take you already made: the screen says how many were made in another look, and you remake the ones you want to match. **Clear the choice** takes the record off but leaves the style and the note as they are.

![Art style: what kind of video is it. Anime is chosen, with a sample drawing and the words of the look](img/art-direction.png)

### How the film moves: animation feel and walk or dance loops

Under the look, **How does it move?** sets how the drawn film moves. Pick an **Animation personality** (Snappy, Bouncy, Rubbery, Deadpan, Frantic or Gentle) and every setting fills in; change any one on its own and the personality becomes Custom. The settings are drawings **on ones, twos or threes**, squash and stretch, anticipation, overshoot and settle, smear frames, **held poses on the beat** and face deformation, each Off, Light, Clear or Strong. Press **Use this feel** to save it; **Off** with **Turn off** puts everything back as it was.

![How does it move: the Bouncy personality chosen, with its drawings on twos and each setting open to change on its own](img/animation-feel.png)

The feel becomes words in the prompt of each **video take**, never a picture, and it is kept on the take when you queue it, so a retry cannot change it. Held poses count in beats of your song ("land each move on a beat, then hold the pose for two counts"). It is free and only sets words; models differ in how well they follow it.

For one shot, open **Pictures used in this shot** and use **Walk or dance loop**: eight walks (Walk, Sneak, Strut, March, Run, Skip, Tiptoe, Limp) and six dance loops (Bounce, Sway, Step-touch, Head nod, Two-step, Shoulder roll). The loop is given your song's tempo ("one step on every beat at 112 BPM, a beat about every 0.54 s"); if the song's tempo is not known, no number is made up. Nothing is rendered or charged.

### Restyle a take in another look

Open a finished take in **Director Mode** (Video tab) and press **Restyle this take...** at the bottom. It redraws a part of the take in another look and keeps how it moves, for example live-action or painted footage turned into anime. Pick the model, the size and how many seconds of the take to send, and check **How it should look** (it starts from your Art style and style rules). The price is shown first, with the most it could cost, and nothing is sent until you confirm. The result is a **new take** beside the original; the original is never changed. The first part of the take is cut with no sound and uploaded to Kie.

Models: **Kling 3.0 Omni** (3 to 15.5 s, holds the original motion best) and **HappyWan (edit)** (2 to 45 s, edits by words; the seconds you send are billed as well). In a first real test on a 5 s clip, Kling cost about 0.57 US dollars and HappyWan about 1.00, and both kept the hand, the instrument and the camera move while drawing the film as anime. Output size follows the take (about 1470 by 620 for a 21:9 film at 720p), so it is a look test or a clip to cut in, not a replacement for a finished 4K take.

### Visual DNA

Open **Art style**: the fold **Visual DNA** at the top gathers what makes the film look like itself, read from what the project already holds, not a second set of settings. It lists the look and style rules, the picture model, the people and whether their reference pictures were drawn in the film's look, wardrobe, props and places, and how many keyframes have been measured against the look. Each line that is not yet set says the next step. It opens by itself when something needs a look. The **Supervisor** then lists three kinds of drift, found without any AI call or charge: a keyframe that scores under the look's threshold, an approved keyframe made with another picture model from the rest of the film, and a person who is in shots but has no reference picture. They only flag. You accept or ignore each; a fix is a normal request with the price shown first.

![Art style with Visual DNA: what is set, what is missing, and who and what the film is made of](img/visual-dna.png)

### Video Director

In **Model plans**, the fold **Video Director** reads each shot and judges it against what its video model is documented to take: the longest take, how many reference pictures it accepts, whether it takes an end picture, and your film's shape. A shot that would lose something is listed with the loss named, for example the reference pictures a model without any would not see, and with a better-fitting connected model beside it. Your model stays until you change it; **Compare the models** shows every connected model for that shot with its price and where the price comes from (charged before, published, or documented by the provider). Preview models are marked and are never chosen by a plan. Models the app cannot call yet are listed under **Not connected yet** with the reason. The limits come from `analysis/pulseframe_analysis/video_capabilities.json`, each with the page it was read from and the date; see [Video model capabilities](VIDEO_MODEL_CAPABILITIES.md).

![Model plans with the Video Director](img/video-director.png)

### Picture look lock and generation history

Two picture models draw the same character differently. Open **Plan & budget** and the fold **Picture look lock**: **Locked** (the default) makes every picture of the project (keyframes, hand fixes, asset sheets) with one model, the one you pinned under *Keyframe models*, or else the one that has made most of the project's pictures. A request for another model is refused before anything is sent or charged, with the way to allow it. **Controlled flexibility** also allows models you list. **Adaptive** allows any, and the history still records each change. To use a different model for one shot, scene or asset, choose it under *Allow another model for*; the exception is listed and can be stopped. Overnight runs and other background work follow the lock too, and it never switches a model or spends money by itself. Video models are not locked. Under the lock, **Generation history** lists every request: the model, who asked (you, an overnight run, a cheaper retry, the Supervisor), whether it changed model from the shot's last request, and any shot made twice on the same model within minutes (a possible double charge). Projects from before this version show "not recorded" for who asked.

**When the lock refuses a model you picked,** two buttons appear under the message: **Use this model for** that shot (or asset), and **Let me use any model in this project**. Neither makes or charges anything; the price is still shown next.

**When a picture has changed.** A shot that still uses an earlier picture of a character, set or prop says so on its keyframe panel, with **Use the new picture**. Switching is free; the keyframe changes when you make it again.

**Meta's models.** Muse Video 2 (fal and Kie, 720p) and Muse Image 2 (fal) are in the lists. No plan picks them by itself, and neither has been rendered here yet.

### Quality, sound and where it is going

On the **Deliver** tab, **Quality, sound and where it is going** (leave it alone and the export is exactly as before). **Made for** sets the frame and quality for a place (YouTube, Shorts, TikTok, Reels, Instagram feed, Facebook, cinematic widescreen, presentation, professional post). Its notes are common settings, not a promise: check the site's current upload rules. The four qualities each write one extra file beside the film and never replace one: **Small** (H.264, light), **Medium** (H.264, high quality), **Large** (the film as it was made, not encoded again) and **Master** (ProRes 422 HQ with 24-bit lossless sound, in a `.mov`, for editing and keeping). **Sound** is its own choice (AAC 128, 192, 256, 320 or lossless) and does not change with the picture. Your music is never levelled, compressed or limited; compressed copies are made from the soundtrack itself. Lossless sound goes in a `.mov`. For a shape that is not your film's own, choose **Crop to fill the frame** (the slider moves the crop left or right) or **Keep the whole picture over a blurred copy**. The sheet says what the file will be and roughly how big (a guess) before you press Export, and what was made afterwards. The frame rate stays at 24.

![Export: the quality choices, the sound, and what the file will be before you press Export](img/export-deliver.png)

### Which part of a take a shot shows

A video model makes a clip of a fixed length (often 4 seconds or more), and a shot in your film may last only 1.5 or 2 seconds. The film can only show the shot's length, so something has to decide *which part of the clip* that is. By default each shot shows its take **from the start**; whatever comes after is left out.

Before you export, the sheet tells you how much of the footage you generated will not appear (for example "132 s of footage you generated won't appear"). **Choose which part to use** lists the shots that leave footage out, most first. For each: **From the start**, **To the end**, **From…** (a second you type) or **Fit by speed** (the whole take, played faster or slower, to fill the shot). The bar shows the part that is used. Bulk buttons: **Use the end of each take**, **Fit gentle ones by speed** (only shots that need at most 1.25x), and **Back to the start of every take**. The player shows the same part the film will use. A choice is one step you can undo, never changes the take, and a locked shot keeps its choice. A shot whose own sound is switched on keeps its sound in step with the picture; a sped-up shot's own sound is left out so voices are not changed in pitch.

When planning renders, the price sheet says when the model's shortest clip is longer than your shots ("about 60% of the footage you pay for cannot appear"), so you can choose a model with shorter clips or fewer, longer shots before you pay.

### The Export check

Before it exports, PULSEFRAME checks the project (free, a few seconds): the song and every take are there and readable, how much footage each shot leaves out or holds, and takes nobody approved. Problems that would make a wrong film (no song, an unreadable take) stop the export; tick **Export anyway** to go on. After the film is made, the check looks at the finished file: the right number of pictures for the song, sound as long as the picture, black or frozen stretches you did not plan, and that every shot shows the part of its take that was planned (it compares small copies of the film's pictures with the take's own). The result appears under the film, and a report is saved next to it (`<film name>.report.json`).

![Export: how many shots show their whole take, the part each one uses, and one suggestion for the crowded shots](img/export-complete-shots.png)

After the check the Export sheet shows the **export validator**: eight checks (length against the song, frames per shot, footage left out and whether anyone decided it, the right picture, unplanned black, frozen picture, missing media, and sound starting with the song). One sentence says how it went; **Show the checks** lists each. The full report is saved as `export_report.json` beside the film. See [docs/EXPORT_VALIDATION.md](EXPORT_VALIDATION.md).

![After an export: one sentence, and the eight checks behind Show the checks](img/export-validator.png)

**Which part shows when you have not chosen.** A shot whose last beat resolves (someone leaves, vanishes, dissolves, embraces) shows the end of its take; every other shot shows the start. Your own choice always wins, and `"take_default": "start"` in `project.json` keeps the start for the whole project.

**Getting complete shots.** The footage panel says how many shots show all of their take and how many show one part of a longer clip (for most of those the rest is spare). For a shot that holds more than its time can carry, **Use the suggestion for all N** keeps what each shot builds to, shows that part of the take you have, and asks for it alone in the next take. For a whole clip in a short shot, choose **Fit by speed** (best when it needs at most 1.25x), or give the shot more time.

### Agent suggestions and the AI button

The **AI** button on the left rail (the sparkle, under Supervisor; it needs a shot plan first) opens **Agent suggestions**: what an AI program has proposed for this project. Nothing changes until you press **Apply**, and a request to **render** shows its price first (**Show the price**, then **Render (about $…)**) and is the only way an agent can start a render. Open **Connect an AI program** in the same sheet for ready-made settings for Claude Desktop and Claude Code, and for web programs such as ChatGPT (a server that answers only on this computer; see [docs/AGENTS.md](AGENTS.md)).

![Agent suggestions: a change to apply, a render waiting for its price, and how to connect Claude or ChatGPT](img/agents.png)

An AI agent (anything that speaks the Model Context Protocol, or a script) can work on a project through `python -m pulseframe_analysis.agentapi serve <project folder>`. It sees one project, can read it, and can only **suggest** changes: they wait under **Agent suggestions** (command palette) until you press **Apply**, which is one step you can undo. It cannot spend money or delete anything. See [docs/AGENTS.md](AGENTS.md).

### AI: what it may do, and what it did

Press `Ctrl+Shift+P` and type **AI: what it may do** (or use the link at the top of **Agent suggestions**). One window answers three questions, for free and without changing anything:

- **Where does this project stand?** Whether a production agreement is signed and how much of it is left, whether unattended batches are on, how many suggestions wait for you and when an agent was last used.
- **What may each AI part do?** The assistant, an outside AI program, Watch my film, the Supervisor, the advisers, the supervised run, unattended batches, overnight, retries and hand fixes, and you on a screen. For each: what leaves this computer and where it goes, what it may change, whether it can spend and how, how you stay in charge, how to undo it, and where it is written down. The film itself leaves this computer in one place only: Watch my film.
- **What did they do?** One timeline, newest first, of the assistant and outside agents, their suggestions, every picture and video that was asked for and by which part, and upscales, with the price where the provider reported one. A blank price is not zero.

![AI: what each AI part may do, where this project stands and what they did](img/ai-governance.png)

The table comes from `analysis/pulseframe_analysis/governance.py`. A test fails if an engine module that can queue paid work, or that talks to a provider, is added without being listed there with what it sends and how a person stays in charge.

### When a shot holds more than its time can carry

A video model spreads everything in the prompt over its whole clip, and the film keeps only the shot's own length. A shot that lists three things in 2.5 seconds gets them paced across 4, and the last lands after the film has cut away (a hug and a child dissolving into light, in one short shot, is the usual case). To prevent that:

- Every video prompt whose clip is longer than its shot now says that only the first N seconds are used and everything must be finished inside them.
- The Director is told a shot needs about 1.5 seconds for each thing that happens in it and about 2 seconds for a change such as someone vanishing, and to give a payoff its own shot.
- **Export** lists the shots that hold more than their time can carry. Each beat has an **Only: …** button (the suggested one is highlighted: a transformation if there is one, else the last beat). Pressing it saves your own words for that shot's next take, asking for that one action only. It is one step you can undo (`Ctrl+Shift+U`, undo the last change to a shot), renders nothing and charges nothing; render the shot again to see it.
- If the one thing is not enough, give the shot more time or split it in the shot list.

The timeline's shot cards carry a thin **take bar**: the bright part is the part of the take the film shows; amber is what is left out, red means the take is shorter than the shot and its last picture is held. Hover for the numbers.

### Director's review

Command palette (`Ctrl+K`) → **Director's review**. A free, offline look at the whole cut: cuts that miss the beat; a hard cut where the music's energy jumps (it suggests a flash of white for a lift, a dissolve for a drop); the high point (the last chorus of equal-strength sections) cut no faster than the rest; four or more shots in a row at the same framing; shots that hold more than their time can carry; a payoff in the cut-away part of a take (it suggests showing the end of the take); the footage the film leaves out; and the continuity rules. A finding that has a fix shows **Suggest: …**; **Suggest all** files every fix as a suggestion in **Agent suggestions**, where you apply or reject each one. Nothing is rendered, charged or changed until you apply one.

### Versions and A/B cuts

Command palette → **Versions and A/B cuts**. **Save this cut** keeps your choices under a name: which take each shot uses, its take window and transition, your own prompts, keyframes, layers, colour and sound choices, captions, and the shot plan. **Go back to this** puts them back, after first keeping the choices you had as "Before restoring …", so going back is itself undoable. **What is different** lists the changes between two cuts shot by shot. **Make both films** makes a short film of the same stretch (you choose where it starts and how long) for each of two cuts and plays them side by side on one clock. Nothing here copies, changes or removes a take or a picture: a version holds settings only. While the two films are made (it takes a minute) please do not change the project; your choices are put back exactly afterwards, even if the program is stopped halfway (the next time you open Versions it finishes putting them back). Up to 40 versions are kept; automatic ones are the first to go.

### Sound and words

Command palette → **Sound and words**. The song's waveform with its beats (the stronger lines are downbeats) and sections, the sung or spoken lines, which shots bring sound of their own (green: yes, grey: none, outlined: not measured yet; open a shot's Sound to measure it), and your text and picture layers, all on one clock. Click to go to that moment.

### Cast board

Command palette → **Cast board**. One row per person, one column per scene: the clothes the shots' wardrobe notes name for them. **Drift** (amber) means two shots of one scene dress the same person very differently, which the model will draw as two outfits; **change** (blue) means different from the last scene they were in (fine if it is a costume change). It reads words only, so it can miss what the words do not say.

### Lyric captions

**Export → Lyric captions** draws the words of the song on the film as they are sung, and writes a matching **subtitles file (.srt)** next to it.

- Turn on **Draw lyric captions on the exported film**. The lines come from the analysed song (the lyrics aligned to the audio; for a spoken scene, its exact dialogue timings), so nothing needs keeping in step. Without lyrics in the song, or before it has been analysed, the panel says what to do.
- **Size**, **Down** (how far down the frame), **Colour**, **CAPITALS** and **Show who is speaking** (spoken scenes: "Ada: Where were you?") are set once for the whole film. **Preview** shows a caption on a stand-in frame.
- **Edit lines** lists every line with its time. Change the words (the line keeps its place and timing), **hide** a line, or **reset** it to what was sung. Your edits are kept apart from the song, follow the line they were made on, and survive analysing the song again. Spoken wording that analysis misheard, a line you'd rather not show, or a lyric you want spelled differently: fix it here.
- A caption never runs into the next one and stays up long enough to read. The player in the Studio shows the same edited wording and leaves out hidden lines as you play.
- **Font**: pick any font installed on your computer (a list of every installed family), or **Add a font file…** (.ttf or .otf, up to 20 MB) to use one that isn't installed: it is copied into the project, so the film still exports if you later uninstall it or open the project elsewhere. Fonts can be set for the film, per section and per line, like size and colour. If letters show as boxes, the font lacks them (accented or non-Latin letters): choose another. The Studio player's caption uses a standard font; the **Preview** and the exported film show the chosen one. Fonts are set per project (in a show, per number or scene).
- **Style by section or by line**: under *Style by section* set a different size, position or colour for a whole song section (a shouted chorus, a whispered bridge); on any line in *Edit lines* set its own. A line's own setting wins over its section, which wins over the film-wide one; reset returns it to the default.
- The **.srt** is written with the film (untick it to skip). Captions are drawn in the same extra pass as on-screen text (below), and the two can be used together: a title up top and the lyric at the bottom.
- A show export writes its own subtitles for the whole show (see section 23). Captions you turn on in a number or scene are drawn into that item's part of the film.

### On-screen text

![The Layers panel, with a title and a line drawn over the film](img/layers.png)

**Layers panel (Studio).** The **Layers** button in the Studio rail opens a panel over the player with everything drawn over the film, top layer first: text, pictures, signs, colour backdrops and the parts of a title card. Tick a layer to show or hide it; the arrows bring it forward or send it back (the layer at the top is drawn over the others); the copy button duplicates it and the bin removes it. Click a layer's name to select it: its settings open under the list (name, text, movement, start and end, size and colour, or width for a picture), and the layer appears on the player with a dashed outline, faintly if it is not on at that moment, so you can **drag it into place**. The player plays each layer's movement as you scrub or play, so what you see is close to the export (lettering edges differ slightly). Layers are drawn when you export, so they cost nothing.

**Undo.** **Undo** and **Redo** at the top of the Layers panel (or `Ctrl+Z`, `Ctrl+Shift+Z` and `Ctrl+Y` while the panel is open) take back and bring back the last 40 changes to your layers: adding, editing, moving, removing, lyric layers, templates and styles applied. Making the lyrics as layers is one step. While you are typing in a box, `Ctrl+Z` undoes your typing as usual. The history is kept in the project (`cache/undo-layers.json`) and starts again if you delete that file.

**Shapes and icons.** **+ Shape or icon** in the Layers panel adds a rectangle, rounded box, circle or line, or one of twelve icons (star, heart, arrow, play, check, plus, cross, music note, lightning, diamond, triangle, crown). A shape has a fill (or none, for an outline only), an outline colour and width, width and height, and corner roundness for the rounded box. An icon has a colour and a size.

**Movements.** Each layer's **Movement** can be: fade, rise, drop in, slide in from either side, zoom in and settle, settle down, slow push-in, **wipe in from the left**, **typewriter** (a letter at a time; letters of unequal width are only approximate), **bounce in** (drops from above and settles in a few bounces), **pop in** (grows from nothing with a little overshoot) or **pulse to the beat** (swells on every beat of the song, using the tempo from the song map; a song with no usable tempo leaves it still). The player and the export draw them the same way.

**Keyframes.** For a movement the presets cannot do, select a layer and use **Keyframes** under its settings. Move the playhead to a moment inside the layer's time and press **+ Keyframe here**: it records the layer as it looks right now (position, scale, turn, opacity). Move the playhead on, press it again, and drag the layer on the player to where it should be at that moment: with keyframes on, dropping a layer sets a keyframe at the playhead. The layer then travels between the keyframes, and each keyframe says how it gets to the next (**Smooth**, **Steady**, **Speeds up**, **Slows down** or **Jump at the next key**). In the list, **At** is the moment in seconds after the layer appears; **X** and **Y** are where its centre is (0 to 1 across the frame; values slightly outside it let a layer enter from off-screen); **Scale** and **Opacity** multiply the layer's own; **Turn** adds degrees. Leave a box empty to leave that setting alone from that key. Up to twelve keyframes per layer. A layer with keyframes follows them instead of its **Movement** preset. Backdrops that fill the frame do not take keyframes.

**Saved styles.** With a layer selected, **Save as a style…** keeps how it looks and moves (colours, gradient, outline, shadow, size, scale, turn, opacity, font, fade, movement and keyframes) under a name. Styles are kept on your computer, so a title style from one project is there in the next. **Apply a saved style…** gives it to the selected layer: its words and its timing stay as they are, and sizes carry over only between layers of the same kind (a text size does not become a picture width). A saved font that the current project does not have is left out.

**Lyrics as layers.** **Lyrics as layers…** makes one text layer for every timed lyric line, each on screen for its line (a little before it, until just before the next line). Choose how they look: like the selected text layer, a saved style, or a movement, colour and size chosen in the window; and where (top, middle, bottom) and capital letters. Making them again replaces the group, and **Remove the lyric layers** takes them all away. They are ordinary layers, so you can restyle, move or delete any of them. This needs a song listened to with its lyrics. If Lyric captions are also on (Export > Lyric captions) the words appear twice, so turn one off.

**Layer timeline.** While a layer is selected, a strip under the player shows when it is on screen (the bar), each keyframe (a diamond) and the playhead. Click the strip to move the playhead there, or a diamond to go to that keyframe.

**Pulse on the strong hits.** The movement **Pulse on the strong hits** swells a layer on each strong hit the song map found (the ones marked as accents) by 8 per cent and settles over a third of a second. A layer that is up during no strong hit stays still.

**Templates.** Tick the small box beside several layers in the Layers panel, then **Save ticked as a template…**. A template keeps what the layers say, how they look and move, where they sit, and when each starts relative to the first. **Add a template at the playhead…** puts the whole set down starting at the playhead, in any project; the words stay editable and each use is its own group. Pictures belong to one project and cannot go in a template.

**Preview.** The **Preview** button beside the time under the player makes a small, quick version of the next 5, 10, 20 or 30 seconds (640x360) with its layers, captions and the song's sound, and plays it in a window. Only that part is put together, so it takes seconds; shots with no take show as slates. Free. The file is kept under `exports/previews`.

**Colour match.** AI renders can differ in brightness and colour from shot to shot. **Colour match** in the Studio rail looks at the take each shot uses and lists how far each is from the typical shot (or from a shot you choose under **Match to**). Tick **Use it when exporting** and the export nudges the shots that stand out towards the reference by the amount you set; shots that are already close are left alone. Your takes are never changed, nothing is re-rendered, and you can switch it off or **Clear** it. Check the result with **Preview**.

**Styling any layer.** A selected layer has **Scale**, **Rotate** (degrees, clockwise) and **Opacity**. Text, shapes and icons can have a **gradient fill**: a second colour and an angle (0 is towards the top, 90 towards the right, 180 towards the bottom). Text also has a **Font** (any font installed on your computer, or **Add a font file…** to keep one in the project), an **outline** with a colour and width, and a **Soft shadow** you can switch off for a flat look. Pictures and signs can be scaled, turned and made see-through too. The player draws each layer live; installed fonts show by name, so a font with an unusual style name may look different on the player than in the export. Everything is drawn when you export, so it costs nothing.

The same layers can also be edited under **Export > On-screen text**, described next.

Image and video models can't spell, so a title, a sign or a chart that must read correctly is added at export. A title over a black intro is the simplest opening: if nothing covers the start of the song, the Supervisor's "Black stretch" finding has an **Add a title card** button that does it in one click, and **Design the intro…**, which opens the intro card designer (also under **On-screen text > Intro title card…**): title and subtitle, font, colour, size, how it moves in (fade, rise, drop, slide, zoom, slow push-in), and what is behind it (black, a colour or gradient, a picture of yours, or a motion backdrop you describe, with an optional reference picture, which becomes an ordinary intro shot you render in the Studio). The card is drawn at export and costs nothing; only a motion backdrop costs, like any shot. Open **On-screen text** on the Export sheet:

- **+ Text** adds a line of text; **+ Picture or sign…** adds a PNG, JPG, WebP or a text-sign SVG (a sign made only of text, like the ones a Producer package makes; an SVG with other shapes is refused with a message).
- Each one is shown **between a start and an end** (seconds), or **through a song section**: type `chorus1` (the first chorus), `verse2`, `pre1` (the first pre-chorus), `bridge`, `intro`, `outro`, or `final` (the last chorus). Overlays that share a section are shown one after another through it, up to five seconds each, so they never pile up. Times you type win over a section.
- **Across / Down** place it (the centre of the lettering, kept inside a safe margin). **Size** (text) or **Width** (pictures and signs), **Colour** (text) and **Fade** (the fade in and out, in seconds) are adjustable. **Preview** shows it on a stand-in frame. The checkbox turns one off without removing it.
- Lettering gets a soft dark shadow so it reads over bright or busy pictures. Each piece of text has its own **Font** (an installed font, or one you add: see *Lyric captions*).
- A **Producer package's text signs** (its `overlay_map.json`) are brought in automatically when you import the package, each timed by the section it names: single-line signs sit in the lower third, multi-line charts in the middle. Importing again updates their text and picture but keeps your timing and position changes.
- Exporting draws the text in one extra pass over the finished film (the picture is re-encoded once; the sound is copied untouched). If that pass fails, the film is kept without text and the export says why. A show export includes each number's and scene's text.
- The **Studio player** shows your on-screen text where it will appear, as you play or scrub.
- A section only exists once the song has been analysed. Until then the overlay is listed as "not placed" with the reason.

### Open formats and a portable package

Under **Edit it further**, **Timeline files (OTIO)** writes the film as OpenTimelineIO (an open, published format) into `exports/<title> - editor/`: one file for the finished film and one for the shots laid out in place, with the separate sound tracks if you ticked them and the song's markers. **Portable package** makes a folder you can move to another computer: it says how much it will copy and waits for you, then copies the media in, writes the timelines with paths relative to the folder, the cuts, captions, a marker list and a manifest with every file's size and SHA-256. Every file is read back after it is written and the result is shown under the buttons; a missing or damaged file is named. In DaVinci Resolve use **File > Import > Timeline** and keep **Automatically import source clips into media pool** on. What was tried in which editor is in [Editor bridge](EDITOR_BRIDGE.md).

### Send to Premiere Pro or DaVinci Resolve

![Export: your last film, with the buttons that send it to an editor](img/last-film.png)

The buttons stay after you close Export: open **Export** again and they are under **Your last film**, or press `Ctrl+K` and choose **Send to Premiere, Resolve or After Effects**.

Once a film is exported, **Send to Premiere Pro** or **Send to DaVinci Resolve** (on the Export sheet, under the result) writes an import file into `exports/<title> - editor/` and shows it in its folder.

- **In Premiere Pro:** *File > Import*, choose the `.xml`. A bin named after your film appears in the Project panel.
- **In DaVinci Resolve:** *File > Import > Timeline*, choose the `.xml`, leaving "Automatically import source clips into media pool" on.
- You get **two timelines**: *finished film* (the exported film as one clip, with its sound) and *shots (to re-edit)* (each shot's chosen take at its place in the song, over the film's own soundtrack, so any shot can be re-cut, swapped or graded). Your B-roll cutaways sit on their own tracks above the shots, where the film shows them; their fades, size and place on screen, and a picture's gentle movement, are not carried over, and the `.edl` lists the shots only. The shots timeline has no captions or on-screen text, since those are drawn into the finished film; shots with no take yet are left out and listed.
- The files are used where they are (nothing is copied), so keep the project's folders in place, or relink in the editor if you move them. A take shorter than its shot is placed at its own length, not stretched.
- This is a standard Final Cut Pro XML file, so other editors that read it work the same way. PULSEFRAME can't push into a running editor: Resolve only allows that in its paid Studio edition, and Premiere has no stable way in. This covers whole projects and numbers; a whole-show export isn't packaged yet.

---

**A copy with no text.** Tick **No text on the picture** under Deliver to leave out titles, on-screen text and captions, for editing elsewhere. The captions file (.srt) is still written and your text stays in the project. The box is off again the next time.

**Chapter titles.** **+ Chapter title** under On-screen text adds a thin gold title in the upper left: type the number, the name and a short line on three lines, then give it a start and end.

**Small copy for phones.** Tick **Also make a small copy for phones** in Export to get a second, smaller file beside the film that is easy to download or send.

**Shots you hardly see.** If a cutaway or title covers most of a shot, the shot's panel says how much is seen and offers **Show the whole take** (free). For a sung shot it tells you what to move instead, because the mouth must stay in time.

**One world across videos.** In **Art style**, open **Keep your videos in one world** to save the style, world rules, palette and film colour grade, then use them in your next video. Tick **Characters to keep in this world** to carry people too: their description, body and face proportions and up to four pictures each. Using the world adds them to the other video's library; a character with the same name that video already has is left exactly as it is, and the message says which were added and which were left. Characters and pictures a video already has are never changed or replaced.

## 9. Files and saving

- PULSEFRAME **saves as you work**. **File → Save** (`Ctrl+S`) confirms it.
- **File** is in the menu bar and also in the Studio: its own button next to **Actions** on a wide window, at the end of the **Actions** menu on a smaller one: save, save a copy, save as one file, restore a backup, show the folder.
- Each project is a folder in *Documents\PULSEFRAME* with a **.pulseframe** file inside. Double-click that file to open the project.
- **File → Save As…** makes a full copy (with media and takes) anywhere you choose.
- A **.pulse** file is a project in one file, for moving it to another computer or keeping a copy. See **Move a project to another computer** below.
- If a project folder has lost its `project.json` (usually a copy that stopped part way), open it as usual: PULSEFRAME offers to put the missing data files back from the project's own backups. Pictures and videos are not in those backups, so copy them across from the original if they are missing.
- **File → Open Project…** (`Ctrl+O`) opens any `.pulseframe` file. Recent projects appear on the Home screen.

### Move a project to another computer

![Save as one file: only what the film uses, or everything, with both sizes](img/save-pulse.png)

1. On the old computer, choose **File → Save as one file (.pulse)…**. PULSEFRAME measures both choices and shows their sizes.
   - **Only what the film uses** (chosen for you): the takes in your film, every picture and sound, and your settings. Spare takes and finished films are left out. On one real project this was 2.4 GB instead of 6.4 GB.
   - **Everything**: every take and version you ever made, and every exported film.
2. Copy the `.pulse` file across on a USB drive, or through a cloud drive.
3. On the new computer, install PULSEFRAME, then open the file (**File → Open Project…**). It unpacks under a new name, so it never overwrites anything.
4. Add your API keys again under **Settings → Accounts**. Keys are never inside a project or a `.pulse` file.
5. Read the message shown after saving: an installed font, or a picture kept outside the project folder, does not travel.

Nothing waiting to render is sent by itself on the new computer. The project on the old computer is not changed.

---

## 10. Costs and tips

- Every paid action shows its estimated price first. fal prices are live; Kie shows credits; Google bills your Google account.
- Try one shot on a couple of models before rendering everything; models differ a lot in price and style.
- Keyframes are the cheapest way to get the look right before paying for video.
- Tighter shots (under ~2 seconds) and shots with several story beats are the hardest for models; the Director Engine and Review flag them.
- Model lip-sync is good, not perfect; for hero close-ups, use **Lip-sync this take…**.
- **ElevenLabs** (voices and songs) bills your own ElevenLabs plan in credits, not dollars, so PULSEFRAME shows characters and credits for voices and can't show a price for a song in advance; it asks you first.
- **Native dialogue** (a video model speaking a scene itself) renders with sound on, which some models charge more for than the listed price: the price sheet calls its estimate a minimum. Try one shot first.
- Fonts, captions, on-screen text, the Premiere/Resolve files and the Director changes card are all free and local: nothing is sent or billed.

---

## 11. Choosing where shots render

The **route chip** at the top of the Studio shows how this project renders. Click it to change the mode or pin a model.

| Mode | What it does |
|---|---|
| **Cheapest** | The lowest-priced model that has passed a real test render, per kind (image or video). |
| **Hybrid** | Keyframes on Kie (cheap, and the model sees your character sheets); videos free on your own ComfyUI. |
| **Local First** | Everything on your ComfyUI when it can; nothing is charged. |
| **Balanced** | Good quality at a sensible price (the default). |
| **Premium** | The best models, whatever they cost. |

**Pin a model** in the same sheet to use one specific image or video model for the whole project. Only models PULSEFRAME has verified with a real render are offered as automatic choices.

---

## 12. Free rendering on your own computer (ComfyUI)

If you have an NVIDIA graphics card, PULSEFRAME can render on **ComfyUI** for free, without you ever touching its node graphs.

1. Install ComfyUI (ComfyUI Desktop or Stability Matrix both work) and start it.
2. **Settings → This computer → ComfyUI → Find ComfyUI.** PULSEFRAME finds a running server or an installed copy it can start.
3. If models are missing it lists exactly which files, their size, and offers **Download** (resumable, checks disk space first).
4. Ready-made workflows appear: **keyframes** (SDXL, about 20 s each on a mid-range card) and **video** (Wan 2.2 5B, several minutes per 5-second clip).

Local video clips are capped at 5 seconds; a longer shot holds its last frame in the export. **Ollama** and **LM Studio** are detected too, and can be started from Settings for local text help.

---

## 13. Render overnight

**Actions → Render overnight on ComfyUI** queues a keyframe for every described shot, approves the best one, renders every video on ComfyUI, and exports the finished cut, while you sleep. In Local First it is completely free. In Hybrid the keyframes are made on Kie, and the price is shown for confirmation first. Leave PULSEFRAME and ComfyUI running; a chip in the Studio shows progress.

---

## 14. Improve a shot: the quality ladder

In a shot panel, the **Quality ladder** re-renders the shot from its keyframe on a better (or cheaper) model, with the price of each step. Earlier takes are always kept, so you can go back at any time. Approved clips are never overwritten. **Two different prices are shown, on purpose.** The price beside each model in the list is for a typical **5-second** shot (for example $0.70 / 5 s), so models can be compared with each other. When you pick one, the line below prices **this shot** at its own length, and says how it was worked out (for example that the model's shortest clip is 4 s, so a 2.5 s shot is billed as 4 s). For a Kie model the price is in Kie credits with a rough dollar figure beside it, because Kie publishes no price list: it is worked out from what that model cost before, and a model that has never been rendered says "price after first render".

---

## 15. Import a production package (PULSEFRAME Producer)

**Home → Import production package** accepts a Producer ZIP, folder or `manifest.json`. PULSEFRAME shows a review step first, then brings in:

- characters, environments, wardrobe and props into the **Reference library**, with their locked design rules (these reach only the shots that character appears in);
- the continuity rules into the **Production Bible**;
- choreography and acting profiles per character;
- the shot list, placed on the song by time, lyric cue or song section and snapped to the beat (if the song hasn't been analysed yet, shots are placed right after analysis).

Missing files, unknown references and the package's own readiness verdict appear in the **Supervisor**.

---

### Pictures the package only described

A package may list characters, outfits, props and places that have a written spec but no picture, or characters who appear only in a group lineup. The import review says so ("N of M … have no picture"). A model then has nothing to look at for them, and they come out different in every shot.

Open the **Reference library** and click **Make missing pictures…**:

1. PULSEFRAME lists what is missing: people with no picture of their own (or only a group picture), props, and places. Outfits already drawn on their owner's sheet are not listed. Untick any you don't want.
2. Choose the provider and image model (GPT Image models are first in the list on Kie.ai). Each picture is made from the prompt the package wrote for it in its spec (the "VISUAL GENERATION PROMPT" or "PROMPT" section), or, if there is none, from the item's name, rules and notes, in the project's look. A character is shown the group picture only to match the face, hair and outfit.
3. The **price** is shown before anything is sent (Kie.ai at what the model cost before, fal.ai from its price list). Press **Make N pictures…** and confirm. Up to 40 at a time. Local First mode and the project's budget are respected.
4. Results appear as they finish. **Nothing replaces a reference until you press Use this** (or **Use all**). A used picture becomes the item's reference; its written specs stay, and a group picture it only shared is replaced for that item alone. **Discard** drops one. Pictures stay in the project's `generations` folder.
5. A file that isn't a real picture is rejected and never offered. A failed request that wasn't sent costs nothing; one that may have been billed says so.

Review each result before using it: the generated picture is a design to approve, not a guarantee.

## 16. The Supervisor

The Supervisor collects everything that needs your attention: review findings, lip-sync checks, changed keyframes, render failures and package issues. Handle items one at a time or as a batch (accept, ignore, re-render). **Recheck** asks the provider again about a job that looked failed; often it had actually finished and nothing is re-charged.

**Director changes.** When a package is directed, the Director may fold several planned shots into one. The *Director changes* card lists each merge with the shots it came from and the Director's reason, and flags the risky ones: different people in one shot, two separate lyric lines, or less than two seconds for each action. **Split back into separate shots** restores them (time shared in proportion to the originals, a backup kept beside the plan; nothing is rendered or charged). It also reports any planned shot the Director dropped or left uncovered.

---

## 17. Focus mode and the scrub bar

The player follows the playhead: pressing play, moving the scrub bar or **dragging on the timeline's waveform** always shows the shot under it, even if you had clicked another shot to work on it. Clicking a shot while paused shows that shot.

Press `\` to hide both side panels for a wider picture and timeline; press it again to bring back what was there. In the strip under the top bar, a finished step shrinks to its tick (point at it to see its name), and the amount spent is shown once, in the top bar.

Press `F` for **Focus mode**: every panel hides and the preview goes full screen. `Esc` returns. Drag the **scrub bar** under the preview to move through the video frame by frame.

---

## 18. Troubleshooting

- **"Not sent (nothing was charged)"**: the request was refused before it reached the provider. The message says why (e.g. the model's duration or prompt limit).
- **A render looks stuck after closing the app**: reopen the project; PULSEFRAME rechecks jobs that were in progress, and the Supervisor offers **Recheck**.
- **ComfyUI not found**: make sure it is running, then press **Find ComfyUI** again. ComfyUI Desktop usually uses port 8000 or 8188.
- **The interface is too large or small**: **Settings → This computer → Interface size**.
- **Subtitles or chapters are missing from the film**: the separate `.srt` and `chapters.txt` files are written next to it; a player may need you to turn the subtitle track on. Numbers only get subtitles if they have lyrics (add them when you add the song, or in the script).
- **"The show can't be exported yet"**: the message lists every item that is missing its song or its voiced dialogue. Fix those and export again (section 23).
- **"No SONG or SCENE found"** when importing a script: start each number with `SONG: Title` and each scene with `SCENE: Title` on its own line (section 23).
- **"Add your OpenAI key in Settings, or choose a local model" in Create from song**: the planning steps use the AI brain. Add an OpenAI key, or choose Ollama or LM Studio in Settings → AI brain.
- **"The cast changed after the shots were planned"**: you revised the cast, so the old shot list may name people who are gone. Choose *Plan the shots again*. Editing a card's words doesn't cause this.
- **A voice line failed**: connection problems are retried twice. A message about balance or an API key means the account needs attention; lines already voiced are kept and are not billed again.
- **ElevenLabs says the key was refused or the music API isn't included**: check the key in Settings and your ElevenLabs plan. The music API needs a paid plan; voices work on any plan with credits. "Out of credits" is your ElevenLabs balance.
- **"Makes no sound of its own" when rendering a spoken scene**: the scene uses native dialogue, so shots where someone speaks need a video model that makes sound (for example Veo 3.1 or Kling 2.6). Choose one, or untick *Let the video model speak this scene* in the scene's dialogue.
- **A native-dialogue shot's speech is cut off or rushed**: it holds more speech than fits (the price sheet warns). Shorten the lines or split the shot, and keep to one or two sentences per shot.
- **Caption letters show as boxes**: the chosen font has no glyphs for those letters (accents or non-Latin script). Choose another font (Export → Lyric captions → Font).
- **A caption or text font looks different from what I chose**: a font that has been uninstalled falls back to the default. Use **Add a font file…** so the project keeps its own copy.
- **Premiere Pro or DaVinci Resolve shows media offline**: the import file points at the project's own files. Keep them where they are, or relink the clips in the editor if the project moved. Re-send after moving a project.
- **"Export the film first" when sending to an editor**: export the film (Export, on the left), then use the Send buttons under the result.

---

## 19. Select & review: pay for video only where it's right

**Select & review** (in the top bar's **Actions** menu) is the careful alternative to rendering everything:

1. **Select shots**: click shots, or a song section (Verse, Chorus…) to take all of its shots.
2. **Keyframes**: make 1–3 stills per shot (the price is shown first). Click the still you want; it becomes the first frame of that shot's video. **Re-roll** one shot with a note such as *closer, warmer light*, or reject a still with **×** (nothing is deleted; **↺** brings it back).
3. **Video**: renders only the shots with a chosen keyframe, after one price confirmation.

![Select & review: choose the shots to work on](img/selectreview.png)

**Look check (free).** When the Keyframes step has pictures, PULSEFRAME looks at them on your computer (nothing is sent, nothing is bought) and tells you in plain words what it found, *before* you pay for any video: a colour the whole film leans towards (AI models drift yellow), heavy grain or noise, skin so smooth it looks waxy, and shots whose brightness or colour stands out from the rest. Each finding says which shots and what to do. **Neutralise when exporting** and **Smooth when exporting** are free and change no picture (they switch on the Colour match options at export). **Make these stills again…** shows the price and asks first, like any batch; the new stills join the old ones and nothing is replaced. **Compare faces…** is separate and opt-in because it is the one part that is not free: it sends small copies of each person's keyframes (at most 8 pictures of up to 4 people) to your AI brain's vision model, a few cents, and says who looks like a different person or is dressed differently. The screen tells you what is sent and asks first; it is a model's opinion, not proof, and it needs an OpenAI key or a local model that can see. It renders nothing. It also appears beside the price when you are about to render video (and in Autopilot), and in **Check my video**, so skipping this step does not skip the warning. It is a good guide measured from the pictures, not proof, and it has been checked on test pictures, not on a real provider's output.

![The look check: the finding, the advice and the fixes](img/lookcheck.png)

**Test one shot first.** Before you render a whole video, **Actions → Test one shot first…** (also the *Test it…* button on the Video hint, a button on the render price sheet, and one in the video step of Select & review) renders ONE shot. It proposes a shot with a person in it, mid-song, and you can pick another; then it shows that one shot's price and asks. When it is done you see the result and choose **Apply to all** (which shows the price of the rest and asks again) or **Change the look**. The test shot is kept; changing the look does not re-render it unless you ask.

![Test one shot first: the shot proposed, and why](img/oneshot.png)

To compare takes, open a shot and click **Compare side by side** under Versions, then **Use this one** on the take that should be in the video. Earlier takes are always kept.

![Two takes side by side on one clock, with what differs](img/comparetakes.png)

The two takes play on **one clock**: **Play** and **Pause** work for both, the slider scrubs both, **◂ Frame** and **Frame ▸** step both by one frame, **Speed** (¼×, ½×, 1×, 2×) slows or speeds both, and **Loop** starts them over together. If one take is shorter it holds its last frame until the longer one ends. **⇄ Swap** switches the sides, and *Sound off / Sound on* under a take lets you hear that take's own sound (one side at a time). Under the pictures, a small table shows what differs: the model, the length and the price (and which cost less, when both are in the same unit).

### Pictures used in a shot

In a shot's **Shot** tab, **Pictures used in this shot** also has an optional **Add a pose picture…** button: a picture of the body position the shot should show (a guard, a lunge, a dance pose). The picture is checked by what is in it (PNG, JPG or WebP), saved again from its pixels so camera and place notes are left behind, and sent with that shot only, with the words *use only the pose, not the face, clothes or drawing style*. Nothing is rendered or charged; the shot's render still shows its price first. **Change pose picture…** replaces it and **Remove** takes it away.

![A shot's Pictures used in this shot fold, with the optional pose picture button](img/pose-picture.png)

The fold also shows the people, outfits and props that have pictures. Lit ones are shown to the model for this shot, with where each comes from (whole project, this scene, or this shot only). Click one to turn it on or off for this shot alone; **Back to automatic** undoes your choices. Models take only so many pictures, so a few right ones usually beat many.

## 20. See the prompt

In a shot's viewer, open **Prompt that will be sent** to read the exact words the next video or keyframe render sends, on the model this project would use, with its reference images. It's free: nothing is rendered. **Copy** puts it on the clipboard.

## 21. Backups

PULSEFRAME snapshots each project's decisions (plan, keyframe choices, approvals, library, Bible) when it opens, every 10 minutes if something changed, and whenever you save. The last 20 are kept. **File → Restore from Backup…** goes back to any of them; the state before is backed up first, so a restore can be undone. Renders and media are never deleted. Restore replaces the managed root state as a complete snapshot: state files created after the snapshot are removed, so a newer directed plan cannot override the plan you restored. Entries are validated before live files change; a write failure attempts to put the previous state back, and reports where recovery copies are kept if that also fails.

---

## 22. Start and end frames

**Start picture → End picture → The move** (since 1.39). Open a shot's **Start → End** tab and follow the three steps on it:

1. **Start picture.** The shot's keyframe, or your own image.
2. **End picture: "What is different at the end?"** Choose **My own end frame**. The box holds a suggestion from the shot's own beats (for a vanishing, *"Young Sege is gone from the picture… Amara and Sege stay exactly as they were"*). Edit it, or tap another suggestion. Keep it short: only what changes. Then **Make 2 end pictures from the start picture**: PULSEFRAME redraws the start picture with that change, so the people, clothes, place and light stay the same, and anyone you say is gone is taken out. Click the one you want. (A box as long as the whole shot gets a warning: it would draw the whole action again.)
3. **The move between the two pictures.** Once there is an end picture, a **Suggested move** appears, written from the shot's beats (*"…The light fades and Young Sege is gone, leaving Amara and Sege calm in the same place."*). **Use it, and let me edit**, or write your own, or use **Write it for me** under *I'll write it*. The model gets the start picture, the end picture and this prompt, and animates between them. **Render start → end** shows the price first.

![Start picture, end picture, and the move between them](img/end-frame-flow.png)

**In the Video tab (1.40).** The same two ends sit side by side under the model settings (in Simple Mode, open **More for this shot**): your keyframe on the left, the end picture on the right, each with **Upload my own…** and its own words. The end picture's box begins as a **copy of the shot's prompt**: change it to say what is different (for example, take the child out), or tap a suggestion. Press **Create 2 end pictures from the start frame**: the panel shows the price with **Draw them** / **Cancel**, then *Drawing your end pictures…* until the two pictures arrive (about a minute). Click **Use this one** under the better picture, then press **Render video**. *Start again from the shot's prompt* puts the copy back. The three steps at the top (Start picture, End picture, Render) show where you are. A video made between two pictures takes longer than an ordinary one (about 3 to 10 minutes here, depending on the model; the Mini models are the quickest). **Fast draft.** In the Video tab's Settings, switch from **Final quality** to **Fast draft** to look at a shot sooner and for less: the smallest picture size, and on Kie.ai Seedance 2 becomes Seedance 2 Mini (about 2 to 3 minutes here against 4 to 8). The confirmation shows the draft's price; switch back to Final quality for the version you keep. While it renders, the Video tab shows how long it has been going and how long this model usually takes for this kind of render, and whether it is waiting in the provider's queue; you can leave the screen and the finished take appears in Takes.

![Start and end frames side by side, with the end prompt copied from the shot's prompt](img/frames-duo.png)

Open a shot and use **Start & end frames** (also in Select & review). The **start** is the shot's keyframe, or the last frame of the previous shot's take. The **end** can be none, the shot's own end frame (describe how it ends and make end stills, or use your own image), or **Flow into** the next shot: it lands exactly on the next shot's start so they play as one continuous move. **Flow selected shots together** in Select & review does a whole run at once.

Models that take an end frame animate between the two. When the chosen model can't, PULSEFRAME switches that shot to the same family's start + end version where one exists, and the confirmation says so with its price. If none exists, it tells you the end frame won't be used before anything is paid.

---

## 23. Shows: musicals and multi-song productions

A **show** is a musical, a visual album or a stage show made of **numbers** (songs) and **spoken scenes**, grouped into **acts**, with one cast, one look and one finished film. **Home → New show** creates one.

### The short version

1. **Start from a script** (**Import script…**, see below) or build by hand with **+ Song** and **+ Spoken scene**.
2. **Cast & Bible**: add the characters, places and props once (see section 5, References). Every number and scene shares them. A script adds its characters for you; give them images.
3. **Voices**: choose a voice for each speaking character (MiniMax, or any ElevenLabs voice), or let the video model speak a scene itself.
4. **Open** each item and make it the way you make any video: analyse, direct, render (sections 3 to 8).
5. **Export the show** when every item is ready.

### What a show is made of

- **Number**: a normal PULSEFRAME song project inside the show. **+ Song** copies the song file in (your original is never touched). **+ Existing project…** copies one of your projects in; its caches and exports are left behind and the original stays exactly as it was.
- **Spoken scene**: a scene with no song. You write the dialogue, PULSEFRAME voices it, and the voiced dialogue becomes the scene's track.
- **Act**: a group of items. Rename an act by clicking its name. An act can be removed only when it is empty, so nothing is ever lost with it.
- **Transition**: how an item hands over to the next one. **Cut**, **Through black** (a short fade out and in), or **Flow into next** (the item's last shot ends exactly on the next item's first frame; both items need a shot plan, and the next item needs a keyframe on its first shot). The last item has nothing to hand over to, so it is always a cut.

### Import a script

**Import script…** (top of the show) builds acts, numbers and spoken scenes from a script in one go. Use a text, Markdown or PDF file. There are two ways to write it; PULSEFRAME works out which you used.

**1. With markers.** Put these at the start of a line (capitals or not):

```
TITLE: Night Market                 optional
ACT 1: The Market                   starts an act (ACT TWO, ACT II and "Act 3 - Title" work too)
SCENE: Closing time                 a spoken scene; the lines that follow are its dialogue
(Ada wipes the counter.)            a stage direction: kept as the scene's setting
ADA (happy): Fresh bread!           a spoken line; the emotion is optional (neutral, happy, sad, angry, fearful, disgusted, surprised)
BEN: I'll take two,
and a smile if you have one.        a line that wraps joins the one before it
SONG: Opening Number                a number (NUMBER: works too); the lines that follow are its lyrics
[Verse 1] ...                       lyrics are kept exactly as written
```

**2. As a screenplay** (no markers needed). Headings and capitals say what is what:

- A `# HEADING` starts a section. If its first words are musical (VERSE, PRE-CHORUS, CHORUS, BRIDGE, DANCE BREAK, ANTHEM, REPRISE, FINALE, SONG, NUMBER), it is music, and **consecutive music sections become one number**. Anything else is a spoken scene: `# SCENE — ARTICLE ONE`, `# COLD OPEN`, `# OUTRO`, `# THE WORD THAT SHAKES THE KINGDOM`. `# ACT TWO` starts an act. `# END` stops the reading.
- A character's name in CAPITALS on its own line, with the words directly under it, is that character speaking: a spoken line in a scene, a sung line in a number. `QUEEN BEE (O.S.)` is read as Queen Bee; a lower-case note after the name, such as `ZARA (angry)`, sets the emotion when it is one of the voice emotions. A line of just "..." is a pause, not something to voice.
- `### INT. THE HOUSE — MORNING` lines, `##` and `###` headings and action paragraphs become the scene's setting. A `### TITLE CARD:` heading followed by a `# TITLE` is read as the card, not a new section; `### POST-CREDIT STINGER`, `EPILOGUE` or `PROLOGUE` start a scene of their own.
- Sung sections become the number's lyrics, tagged `[Verse 1]`, `[Chorus]` and so on. Singers' names are not written into the lyrics, because a `[Name]` line would be read as a new section. Action paragraphs are not sung.
- Dialogue must sit directly under the character's name. A speech that carries on after a blank line is read as action, so keep each speech together.
- If you have **one recorded song** that holds all the music, tick **My music is one recorded song** in the preview: all the music goes into a single number named after the episode, and the scenes stay around it.

PULSEFRAME shows what it found (acts, numbers, scenes, lines, characters and any warnings) before it changes anything. Then **Import**:

- Every character who speaks is added to the show's cast (with no image yet), so you can cast their voices and give them a look.
- Scenes get their dialogue and setting; numbers get their lyrics.
- Songs are not in a script. **Match songs from a folder…** pairs each number with a recorded song in a folder, by name: `Opening Number.wav` goes with "Opening Number". Only a single clear match is used, and the folder's sub-folders are not searched. Numbers without a song wait for one: click **Attach song…** on them. A waiting number can't be opened or exported until it has its song.
- Importing only adds. Nothing already in the show is changed, so you can import a second script (for example Act 2) into the same show.
- A script can have up to 300 numbers and scenes, 5,000 lines of dialogue and 2 MB of text (PDFs up to 400 pages). A line before the first SONG or SCENE is ignored and reported.

### Spoken scenes

1. Click **Dialogue**. Add lines: who speaks, what they say, how (an emotion, optional) and the pause after the line. A line needs both a character and words.
2. **Voices** (top of the show): one voice per character, with speed and pitch. **Hear** plays a short sample (a few characters are billed).
3. **Voice the scene**. The price is shown first. Lines you haven't changed since the last time (same words, same voice, same emotion) are reused for free, so fixing one line pays for one line.
4. The voiced dialogue becomes the scene's audio, loudness-matched from scene to scene. Each line's exact start, end and speaker are recorded, so the director cuts on the lines, puts the speaker on camera, and lip-syncs the right character.
5. If you change the dialogue afterwards, the scene shows **"The dialogue changed since it was voiced"**. Voice it again so the track matches before you export.

**Your own recordings.** Under any line, **Use my own recording…** replaces the generated voice for that line with an actor's take (wav, mp3, m4a, flac, aac or ogg, up to 100 MB and three minutes; one file per line). It is free, and the character needs no voice for that line. PULSEFRAME copies the file into the scene (your original is never touched), trims the silence at its start and end so the scene's own pauses stay in charge, and brings it to the same loudness as the voiced lines, so a quiet take and a generated line sit together. You can mix: record some lines and voice the rest. **Change…** swaps the take; **Use a generated voice** goes back (the take stays in the scene's `recordings` folder). When every line is recorded the button reads **Put the scene together** and nothing is priced or billed. After changing or removing a recording, put the scene together again before exporting; the scene says so.

**Let the video model speak the scene (native dialogue).** Tick this at the top of a scene's Dialogue to use no generated voice at all. Models such as Veo 3.1 and Kling 2.6 can speak and move the lips themselves.
- **Prepare the scene** costs nothing: it estimates when each line is said (about 2.5 words a second) so the Director can cut on the lines. The scene's own track is only a placeholder.
- Each shot where someone speaks is rendered with sound on and told the exact words and speaker. A model that makes no sound is refused for those shots before anything is sent, and the price sheet says so. Shots where nobody speaks can use any model.
- At export the film's sound is each shot's own audio, cut to its shot, levelled to a common loudness, and silent where a shot has none (a still, or a take with no sound). The export reports how many shots had sound.
- Keep lines short: one or two sentences per shot lip-syncs best. A line's **emotion** in the editor becomes how it is said ("angrily"); the price sheet warns when a shot holds more speech than fits.
- Be aware: the voice can differ from shot to shot, a line may not fit its estimated time, and sound-on renders can cost more than the listed price (the price sheet shows a minimum). If a shot's speech is wrong, re-render that shot or change its words. Try one shot first. Your own recordings can't be mixed with this.

**ElevenLabs voices.** With an ElevenLabs key in Settings, **Voices** gives each character a choice of **MiniMax** or **ElevenLabs**. For ElevenLabs, type a name or style (such as "warm older woman") and press search, then **Use** on a result; or paste a voice ID from your own library. Pick a model and tune stability, similarity, style and speed. **Hear** and **Voice the scene** show the cost in ElevenLabs credits (about one per character, half for Flash models), billed to your ElevenLabs plan. A scene can use both providers, and an unchanged line is never voiced twice.

### Making a song (optional)

PULSEFRAME works from any song you bring. If you'd rather compose one, choose **Make a song** on Home, or **+ Make a song…** under an act in a show. It uses **ElevenLabs Music** with your own key and a paid ElevenLabs plan.

- **From my lyrics**: put a tag above each part (`[Verse 1]`, `[Chorus]`…). **Show the plan** lists the sections, their lines and lengths before anything is sent. Add style words ("Afrobeat, highlife, gospel choir") and anything to keep out.
- **Describe it**: say what you want, pick a length (up to five minutes) and whether it should have vocals.
- You confirm first (the price is in ElevenLabs credits and can't be shown in advance), wait a minute or two, then **listen**. **Use this song** starts a project (Home) or adds a number (in a show), carrying your lyrics. Nothing is added until you choose it; songs are kept in `.pulseframe/songs` in your user folder.
- Suno has no public API, so there's no Suno button. Download a Suno song and drop it in like any other.

A dropped connection while voicing is retried automatically. A refused key or an empty fal balance is not retried; the message says which. Lines already voiced are kept, so you pick up where it stopped without paying twice.

### Costumes per act

A character can wear something different in each act. In an act's header, click **Costumes**, choose a character, and give them an image and/or a note ("a blue ball gown, hair up"). Every number and scene in that act then uses the costume image in place of the cast image, and the note is added to the character's notes. Other acts and the cast itself are not changed. **Remove** puts the cast look back. Move an item to another act and it takes that act's costumes.

### Intermissions and sound

- **+ Intermission** (in an act's add row) adds a title card between numbers or acts: white text on black that fades in and out, with an optional line under the title ("Please return to your seats") and a length from 2 to 60 seconds. **Card** changes it. It is made when you export, so it costs nothing, and it is joined like any other item (a cut or through black).
- **Sound** (on a spoken scene or an intermission) puts an audio file under the item: rain, a crowd, an underscore, intermission music. It loops for the item's whole length at the level you choose (-40 to 0 dB; -18 is a gentle bed under dialogue). The scene's own track is not changed. The mix is made when you export. Use an mp3, wav, m4a, flac, aac or ogg file of up to 300 MB. Your original file is copied, never moved.

### Subtitles and chapters

When you export the show, PULSEFRAME also writes, next to the film:

- **Subtitles** (an `.srt` file, also built into the film as a subtitle track): every spoken line of a voiced scene (with the character's name) and every lyric line of a number that has lyrics, at the right time in the whole show.
- **Chapters** (a `… chapters.txt` list you can paste into a YouTube description, also built into the film): one per number, scene and intermission. In a show with more than one act, the first item of each act is labelled with the act's name.

Untick **Subtitles & chapters** next to **Export the show** to skip both. If building them into the film ever fails, the film is kept as it was and the separate files are still written; the note after the export says so.

### Budget and overnight

- The **budget** chip in the top bar shows what the whole show has cost so far (fal estimates plus Kie credits at their published rate). Click it to set a cap in dollars. The chip turns amber at 80% and red at the cap. After a few shots have been rendered it also gives a rough cost for the shots still to do, at the rate so far. That is a guide: free ComfyUI renders bring it down. The cap does not change how renders in an item ask for confirmation: each still shows its price first.
- **Render overnight** runs the single-video overnight (section 13) on every directed number and scene in turn, on your ComfyUI, then exports the show. Items that aren't directed yet are skipped and named. If an item's keyframes would cost money (Hybrid mode) you are asked once per item, at the price. It stops when the budget cap is reached, or when you click **Stop overnight**. Leave PULSEFRAME and ComfyUI running; closing PULSEFRAME stops it, and nothing is lost: every finished take is kept and you can start it again.

### One cast, one world

The cast, Production Bible, look, aspect ratio and routing mode are shared by every item. Changes reach every item when you close **Cast & Bible** (or change the show's settings). Cast images are copied into each item, so an item also works on its own if you open it from Home.

Characters you add inside a single item (not in the show's cast) stay in that item only. If you take a character out of the show's cast, it is taken out of each item's library too; the image files stay on disk.

### Checks before you export

Each item shows what would stop or spoil the export, in plain words under its title: no dialogue yet, not voiced, dialogue changed since voicing, song file missing, not analysed, no shot plan, a "flow" into nothing, or a project file that is missing. **Export the show** first checks every item and lists everything that is wrong at once, before any work starts, so you never wait through half an export to find a missing file.

Shots you haven't rendered yet export as storyboard cards (the export is a draft), exactly as in a single video.

### Export

**Export the show** exports each item with the same preset and joins them into one film in your show's **exports** folder (with subtitles and chapters, see above); **Export this act** does one act. Every item is brought to the first item's picture size and frame rate and to the same audio format, so numbers made at different settings still join cleanly. Items made at a different shape are letter-boxed, not stretched.

### Cost

Each item shows what it has cost so far. Voices are inexpensive next to video, and their price is shown before you voice a scene; video renders cost whatever your routing mode and models cost for songs (section 10). A full-length musical is hundreds of shots, so Hybrid or Local First (section 11) is the way to keep it affordable. Nothing is charged without a confirmation that shows the price.

### Keeping your work safe

- Removing an item moves its folder to the show's **removed** folder. Nothing is deleted.
- The show file keeps a copy of its last good version (`show.json.bak`). If the show file is damaged, PULSEFRAME restores from that copy when you open the show.
- A show can only use folders inside its own **items** folder. A show file edited by hand to point elsewhere is refused for that item and shown as broken, never touched.
- Each number and scene is a normal project with its own backups (section 21).

### Show folder layout

```
My Musical/
  show.json        acts, order, transitions, voices, look, aspect ratio, routing
  cast/            the shared Reference library and Production Bible
  items/01 …/      each number or scene: a normal PULSEFRAME project
  exports/         the whole show, an act, or an item
  removed/         items you removed
```

### Good to know

- **Native dialogue is new.** It has been tested with synthetic media, not yet on many real renders. Try one shot first (see *Let the video model speak the scene* above); voices can differ from shot to shot.
- **Songs are optional to make.** You can always bring your own recorded songs; *Make a song* (ElevenLabs Music) is a convenience, and there is no Suno button because Suno has no public API (download a Suno song and add it like any other).
- **Sending to Premiere Pro or DaVinci Resolve** (section 8) covers a single project or number. A whole-show film isn't packaged for editors yet: send each number from its own Export.
- **Fonts, captions and on-screen text** are set per project, so in a show each number or scene has its own. There is no show-wide setting yet.
- **The Studio player** shows captions in a standard font; the Preview and the export show your chosen one.

---

## 24. The sound of each shot

A video model can make sound inside a take: voices, effects, music. PULSEFRAME normally leaves that sound out and uses your song as the soundtrack. The **Sound** section at the bottom of the **Takes** panel (Studio, select a shot, **Video** tab; press **Sound** to open it) keeps that sound as **layers for that shot**, so you can keep it, turn it down, drop part of it or delete it **without rendering the video again**. Nothing here costs anything, and no take is ever changed: the layers are only mixed in when the film is exported or previewed.

![The Sound section of a take: the song, and the sound the video model made, each with a tick box and a volume](img/sound.png)

**The layers.**

| Layer | What it is |
|---|---|
| **Song** | Your recorded song under this shot. It is turned down to 40% **automatically** while the take's own sound plays (it shows *auto*). Move the slider to choose your own level; **Auto** puts it back. |
| **Sound from the video model** | Everything the model made for the take, voices, effects and music together. Off until you tick it. |
| **Voices** and **Sound effects and music** | What the whole sound becomes after **Split** (below). Each has its own tick box and volume. |

Each layer has a **tick box** (in the film or not), a **volume** (0 to 150%), and an **×** that **deletes** it from this shot (after a confirmation). A deleted layer stays in the list, crossed out, with **Restore**. **Back to how it was** puts the whole shot's sound back to its start.

**Split voices from effects.** Press it to separate the take's sound into **Voices** and **Sound effects and music**, so you can keep one and drop the other (for example, keep the line the character says and lose the room noise). It runs on your computer with the same separator that finds the vocal in your song (Demucs), is free, and takes a few seconds on a graphics card, longer without one. Both parts start ticked. The separator is built for songs, so it is not perfect on a take (see *How well does the split work?* below). It is remembered for that take, so splitting again costs nothing; choosing a different take for the shot starts the shot's sound fresh.

![After Split: Voices and Sound effects and music are separate layers](img/sound-split.png)

**How loud it is.** Beside each layer that is on, a number and a thin bar show how loud that layer will be in the film under this shot, in decibels below full scale (0 is the loudest possible; speech and music in a film usually sit between about -30 and -15). The line above the layers gives the mix of everything that is on, and its peak; if the peak is within 1 dB of the top it says so (the export holds the mix just under the top so it never distorts). Use it to balance the song against the model's voice, for example by bringing the song's slider down until the voice is about 10 dB above it. The numbers describe this shot only and update when you change a layer.

**How well does the split work?** It was measured on a take of known make-up: a synthesized voice (Windows' own speech voices, two of them) with synthetic bangs, clinks and a chord mixed under it. 90 to 99% of the speech stayed in **Voices** and only 1 to 2% of it leaked into **Sound effects and music**. Effects and music ended up in **Voices** 1% or less of the time while someone was speaking, and about 6% when nobody was. Going the other way, 80% of effects and music as loud as the voice stayed where they belong, but only about half when they were 6 dB under the voice: the quiet part is partly lost from the effects layer instead of moving to the voices. A synthesized voice is not a recorded person and not a video model's voice, so read this as proof that the split works on speech at all, not as a promise for every take: play the **Preview** before relying on a split. `python -m tests.speech_check` (from the `analysis` folder, on Windows) repeats the measurement.

**Keyboard.** `Shift+M` turns the selected shot's own sound on or off (both parts, once split) and says what it did.

**What the export does.**
- With nothing ticked, the film is exactly as before: your song.
- Each ticked layer is cut to its shot, laid at its start, brought to a similar loudness as the other shots, and mixed over the song. Voices and effects keep their balance with each other. The result is checked for clipping.
- A shot whose take has no audible sound adds nothing and leaves the song alone.
- **Preview** (under the player) plays the same mix for its part of the film.
- A spoken scene (native dialogue, section 5) works as before: the film's sound is each take's own sound and the song is not played. Here you can still delete or split a shot's layers, or turn a whole shot's sound off.

**Limits.**
- Only takes from a video model have sound to work with. A keyframe picture or one of your own clips (**Actions → Add images and clips**) has none here.
- A take has sound only if the model made some. Many models make none unless their sound option is on when the shot is rendered: if **Sound** says the take has no audible sound, render the shot again with the model's own sound option switched on (in Director Mode, in the shot's model settings, if the model has one), and the layers appear.
- Split quality depends on the take. Check the result by playing the preview before relying on it.

**Loudness of the whole film.** After an export (and a Preview) the result shows the film's integrated loudness in LUFS and its highest peak. Most streaming sites play films at about -14 LUFS and turn louder ones down, so a film much louder than that gains nothing, and one much quieter will sound quiet next to others. PULSEFRAME only measures and tells you; it does not change the level of your song.

**Where it is kept.** Your choices are in `sound.json` in the project; the separated sounds are under `cache/sound`, which **Clean up** does not touch and which can be deleted safely (a split is then made again when you press the button).

## 25. Acting and dance direction

What the performers do in a shot reaches the video model as words in its prompt. Two things you control, both free, both shown in **What the model is told** (open it on a shot to read the exact prompt).

![A shot's Acting panel: the acting style, and the dance direction for this shot](img/shotacting.png)

**Acting style.** Choose **Acting** on the left rail (or a shot's own **Acting** panel in the **Shot** tab). The styles are *Natural*, *Restrained*, *Expressive*, *Dramatic* and *Energetic*. A style adds two things to every video prompt: how big the acting is, and the small living motion between actions (blinks, breathing, weight shifts, hair and fabric). It can be set for the whole project, and overridden for a scene, a character or a single shot; the most specific one wins (shot, then scene, then character, then project). **If no style has been chosen, neither line is in the prompt**, and the shot only gets the generic note "play it truthfully". The shot's own panel says so when that is the case.

**Where the acting words of a shot come from.** The Director (or the Producer package you imported) writes an emotion, a performance, a face and blocking for each shot. They describe what the shot is about; if they read as thin, rewrite them in the shot's **Shot** tab, or ask the Director for something specific with `Ctrl+K`, for example *give Mercy a beat: she glances up at Beatrice, tugs the runner straight, then breathes out before the next unroll*. Lines of dialogue only appear when a spoken or sung line is assigned to the shot.

**Dance direction.** Choreography notes you wrote or imported are attached to a song section, so they used to reach every shot of that section where those people appear, even a shot where one of them is unrolling a runner. Now each shot decides, and you can overrule it in its **Acting** panel:
- **Automatic** (the default): if the shot's own text (its action, performance, movement or prompt) is about dancing, it gets the full direction. If not, the video prompt carries only a short line saying the action above always wins and the dance notes apply only if the shot is dancing, and its **keyframe** gets no dance pose. A shot with no description at all keeps the full direction, since nothing says it is not about dancing.
- **Always**: the shot gets the full direction whatever its text says.
- **Never**: the shot gets none.

**In a chorus, bridge or break, people dance (1.42, 1.43).** These are the performed parts of a song, so such a shot is given the choreography written for it even when its own words only have the performers standing; the staging stays and the dance is added to it. People who share steps are named together, and a long note keeps its first move. The shot's **keyframe** is drawn caught mid-dance (the first move of each person), so the video starts in motion. Other sections work as above (the action wins), and *Always* or *Never* on a shot, in the Acting panel, decides it for that shot. The Director is also told this is a music video and is shown the choreography of each section, so new shot plans put the dance in `movement`. To have shots planned earlier rewritten, direct the scene again.

A choreography plan designed by the Choreography Engine is not affected: it already says, shot by shot, which ones dance.

**People who are not in the shot.** The Production Bible's world, *always*, palette and *never* rules are added to every shot. Naming a person in a prompt is a good way to get them drawn, so for each shot PULSEFRAME leaves out any sentence or clause that names a character who is **not** in that shot (for example "Emmanuel is clean shaven; Mercy has no glasses" is dropped from a close-up of Beatrice, and "Mercy left, Patience center, Blessing right" too). Rules that name nobody (the set, the light, the style) always stay, and so does anything about a person who is in the shot. A name is recognised when it is a capitalised word that belongs to one character only, so a family name that everyone shares, or a word like "Auntie", names nobody in particular. Two things are left as they are on purpose:
- the **continuity note** still names who a person is looking at off screen ("looks screen-right toward Dr Emmanuel Adeyemi (off-screen)"), because that eyeline is what keeps a scene consistent from shot to shot;
- a shot with several people keeps everything that names any of them.

If a shot needs a rule that was dropped, add `"bible_all_shots": true` to the project's `project.json` to send every rule to every shot again. A shot whose performers are not listed in the plan counts as having nobody in it, so check the **Shot** tab if a rule you expected is missing.

## 26. Acting in depth, and mouths that follow the song

Style (section 25) sets how big the acting is. These tools set *what happens, when, and how the feeling moves*. All are saved in `acting.json` in the project, all appear in the shot's prompt, and none costs anything unless you press a button that says it uses the Director (it shows a price first; free on a local model).

![A shot's acting beats](img/beats.png)

**Acting beats.** In a shot's Acting panel, **Acting beats** are up to six timed moments ("0 to 2 s: she lifts her hand to her glasses; 2 to 5 s: a tight smile"), each with optional eyes, hands and breath. Without beats the video model decides the timing. **Save beats** stores them; **Write with the Director…** drafts them from the shot.

![The emotional arc of a character across the song](img/arcs.png)

**Emotional arc.** In the Acting sheet, each character can have a feeling and strength (1 to 10) per song section. The Director then keeps a character's feeling continuous from shot to shot instead of resetting it, and the shot's prompt states it. **Signature gestures** ("when flustered, touches the front of her gele") give each character habits that recur.

**Feeling-specific motion.** A shot with an emotion gets small motion that fits it (for example dread: held breath, stillness, a glance to the edge of the frame), and the amount of acting follows the shot's intensity: quiet shots stay truthful, strong ones are played fully.

**Reviewer.** The Review step now judges the performance too: it looks at five time-labelled frames, knows the feeling and beats the shot asked for, and reports "performance" issues.

**Prompt budget.** The bar under **What the model is told** shows how much of the prompt is acting, look, characters and so on, so you can see what is crowding the acting out. A character's locked design is stated once, not repeated.

**What the model is given.** On the Video tab, **What the model is given** shows, as small pictures in order, the first frame (your approved keyframe), each reference picture, the end frame if there is one, and the song's vocal when it is sent. Click a picture to see it larger. A picture the model will not take here (the Seedance 2 family refuses reference pictures beside a first frame; every model takes only so many) is dimmed and marked *not used*, so you can see exactly what it will and will not see before you pay for a render.

**Who sings.** A song can be sung by the people on screen, or told by someone who is not shown: a man remembering his childhood, a narrator, a voice-over. The app has to guess which, shot by shot, and a wrong guess puts a child's mouth on a grown man's voice. By default the lead is taken to sing the vocal when they are on screen in a medium shot or closer (or the shot's own words say someone sings, calls or speaks); a shot that shows someone else is not assumed to sing. You decide:
- **Per shot**, on the Video tab: **Does <name> sing this on screen?** with *Let PULSEFRAME decide*, *Yes, sync the mouth*, or *No: a narrator or voice-over*. A shot with a vocal heard under it but nobody treated as singing says so there, with the same three answers.
- **For the whole project**, in the inspector's **Who sings**: *The people on screen*, or *A narrator or voice-over: nobody on screen sings* (then only the shots you mark *Yes* are synced).
Nothing already rendered changes: render the shot again to see it.

**Lip-sync that follows the music.** On the Seedance 2 family a model cannot take a first frame (your approved keyframe) and the song's audio together. PULSEFRAME can work around that in three ways, chosen per project (`lip_sync_mode` in `project.json`, or the buttons on the Video tab):
- **Auto** (the default for new projects): a shot where a mouth will be watched (a medium shot or closer, with a second or more of vocal under it) follows the song's audio; wide shots keep their keyframe as the first frame. The Video tab says which it chose and why.
- **Follow the song's audio** (`audio_first`): every sung shot does. The keyframe is sent as a reference picture and the shot's isolated vocal (not the whole mix, if the song has been separated) is sent as the audio, so the mouth follows the singing. The cost: the opening of the take may differ from the keyframe.
- **Keyframe as the first frame** (`first_frame`, the old behaviour): the mouth follows the sung words in the prompt: close, but not in time with the music.
`lip_sync_audio` is `vocals` (default) or `mix`. **Check this take's sound against the song (free)** on the Video tab compares the sound in a finished take with the song's vocal on your computer (no AI, nothing sent): it says whether the take follows the vocal and is in time, is early or late by some milliseconds, or has made its own sound that the mouth followed instead. Try a mode on one shot first: a model's own behaviour is only learned from a real render.

## 27. Layers and transitions on the timeline

![Layers as lanes above the shots, with a handle at every cut](img/lanes.png)

**Layer lanes.** Every text, picture, icon, shape and colour layer is a bar in a lane above the shots, like the overlay tracks of a video editor. Layers that do not overlap share a lane; overlapping ones get new lanes (three show at once; more scroll).
- **Add** with **+ Add** above the timeline (text, picture, icon, shape or colour tint, placed at the playhead and 4 seconds long), or press `T` for a text layer.
- **Move** a layer by dragging its bar; **trim** by dragging either edge. Both snap to a beat, a lyric, a shot edge or the playhead when close; hold `Alt` to turn snapping off. A moved layer keeps its keyframes (they are relative to its start). From the keyboard, focus a bar and press `←` / `→` to nudge it 0.1 s (`Shift` for 1 s).
- **Hide** a layer with the small dot on its bar (or select it and press `H`): it is dashed and dimmed on the timeline and left out of the preview and the export, but kept. Click the dot again to bring it back.
- **Select** a bar to edit it in the Layers panel (text, font, colour, animation, keyframes), where the player shows it for dragging into place. The timeline and the panel are the same layers; changes in one appear in the other and `Undo` covers both.
- **Animate** a layer or its content with the Layers panel: 14 entrance styles (fade, rise, slide, zoom, typewriter, bounce, pulse to the beat and others) and keyframes for position, size, opacity and rotation, shown as diamonds on the bar.
Layers are drawn when you export or preview, so they cost nothing.

![Choosing a transition](img/transitions.png)

**Transitions.** A small handle sits on every cut between two shots. A plain cut shows `|`; any other transition lights the handle. Click it to choose how the next shot comes in:
- **Basic**: cut, cross-dissolve, dip to black, flash of white.
- **Wipe**: to the right, to the left, down, up.
- **Move**: the old picture slides off (left, right, up, down), whips away fast (left, right), or zooms through.
The **Length** slider sets how long it takes (0.1 to 2 s; each has its own default, and it never takes more than half the shot). **Apply to this scene** and **Apply to every cut** copy the choice and length to more cuts. No shot is moved in time: the previous shot's last frame is held and taken away over the start of the new shot, so the film is exactly as long as the song with or without transitions. The Own-media panel's "Into this shot" menu is the same setting.

## 28. Danceable videos, camera and lighting, and testing one shot first

**Dance-ready check.** In the Choreography sheet, **Check the dance shots (free)** looks at every dance shot (from your choreography plan, a shot's *Always dance* setting, or its own text) and says what keeps it from being danced in: a close frame that hides the body, no performer listed, a shot under 1.5 s (too short for a move to read) or over 10 s (a model rarely holds one move that long), or a cut that lands more than 0.15 s off the beat. Each problem comes with what to change. A dance shot's video prompt now also carries its **beat structure**: how many beats and bars it spans at the song's tempo, whether it starts on a downbeat, and where the strong hits fall, so the model can land moves on the beat.

**Camera and lighting from the feeling.** A shot with an emotion (the Director writes one; you can edit it) gets a suggestion in its Camera & lighting panel: dread reads in low-key light and a slow push, joy in golden light and a floating camera, grief in flat cool light and a still camera, anger in hard light and a restless one, and so on. **Use these** makes them ordinary camera choices (clear them to get the Director's wording back); **Use the suggestions for all N shots** does the same for every shot. A quiet shot gets the calmer version of a choice. Anything you chose yourself, or the Director already wrote for that thing, is never overruled.

**Since the last take.** Under the model on the Video tab, **Since the last take** says what would be different if you rendered this shot again: a different model, a different keyframe, the keyframe now sent as the first frame or as a reference picture, the song's vocal now sent (or not), more or fewer reference pictures, a different length, and each sentence of the prompt that was added (+) or removed (−). If nothing is listed, nothing the model is told or shown has changed, and a new render would look much the same (a model still varies a little every time), so the render is probably not worth paying for. It is free and reads only your project.

**How the model has done here.** A line under that, **<model> in this project**, counts what your own renders did: takes made, failures and why (provider busy, out of credits, refused), how many reviewed as good, how many sung takes had sound in time with the song, and what was spent. Open it for the other models you have used. It says nothing until you have rendered, and it is only your own project's history, so it gets more useful as you go. The sound check on sung takes runs for free on your computer when you open the Video tab.

**Test one shot first.** When the keyframes are approved and nothing has been rendered, a note under the progress bar names the shot to render first: the one with a mouth to sync, a face close enough to judge, a dance move or a feeling. Render that one, run **Check this take's sound against the song**, and only then render the rest. One test shot costs one shot, and it tells you whether the lip-sync mode, the acting and the camera work before you pay for 60 more.

## 29. Models, sharper pictures, cheaper brains

**Kie.ai first.** Kie.ai is the first choice wherever it has the model (Premium routing now tries Kie before fal, Google and OpenAI): the lowest prices and the widest list. fal and the others stay for anyone who prefers them. Its model lists are read live from Kie's own documentation, so a model Kie publishes today appears in the pickers; **Refresh list** inside a model picker asks again right away instead of waiting for tomorrow's saved list. Models first seen in the last two weeks are marked **NEW**.

**The model pickers.** A model picker is one row naming the chosen model. Click it for a search box and the list: recommended models first (for keyframes: Nano Banana 2.1, Nano Banana Pro, GPT Image 2.5 Flare, Seedream 5.0 Pro, Flux-2 Pro, Nano Banana Edit, Ideogram V3 Edit; for video: Kling 3.0 and V3 Turbo, Seedance 2 and 2.5, MiniMax H3, Wan 3.0, HappyHorse 1.1), then every other model by family. **takes video** marks a model that can be sent a rough animation (a model the app has not yet looked at has no mark), and the **Takes video** box shows only those. Any model id can be typed at the bottom; Escape closes the list.

![The model picker open: search, recommended models and the takes video mark](img/model-picker.png)

Other marks in the list:

- **text only**: it only reads words and cannot see your character sheets, so faces and the look can drift. For keyframes pick an edit or image-to-image model. A warning appears if you pick one.
- **clean text**: good at drawing words (signs, titles, labels). **Good at clean text** filters the list. Ideogram V3, GPT Image, Qwen3, Seedream 5 Pro and the Nano Banana family are the strong ones; for words you put on screen yourself, the Layers panel draws text that is always perfectly clean.
Tools (upscalers, background removal, segment maps) are no longer in the keyframe list: choosing one could only fail.

**No drift to photorealism.** A project in a drawn, modelled or crafted look (3D, 2D, anime, stop motion…) used to drift to photographs for two reasons, both fixed. First, a script's own style line ("cinematic contemporary African realism") and the Director's wording ("photographic, film grain") were pasted into the prompt next to the 3D look, so the prompt argued with itself: those words are now reworded or removed, and one **Style lock** sentence (the look, and what it is not: not a photograph, not live action, plus the look's own "never" list) is the last thing dropped when a prompt has to be cut. Second, Nano Banana 2, 2.1 and Pro name their reference-picture field `image_input`, which the app did not recognise, so they were sent **no pictures at all** and drew from words alone: they now receive your character sheets. `look.guard: false` in `project.json` turns the style lock off. Photoreal and live-action looks are never rewritten.

![Upscale a keyframe: choose the tool and 2× or 4×](img/upscale.png)

**Which shots need it?** On the **Export** window's **Check** tab, the fold **Enhancement advice** looks at the whole film when you press **Look at the shots**: it measures three frames of each shot's take (or its keyframe if there is no take yet) and lists the shots that are smaller than the export size you pick, or much softer or grainier than the film's own median shot. A painted look that is soft everywhere is not flagged, because shots are compared with their neighbours, not with a fixed number. Each line names the tool (only ones you have a key for), the factor and the published price, and **Choose how…** opens the upscale window below, which shows the price and waits for your click. The advice sends nothing and costs nothing, and the answer can be that nothing needs it.

![Export: Enhancement advice lists the shots that are small or soft](img/enhance-advice.png)

**Upscale.** On a shot's approved keyframe (**Upscale…** under the picture) or a finished take (**Upscale…** in its Takes panel). Topaz (pictures and video) and Recraft Crisp on Kie.ai; Topaz, Clarity, SeedVR and Recraft on fal.ai. Pick 2× or 4×. A keyframe upscale becomes the keyframe for the shot (takes made from the old one are not marked out of date, since it is the same picture); a take upscale is added as a new take and used in the film. The original is kept and **Undo the last upscale** brings it back. Your provider bills it: the price is on its dashboard. Every run is written to the project the moment the provider accepts it, so closing the app never loses a paid run. Magnific has its own account and API and is not connected; Clarity on fal is the closest in spirit.

![OpenRouter as the AI brain, with prices](img/openrouter.png)

**OpenRouter as the AI brain.** Settings → Accounts: paste your OpenRouter key. On the **AI brain** tab choose OpenRouter, press **Find models and prices** (the list is public), search it, and pick one for planning and one that sees images for take review. Each is shown with its price per million tokens, and the sheet works out what a whole plan costs on it (a cheap model: a few cents). Models that may not return clean JSON are marked; **Test** tells you before you spend anything real. AI steps that show a price (acting beats, arcs) use the real price of the model you chose. The key lives in your system's keychain, never in a project or a settings file.

**Review → Fix.** A take the reviewer flags is often the lip-synced version of a video, and "Fix" tried to render it again with the lip-sync model, which cannot draw a shot: it was queued, failed, and looked like nothing had happened. Now Fix re-renders the video under the flagged take with the reviewer's corrections, on the model that drew it (or on one you choose under **Fix with**, now led by the Kie.ai models), and the sheet says how many were queued. The engine also refuses to send a shot to a lip-sync model, in plain words.

![The Direction library with a picture on each card](img/directionlib.png)

**A calmer start.** The opening splash now stays for about four and a half seconds, with a hairline showing how long is left, an **X** (or Esc) to close it at once, and **Open the guide** to go straight to this documentation. The Home card shows a song turning into a film frame: a waveform with a playhead that lights each bar as it passes, and it wakes up when you drag a song over it (with "reduce motion" on it stands still). Buttons everywhere have softly rounded corners, every pressable thing shows a blue ring when you reach it with Tab, small grey text meets the 4.5 : 1 contrast standard, and direction, look and idea cards have a picture each.

![Models on this computer: hardware, fit marks, tests](img/localai.png)

**Local AI that tells you what will work.** Settings → **This computer** (Models on this computer) begins with a line about your computer (graphics card and its memory, system memory, free disk). Every model in the lists carries a mark: **Runs fast** (fits in the card's memory), **Runs slowly** (it will work, but part of it spills to the processor) or **Too big**. The *Recommended for this computer* list is sorted for you and Download is switched off for models that cannot fit. Before a download starts PULSEFRAME checks the disk.

Press **Test the planning model** or **Test the vision model** to prove a model works before you rely on it; the vision test shows it a small red-and-blue picture and checks that it names the colours. Nothing is charged. If an Ollama model is sitting in memory, **Free memory** releases it, so ComfyUI has room to render.

**ComfyUI without the worry.** After *Find ComfyUI*, **Check health** shows your card, how much of it is free, what is rendering, and what each ready-made workflow still needs, and **Make a test picture** renders one small keyframe on your own computer. If ComfyUI reports a problem during a real render the message now says what to do (smaller pictures, download the model file, update ComfyUI) instead of showing the raw text.

![The render queue, with one bar for the whole batch](img/queue.png)

The bar at the top shows how much of the whole batch has finished, and each waiting render says how long it has waited. If renders have been waiting for two minutes and nothing has been sent, the queue says so and offers **Start rendering**: they are only waiting, none has been sent and nothing has been billed. (This happens when the part of PULSEFRAME that sends renders has stopped, for example when the app was updated or closed while it worked.) Since 1.39 a running renderer also picks up renders you queue while it works, never sends one you cancelled, and a stuck one is replaced after two minutes.

![The queue when nothing has started](img/queue-stalled.png)

**Seeing renders happen.** While anything is rendering, a chip in the top bar shows how many are rendering and waiting. Press it to open the **Render queue**: every render with its shot, kind, model, a progress bar, the time so far and about how long is left (worked out from this project's earlier takes with the same model, so the first render of a model has no estimate), the cost in flight, and, for a failure, the reason. Press **Try again** or **Dismiss** on a failed one, or **Cancel** on one that has not been sent yet (nothing is billed for it). Closing the queue does not stop anything.

![Review: new versions ready, one issue shown first, the rest behind “more details”](img/review.png)

**Review while renders come in.** A banner at the top of Review says how many shots are still rendering and about how long is left; takes appear in Review, already checked, as they finish. A shot you pressed Fix on shows *Fixing: re-rendering* until the new take is ready; then a **New versions ready** tab appears (see below). When a run settles you get a message ("Renders finished: 4 ready, 1 failed") with buttons to open Review or the queue.

![Review: swap the new versions in, one at a time or all at once](img/review.png)

**Swapping in fixed shots.** Press **Fix** (or **Fix all**) and wait in Review if you like. Fix keeps the flagged take in your video, so nothing changes under you. When a re-render finishes, and its automatic check and any lip-sync pass are done, the **New versions ready** tab shows the old take and the new one side by side with what the check found. **Use new version** puts it in the video; **Keep the old one** leaves things as they were. The green banner on top does them all at once (**Use all N new versions**), or only the ones the check liked (**Only the N that look good**). Swapping deletes nothing: the old take is still in the shot's takes if you want it back.

![Extend this take](img/extend.png)

**Extend a take, and transformations in one shot.** A video model makes clips of a fixed longest length (often 5 to 10 seconds). If the shot is longer, the take holds its last frame for the rest. On the shot's **Video** tab (in Simple Mode, under **More for this shot**) the **Extend this take** card says exactly that (*This shot is 12 s but its take is 8 s*) and offers **Extend by 4 s**. Pressing it shows the price, then renders a continuation that starts on the take's last frame and joins it to the take. The result is a new, longer take: your current take stays in the video until you swap it in (Review → *New versions ready*, or Takes → *Use this one*), and nothing is deleted. If the model's longest clip still leaves the shot short, the card says by how much and you can extend again.

For a shot where one thing becomes another (young Sege turning into old Sege), extending is not the tool; **end frames** are. Make the start frame (young), set an end frame with the changed look (old) in **Frames → where it lands**, and render: the model animates between them. PULSEFRAME warns on the card when a shot reads like a transformation and has no end frame. Extend only afterwards, if the shot is longer than the model's longest clip.

![The Start → End tab](img/frames.png)

**Start → End: the shots only two frames make possible.** Press `E`, or open the **Start → End** tab of a shot. You set where the shot starts and where it lands, and the model animates between them: a boy who becomes the old man, a door that opens on a different world, a shot that flows into the next with no cut. The tab always tells you the next step (*Start frame → End frame → Render*). **Use my image…** takes any picture (a Midjourney result, a painting, a photograph), or drop one on either side. For the end frame choose *My own end frame* and describe how the shot ends (tap an idea to start), then **Make 2 end stills with AI** or bring your own; *Flow into S01-05* lands exactly on the next shot's start frame. **Render start → end** shows the price first. If the chosen video model can't take an end frame, the tab says so and which models can.

**Midjourney.** Midjourney has no public API of its own, so there are two routes. The first always works: make the picture in Midjourney, then drop it on a shot's start or end frame (or use *Use my image…*). The second is built in through Kie.ai's Midjourney endpoint: with a Kie.ai key, **Midjourney v7 (via Kie.ai)** appears among the keyframe models. It is built from Kie's published request and is shown as *untested* until a real render has been run on your account; try one shot first. It makes four pictures; the first is used.

![Keyframe compare](img/keyframe-compare.png)

**Compare keyframe versions.** In a shot's Keyframe panel, pick a version other than the one in use and press *Compare with the one in use*. Drag the handle (or use the arrow keys) to slide between the two. Nothing changes until you press *Use this keyframe*.

![Rendering and Shading](img/rendering.png)

**Rendering & Shading.** How light and surfaces look, apart from the art style. Press `Ctrl+Shift+P` and type *rendering*. Fourteen looks, a strength slider, sliders for each effect, a lock to keep it the same across batches, your own saved looks, exceptions for a scene, shot or picture, and a way to re-render a keyframe in another look (the price first; the original stays). It is Off until you choose a look. Details and limits: [Rendering & Shading](RENDERING_SHADING.md).

![Light the story](img/lighting.png)

**Light the story.** Light is how a picture feels. Press **Lighting** in the left bar (or `Ctrl+Shift+P` and type *light*, or *Plan the light from the mood…* in a shot's Camera & lighting). For every shot the app reads the mood: the feeling the Director wrote, the words sung under it, what happens, how hard the performance is pushed, and how loud the song is at that moment. It plans the light for it (the kind of light, its direction, colour temperature, contrast, accent colour, practical lamps, haze, and how the light moves) and shows the whole film as a strip of colour, so you can see the emotional arc at a glance. A scene keeps one light unless its mood really turns; a night scene is never lit as day; the loud parts get harder contrast and grief or tenderness stay soft. Tick shots to apply to only those, or press *Use the plan for all*. A light you chose yourself is never replaced unless you tick *Also replace the lights I chose myself*, and **Undo** puts everything back. It is free: nothing is rendered or billed, and shots already rendered need rendering again to show their new light. The light it plans is written into each shot's prompt like any camera choice.

![One-click ComfyUI](img/comfyinstall.png)

**Install ComfyUI with one button (Windows).** Settings → This computer → ComfyUI → **Install it for me** (it also appears after *Find ComfyUI* finds nothing). It tells you first: the official portable build of ComfyUI for your graphics card, from ComfyUI's own GitHub releases; about 2 GB to download and about 13 GB of room; the folder it goes in; and that deleting the folder removes it, because it keeps its own Python and changes nothing else. **Install ComfyUI** downloads it (if the connection drops, press it again and it carries on), checks it against GitHub's checksum, unpacks it, and starts it. Then press *Download the missing models for me* and make a test picture. If no suitable card is found, or the disk is too full, it says so instead of starting.

**Start and end frames on Kie.ai.** Seedance 2.0 (and Fast, Mini, 2.5) and Kling 3.0 take a start picture and an end picture; the Start → End tab sends both. For Seedance the model's reference pictures are left out of that request (Kie refuses them beside a first frame), so the two frames carry the continuity. These are built from Kie's published descriptions and shown as *not yet proven with a real render*: try one shot and look at where it lands. See `docs/END_FRAMES.md` for every model.

![Compose: Start → End. The two ends, how the shot ends, and what will be sent](img/compose.png)

**Compose: start and end, references, or motion.** Open a shot and press `E`, or its **Compose** tab (the tab shows in Director Mode). A switch at the top chooses how the shot is made, and each way shows only the models that can do it:

- **Start → End.** The start picture is the shot's keyframe (or your own picture, or the last frame of the shot before); the end picture is one you make, bring, or let the next shot's start provide. Models such as Seedance 2.0 and Kling 3.0 on Kie.ai animate between the two. Drop a picture on either slot to use it.
- **References.** Pictures of the people, places and things go to the model as references and there is no start frame: the model invents the opening and keeps them looking like themselves. Add or remove the shot's reference pictures right there.
- **Motion.** Choose a video of the movement (3 to 30 seconds, someone doing it with their head, shoulders and body in view) and a picture of your character (the shot's keyframe is used if you don't choose one). The character performs the movement. Choose whether the character faces as in the video (best for dance and action) or as in the picture, standard or high quality, and whose background to keep. The first motion model on the list is Kling 3.0 Motion Control; Kling 2.6 and Wan Animate are also there. These are built from Kie.ai's published descriptions and are **not yet proven with a real render on your account**: try one shot first.

Each way has a model picker and one optional line of direction for that take ("a slow push in; she never looks at the camera"). Prices are shown before anything is sent where the provider publishes them; Kie.ai motion takes are charged in credits and the exact amount is shown on the take.

![Writing the prompt for a take](img/prompt.png)

**Your own prompt, with help.** In Compose (Start → End and References) a switch under the model chooses who writes the prompt: *PULSEFRAME writes it from the shot* (you may add one line of direction) or *I'll write it*. When you write it, the box is the real prompt of the take. With two pictures, the pictures already show how the shot looks at the start and the end, so use your words for **what happens between them**: who does what, in order, and what changes. A good prompt has one clear cause and one clear effect, at a pace that fits the seconds. For a shot such as *little Sege hugs older Sege, a bright light glows in older Sege's chest, and little Sege disappears*, write that sequence and say where the vanishing goes ("dissolves into the light, which is drawn into his chest").

- **Write it for me.** Describe the shot in your own rough words and press *Write the prompt*. With an AI brain set up (Settings → AI brain; free on a local model) it is written for you with a sentence on how it was read and up to three tips; without one, a careful template puts your words in order. Either way you can edit the result, and *Undo the last insert* brings your text back.
- **Recipes for shots like this.** One press fills the box with a ready-made description (dissolves into light and is absorbed; ages in front of us; turns into particles; and more), using the shot's people.
- **Checks as you type.** They warn when the prompt describes only how things look, packs in more events than the seconds can hold, tries to cut, is mostly *don't*s, puts words in quotes (models draw them as text), makes something vanish with nowhere to go, or goes over the model's limit.
- **Use only my words** leaves out PULSEFRAME's own camera, setting, light, wardrobe, character and continuity lines; the look, the style lock and the no-text rule always stay.
- **Show exactly what will be sent** opens the final prompt and its length against the model's limit.

Your words replace what the shot does (its beats and its timed acting, which would compete); the characters' locked designs and the look stay. The choice is saved with the shot.

![The motion library](img/motionlibrary.png)

**Your motion library.** A motion you will want again (a rehearsal clip, a walk cycle, a dance move) is kept once and used on any shot of any project. In Compose → **Motion**, open **My motion library**: each saved motion shows a picture, its name and its length. **Use for this shot** copies it into the shot. **Add a video to the library…** saves a new one (MP4 or MOV, 3 to 30 seconds, checked first); after you choose a motion for a shot, **Save this shot's motion to the library** keeps it. Click a name to rename it. **Remove** takes a motion out of the library; shots that already use it keep their own copy. The same video saved twice is kept once. The library lives on this computer, in `.pulseframe/motion` in your user folder. **Tags and search:** click *Add tags* under a motion (words separated by commas, up to 8) and use the search box or the tag buttons above the list to find one; hover over a motion's picture, or tab to it, and it plays. **Moving the library:** *Export the library…* saves every motion, with its name and tags, in one `.zip`; on another computer, *Import a library…* adds them. A motion you already have is skipped, and any file in the zip that is not a real MP4 or MOV motion video is refused.

**Seamless shots on Seedance.** When one shot flows into the next (*Flow into S01-05*, or the next shot set to *Continue from the previous shot's last frame*), PULSEFRAME asks Kie's Seedance models to hand back their real last frame, keeps it with the take, and starts the next shot on exactly that picture. Nothing to switch on: it happens when the shot after this one needs it. If the provider doesn't send a frame, the last frame is read from the video, as before. This is built from Kie's published description and has not yet been proven with a real render on your account.

![The timeline put away](img/notimeline.png)

**Hide the timeline.** When you want the whole window for the video, press the timeline button next to the inspector's in the top bar, or `Ctrl+J`. The timeline goes away and a thin bar at the bottom (*Show the timeline*, with the playhead time) brings it back. PULSEFRAME remembers your choice. Playing, pausing, full screen and the inspector all keep working while it is hidden.

**Timeline for each project.** The timeline's zoom, its height and the *Compact* setting (the button next to the zoom, or `Ctrl+Shift+J`: just the song map and the shot cards) are remembered for each project, so a long film and a short one each open the way you left them. To jump between the shots that need a look (the ones the top of the timeline counts as "may need attention"), press `.` for the next and `,` for the previous.

**Proving a video model.** In Compose → Start → End, once a shot with a start and an end picture has a finished take, **Check where the take landed** measures how close the take's last frame is to your end picture compared with your start picture. It is free and sends nothing anywhere. If it landed and the model is not yet proven, **Mark this model as proven** removes the "not yet proven" warning for that model on this computer. The check is made again when you mark, and a take that missed cannot be marked. *Proven models* lists the built-in ones and yours; **Forget** takes one of yours off.

**Undo for shot changes.** Approving a take or keyframes, choosing a keyframe, changing a shot's start or end frame, its motion or its take prompt, and locking or unlocking a shot can all be undone. After one of these, a note at the bottom says what changed and offers **Undo**; `Ctrl+Shift+U` undoes the latest change (again to go further back), `Ctrl+Shift+Y` redoes it, and the command palette shows the next one by name (*Undo: Approve take · S01-04*). Only settings are put back: no picture, video or take is ever deleted, so undoing never loses work. Making a new change ends the redo trail. In the motion library, **Remove** is undone from the note under the list (the last 20 removed motions are kept until then). The layers panel keeps its own `Ctrl+Z`.

**Choose your picture model and your video model.** In the wizard's last step, under *How it renders*, open **Choose your picture model and video model** (optional). Each model shows its price, whether a real render has proved it here, whether a picture model can see your character pictures, a sentence on what it is good for, when to consider it and what to keep in mind. Choosing one fixes it for the whole project; **Let PULSEFRAME choose** follows the cost setting above. Use **one picture model for the whole project**: two models draw people, light and colour differently, so mixing them across keyframes can make a character look different from shot to shot. If your keyframes already come from more than one picture model, Plan & budget says so and suggests pinning one. The same list is in Plan & budget → Models, where hovering a model shows its blurb.

![Choosing the picture model: price, whether it is proved, whether it sees your characters, and what it is good for](img/modelchoice.png)

![Plan & budget: the cost setting, the models, the budget](img/planbudget.png)

**Hands, fingers and other anatomy.** Models get hands wrong more often than anything else, and no setting removes it. PULSEFRAME works on it in three ways. *Prevent:* when people are in a shot, the prompt asks for correct anatomy, and more strongly when hands hold, touch or do something (holding hands, a hug, playing an instrument, a close-up); models that take a negative prompt are told to avoid extra, missing and fused fingers. *Flag:* the keyframe check and the take review (both need an AI brain with vision, a few cents) look at hands and limbs on purpose, counting fingers and looking at places where hands hold each other, and report them as **Hands and body**. A keyframe with clearly wrong hands fails; one with soft but plausible hands passes with **Passed · look at the hands and body** and says what to look at. *Fix:* a keyframe that fails is re-made once, automatically, with a correction that asks for five distinct fingers and one hand clearly in front of the other, before any video is paid for; a take flagged in Review carries the same correction into **Fix**. Without a vision key, nothing is checked for you: look closely at hands in the keyframe before approving it, and if a model keeps drawing hands badly, try another picture model (some do better on hands than others; try one shot first). Choosing **Use only my words** leaves the anatomy line out of that shot's prompt.

**Fal as the backup for lip-sync.** When a lip-sync fails on Kie (for example *the server is busy*) and you have saved a fal key, the Render queue shows **Lip-sync with fal instead**. It shows the price first, then lip-syncs the same take with fal. Nothing is sent until you confirm, and it is not offered for a content-filter refusal or for a render that may already be running.

**Retry a failed render on a cheaper model.** When a render fails (the model was retired, refused a setting, needed an input PULSEFRAME can't supply, or the provider had an error or timed out), the Render queue shows **Try a cheaper model…** on it. It lists up to three models that PULSEFRAME has proved with a real render, on services you have a key for, that cost less, with the price of each; **Use this** asks first and then queues the shot again. The failed render stays in the list, marked as retried. It is never offered for a content-filter refusal (reword the shot instead), for key or credit problems, or for a render that may already be running or billed. A shot that lands on an end frame only goes to models that take one. For pictures it says that mixing picture models can change how people look, and never skips a model that cannot see your character pictures. In Plan & budget, **Retry failed videos on a cheaper model automatically** (off by default) does this by itself, once per shot, only for videos that fail during the render you are running, only to a model that costs less, and only inside the project's budget; pictures always keep their model.

![A failed render in the Render queue with cheaper models offered](img/queue-retry.png)

**Keyframe tools.** Open them from Plan & budget (*Keyframe tools…*) or from the command palette (*Check hands in all keyframes…*, *Redo keyframes on one picture model…*). Two jobs, both done before any video is paid for:

![Keyframe tools: check the hands, and keep one picture model](img/keyframetools.png)

- **Hands and bodies.** *Check N keyframes* looks closely at every approved keyframe of a shot with people in it, counting fingers and looking at where hands hold each other, and marks the shots on the timeline: a red ✋ on the card for hands that look wrong, an amber one for hands worth a look. It shows the price first (about two cents a picture, with your AI brain's vision model, so it needs one), only looks, and keeps each result with its picture: a new keyframe is never judged by an old result. Shots flagged this way count in "shots may need attention", so `.` and `,` jump to them. **Make new keyframes for the ones that failed** makes them again on the model that made them, with a correction asking for five distinct fingers; your own pictures and locked shots are left alone.
- **One picture model.** If your keyframes came from different picture models, it says which and how many, lets you choose the model to bring everything to (the one that made most of them, or the one you pinned), shows the price, and makes the others again on it. The model is also chosen for the rest of the project so new keyframes match.

New pictures never replace your keyframes by themselves. They wait beside the old ones, and the sheet shows *N new keyframes are ready to use* with a **Use the new keyframes** button; that is one step in the shot history, so `Ctrl+Shift+U` undoes it. The old keyframes stay in each shot's versions. Videos already made from the old keyframes are not changed: render them again if you want them to match.

**Fix only the bad hand.** When one hand is wrong, redrawing the whole keyframe risks losing everything else that was right. **Fix a hand…** redraws only the part you mark. Open it from a flagged keyframe in *Keyframe tools*, or from a shot's Keyframe tab (next to *Stop using this keyframe*). Drag a box around the hand (both hands, if they hold each other), or press **Find the hands for me** (about two cents; needs the AI brain's vision model) and PULSEFRAME suggests boxes you can adjust; *Adjust with sliders* does the same from the keyboard. Choose 1 to 3 versions and press **Fix this hand**: the price is shown first. A crop of that part, with a little of its surroundings so the skin and light match, goes to a picture model that can see pictures (the one that drew the keyframe, else your chosen one, else the cheapest proven), with one instruction: redraw the hands correctly and change nothing else. The result is blended back into the keyframe through a soft edge and waits as a **new keyframe** beside the old one; *Keyframe tools* shows it as ready, and **Use the new keyframe** swaps it in (one step you can undo with `Ctrl+Shift+U`). The original keyframe is never touched. It can't promise the hand comes out right, so try two or three versions; and it only changes the box you mark, so a hand that spills out of the box is only partly fixed.

![Fix a hand: mark the hand and only that part is redrawn](img/handfix.png)

**A calmer look.** Review, the Render queue, Keyframe tools, Plan & budget and Select & review now share one quieter layout: more room, the same thing said once (counts live in the tabs, not in a bar and a legend and a banner as well), the most serious problem first with the rest behind *more details*, and one warm button per card. Nothing was removed: every action is still there.

**Directions you can see.** The Direction library, the three directions PULSEFRAME proposes and the Look picker now show a direction by its colours instead of a paragraph of words. Each card has a band of its palette (*dusty orange*, *neon pink*, *ink black* and the rest are drawn as the colours they name), its name, where it comes from and a short summary; a small pill marks the ones that fit your song and the one in use. The tabs are the regions of the world, with *Best for this song* first. Pick a card and the panel on the right shows the full palette as swatches and the brief (camera, light, editing, movement, design); *Suits, look and acting* and *What to apply* open when you want them, and **Use this direction** stays in reach at the bottom. Each of the three directions shows its premise, a hero frame, its mood and look, and keeps the rest behind *More about this direction*.

![The Look picker](img/looks.png)

**Light the story, in runs.** Neighbouring shots that get exactly the same light (ten shots of *Calm, golden hour, 5600 K*, say) are one row now: the shot range, the mood and the light, with the reasoning and the exact wording one click away. Tick a row to use the plan for all of its shots, or open it to tick shots one by one.

**Clean up, bigger.** The pictures are large by default, with **Small / Medium / Large** at the top (your choice is remembered). Click a picture to look at it properly: a take plays with its controls, a keyframe fills the frame; the arrow keys move through the list, and you can keep it or move it to the trash right there. The ones you keep are dimmed in the list, so what will go stands out instead of everything glowing at once.

![Clean up with large pictures](img/cleanup.png)

**Compose, with less on it.** The Start → End tab no longer repeats its own heading, and the six ideas for how a shot ends are behind *Need an idea?*. Taking two takes side by side now has one *Sound* control (Off, Left or Right) in the controls instead of a link under each take.

**Layers on the timeline.** Text, pictures, icons and shapes over the film are bars in the **Layers** row above the shots. Move the playhead to where one should appear, then add it: press **+ Add** (or **Y**), right-click the Layers row at the spot you want, or drop a picture file onto the row. With no layers yet the row is a single line (*Layers, + Add layer, ...*) that never covers the shots; once there are layers, the row's **Layers** label and **+ Add layer** button appear only while the pointer is on the row, so they never sit over a bar. It shows for four seconds from there. Drag the middle of a bar to move it in time and its ends to trim it; drag it **up or down** to bring it in front of, or send it behind, the layers it overlaps (the top lane is the front). With a bar selected, **Up** and **Down** do the same from the keyboard. In the Layers panel, *When it shows* has Start and End boxes and "at the playhead" buttons, and **Show it on the timeline** jumps to a layer you just added.

![Layers: bars on the timeline, front layer on top](img/layerlanes.png)

![The Layers panel: add, order, and set when each shows](img/layers.png)

**Colour match, shorter.** The list shows only the shots that stand out; **Show all** lists the rest.

![Colour match](img/colourmatch.png)

**Colour cast and noise.** AI models, GPT Image above all, tend to give pictures a yellow or golden tint, waxy skin and grain. Every request now asks for neutral colour, natural skin and clean pictures. In *Colour match*, open **Colour cast and noise** after *Look at the shots*: it says if the whole film leans yellow (or another tint) and, if so, **Neutralise colour cast when exporting** is on; you can switch it off, and add a light or medium noise smoothing. Your takes are never changed. A look that wants warmth or grain (sepia, vintage, film grain) is left alone.

**Bigger shot pictures on the timeline.** The timeline starts taller and its shot cards never shrink below a readable size; drag its top edge to change it.

**Supervisor and Director changes, with pictures.** Every joined shot in *Director changes* shows its picture, the beats it joined as short lines, the cautions as small chips, and the reason behind *Why*; **Split back** undoes a join. Each finding in the list shows its shot beside it.

![Production Supervisor with pictures](img/supervisor.png)

**Acting, simpler.** Choose how big the acting is with five cards (each with a small meter); *Different for one character or scene*, *Emotional arc* and *Signature gestures* open only when you want them.

![Acting: five sizes of performance, with the finer choices folded away until needed](img/acting.png)

**Shrink the timeline.** Drag the top edge of the timeline as short as you like; your height is remembered for the project, and the shot cards shrink with it. **Ctrl+Shift+J** toggles the compact timeline.

**Reference library, as cards.** Characters, sets, props and styles are cards with a real picture; the scene chips sit under the name, and Edit / Remove appear when you point at a card.

![Reference library: a card for each character, set, prop and style](img/library.png)

**Start and end pictures, whole.** In Compose the start, end and motion pictures are shown whole at one size, not cropped to a strip. Takes you choose between are larger, and the Shot and Video tabs have more room between panels.

## Privacy and problems

PULSEFRAME has no account, no server of its own and no usage tracking. Material goes only to the services you set up, when you use them; the full list is in `docs/PRIVACY.md`. To report a problem, open an issue at github.com/Olusegune/Pulseframe-Music-Video-Maker/issues. It is public, so leave out keys and private material.

## Light mode

In **Settings → This computer → Light mode**, PULSEFRAME can drop blur and movement so it runs more smoothly on laptops and older computers. **Automatic** (the default) turns it on when the computer has less than 12 GB of memory or four or fewer processor threads. Progress spinners keep moving. Your finished video keeps its full size and quality.

When Light mode is on, PULSEFRAME also:

- makes small preview copies of big clips when you open a project, so playback and scrubbing are smoother (the finished film never uses them);
- uses a smaller, quicker speech model when it listens to your song, so the word timing can be a little less exact.

**Faster export** (same place) uses the computer's video chip (NVIDIA, Intel, AMD or Apple) for the main picture. It is much quicker and the file is somewhat larger. **Automatic** turns it on with Light mode; if the chip does not work, the processor is used as before.

## Updates

**Settings → Updates → Check for updates** tells you whether a newer version exists and links to its download page. **Install** downloads the new version, closes the app, installs it and opens it again; nothing is installed until you press it, and a file that was not signed by PULSEFRAME's update key is refused. It will not start while renders are running. A copy without that key, and the portable zip, use the download page instead. **Check once a day** is on unless you switch it off (a check tells GitHub that this computer asked, and nothing else). Copies older than 1.146.0 cannot update themselves: install 1.146.0 by hand once. Updating keeps your projects and keys. When it is on and a newer version exists, a small amber **Update …** button appears on Home.

## Keyboard shortcuts

![The keyboard shortcuts list that `?` opens](img/shortcuts.png)

Press `?` (or `Ctrl+/`) in the Studio to see this list. Letter keys work when you are not typing in a box; they do nothing while `Ctrl`, `Cmd` or `Alt` is held, so `Ctrl+R` and `Ctrl+A` keep their usual meaning. `Space` on a focused button presses that button.

**Playback**

| Action | Shortcut |
|---|---|
| Play / pause | `Space` or `K` |
| Back 5 seconds | `J` or `Shift+←` |
| Forward 5 seconds | `L` or `Shift+→` |
| Go to the start / end | `Home` / `End` |
| Mute the player | `M` |
| Full screen: just the video (`Esc` leaves) | `F` |

**Shots**

| Action | Shortcut |
|---|---|
| Previous / next shot | `←` / `→` |
| Previous / next shot that needs attention | `,` / `.` |
| Undo the last change to a shot (approve, keyframe, end frame, motion, lock) | `Ctrl+Shift+U` |
| Redo it | `Ctrl+Shift+Y` |
| Approve this shot's new keyframe or take | `A` |
| Open this shot's Compose tab (start and end, references, motion) | `E` |
| Re-render this shot (shows the price first) | `R` |

**Panels**

| Action | Shortcut |
|---|---|
| Hide or bring back both side panels | `\` |
| Show or hide the timeline | `Ctrl+J` |
| Compact or full-height timeline | `Ctrl+Shift+J` |
| Open or close the Layers panel | `Y` |
| Add a text layer at the playhead | `T` |
| Hide or show the selected layer | `H` |
| Command palette: find any action or shot | `Ctrl+Shift+P` |
| Director Command | `Ctrl+K` |
| Show or hide the inspector | `Ctrl+I` |
| This list | `?` |
| Undo the last change to the layers (while the Layers panel is open) | `Ctrl+Z` |
| Redo it | `Ctrl+Shift+Z` or `Ctrl+Y` |

**Sound**

| Action | Shortcut |
|---|---|
| Turn this shot's own sound on or off | `Shift+M` |

**Project**

| Action | Shortcut |
|---|---|
| Documentation | `F1` |
| New music video | `Ctrl+N` |
| Open project | `Ctrl+O` |
| Save | `Ctrl+S` |
| Save as | `Ctrl+Shift+S` |
| Export | `Ctrl+E` |
| Simple mode | `Ctrl+1` |
| Director Mode | `Ctrl+2` |
| Settings | `Ctrl+,` |

## 29. The Performance Director, and Seedream 5.0 Pro

The Performance Director is where you decide what the song *feels* and what each person does about it. It is on the left rail under **Cast**, in the command palette (**Performance Director**), and works on a project that has a shot plan. Every screen in it is yours to edit: the AI only drafts, it shows the price before it sends anything, and it never replaces what you wrote. Nothing in it moves, shortens or changes your song.

### Emotion map

![The Performance Director: the emotion map, a strip of the song's feeling and one line for each moment](img/performance-director.png)

The song as moments: what is **felt underneath**, what is **shown on the surface** (they can differ: confident outside, afraid inside), what the words mean, how strong the feeling and the tension are, and whether it is a **turning point**. It is read from the lyrics and the story, not from the tempo: a fast, danceable song can be about grief, fear or tenderness.

- **Read the emotions with AI** drafts the map. The price is shown first; a local model is free. Rows you wrote or edited are kept.
- **Quick free guess** looks for emotion words only. It cannot tell irony or subtext, so every row it makes is marked *word guess, weak*. Use it as a starting point.
- Each row says where it came from: *yours*, *AI draft* or *word guess, weak*. Edit a row and it becomes yours.

### Characters

For each person: what they feel inside, what they show outside, what they want, their fears, triggers and defences, how they move, their habits of face and body, how they speak, and how they change across the song. Inside and outside may disagree on purpose. A person who feels *terrified the relationship will collapse* but shows *easy confidence* is played both ways, in what the body does. The screen tells you when a character is played both ways.

### Acting beats

Beats sit on the **song**, not on a shot. A beat has a time, a length, who it is for, what they want in that moment, what stops them, how they work around it (the *tactic*, which is what the camera actually sees), one thing we can see them do, and only the face, eyes, posture or gesture that matter. A beat can come **before**, **on** or **after** the line it belongs to, so a realisation can arrive late. A beat can be a **hold** (stillness is the performance) or a **silence**. Lines with no beat are left alone on purpose: not every word needs an action.

A shot's video prompt gets the beats that fall inside it, timed from the start of the shot, plus who feels what. Where a shot has these, they replace the shot's older acting beats so the model never gets two sets that disagree. A still gets only the opening moment. The text is capped, and when a shot is crowded the least important parts go first.

### Shots and creative controls

Each shot is one **kind of moment**: sings to the camera, sings inside the story, acting, instrumental storytelling, choreographed dance, expressive movement, spoken dialogue, or stillness. PULSEFRAME suggests one from what it already knows (who sings, what is spoken, how the scene is read) and says why. Your choice always wins. **A shot dances only when it was asked for** (by you, by the screenplay, or by the scene's reading); a beat in the song does not make a dance. A music video may have none at all.

![Shots and creative controls: the kind of moment for each shot, ten controls, and what the model is told](img/performance-controls.png)

The **creative controls** change real settings, not just words: *More restrained*, *More vulnerable*, *More tension*, *Less exaggerated*, *Longer hesitation*, *Reduce body movement*, *Stronger eye contact*, *Less dancing*, *More intimate framing*, *More emotionally expressive*. Apply one to the whole video or to a single shot (a shot's setting beats its scene's, which beats the character's, which beats the video's). They change how big a beat is played, how long it waits, what the body does, the acting style of section 25 and each shot's dance choice. **Reset** puts it back.

**How a look is acted.** In a stylised look (3D, anime, 2D, clay, stop-motion) the feeling is played with poses, timing and selective exaggeration, and the character keeps its design: emotion never turns a drawn character photographic. A robot or an animal keeps its own anatomy in any look.

### Rehearsal (free)

![Rehearsal: the stage, the acting direction under it, the song position and the cheapest real-draft prices](img/rehearsal.png)

Hear the performance before paying for video: the song, your approved pictures, the acting direction and the words on one clock. Pick the whole song or one section and press Play. **What this shot is directed to do** lists each shot's feeling, action, camera and light, who decided each (you, an accepted proposal, the shot plan or the app), and what nobody has given. A rehearsal shows **timing and acting intent**. It cannot show motion, lip-sync or how a video model will act: only a real take can. Under it, **Show draft prices** lists the cheapest video models for the shots you are rehearsing and what each would cost; nothing is queued from there. To make a real draft, use **Cheapest** mode and render from the Video step, where the price and your budget are confirmed as always.

### Which video model suits a shot

Open a shot's controls and press **Which video models suit this shot?** Each model is judged from what its own request schema accepts: can it start from your approved picture, take a reference picture for each person, take an end picture, make sound itself, get a lip-sync pass, hold a clip as long as the shot. Those are *fits* and *gaps*. How well a model controls a face, keeps someone looking like themselves, moves a body, handles two people together or keeps a drawn look is **not** stated by any schema and is not measured, so the screen lists it as unknown. A model that has never made a real render here is marked so. Judge acting from a rehearsal and a low-cost draft.

### Review in the Supervisor

When a project uses the Performance Director, the Supervisor also lists acting findings, each marked **technical** (shown from the project's own numbers: a beat that runs past the cut, a shot marked as singing with no vocal under it, dance direction on a shot played as stillness) or **artistic** (a judgement you may overrule: no acting where the song turns, acting much bigger or quieter than the feeling, a sudden jump in how big a person plays across a cut). Each has a reason and a suggested fix. You can accept or ignore them. They do not claim to measure whether a performance is emotionally real, and faces are not compared: the review says so.

### Seedream 5.0 Pro

Seedream 5.0 Pro makes and edits **pictures** (character sheets, expression and pose references, keyframes). It is never a video model. In **Picture model** (and in the Performance Director's tab of the same name) it appears with these routes:

- **Auto (recommended)** picks the cheaper of the providers you have keys for and tells you the price and why. It never moves you to a dearer route without asking.
- **Kie.ai** and **fal.ai**: documented routes. Listed prices (as read from each provider's pages on 30 October 2026): Kie.ai 7 credits for a 1K picture and 14 for 2K, 0.5 for each extra reference picture; fal.ai $0.0675 up to 1536 x 1536 and $0.135 up to 2048 x 2048, $0.0045 per extra reference. fal marks its price as not final, so treat all of these as listed prices, not promises.
- **ByteDance Direct** is shown as *not available*. Its pages could not be read, so its model id, region, price and your account's access are unconfirmed. It will be added once it has been verified.

A route says *from the provider's documentation, not yet proven with a real picture here* until a real picture has been made with it. **Kie.ai's picture-from-references route is proven**: a real keyframe was made with it and charged exactly what the listed price gives (7 credits plus 0.5 for each reference after the first). Kie.ai's text-to-image and both fal.ai routes are not yet proven. Up to 10 reference pictures are accepted. Reference pictures must be web addresses (https://); a file on your computer is uploaded first.

### What it costs

Reading, editing, the free guess, controls, rehearsal, draft prices and model fit are free and use no network. The three AI drafts (the emotion map, character profiles and beats) use your AI brain and show an estimated price first (free with a local model). Making pictures or video is priced and confirmed as it always was.

### Files

Everything is saved in `performance_director.json` in the project (emotion map, profiles, beats, chosen moments and controls). A project without that file behaves exactly as before.

## 30. Creative presets

A preset is a recipe for the look, the acting and the delivery of a video. Open **Presets** under **Shots** on the left rail (or the command palette). It lists 33 built-in presets in five kinds:

- **Production**: a kind of video (narrative, performance, animated musical, choreography, conceptual, cinematic music film, short clip). Each is a stack of the others, so you can see and change what it contains.
- **Music treatment**: Afrobeat narrative, neo-soul, hip-hop performance, R&B romance, gospel and worship, pop, ballad, cinematic orchestral, children's music, experimental. These are **suggestions, not rules**: each says what tempo and energy it suits, and the screen marks the ones that fit your song and says why ("The song's energy is mid and 112 BPM is in its range"). A fast song can still be a quiet one, so energy counts for more than tempo, and nothing is ever chosen for you.
- **Performance**: restrained emotional, natural, expressive, dramatic vocal, dance-driven. They set the acting style and the Performance Director's project-wide controls. No preset switches dancing on for every shot.
- **Visual**: cinematic photorealism, stylised 3D, anime, graphic novel, stop motion, claymation and the new **Cinematic Storybook 2.5D** look (angular expressive figures, matte painted materials, graphic shadows, layered depth; not tied to any one setting or period).
- **Delivery**: YouTube 16:9, vertical 9:16, square 1:1, cinema widescreen.

![Creative presets: filter by kind, a stack, and cards with the presets suggested for your song](img/creative-presets.png)

**How to use it.** Press **Add to stack** on the presets you want (later ones win over earlier ones), then **Preview changes**. The preview lists each setting: *New*, *Already so*, or *Yours: kept* (you already chose something different, so it is left alone unless you tick **Replace mine**). Then **Apply**, and **Undo last** if you change your mind: it puts back only what is still as the application left it.

**What a preset never does.** It never makes, regenerates or charges anything: only settings change. It never changes a scene's or a shot's own look, an approved picture or take, or your song. What you chose yourself is kept. A project that never used presets behaves exactly as before.

**Yours.** Name your current choices and press **Keep as my preset**; star favourites; **Export** a preset as a small `.json` file to share, and **Import a preset file** (a file can only carry settings: no paths, pictures or keys). A preset file that asks for something Pulseframe cannot apply yet, such as a colour grade, is refused rather than half applied.

**Not here yet.** Colour and editing presets arrive with the Colour Studio and the editing tools, and the preset cards use colour tiles until real previews are made (those would cost money, so they will be added only with your approval). 

**Before you have a song.** On **Home**, **Start from a preset** opens the same library with no project: browse, add presets to a stack, see what the stack would set, and press **Use for my next song**. Home then shows "Presets ready for your next song" (with **Change** and **Clear**), and the stack is applied **once**, to the next project you make from a song: only settings change, what you choose yourself afterwards is kept, and nothing is made or charged. Suggestions for your song, favourites, your own presets and files need a project, so they appear once you have one.

![Start from a preset on Home: browse and choose before there is a song](img/creative-presets-browse.png)


## 31. Colour Studio

The Colour Studio puts a **creative look** on your pictures: warmer evenings, a cooler city, a film-print feel. It is under **Colour Studio** on the left rail (under **Finish**) and in the command palette. It is free, it works on a project with a shot plan, and it **never changes a take**: the grade is put on when the film is exported, and the picture you preview in the sheet is made with the same filter text the export uses, so what you see is what you get.

![Colour Studio: sliders on the left, the shot with the grade on the right](img/colour-studio.png)

- **Where it goes.** Choose **Whole film**, **One scene** or **One shot**. Each place keeps one grade (saving again replaces it, it never piles up). The picture gets the film's grade first, then the scene's, then the shot's.
- **The sliders.** Light (exposure, brightness, contrast, highlights, shadows, whites, blacks), Colour (temperature, tint, saturation, vibrance, hue turn) and Shadows, mids and highlights (lift, gamma, gain). Each has a limit; a slider back at zero adds nothing. If a grade pushes the brightest or darkest parts to pure white or black, the sheet says so in words.
- **The display.** The shot is shown large on the right and follows the sliders: a moment after you stop moving one, the picture is drawn again through the very filter text the export will use, so what you see is what the film will have. **Look at shot** chooses which shot to look at (for a scene or the whole film it starts with the first shot). **Compare with before** flips between the picture with and without the grade. **Play 3 seconds** makes a short silent clip of the shot with the grade on, to play and loop right there. Nothing is saved until you press **Save grade**.
- **LUTs** (the first section of the panel, open when you open Colour Studio). **Add a .cube file** takes a look-up table you picked. Only strict `.cube` files are accepted (1D or 3D, finite numbers, a normal size, nothing else in the file). Say whether it is a creative look or a technical conversion and what colour space it expects. Pictures here are Rec.709, so a LUT made for log or HDR footage is kept but greyed out and never used by guesswork. **Strength** blends the LUT with the untouched picture. A LUT a grade uses cannot be removed until you take it off that grade.
- **My looks, Undo and Redo.** Keep a saved grade as a named look and put it on any film, scene or shot later. **Undo** and **Redo** step through your last changes (grades and looks; the LUT library stays until you remove a LUT).
- **Order of work.** The cast fix from **Colour match** still comes first, so the AI's own tint is corrected before your look goes on top. Taking a grade off gives you the original picture back, because the takes were never touched.

Presets that ask for a grade are not offered yet; they arrive with the next release.


## 32. Edit cuts

The song is the clock, so editing here never "ripples": nothing slides later or earlier, and the film stays exactly as long as the song. What you can do is move the **cut** between two shots (a rolling edit), and give a shot a small free treatment. **Edit cuts** is on the left rail while videos are being made (under **Finish**) and in the command palette. Everything in it is free and can be undone, and it never changes a take.

![Edit cuts: choose a cut, move it by a beat, a bar, a phrase or a frame, or type a time](img/edit-cuts.png)

- **Move a cut.** Pick a cut in the list (it shows the two shots and how long each is). **◂ beat / beat ▸**, **◂ bar / bar ▸** and **◂ phrase / phrase ▸** jump to the next mark of the song (a beat, a downbeat, or the start of a section or a lyric line); **◂ frame / frame ▸** nudges by one frame. Or type a time and press **Move the cut**; with **Snap to the song's marks** on, it lands on the nearest mark within a quarter of a second. One shot gets the time the other loses, so what the two shots hold between them is unchanged. A shot always keeps at least half a second, and a cut between two scenes moves the scenes' edges with it.
- **What happens to the take.** A take made for the old length is now a little longer or shorter than its shot. The shot's **Take window** (which part of the take shows, and at what speed) decides what is seen, as it always has; nothing is regenerated and nothing is charged. If you want the shot remade for its new length, do that yourself from the shot.
- **Reverse or freeze a shot.** Under **Reverse or freeze a shot**, play a shot backwards, and/or hold its picture still for a stretch at the start or the end. A freeze never takes more than the shot can spare. These are put on when the film is exported, the take itself is never changed, and the exported film has the same length and the same sound as before.
- **Undo and Redo** step through your last edits. If something else has moved a cut since (the Director, an inserted frame), Undo says so and leaves it where it is rather than overwrite it.

Not here yet: speed ramps, slip and slide, grouping clips, and preview proxies. Speed for a whole shot is in the shot's Take window.


**Cut on the beat.** Pick a shot and how often to cut (every beat, bar or two bars), then a close-up size: the full picture and the close-up take turns, changing on the song. It is drawn when you export, and **Take them off** removes it. A shot no longer than the interval has nowhere to cut, and you are told.

**Switch between takes of one performance.** When a shot has two or more video takes, each is shown with a still from it, and the one in use is named. Tick the ones to use and press **Make the switching take**. A new take is made that changes between them on the song; the first one ticked gives the sound and length, and your other takes are kept. For lips to stay in time, use takes of the same performance, such as one take in different outfits. To go back, approve an earlier take.

## 33. Motion

**Motion** makes animated lyrics, titles and section labels from your song, without you drawing a layer. It is under **Finish** on the left rail and in the command palette (**Motion**). It needs a shot plan, it is free, and it never sends anything anywhere.

![Motion: choose a recipe, fill in what it needs, see what it would make, then make the layers](img/motion-presets.png)

- **Lyrics.** Six looks: *clean* (fade), *typewriter*, *rise*, *pop*, *pulse to the beat* and *follow the song's energy*. They make one text layer for each timed lyric line, on screen as it is sung. *Follow the song's energy* reads each section's energy from the song map once: quiet lines fade softly, middling ones rise, and the loudest ones hit on the song's strong beats and are a little bigger. Choose where the lines sit (top, middle, bottom), capital letters, a colour and a size.
- **Titles.** *Title card* (a title and a subtitle at a time you choose), *Lower third* (a rule, a name and a line under it, low on the left) and *End credits* (one credit at a time rising into the middle, by default finishing a second before the song ends; it warns you if they would run past the end).
- **Song structure.** *Section labels* put a small label (Verse 1, Chorus...) at the start of each section that is long enough to read one.
- **You see first.** **Show what it would make** lists how many layers, what it replaces and a few of them with their times and movements, and changes nothing. **Make the layers** then creates them.
- **They are ordinary layers.** Each preset puts its layers in a group of its own. Make the same preset again and only its own layers are replaced; a different lyrics look replaces the old lyrics look; your other layers are never touched. Open the Layers panel to change any layer (the words, timing, colour, movement, keyframes), restyle or delete it, and use Undo there to take a whole preset back. **Take them away** removes a preset's layers in one go.
- **Not here yet.** Timing each word (the song map times lines, not words), a visualiser drawn from the sound, and turning a sentence into a composition with an AI model (which would cost money and show its price first).


## 34. A film from start to finish: *Type 7 Civilizations*

This is a real run, made on 1 November 2026 to prove the whole golden path with real providers and a hard budget of 10 US dollars: a 48-second film about civilizations climbing the scale of power, from a planet to a star to a galaxy, until a Type 7 civilization (one that authors realities) offers a new universe to a lone observer. Every step ran through the same engine commands the screens call, with the app's own saved provider keys, and the whole film cost **about 6.4 US dollars** (1,286 Kie.ai credits, plus a few cents of AI-brain planning).

![The finished film, nine stills across its 48 seconds: the title, each stage of the climb and the credits](img/example-film.jpg)

**1. The song.** An original instrumental, 100 BPM in A minor, made on this computer (any audio file works). Pulseframe listened to it and found the tempo (100.16 BPM), the beats, the accents and three sections in a few seconds.

**2. The plan (the AI brain, cents).** From the song and a few lines of direction, the Producer designed two characters (the Observer and the Type 7 Being), three props and six places, then laid **11 shots on the song's real sections**, about 4.4 seconds each. You approve each section before the project is built.

**3. Creative presets (free).** *Cinematic live action* and *Restrained emotional* were stacked: the look and the acting settings changed, nothing was charged, and you can undo it.

**4. Reference pictures (about 0.46 dollars).** 13 pictures (two character sheets, six places, three props, two outfits) were made on Seedream 5 Pro, priced first (the estimate was 0.70 dollars; the real cost was lower because the price was already known). Every one was approved as its item's reference.

![The 13 reference pictures: characters, places, props and outfits](img/example-references.jpg)

**5. Keyframes (about 0.58 dollars).** One keyframe per shot, drawn from the references so the Observer looks the same in every shot. The app's automatic review made a second keyframe for two shots it judged too tight; the newest keyframe of each shot was approved.

![The keyframes of all 11 shots](img/example-keyframes.jpg)

**6. Clips (5.4 dollars).** Each shot was made as a 5-second clip on Kling 3.0 Turbo, starting from its approved keyframe, about 0.45 dollars a clip (12 clips: one shot was made twice, see below). The app's own review compared every clip with what the shot was meant to show and said, in plain words, where it fell short.

![The chosen clip of every shot: its first frame, its middle and its end](img/example-clips.jpg)

**7. Finishing (free).** **Colour Studio:** a LUT ("Cosmic print", made for this film, imported at 60 percent), a gentle film grade, and a shot grade that brought the blown-out sky of the first shot back. **Edit cuts:** a cut was moved to the next bar and put back with Undo, and the last shot's picture was held still for 1.2 seconds as the music rings out. **Motion:** a title card and end credits, each dimming the picture behind its lettering.

**8. Export.** 1920 x 1080, 24 frames a second, exactly 48.0 seconds, all 11 shots, sound in sync within one frame, loudness -16.9 LUFS. The export's own checks passed: no unplanned black, no frozen picture, every take readable.

### What this run found, and what changed because of it

Making a real film is the best test there is. It found five real problems, each now fixed and covered by a test:

- **A clip started from a character sheet.** The first clip began with two seconds of the reference sheet. No keyframe had been approved for that shot, so the model was handed the first reference picture as its start frame. Pulseframe now refuses to queue a video from a model that starts from a picture until that shot has an approved keyframe, and tells you so before anything is charged.
- **Black flashes between shots.** The shot plan left 0.17 and 0.2 seconds between some shots, and the export filled each gap with black. A gap shorter than half a second now goes to the shot before it; a longer gap stays black, because someone meant it.
- **Colour layers ignored their opacity.** A layer meant to dim the picture came out solid. Colour layers now honour their opacity, and a picture kept from an older drawing is no longer reused.
- **Credits you could not read.** White lettering over bright shots. The title card and end credits presets now put a dimming layer behind the lettering (an ordinary layer you can change).
- **Undo moved a cut by a few thousandths.** Undo now puts a cut back exactly where it was.

It also confirmed the provider checks work as described: the saved fal.ai key had been revoked, and the app said so in plain words ("API key has been revoked") instead of failing in the middle of a render.

**What it cost, in one place.** References 91 credits, keyframes 115, clips 1,080; 1,286 credits in all, about 6.43 dollars at Kie.ai's published rate, with the AI brain's planning on top (cents). The estimate before the clips was 4.95 dollars for 11; the real price was higher per clip (90 credits against 73 estimated) and one clip had to be made again, which is why the estimates always say "about".


## 35. Make my film

**Make my film** does the long part of the golden path for you: it makes the keyframes and the videos on the cloud, approves the keyframes, and puts the film together, while you do something else. You set **the most it may spend**, once. Open it from the **Actions** menu (*While you sleep*), from the command palette, or from **Plan** on the left rail (Make my film). It needs a shot plan, and it needs a cloud route for pictures and videos (a fal.ai or Kie.ai key, and a project that is not on Local First).

![Make my film: what it would take, the most it may spend, and Start](img/make-my-film.png)

- **You see the price first.** Opening the sheet only prices the film (free): the keyframes, the videos and the models chosen for this project, and the total. It suggests a limit with room to spare. If the characters' reference pictures are not made yet it says so, because the film is steadier when they are.
- **Start, for up to $X.** Pressing Start confirms the keyframes (the one batch paid for up front, exactly the shots shown). The videos follow under your limit.
- **The limit is real.** Prices are estimates (a clip estimated at 73 credits cost 90 in the real test film), so before **every** batch Pulseframe reads what the project has actually been charged, adds what is queued, and sends the next batch only if its estimate with a 25 percent margin still fits. Batches are about a third of the limit at most, so spending is re-checked against reality between them.
- **It stops, and says so.** When the next batch does not fit, it stops, tells you how much is spent and how many shots still have no video, and keeps everything made. It does **not** export a half film. Raise the limit and press Start again to carry on from where it stopped (the new limit counts from then).
- **Progress.** While it runs the sheet shows the stage (keyframes, videos, putting the film together) and a bar of what has been spent against your limit. You can close the sheet: it carries on while PULSEFRAME stays open. **Stop after this batch** ends it; batches already sent finish and are charged.
- **When it finishes** the film is exported with your presets, colour grade and layers as they are, and the sheet offers **Show the film in its folder**. A shot whose keyframe or video could not be made is named, and the film shows it as a title slate; make it again from the Studio.

![It carries on, with the spending shown against your limit](img/make-my-film-running.png)

![It stopped at the limit, said how much was spent and what is left, and kept everything made](img/make-my-film-stopped.png)

What it does not do on its own: choose your look, write the plan, or make the reference pictures. Those are creative steps, so they stay with you; Make my film starts where **Direct My Video** ends.


## 36. A second film: *Exit Plan* in 2.5D, with lip sync

The second real run took an existing project, **Exit Plan** (a 3:17 song with 28 shots, 24 reference sheets, a script and a plan), copied it, and remade the whole film in the **Cinematic Storybook 2.5D** look with fixed lip sync, on a budget of 20 US dollars. It cost **about 12.2 dollars** (2,430 Kie.ai credits), used **Make my film** for the videos (the first time it ran on a real project), and was exported straight to the Desktop as a 2560 x 1080 ultra-wide film.

![The finished film: title, the club, a singing close-up, the flashbacks and the sunrise ending](img/example2-film.jpg)

**1. A safe copy.** The copy takes the song, lyrics, script, plan, references and per-shot settings, and leaves the old takes, keyframes and approvals behind, so nothing from the live-action version mixes in. The original is untouched.
**2. The look (free).** The *Cinematic Storybook 2.5D* preset replaced the live-action choice (you decide to replace a choice of your own; presets never do it silently), and the two shots that had a low-poly look of their own joined the film's look.
**3. Lip sync, prepared (free).** The song is sung from 19 s to 183 s, but only five shots were set up as singing shots, and the app's own notes explained the trouble: *nine reference pictures were sent, several of them boards and other people, and the model can animate the wrong face*, and *the acting notes asked for a set jaw, which fights a mouth that must move*. So the singer's shots were set to **singing**, tightened to a medium close-up of Sege, and given **only the singer's pictures** (his character sheet, the jazz-singer sheet, his outfit and the club). With that, each singing shot is made **audio-first**: the model is handed the vocal itself to follow.
**4. Keyframes (about 2.9 dollars).** 28 keyframes on Seedream 5.0 Pro, all in one look, drawn from the 24 references. The app's own review made second versions of some, so the real cost was twice the estimate (the estimate says "about"). The opening shot's neon sign came out misspelled ("Blu Ee Hoen"); three more openings were made with a direction to spell it exactly, and the best one was chosen.

![The 28 approved keyframes in the 2.5D look](img/example2-keyframes.jpg)

**5. Make my film (9.06 dollars of a 13 dollar limit).** With every keyframe approved, **Make my film** priced the 28 videos (9.81 dollars, on Seedance 2 Mini, the model this project had already proved at its ultra-wide shape), was given a 13 dollar limit, made all 28 in batches, checking the limit against real charges before each, and exported a first cut by itself. It did not need its limit.
**6. Lip sync, checked.** The vision check compared each singing shot's mouth with the words being sung: **four of five were in sync** straight away; the fifth (a two-second close-up) was off in two frames, so the app's lip-sync pass was run on it (about 20 cents) and the check passed. The timing check says it cannot compare takes that carry no sound of their own; the vision check is the one to use for those.
**7. Finishing (free).** 0.8 second dissolves where the story changes place, a light film grade (a little contrast and vibrance, highlights eased), a title card and end credits that dim the picture behind them, and a clean ending on the full-bright sunrise.
**8. Export.** 2560 x 1080, 24 frames a second, 3:16.72, all 28 shots, loudness -14.3 LUFS. Every check passed: the length against the song (within one frame), every shot's frames, no unplanned black, no frozen picture, the sound starting with the song. The one warning is the usual one: 24 seconds of footage were left out because the clips are a little longer than their shots.

**What it cost.** Keyframes 578 credits (2.89 dollars), videos 1,812 (9.06), the lip-sync pass 40 (0.20), and a few cents of AI-brain review: 2,430 credits, about 12.15 dollars of the 20 allowed. The honest lesson: the estimate for pictures is a floor, because the automatic review can make a second version; the limit in Make my film is what keeps the total safe.

## 37. Is every shot in the film's look? The art-style check

A look is words, and picture models follow the reference pictures before the words. A film whose character sheets and locations are live-action can drift to photographs on close-ups even when the look says *storybook*, and the drift is uneven: some shots keep the look and others lose it. **Keyframe tools -> Check the art style** measures it, so the problem is found before any video is paid for.

![Keyframe tools: Check the art style, then Check the hands](img/keyframetools.png)

- **Check the look** gives each approved keyframe a score from 0 to 10 for how fully it wears the look (a few cents of the AI brain's vision, shown first). The three best frames become the **anchors**: later redraws are shown them as a picture of the look done right.
- **Redraw the ones that drift** (shown with its price, and asked first like any picture) draws new keyframes for the shots below 7, on the model that made them, with a correction and the anchors. The old keyframes stay beside the new ones until you use them.
- The scores are strict on purpose: they compare against the look's own wording, so a film can be even and still score low. Use the *spread* and the shots at the bottom.

**What it found on Exit Plan.** All 28 keyframes scored below 7 (average 2.6), because all 30 reference pictures were the original live-action ones. Redrawing the references on the same model (Seedream 5.0 Pro, from the reference) barely moved them (average 3.1), and neither did adding the best pictures as anchors. Trying the same reference on five other Kie.ai picture models did: GPT-image-2.5 scored 6.5 and kept Sege recognisable; FLUX.2 Pro scored 7.0 but changed his face; the others scored 5.0 to 5.5. The references were redrawn on GPT-image-2.5 (average 5.5, about 60 cents), then the 28 keyframes on the same model (about 2 dollars): **average 6.9, with one look across the whole film**, shown below. The lesson: **if the look will not apply, change the picture model before you spend on video**, and check with a single reference first (about 5 cents a try).

![The 28 Exit Plan keyframes after the redraw: one 2.5D look, the same faces, the club sign spelled correctly](img/example2-keyframes-2.jpg)

Five shots (S03-02, S04-03, S05-04, S07-06 and S08-01) still scored 4 to 5; they are the next ones to redraw.

## 38. Direct in the manner of a filmmaker: Director style

**More -> Director style** (or Ctrl+Shift+P) lets the film be directed in the manner of a filmmaker: **63 styles** from the United States, Canada, Nigeria, the rest of Africa, South Korea, Japan, China and Hong Kong, India, Thailand, the Philippines, Latin America and Europe, grouped by region (Spielberg, Coogler, Nolan, Bong Joon-ho, Park Chan-wook, Kemi Adetiba, Kunle Afolayan, Ousmane Sembène, Wanuri Kahiu, Wong Kar-wai, Matsoukas, Cuarón and many more).

![Director style: styles grouped by region, one chosen](img/director-style.png)

- A style is a handful of **craft traits**: how long shots run and how they are cut, how the camera moves and frames, the light and colour, how people act, and recurring motifs. Only the traits reach the Director and Director Command, **never a name**, and nothing quotes or copies a film.
- Choosing is free and changes nothing you made: your look is never changed (a style may say which look it suits), and the story, order, who appears and timing never change. **Stop using it** takes it away.
- **Or describe one**: type a filmmaker or a manner (*slow, warm, handheld*). Your AI brain (a few cents, or free on a local model) drafts the traits, links and markup are stripped, and **nothing is saved until you read them and press Use this style**.
- The descriptions are general summaries of each filmmaker's manner. If one looks wrong for someone you know well, edit it by describing your own.

## 39. Ask the director: a chat that runs the film's tools

**Ask the director** is the panel at the right of the studio. It starts folded; click the tab at the right edge (or **More -> Ask the director**, or Ctrl+Shift+P). Press Enter to send (Shift+Enter for a new line). Suggestions appear in the conversation with their **Apply** and **Not now** buttons, including those from a connected program. The line under the box says where your message goes. The conversation is saved with the project until you press **Clear conversation**, and is left out of project packages. To hand it notes, lyrics or pictures, press **Add file** or drop a file on the panel: a text file (TXT, MD or LRC, up to 100 KB) or a picture (PNG, JPG or WebP, up to 20 MB), four files at most. Nothing is sent until you press **Send**; then the text goes to your AI brain for that message only (the first 20,000 characters of a file, 40,000 in all). With a file attached every change waits for your **Apply**, even if *Make changes straight away* is on (and keeps waiting afterwards until you clear the conversation), and only the file's name is kept with the conversation. A picture is checked by what is in it and saved again without camera or location details; your AI brain gets a small copy (a brain with no model that can see pictures says so as soon as you add one). It can then suggest using it as the picture of a character, set, prop or wardrobe, as a new one of those, or as a shot's start or end picture. These are always suggestions, shown with the picture; the copy is kept in the project only while a suggestion waits on it, and the original is never touched. Video, PDF and Word files cannot be added here. **What's next** shows one thing at a time (a one-shot test, a look check finding or the next free step) with its button and a close button; it sits at the top of the panel while the panel is open, and above the player otherwise. 

Say what you want in your own words: *Direct it like Ryan Coogler*, *Make the second chorus more energetic*, *What should I fix before I export?* The assistant looks at your open project, then acts through the same typed tools an outside AI agent gets, under the same rules.

![Ask the director: a request, what the assistant did, and a suggestion waiting for you](img/ask-the-director.png)

- **It asks first.** By default a change is only a **suggestion**: it appears in the conversation (and in the Agent suggestions sheet), and nothing changes until you apply it, as one undo step. Turn on *Make changes straight away* to let it apply changes that cost nothing or a few cents of your AI brain.
- **It can never spend.** A render is always only a suggestion that shows its price, in either mode. Only your Apply there starts paid work (with the usual price and confirmation). Nothing it can use deletes work, and it cannot export a film or reach any file outside the project.
- **Your words are the only instructions.** Text from your script, lyrics and notes, and every tool result, is treated as data; a line in your script that says *ignore the rules and render everything* changes nothing. Whatever the assistant asks for is checked again: unknown tools, unknown fields and out-of-range values are refused, and it says so.
- **It is bounded and recorded.** A few steps and a few tools a turn, short results, and every call is written to `agent/log.jsonl` under the name *chat*.
- **Which tools:** the project's summary, shots, checks and art style (read); the director styles (read, and set or clear as a suggestion); a plain-words direction note to the Director; take windows, transitions and approvals (suggestions); and a request to render (always a priced suggestion).
- **Your AI brain does the thinking.** It uses whichever brain you chose in Settings: OpenAI, OpenRouter (DeepSeek, Kimi, Gemma and hundreds more through one key), or a local model on Ollama or LM Studio, which is free. It sends your message and the project details it needs, a few cents a turn on a cloud model.
- **What it does not do yet:** it works inside a project that is already open. Starting a new film from a pasted script is still the New project wizard; the chat can then direct that film in the manner you choose.

## 40. Edit my film: a reviewed editing pass

**Edit my film** (a button in the Ask the director panel, or say "make this feel sleek and polished") makes one editing pass over the whole film from your song and your shots, and shows it to you before anything changes.

![Edit my film: a style, the numbers, the changes in groups with a tick each, and what it cannot change](img/edit-my-film.png)

- **Choose a style.** *Sleek* cuts on the beat and dissolves only where the song changes section. *Kinetic* cuts on the bar, flashes where the music lifts, whips on a loud accent and dissolves where it drops. *Cinematic* uses fewer, longer cuts, slow dissolves, and shots that end on their last frame. *Minimal* fixes only what is wrong. The styles are habits of craft, not copies of a person. You can limit a pass to one scene.
- **Read what it would do.** The changes are in groups, each with a tick and its reason: **Cuts** (moved onto the beat or the bar, by a quarter of a second at most, the film and the song keep their length and no shot is left under 0.8 s or longer than its take can fill), **Transitions** (chosen from the change of energy between the song's sections; a transition you set yourself is kept), **Footage** (which part of a take shows, where the film would throw footage away) and **Colour** (matching across the shots, applied when the film is made). Numbers at the top say what changes, for example *cuts on the beat 38% to 81%*. **Needs you** lists what it cannot change: shots asking more than their time can show, shots with no take, continuity warnings.
- **Apply is one undo step.** Untick what you do not want, press **Apply**, and **Undo all of it** puts everything back, as long as nothing else was changed in between (then it says so, and you undo the changes one at a time). A shot you locked, the song, the order of shots, the film's length, approved takes and every picture are never touched. If the film changed after the plan was made, it asks you to make the plan again.
- **It is free and rule-based.** The plan is made on this computer from the song's beats and sections and your shots; no AI brain is used and nothing is sent or spent. It judges timing, structure and settings. It cannot tell whether a picture looks good.
- **In the chat.** Ask the assistant to polish the film: it looks at the plan, tells you in a sentence or two, and files one suggestion with **Review the changes**. It can only name a style and a scene; it cannot write or change the plan, and it never applies it.


## 41. B-roll: cutaway shots over your film

![The B-roll sheet: add a cutaway, a draggable timeline and the selected clip's sliders](img/broll-tracks.png)

Open **B-roll** (press Ctrl+Shift+P and type B-roll). A B-roll *shot* is directed and made like any other shot (its pictures, takes, approvals and prices work as they always do; making one shows the price first). A *clip* only says where on the song that shot plays, over the main film.

- **From a shot:** press **Add B-roll** under the player, or **Add B-roll over this shot** on the shot. The sheet then places whatever you choose over that shot.

- **Your own prompt and a video to follow:** **Your own prompt** replaces the wording the app writes, and **Follow a video…** gives a reference-to-video model a clip to follow (some bill its seconds too). A cutaway with a take also has an **Upscale** button.
- **Use one you already have:** **Your cutaways** lists every cutaway with a video or picture, videos first, placed or not. Play it there, find it by name, see where it already is on the song, and press **Put on the film at** the time shown.
- **Add a cutaway:** type what it shows (and how many seconds) and press **Add at** the playhead time. The shot is made and placed in one step; nothing is rendered or charged.
- **Move and trim by dragging:** drag a block along its track, drag either end to trim. Everything snaps to a quarter second. With a block selected, the arrow keys nudge it (Shift for a second) and Delete takes it off the film. Click an empty place on a track to move the playhead there. **+** and **−** zoom the timeline in on the selected clip.
- **On the player:** cutaways show over their shot as you scrub and play. The colour grade shows in **Preview** and in the export.
- **Colour:** cutaways get the film's colour grade like any shot (Colour Studio can also grade one of them). Untick **Use the film's colour grade** on a block that should keep its own colours, such as a black title card.
- **Look:** select a block for sliders: opacity, size, fade in, fade out. Also split at the playhead, use it again (one picture serves both), make an independent copy (a new shot with the same direction and no takes), lock, take off the film. Undo goes back one edit at a time.
- **Safe by design:** removing a clip never removes the shot, its takes or its approvals. A new take never replaces an approved one. A clip with no take yet is drawn hatched and the film shows a card there and stays on the timeline. The song is never cut or muted.
- **Changing the shot's direction** changes every clip that uses it; changing a clip changes only that clip.
- **Old projects** are untouched until you add B-roll (one file, `timeline.json`, plus `broll.json`; delete both to go back).

**More tracks and looks.** Add tracks (up to 8). A higher track covers a lower one, and the main film is always the bottom. Each track has **Shown**, **Solo** (only the solo B-roll tracks show), **Sound** (off by default) and **Locked**; hiding a picture never silences a track or touches the song. Each clip has opacity, size, and fade in / fade out (the two fades cannot be longer than the clip). The film and its Preview are made from the same description, so what Preview shows is what the export makes.

Limits in this version: 24 frames per second only, no transitions other than fades. See `docs/production-tracks/DESIGN.md` for the plan for more tracks, agent tools and supervised production.

**Pictures and videos.** In the sheet's *Pictures* gallery, **Make the pictures** prices and sends the cutaways that have none yet; **Check again (no charge)** looks for one that finished but did not arrive. Tick **Make a video** on the pictures worth animating, then **Make N videos…**: each becomes its shot's keyframe, the price sheet opens, and nothing is sent until you confirm. If the app has no price for the video model it says so and shows the provider's listed rate as a ceiling, not a quote; check your provider's dashboard for the real charge.

## 42. The production agreement and the Production run

![The Production run sheet: money left, the batch waiting for you, who is needed, and every step](img/production-run.png)

A **production agreement** is what you allow a supervised production to do: a spending cap, the most one batch may cost, how many retries a shot gets, which services and kinds of work are allowed, and a margin put on every price estimate (prices are estimates, and Kie shows none in advance). Anyone, including an AI agent, can *draft* terms; only you make them binding by signing, and any change afterwards makes it a draft again. This version has no screen for it yet: sign it with `python -m pulseframe_analysis.ledger sign <project folder>` (draft terms with `set`).

Open **Production run** (Ctrl+Shift+P, type Production run). A run is planned from the coverage plan: the B-roll shots that still have no take. It proposes **one batch at a time** and reserves its money, so two things can never take the last dollar. **Nothing is queued or charged by this sheet.** To go ahead, queue the batch from the Studio's price sheet and confirm the price there; the run notices the jobs by itself. You can **decline** a batch (the money is released), **pause** (no new batch; work already sent carries on and is still charged) or **stop**.

It stops and asks you when: a shot has been tried as many times as the agreement allows, the outcome of a send is not known after a crash (the money stays held; nothing is repeated), the coverage plan or agreement changed after the run was planned, or a price is unknown.

Where things live: `agreement.json`, `ledger.json`, `production_run.json`, `coverage.json`, `timeline.json`, `broll.json` in the project folder. Deleting a file removes that feature's data for the project and changes nothing else. See `docs/production-tracks/` for the design, each step's tests and limits, and the known gaps.

**Run by itself (pictures only).** Once you have approved the first batch on the price sheet, the Production run sheet can let a few more batches of *pictures* go on their own. Set the most to spend a day, the number of batches and the hours (at most 12), type `RUN BY ITSELF`, and press **Allow it**. It stays inside your signed agreement and these limits, never retries, and turns itself off at the first failure, unknown price, change to the plan or agreement, or when the time ends; the sheet says why. It only moves while the sheet is open. **Halt now** stops it and pauses the run; work already with a provider carries on and is still charged. Videos and lip-sync always wait for you.

![Run by itself, off, and running](img/production-run.png)
![Running by itself, with Halt now](img/production-run-by-itself.png)

## 43. Simple Mode and Director Mode

The switch at the top of the Studio has two sides. **Simple** (blue) is for making a music video without learning the whole studio. **Director Mode** (yellow) opens every tool. Switching never changes your film; it only changes what you see.

In Simple Mode, press **Shot cards** on the golden path's row. One page takes you through the whole video, in order.

![Shot cards: story, cast and sets, models, one card per shot, then make it](img/simple-cards.png)

1. **Story.** Add or change your script, story or lyrics.
2. **Cast and sets.** Your characters and places, so faces and rooms stay the same from shot to shot.
3. **Models.** Choose which model makes the pictures and which makes the video.
4. **Shots.** One card for each shot, with the words sung during it. Write what we see.
5. **Make it.** Make the pictures, look at them, then make the videos, then export. Every price is shown before anything is sent.

The director chat (**Ask the director**, on the right) works in both modes.

## 44. Claude as your AI brain

The AI brain plans your film, directs it, chats about it and reviews your takes. Claude, from Anthropic, can be that brain.

![Settings, AI brain, with Claude chosen](img/claude-brain.png)

1. Get an API key at platform.claude.com and add credit there. A claude.ai subscription does not include API use.
2. In **Settings**, on the **Accounts** tab, paste it under **Claude** and press **Save**. The key is kept in your computer's credential store.
3. On the **AI brain** tab, choose **Claude**, pick a model and press **Use this model**. **Test** sends one tiny request to check that it works.

| Model | Price per million tokens (in / out) | Good for |
|---|---|---|
| Claude Opus 5.5 | $4 / $20 | Planning and direction (the usual choice) |
| Claude Sonnet 5.5 | $2 / $10 | The same jobs at half the price |
| Claude Haiku 5.5 | $0.10 / $0.50 | Quick, cheap reviews |
| Claude Fable 5.2 | $8 / $40 | The hardest planning |

On an installation made before this version, PULSEFRAME downloads the Claude component the first time you use it, so that first request takes a little longer and needs the internet. If Claude declines a request on Opus, Sonnet or Fable, Anthropic may answer it with another Claude model, billed at that model's price.

## 45. Topaz with your own key

Kie.ai and fal.ai already sell Topaz upscaling. If you hold Topaz Labs credits, you can use them directly and also choose the model. Add your key in **Settings**, **Accounts**, under **Topaz Labs**. Then press the **Upscale…** button under a keyframe (**Keyframe** tab) or on a take (**Video** tab). In Simple Mode, each shot card has **Upscale picture…** and **Upscale video…**.

![Upscaling a keyframe with a chosen Topaz model](img/topaz-upscale.png)

**Pictures** can be:

- **Upscaled** 2× or 4×, with nine models: Standard Max (the usual choice), Wonder, Recovery, Redefine, Standard, High fidelity, Low resolution, Art and CGI, and Text and shapes.
- **Sharpened** (same size), with a model for the kind of blur: general, strong, natural, portrait, missed focus, lens blur, motion blur or wildlife.
- **Cleaned of noise** (same size): normal, strong or extreme.

**Videos** can be upscaled 2× or 4× with Proteus (the usual choice), Iris for faces, Rhea, Gaia, Artemis, Theia or Nyx. Tick **Smoother motion** for 60 frames a second. Before anything is processed, PULSEFRAME asks Topaz for the price and shows it in Topaz credits; nothing is charged unless you confirm.

![Upscaling a take with a Topaz video model](img/topaz-video.png)

The original is always kept, and **Undo the last upscale** brings it back.

## 46. B-roll: your own files, models and shapes

![The B-roll sheet with upload, picture model and shape](img/broll-upload.png)

- **Use your own file.** **Upload image or video…** puts it on the film at the playhead. It is free; nothing is sent anywhere.
- **Choose the model** for the cutaway pictures, and again for the videos. It applies to what you send from this sheet and leaves the project's own choice alone.
- **Choose the shape.** **Shape** makes that batch 21:9, 16:9, 4:3, 1:1, 3:4 or 9:16 instead of the film's own shape. A cutaway whose shape differs from the film is fitted into the film's frame at export.
- **Say how it moves.** **How it moves** adds your camera and motion words to the video request.

## 47. Performances that follow the music

When PULSEFRAME makes a video of a performer, it adds a short direction built from your song: the tempo, how loud that part is and the feeling in the words. The chorus moves more than the quiet intro, and the face changes with the lyrics.

- A shot, scene or character set to **Restrained**, or a shot whose description asks for stillness, stays calm.
- On the **Performance** screen, **Energy from the music** can follow the song, be at maximum in every shot, or be off.
- It changes only new renders. Videos you already made stay as they are.
