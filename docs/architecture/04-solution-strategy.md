# 4. Solution strategy

The few ideas that shape everything else, and the quality goal (section 1.3) each one serves.

| # | Idea | How it is done | Serves |
|---|---|---|---|
| S1 | **A thin shell, a thick engine, a plain-file store** | The Rust shell opens windows, holds the keys and starts the engine; it does not understand film. All film logic is Python modules that read and write the project folder. The UI shows state and sends commands. | maintainability, 3 |
| S2 | **The project is a folder of readable files** | JSON for the plan, jobs, choices; the media beside it. Any file can be opened, diffed, backed up or copied; a whole project can be packed into one `.pulse` file. | 2, 5 |
| S3 | **Money is gated in layers, and intent is written before the call** | The UI shows the price and asks for confirmation before any render path queues work. The shell checks that a key exists and that the batch carries a one-use confirmation token (`confirm_spend`) bound to its project, provider, kind and shots. The engine refuses a batch over the hard ceiling (120 shots or $250) or one the project's mode or budget does not allow (Local First, a budget that would be exceeded), skips shots with no description or that are locked, and never queues the same shot on the same model twice. It writes the job row (`submitting`) *before* the billable call and, if interrupted, marks the job `uncertain` and never re-sends by itself. The token shows the shell was asked, not that a person looked; engine-started follow-up renders rely on the engine guards (section 11, R3). | 1 |
| S4 | **Everything free is local and works offline; everything paid is a separate, explicit step** | The Golden Path orders the work: song, plan, references (free), keyframes (cents), video (the main cost), export (free). Own media, layers, captions, the export and all checks never call a service. | 1, 5 |
| S5 | **Never replace, always version** | A render is another version; the chosen take is never overwritten; clean-up moves files to a trash; layers and shot choices have undo; named versions of the whole cut can be compared and restored; backups are automatic. | 2 |
| S6 | **Check the result against the plan, in the product** | The Export Guardian checks before and after a film is made; the export validator runs eight checks and writes `export_report.json`. | 3 |
| S7 | **Models are described by data, not code** | Model capability manifests list a model's inputs and prices; Director Mode draws its panels from them; new models are added without new screens. | maintainability |
| S8 | **One path, progressive disclosure** | The Studio always shows the next step (one orange button), keeps the tools of the current step on the rail and the rest under *More*, folds advanced panels, and has a command palette for everything. | 4 |
| S9 | **Agents use the same engine, on the person's terms** | The agent layer exposes typed tools over MCP. By default a change is only a *proposal* the person applies; rendering is always a request with its price; an agent has no keys. | 1, 2 |
| S10 | **The UI can be run and tested without the desktop shell** | The React app runs in a plain browser against a mock of the shell (`?mock`, `src/devmock.ts`): this is how the screens are screenshotted for the guide, and how the browser and accessibility tests run. | maintainability, 4 |
| S11 | **Layered tests, cheapest first** | Pure-function and markup tests, component tests with a DOM, a full-journey engine test, browser tests with accessibility scans; one command runs everything. | all |

How the strategy answers the top goals:

- **Trust with money (1):** S3 and S4. A price is computed before any provider is called, from published prices where they exist (the source of each price is shown: charged before, published, a starting figure, or assumed); a shot with no description is never sent; Local First mode refuses all paid cloud work.
- **The person's work is safe (2):** S2 and S5, plus atomic writes (section 8.1) and a lock per project.
- **A film that matches the plan (3):** the timeline is whole frames at 24 fps cut to the song's length, with slates standing in for unrendered shots; S6 verifies it.
- **Understandable (4):** S8, plain-language errors (section 8.4), and an in-app guide.
- **Private and local (5):** S1, S2 and the key store; there is no server of ours in the picture.
