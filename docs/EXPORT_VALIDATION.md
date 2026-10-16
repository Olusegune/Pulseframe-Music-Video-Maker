# Export validation (1.39)

After every export, PULSEFRAME checks the finished film against the plan and writes what it found next to it. It never stops or spoils an export; a problem in the check itself is shown as a warning.

It builds on the Export Guardian (the check before exporting, and the picture comparison, black and frozen detection after it) and on take windows. What it adds is the accounting: where every frame and every second of footage went.

## The eight checks

Each is **pass**, **warn** or **fail** (a check that cannot run is **skip**, with the reason).

| # | Check | What it looks at | Warns or fails when |
|---|---|---|---|
| 1 | Film length against the song | the number of pictures against the song's length, and the sound's length | the pictures are more than one frame off (fail); the sound is more than two frames off (warn) |
| 2 | Frames per shot | the frames planned for each piece of the film against the frames the piece really has | any piece has a different number (fail) |
| 3 | Footage left out | per shot: the take, the shot, the part used, what is left out, and whether a take window records that choice | a shot leaves out more than 0.25 s and nobody decided (warn) |
| 4 | Right picture shown | each shot's pictures compared with the take's own at 8 pictures a second | a shot shows a different part of its take than planned (fail) |
| 5 | Unplanned black | black stretches, less the planned dips and gaps | any (warn) |
| 6 | Frozen picture | stretches where the picture stands still, less storyboard cards and takes shorter than their shot (a held last picture is planned) | any (warn) |
| 7 | Media present | every planned shot has a take that can be read | a take cannot be read (fail); a shot has no take and shows a storyboard card (warn) |
| 8 | Sound starts with the song | the first moment the sound rises clearly above its quiet, in the song and in the film | more than one frame apart (fail); skipped when the film also carries the shots' own sound |

"A decision" for check 3 is a take window you chose on the shot (including "From the start"), or the default below. A shot that shows the start of its take, with footage left out and no choice, is the case it exists to name.

## Where the report is

* **In the Export sheet**: one sentence, and **Show the checks** for each check's line and the shots it names.
* **Next to the film**: `export_report.json` in the `exports` folder (always the latest), and `<film name>.export_report.json` (one per film). It holds every check with all of its detail, and a row for every shot.
* **From an agent**: `export_film` returns the status, the summary, the lost seconds, the shots losing footage with no decision, and each check's result.
* **From the command line**, on any film that exists: `python -m pulseframe_analysis.export_validate <project> <film.mp4>`. It checks the film against the plan as the project holds it now, so a film made before you changed a take window will fail check 4 (the frame ledger needs an export's own pieces and is skipped). The exit code is 2 when a check fails.

## Which part of a take a shot shows by default

A shot's take is usually longer than the shot, so something decides which part shows. Until 1.37 that was always the start. From 1.39, when you have not chosen:

* A shot whose **last thing that happens** resolves (someone walks away, vanishes, dissolves, hugs, embraces, a lid or door shuts, a change such as turning to light) shows the **end** of its take, so the payoff is the part that stays.
* Every other shot shows the **start**, as before.

Your own choice always wins. To keep the start for every shot of a project, put `"take_default": "start"` in its `project.json`.

The video prompt now asks the model for the shot's length plus about one frame (it was plus half a second, which the film never used); a model's own shortest clip still rules.

## Shots that hold more than their time can carry

When a shot lists more than its time can show (about 1.5 s for each thing, 2 s for a change), the Export sheet offers one suggestion for each: keep one thing, show that part of the take you already have, and ask for that thing alone in the next take. The suggestion keeps what the shot builds to (a transformation, or the last thing), except when the shot opens on a match cut or a wide establishing view followed by a detail, which it keeps. **Use the suggestion for all N** applies them; each is one undoable step, and nothing is rendered or charged.

## What it cannot see

* Picture comparison needs some change in the picture; nearly still or very short shots are counted as "could not be told apart".
* The sound check finds the first sound, not the first sung word.
* Whether a take's *content* is good, or whether a take ever shows what its prompt asked for, is for you (or the keyframe and take reviews) to judge.
