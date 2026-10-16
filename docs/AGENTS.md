# Working with an AI agent

PULSEFRAME can be driven by an AI agent through the same engine the app uses. There is one set of behaviour and one undo history, not a second product.

## What an agent can and cannot do

| Tier | What it is | Tools |
|---|---|---|
| `read` | looks, changes nothing | `project_summary`, `list_shots`, `get_take_windows`, `export_check`, `suggest_take_windows`, `pacing_report`, `review_cut`, `list_proposals` |
| `local` | free and harmless | `export_film` (makes a film file, checked by the Export Guardian), `undo_my_changes` |
| `write` | changes the project's settings | `set_take_window`, `clear_take_window`, `approve_take`, `set_transition`, `focus_on_beat` |

Nothing that spends money (rendering) or deletes work is offered in this version.

Built in, not left to the agent:

* **One project.** The agent is started on one project folder and cannot name a path.
* **Proposals.** In the default mode (`propose`) a `write` tool changes nothing; it files a suggestion that you apply in the app (**Agent suggestions**, from the command palette) or with `apply`. In mode `apply` it changes the project at once, as one undoable step marked with the agent's name.
* **Stale suggestions are refused.** If the shots (their settings, or their own prompt) changed after a suggestion was made, applying it is refused.
* **The Director's review files suggestions the same way** (as the actor `director`): *Suggest all* in the app, or `python -m pulseframe_analysis.directors_review propose <project>`. They wait for you to apply them.
* **Your work is safe.** `undo_my_changes` undoes the agent's newest changes and stops at the first change anyone else made. A locked shot cannot be changed by an agent.
* **Everything is written down:** `agent/log.jsonl` (each call) and `agent/proposals.json` (each suggestion) in the project.

## Connecting an agent (MCP)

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

## From the command line

```
python -m pulseframe_analysis.agentapi tools
python -m pulseframe_analysis.agentapi call <project> project_summary
python -m pulseframe_analysis.agentapi call <project> set_take_window --data "{\"shots\": [\"S01-01\"], \"fit\": {\"mode\": \"tail\"}}"
python -m pulseframe_analysis.agentapi proposals <project>
python -m pulseframe_analysis.agentapi apply <project> <id>
python -m pulseframe_analysis.agentapi reject <project> <id>
```

## Take windows without an agent

`python -m pulseframe_analysis.fit list|set|clear <project> --data JSON` and `python -m pulseframe_analysis.guardian check <project>` give the same information as the Export sheet.
