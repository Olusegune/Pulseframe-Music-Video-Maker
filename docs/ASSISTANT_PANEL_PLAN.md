# Assistant panel: design

Status: **step 1 released in 1.79.0, step 2 released in 1.80.0, step 3 released in 1.81.0 (files are passed to the engine by the path the person chose, so their text never travels on a command line; the model is given a number and a name only; after a file, changes keep waiting for Apply until the conversation is cleared)**, step 4 (pictures) released in 1.82.0; step 5 (security review) is design only. Baseline: Pulseframe 1.78.0. As built, the panel is open on windows 1850 pixels wide or more (below that the top bar would not fit beside it), and the chat is given only the OpenAI and Google keys.

## The goal

One place, always at hand, to say what you want, hand over pictures and notes, and approve what is suggested.

## What exists today

| Part | Where | Keep or change |
|---|---|---|
| Director chat: bounded steps, typed tools, propose by default, renders only as priced requests | `analysis/pulseframe_analysis/directorchat.py` | Keep as the engine |
| The same tools for outside programs such as Claude, with one log and one undo history | `analysis/pulseframe_analysis/agentapi.py` | Keep |
| Chat as a dialog, conversation lost on closing, 1,200 characters, no files | `src/DirectorChat.tsx` | Replace with a panel |
| Suggestions in a separate dialog | `src/AgentSheet.tsx` | Show them in the panel too |
| Models: OpenAI, OpenRouter, Google Gemini, Ollama, LM Studio | `analysis/pulseframe_analysis/llm.py` | Keep |

## What you will see

- A column on the right of the studio. It stays open as you move around, and can be folded to a thin tab. On a narrow window it slides over the screen.
- At the top, **What's next**: one line with one button. It replaces the two notes above the player.
- In the middle, the conversation. A suggestion appears as a card where it was made, with **Apply**, **Not now** and, for a render, its price.
- At the bottom, a message box with **Add file** and drag and drop, and a line naming who will receive the message: for example "Goes to OpenAI" or "Stays on this computer".
- Suggestions from a connected program such as Claude appear in the same column, labelled with their sender. You still type to that program in its own window.

## Files you can drop in

| Accepted | Limit | What happens |
|---|---|---|
| PNG, JPG, WebP pictures | 4 per message, 20 MB each | Checked by content, saved again as a clean picture without camera or location data, under a new name inside the project |
| Text: TXT, MD, LRC | 100 KB each | Read as plain text, cut at a stated length |

Not in the first version: video, audio, PDF, Word files, ZIP packages and web addresses. Songs, scripts and packages keep their own import screens.

Dropping a file sends nothing. Each file shows as a chip, and goes to the AI only when you press Send. A model that cannot see pictures says so before you send.

## What the assistant may do

| Kind | Rule |
|---|---|
| Look at the project | Allowed |
| Free changes | A suggestion you apply. "Make changes straight away" stays a switch, off by default |
| Use a dropped file (set as an asset's picture, create an asset, attach notes) | New tools, **always** a suggestion, even with that switch on. The model names a file by its number, never by a path |
| Renders and paid pictures | **Always** a priced request. Only your Apply, with the existing spend token, queues it |
| Delete, export, settings, keys | No tool exists |

## Security decisions

| Risk | Decision |
|---|---|
| Words inside a file or a picture telling the AI to act | Treated as data. A message that carries a file cannot change anything directly: suggestions only. Cards describe the actual change in the app's own words, not the model's |
| A file that is not what its name says, or is huge | Content check, size and pixel limits before decoding, new random name, nothing kept from the original name in any path |
| Rich text or links in replies | Shown as plain text. No links are opened and nothing is fetched |
| Sending more than you meant | The panel names the recipient. Only your message, the chosen files and what the tools return are sent. Keys and file paths are never sent |
| Keys reaching a process that does not need them | The chat command is currently started with every provider key (`provider_env`). Narrow it to the chosen model's key (`provider_env_only`) as part of step 1 |
| Runaway cost | Existing limits on steps and calls stay; add a per-message size limit and show that paid models cost money |
| Saved conversation holding private text | Kept in the project folder, with **Clear conversation**. Left out of project packages by default |
| Not knowing who did what | The existing agent log, with the attachment's number added |

**Risks that remain:** an AI can misread a picture or a note and suggest the wrong thing, which is why you approve. What you send to a cloud model is handled under that company's terms.

## Build order

Each step is usable on its own and ends with tests.

1. **Dock the chat.** Panel, saved conversation, suggestion cards inline, recipient line, narrower keys.
2. **What's next** moves into the panel and the two notes go.
3. **Text files.**
4. **Pictures**, with the new always-suggest tools.
5. **Security review** of steps 3 and 4 before release.

Tests that must exist: hostile file names and contents change nothing; a message with a file never applies a change directly; no path reaches the model; no render is queued without the token.

## Not in this design

Voice input, the assistant watching videos, and typing to the Claude app from inside Pulseframe.

## Decisions for you

1. **Claude in the panel.** Today the model list has no direct Anthropic option. Recommended: first try a Claude model through OpenRouter, which needs no new code if it works with the chat, and add a direct option later if you want it.
2. **Panel open by default?** Recommended: yes on wide windows, folded on narrow ones.
3. **Save conversations?** Recommended: yes, per project, with Clear.

## Security review of steps 3 and 4 (done)

Offline only: the LLM-feature and file-handling questions walked against the code, `bandit` and `rafter secrets`; no remote `rafter run` (no credits).

| Question | Answer, with where |
|---|---|
| Can words in a file or picture make the AI change something? | No change without Apply. A message with a file is forced to suggestion mode and offered no tool that acts alone (`directorchat.send`); picture tools and `edit_my_film` are always suggestions (`agentapi.ALWAYS_PROPOSE`). Tests: `test_chat_files`, `test_chat_pictures` |
| Can the model name a path? | No. Pictures are numbers; the engine puts in the staged name, which must match `agent/pictures/<32 hex>.png/jpg` (`agentpictures.staged`). A suggestion edited to name another file is refused at Apply |
| Is the file what it claims? | Pictures: content check, 20 MB, 60M pixels, three formats, saved again from pixels. Text: size, UTF-8/16 only, no NUL, control characters removed. A link cannot stand in for another kind of file (real path checked) |
| Does anything reach a model it should not? | Only the message, the chosen files' text, a 1024 px copy of each picture and tool results. No paths, no keys; the chat process is given only the chosen brain's key |
| Does a stored suggestion hold up? | **Fixed in this review:** Apply now checks again that the tool exists and the settings fit its schema, so a damaged or edited `proposals.json` (a project can come from someone else) is refused |
| Do odd tool arguments crash the chat? | **Fixed in this review:** a picture number such as a superscript 2 raised an uncaught error and ended the turn; only ASCII digits are accepted now |
| Money | No picture or file tool spends. Renders keep the spend token and the priced card |
| Left on disk | Staged pictures are removed after the message unless a suggestion waits on them, and swept when the conversation is cleared. Left out of packages and shows |

**Risks that remain:** a model can misread a picture or note and suggest the wrong thing (you approve); what goes to a cloud model is under that company's terms; no remote scan has been run.
