# Working with an AI agent

PULSEFRAME can be driven by an AI agent through the same engine the app uses. There is one set of behaviour and one undo history, not a second product.

## What an agent can and cannot do

| Tier | What it is | Tools |
|---|---|---|
| `read` | looks, changes nothing | `project_summary`, `list_shots`, `get_take_windows`, `export_check`, `suggest_take_windows`, `pacing_report`, `review_cut`, `scene_direction`, `render_integrity`, `model_plans`, `keyframe_status`, `instruments_plan`, `art_style`, `shot_prompt`, `missing_shots`, `list_proposals` |
| `local` | free and harmless | `export_film` (makes a film file; the Export Guardian and the export validator check it, and the result comes back with the validator's status and each check), `undo_my_changes` |
| `write` | changes the project's settings | `set_take_window`, `clear_take_window`, `approve_take`, `set_transition`, `focus_on_beat` |
| `spend` | would cost money | `render_shots` (and `estimate_render`, a `read` tool that only prices) |

**Rendering is always a request.** `render_shots` files a request that shows its price and changes nothing, in every mode and over every transport. Only your **Apply** in PULSEFRAME (Agent suggestions) queues it, and the app then starts the renderer as if you had pressed Render. An agent has no provider keys (they stay in the app's keychain), so when a price needs a key to look up, the app works it out and shows it (**Show the price**) before the button says **Render (about $…)**. A request over 25 USD, more than 12 shots, or a fourth waiting request is refused. Your budget and Local First rules still apply when it is applied. Nothing that deletes work is offered.

Built in, not left to the agent:

* **One project.** The agent is started on one project folder and cannot name a path.
* **Proposals.** In the default mode (`propose`) a `write` tool changes nothing; it files a suggestion that you apply in the app (**Agent suggestions**, from the command palette) or with `apply`. In mode `apply` it changes the project at once, as one undoable step marked with the agent's name.
* **Stale suggestions are refused.** If the shots (their settings, or their own prompt) changed after a suggestion was made, applying it is refused.
* **The Director's review files suggestions the same way** (as the actor `director`): *Suggest all* in the app, or `python -m pulseframe_analysis.directors_review propose <project>`. They wait for you to apply them.
* **Your work is safe.** `undo_my_changes` undoes the agent's newest changes and stops at the first change anyone else made. A locked shot cannot be changed by an agent.
* **Everything is written down:** `agent/log.jsonl` (each call) and `agent/proposals.json` (each suggestion) in the project.

## Connecting an agent (MCP)

In the app: **Agent suggestions** (command palette) → **Connect an AI program**. It shows the exact settings for this computer and project, with Copy buttons, for Claude Desktop, Claude Code and web programs, and a button that checks the engine answers. The same by hand:

Add this to the MCP settings of an agent program that supports local (stdio) servers. Use the engine's Python and the project's folder:

```json
{
  "mcpServers": {
    "pulseframe": {
      "command": "<PULSEFRAME engine python>",
      "args": ["-m", "pulseframe_analysis.agentapi", "serve", "<project folder>", "--actor", "agent:claude"],
      "env": { "PYTHONPATH": "<PULSEFRAME engine folder>" }
    }
  }
}
```

The engine folder is `%LOCALAPPDATA%\PULSEFRAME\engine` on Windows. Add `"--mode", "apply"` only if you want changes to take effect without your approval.

### Web programs such as ChatGPT (HTTP)

ChatGPT and other web programs cannot start a program on your computer; they connect to an address on the internet. PULSEFRAME can serve the same tools over HTTP, **on this computer only**:

```
python -m pulseframe_analysis.agentapi serve-http <project folder> --port 8765
```

It prints the address (`http://127.0.0.1:8765/mcp`) and a secret token to the terminal, once, and stops when you close it. Rules built in:

* **Local only.** It listens on 127.0.0.1. Reaching it from the web means you open a tunnel to it yourself (a tunnel tool is your choice and your responsibility); give the tunnel's host name with `--allow-host name`. While a tunnel is open, anyone who has the token can read this project (its title, shots and prompts). They cannot change it. Close the server when you are done.
* **Token.** 256 random bits, sent as `Authorization: Bearer <token>`, compared in constant time, never put in a URL or a log. Ten wrong ones in a minute lock the server for a minute.
* **A web page cannot call it.** Requests with an `Origin` (every browser request) and requests for any other host name are refused, which also defeats DNS rebinding.
* **Propose only.** Over HTTP an agent can look and suggest; `--mode apply` is refused. Making a film is not offered (it takes minutes and a lot of disk). Renders are requests, as everywhere.
* **Small and plain.** `POST /mcp` only, JSON up to 1 MB, one request at a time, no batches. Errors say what kind of failure, never a path.
* **Written down.** Refused attempts and every call are in `agent/log.jsonl`.

Not tested here with a real ChatGPT: it needs a public address, which is yours to provide. The server was exercised with a client written to behave like one (see `analysis/tests/test_agent_http.py`).

## From the command line

```
python -m pulseframe_analysis.agentapi tools
python -m pulseframe_analysis.agentapi call <project> project_summary
python -m pulseframe_analysis.agentapi call <project> set_take_window --data "{\"shots\": [\"S01-01\"], \"fit\": {\"mode\": \"tail\"}}"
python -m pulseframe_analysis.agentapi proposals <project>
python -m pulseframe_analysis.agentapi apply <project> <id>
python -m pulseframe_analysis.agentapi reject <project> <id>
```

## Where to start: what's next

`whats_next` (read) is the first tool to call. It gives the same six steps as the line above the player (song, plan, references, keyframes, video, export), how far along each is, the **one** next thing, **who** does it (the agent or the filmmaker) and with which tools, and which suggestions are still waiting for an answer. When an agent has suggested something, PULSEFRAME says so in the "what's next" line above the player.

## 3D sets

- **Read:** `list_sets`, `get_set` (the room in words and metres: who and what stands where, the cameras, which shot uses which) and `get_set_picture` (what one of its cameras sees, returned as a picture).
- **Write (a proposal in the default mode):** `arrange_set` takes a list of steps in the words people use: put Ada `by` the door, `in_front`, `face` the camera. The exact spot is worked out from the real sizes, all the steps are done together or none, and one Undo takes them back. What cannot be done is refused at once, and a suggestion made before the set changed is not applied.

## Director's Cut and missing shots

`directors_cut` (a `write` tool that is **always only a suggestion**, in every mode: you press Apply in PULSEFRAME) edits the whole film in a style from the footage it already has, keeps the film as it was as the version "Before Director's Cut", and never changes the song or the length. `missing_shots` (`read`) lists the shots that have no take with a price quote and spends nothing; filling them is `render_shots`, which still shows its price and waits for your Apply. See `docs/DIRECTORS_CUT.md`.

## Take windows without an agent

`python -m pulseframe_analysis.fit list|set|clear <project> --data JSON` and `python -m pulseframe_analysis.guardian check <project>` give the same information as the Export sheet.

## B-roll, the timeline and the coverage plan

Nineteen tools let an agent plan and edit B-roll with the same engine the app's **B-roll** (press Ctrl+Shift+P and type B-roll) sheet uses (so the same rules, locks and refusals):

- **Read:** `timeline_capabilities` (what this version can and cannot do: 24 fps only, fades only, up to 7 B-roll tracks), `list_tracks`, `list_clips`, `get_broll_source`, `model_inputs` (the prompt that would be used; the model, references and price are shown in the app), `estimate_work` (counts, no price), `get_coverage_plan`, `validate_coverage_plan`.
- **Write (a proposal in the default mode, applied by you; immediate only in apply mode):** `create_broll_source`, `set_broll_direction` (**source-wide**: every clip using the shot changes, and the answer lists them), `place_clip`, `move_clip`, `trim_clip`, `split_clip`, `unplace_clip` (the shot, its takes and approvals stay), `set_clip_look`, `set_track_options`, `set_production_brief`, `edit_coverage_interval`.
- **Never:** render, spend, send or delete. Making a take for a B-roll shot is done in the app with the price shown first. Text an agent writes into a brief, a plan or a description is stored as data and is never run.
- **Stale proposals:** a proposal about the timeline or plan is not applied if either was edited after it was made. An interval edit carries the plan revision the agent read, and is refused if the plan has moved.
- **Coverage plan:** a brief, how lyrics are read (literal, symbolic or mixed), and intervals (performance, B-roll, graphics, composite) with camera, action, assets and dependencies. `validate_coverage_plan` shows where the plan and the timeline disagree. It is a plan, not a program.

Which clients were tried: only the test harness (direct tool calls) in this version. No external MCP client or built-in-brain adapter was checked with these tools, and a client that cannot call tools reliably or cannot see pictures cannot use all of them.

## Seeing every AI part in one place

**AI: what it may do, and what it did** (command palette) lists each AI part with what it sends, what it may change, whether it can spend and how you undo it, where the project stands, and a timeline of what each did. It reads `agent/log.jsonl`, `agent/proposals.json`, the generation history and `upscales.json` and changes none of them. The list lives in `governance.py`; a test refuses a new module that can queue paid work or reach a provider unless it is listed.

## The production agreement and the budget room

Three more tools: `get_production_agreement` and `get_budget_room` (read) and `propose_agreement_terms` (always a proposal, even in apply mode). An agent **cannot sign** the agreement or reserve money: only the filmmaker signs (the Rust command `production_ledger` / `python -m pulseframe_analysis.ledger sign`), and any edit after signing makes it a draft again, so nothing is binding until it is read and signed. The ledger (`ledger.py`) reserves money before work is queued, counting what is spent, queued, sending, uncertain and held for other work, with the agreement's margin, inside the project write lock, so two callers cannot take the last dollar. An unknown price is refused, not guessed. This version only reserves: it does not queue, render or charge, and it has no screen yet.
