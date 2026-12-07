# .shotbridge format, version 1

All five steps of [the plan](../BLENDER_SHOT_BRIDGE_PLAN.md). Built: the format, a checker (`analysis/pulseframe_analysis/shotbridge.py`), an example, and attaching to a shot (`analysis/pulseframe_analysis/previs.py`; in the app: select a shot, then **Rough animation**). The Blender add-on is `blender/pulseframe_shotbridge.py` (tested headless on Blender 5.2, not 4.4). Each shot chooses what a render is sent: nothing (the default), the chosen frames or the video. No paid render with either has been made yet.

A `.shotbridge` file is a ZIP holding `manifest.json` and exactly the files it lists. See [the example manifest](example.manifest.json) and [the schema](../pulseframe_shotbridge.schema.json).

| Field | Meaning |
|---|---|
| `shot.id` | The Pulseframe shot this is planned for |
| `createdBy.blenderVersion` | 4.4 and 5.2 are supported; others open with a warning. Leave out for a plain video |
| `video` | The rough animation (`.mp4`), with size and SHA-256. Its sound is never used |
| `resolution`, `frameRate` | Pixels, pixel aspect and frame rate as fractions (24000/1001) |
| `frames` | First and last frame, both included; at most 7200 |
| `song.startSeconds` | Where the first frame sits in the song, which stays the master clock |
| `camera` | One camera: world matrix (16 numbers, row by row) and focal length for every frame, after constraints. Left out for a plain video. A cut is a new package |
| `assignments` | Blender object name to Pulseframe asset id and role |
| `cues`, `stills` | Notes and chosen frames (`.png`, `.jpg`) inside the frame range |

Limits: archive 600 MB, unpacked 800 MB, video 500 MB, 64 stills of 40 MB. Refused: other files (a `.blend` too), links, unsafe or repeated names, passwords, a wrong size or checksum, a file that is not what its name says.

## Rehearsing

**Rehearse with the song** plays the version in use on the song's clock, muted, from the shot's start (or from where the package planned it), with the lyric lines, cues and chosen frames, and says what does not line up. The song is never stretched and nothing is written.

## Attaching

The file is copied aside, checked and shown before anything is attached. The video must decode completely, and a package's video must have the size, frame rate and frame count its manifest states. A plain `.mp4`, `.mov` or `.webm` is accepted and says it has no camera data. Each attach is a new version in `previs/<shot>/v<n>/`, listed in `previs.json`; choosing an earlier version or none removes no file. Takes made before the version in use was chosen are counted. The library, takes and queue are not changed.

```
python -m pulseframe_analysis.shotbridge check my_shot.shotbridge
```
