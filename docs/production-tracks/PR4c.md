# PR 4c: bounded autonomous paid work (stacked on the docs/QA branch, after 4b). Off by default; nothing can start it yet.

**Problem.** 4b proposes one batch at a time and waits for the filmmaker. For a long production (or a night away) that wait is the whole cost of supervision. 4c lets the filmmaker allow a few bounded batches to go on their own, without weakening any limit they already set.

**What it is.** `analysis/pulseframe_analysis/autonomy.py` and `autonomy.json`. It is **off** until the filmmaker calls `authorize` with a daily limit, a number of batches and a time (4 h default, 12 h at most). `step` then does at most one thing: propose the next batch (4b, which reserves the money in the ledger) and queue it. Queueing means making QUEUED jobs with the existing `render.enqueue` (its Local First and budget guards still run); the app's existing runner sends them. The module contains no provider code and a test checks that.

**Rules, each of which makes it stop earlier, never later**
- **Pictures only** (the owner's decision): authorizing is refused for a run with any video or lip-sync step, and a batch of any kind but "image" is never sent unattended (it is declined and autonomy turns off). Widen `AUTONOMOUS_KINDS` only once a kind's price is verified.
- Authorizing needs a signed agreement, an active, up-to-date run, no "each scene" checkpoint, and a first batch that **a person already queued on the price sheet**. The first money is never autonomous.
- The authorization names the run and the agreement revision. A new plan, an edited coverage plan, a re-signed agreement, or the clock running out ends it.
- It has its own daily limit (within the agreement's cap) and a number of batches. The agreement and ledger still bind: a batch that would pass the cap is refused by the ledger exactly as before.
- The price must be a real number from the price check. Unknown, zero, NaN, infinite or higher than what was held: it stops, releases the hold, turns itself off.
- Any trouble (a failed, escalated or uncertain step, a partly queued batch) turns it off. It never retries anything. A person's own waiting batch is never taken over.
- A crash between proposing and queueing leaves a held batch it owns; the next step queues that one and does not propose a second (the ledger's idempotency key also guards this).
- `halt` is the kill switch: autonomy off, run paused, nothing new proposed. Work already with a provider carries on and is still charged.

**Changed files.** new: `autonomy.py`, `tests/test_autonomy.py` (23), this file. Nothing else imports it: no screen, agent tool, schedule or Tauri command can start it (a test checks that). Rollback: delete `autonomy.json` and the module.

**Not built, on purpose.** The app side: a visible switch with a plain description of what it allows, a running indicator and a one-click halt, and something to call `step` on a timer. That is the next slice and needs the owner's review of the engine rules first.

**Limitations / Not checked.** Tested with a fake queue and fake price, never against a provider. The guard is only as good as the price: the installed build under-quotes Happy Wan ($0.025/s against fal's listed $0.20/s, fix on `fix/video-stress`), which is why it is pictures only for now; the next slice should also restrict it to picture models whose price is verified. `daily_cap_usd` counts what autonomy queued in the last 24 h, not other spending. Concurrency: every state change is under the project lock, but two `step` callers at once were not race-tested (the ledger's one-waiting-batch rule makes the second one stop).

**Decided by the owner.** First batch by a person, then bounded autonomy; pictures only until video prices are verified. **Still open:** where the switch lives (proposed: the Production run sheet only, with a typed confirmation).
