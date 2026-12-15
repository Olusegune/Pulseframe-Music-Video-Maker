# Import a finished video, the Director's Cut, and sending to an editor

What 1.119.0 adds, what it does not do, and how each part is checked. All of it is free: nothing here generates or buys anything.

## Import a finished video

Home, **Import a finished video**. Code: `analysis/pulseframe_analysis/videoimport.py`, `src/VideoImport.tsx`, Rust `import_video` and `import_video_make`.

1. **Read** the file (`inspect`): size, frame rate, frames, sound. Anything that is not 24 frames a second, or has unevenly spaced frames, is converted once to 24 (the original is kept untouched).
2. **Find the shots** (`scan`): the video is decoded once at a small size. Hard cuts are jumps far above what the stretch normally does; dissolves are a picture that ends far from where it was ten frames ago with a blend between; dips to black are the middle of a dark stretch. Every cut is a whole frame with a kind and a confidence, and none is closer than 8 frames to another.
3. **You correct the list**: untick a cut that is not one, add a cut by time.
4. **Make the project**: the soundtrack becomes the song (48 kHz stereo wav) and is analysed like any song; the video is copied whole into `media/imported/`; every shot becomes an ordinary approved take that reads its own frames of that one file through a **take window**, so nothing is cut or re-encoded. A picture from the middle of each shot is stored as its keyframe.
5. **Prove it** (`verify`): the shots tile frames 0..N exactly once, in order; each shot uses the imported file at its own frame; the song and the picture are the same length. The export test reads a frame number painted into every frame of the exported film and checks it equals the frame it should be.

`import.json` in the project keeps the original's name, SHA-256, the cuts and their kinds.

**What it cannot do.** A finished video is one flat picture. Its titles, effects, transitions and colour grade are baked in; they can be covered or hidden, not taken out, and the original layers cannot be recovered. Scene detection is not perfect on fast motion, strobes or very soft dissolves: the list is yours to correct. A video with no sound cannot be imported (the project is built around a song).

## Create Director's Cut

The assistant panel, **Director's Cut…**. Code: `directorscut.py`, `src/DirectorsCutSheet.tsx`.

It puts together what was already there: the film as it is now is saved as the version **Before Director's Cut**; the edit pass (cuts on the beat, transitions from the song's energy, which part of each take shows, colour matching) in the chosen style is applied as one undo step; the result is saved as **Director's Cut (style)**; what the Director's Review noticed and has a fix for is filed in Suggestions (not applied). **Put the original back** restores the first version; the Director's Cut stays as a version to return to.

It never changes the song, the length, the number of shots, a take or a picture, or a locked shot. After the edit the shape is checked again; if the song or the length moved, the original is put back and the edit is refused.

On a film brought in as a video the cuts are not moved (its picture and sound are one recording, and a cut moved on the song would show other frames than the sound belongs to) and a cut that already holds a dissolve gets no second one. It gets transitions where the song changes and colour matching.

This is not a replacement for an editor's judgement. It cannot see the film: its choices come from the song, the shot times and the settings. Use the Versions panel to compare the two cuts.

## Talking to the film

The assistant and any outside agent have two more tools (`docs/AGENTS.md`): `directors_cut` (always only a suggestion; you press Apply) and `missing_shots` (read-only: the shots with no take and a price quote, nothing spent). Filling shots still goes through `render_shots`, which shows the price and waits for the filmmaker's Apply.

## Send to Premiere Pro, DaVinci Resolve or After Effects

File menu, **Send to Premiere, Resolve or After Effects…**, or the same three buttons under an export. They use the newest film exported from the project (export first if there is none). Premiere and Resolve get one Final Cut XML (a bin with the finished film and every shot as a timeline, markers, captions, an EDL, optional separate audio tracks); After Effects gets a folder with a script that builds the composition. Each shot opens on the part of its take the film shows. Not carried over: transitions, colour grades and a take's speed change. Not tested against the editors themselves (none is installed here); the XML is parsed back by an independent reader in the tests.

## Motion graphics

On-screen text and pictures (`overlays.py`): a damaged, oversized or missing picture is a plain sentence naming the layer, and the layer is left out of the export while the others are still drawn (the export says which). A single very long word is made smaller to fit the frame.
