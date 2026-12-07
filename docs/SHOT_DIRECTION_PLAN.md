# Stage 6: shot direction, rehearsal and evidence-based review

Status: **parts A, B and C released in 1.76.0.** Baseline: Pulseframe 1.75.0.

## Already there

| Fact | Where |
|---|---|
| Technical, picture and acting coverage are recorded separately; "good" is only said about a take somebody looked at | `review.py` |
| The exact prompt pieces, which were left out to fit the model, and dropped reference pictures | `render.py`, the Video panel |
| Timed beats, the kind of moment and who chose it, inner and outer state | `performance_director.py`, `performance_craft.py` |
| Left and right places, wardrobe and light per scene | `continuity.py` |
| Animatic with beats, lyrics and shots without a picture | `rehearsal.py` |

## Part A: evidence for review findings (built)

Each picture finding now keeps the time of the frame that shows it, what was asked, and how sure the checker is. The same number of frames is looked at, but placed just after planned changes of action. The Review screen shows what was and was not checked. Frames themselves are not saved, and a few stills cannot judge motion or timing in full.

## Part B: one direction plan per shot (built)

`shot_direction.py` reads the existing records and returns, for one shot: kind of moment, purpose, felt and shown, trigger, action and ending, face, body, gaze, places, camera, focus and light, timed beats, the performers' expression and pose pictures, and what nobody has given. Each value says whether you chose it, you accepted it, it is from the shot plan or the app worked it out. It stores nothing. The reviewer is given the decided values only, never the app's guesses.

Not covered: contact and support relationships (no record holds them), and prompts are not rebuilt from this result; they keep reading the same records as before.

## Part C: richer rehearsal (built)

Each rehearsal card has **What this shot is directed to do**, from part B.
