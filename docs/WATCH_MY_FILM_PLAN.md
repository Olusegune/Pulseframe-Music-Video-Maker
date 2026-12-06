# Watch my film: design and security decisions

Status: built in 1.87.0 (engine `analysis/pulseframe_analysis/watchfilm.py`, screen `src/WatchFilm.tsx`, command `watch_film` in `src-tauri/src/lib.rs`).

## What it is

A button (Finish group on the rail, and the command palette). The filmmaker picks a part of the film (3 to 120 seconds). A small preview of that part with its sound is sent to Google Gemini, which answers with notes by time: what looks or sounds wrong, cuts that feel off, what works. The notes are shown in the shared list layout, worst first, with the shots they are about. **Nothing in the film changes.** The notes are words only.

## Why this is a security surface

It is the one place the film itself leaves the computer, it spends the filmmaker's money on Google, it holds their Google key, and it turns the answer of a model into things shown on screen. The review walked data storage, ingestion, the API and the threat model.

## Decisions

| Question | Decided | Rejected and why |
|---|---|---|
| Who starts it? | Only a press of the main button in a sheet that names the recipient, what is sent, what is kept, the part, and the estimated price. The engine also refuses without the `confirm` code `plan` made for exactly that part, model and price (a different part makes a different code). | Running it from the chat assistant or automatically: the film would leave the computer without a human looking at the price. The assistant has no tool for it. |
| What leaves | One preview clip (640 by 360, at most 120 s, at most 12 MB) with its sound, sent inline in one request. No file names, no paths, no project files, no keys, no shot descriptions. | The Files API: it stores the video on Google's side for 48 hours. Full-size export: larger, dearer, and no better for notes. |
| Where the key comes from | The shell gives this one process only the Google key (`provider_env_only("google")`), and only for `run`. The engine never reads a key file or the credential store itself, never prints it, and sends it in the `x-goog-api-key` header, not in the address (addresses end up in logs and error text). | Reading the keyring from Python: a second place that holds keys. |
| What comes back | Asked for in a fixed JSON shape. Every field is checked: levels and kinds from a fixed list, text stripped of control characters and angle brackets and cut to length, at most 30 notes, times clamped to the part that was sent. Anything that does not fit is dropped, not repaired. The shot a note belongs to is worked out here from the times and the film's own plan; a shot named by the answer is never used. | Letting the model name shots or suggest edits: a hostile or confused answer could point an edit at the wrong thing. |
| Prompt injection | The prompt says the clip, including spoken or written words, is only content. Even if it were obeyed, the answer can only produce notes. There are no tools, no edits and no paths in this call. | Giving the model tools for this call. |
| Storage | The clip is deleted after the call, also when it failed or was too big. The notes are saved in `agent/watch.json` (replaced by each run, removable with Clear the notes). | Keeping the clip for another look: not needed. |
| Errors | Plain words, with the status only: no response body, no address, no key. | Passing the service's error text through. |
| Money | An estimate from Google's published video and audio token rates, leaning high (the dearer audio rate for everything), shown before the press. The real charge is on the filmmaker's Google account. It does not use the render queue, so it needs no render spend token. | Treating it as a render: it is not queued work and it is bounded at a few cents. |

## Honest limits

- The price is an estimate. Google may change its rates.
- It has been tested with a stand-in for Google's answer, never with the real service. The first real run is the test.
- Gemini can be wrong. The notes are an extra pair of eyes, not a verdict.
- The clip goes to Google. Google's own terms apply to it. The sheet says so before the press.
- The remote Rafter scan has not been run on this code.
