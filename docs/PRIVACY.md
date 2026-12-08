# Privacy: what leaves your computer

PULSEFRAME has no account, no server of its own and no usage tracking. Your projects are folders on your computer. Your API keys are kept in Windows Credential Manager or macOS Keychain.

| When | What is sent | To whom |
|---|---|---|
| You confirm a render | The prompt, and the pictures, audio or video that render uses | The provider you chose: fal.ai, Kie.ai or Google. ComfyUI runs on your own computer |
| You use an AI feature (planning, directing, review, Ask the director, Watch my film) | The text, lyrics, script, pictures or film excerpt that feature needs | The AI service you set up: OpenAI, Google, OpenRouter, or a model on your computer |
| You make voices or a song | The lines or lyrics, and the voice or style chosen | The provider you chose, such as ElevenLabs |
| Model lists, prices and account checks | A request signed with your key; no project material | The provider concerned |
| First-run setup, and features that need an extra model | A download request; no project material | python.org, GitHub, the Python package index, PyTorch, Hugging Face; ComfyUI's releases if you ask it to install ComfyUI |
| Update check (once a day, which you can switch off in Settings, and when you press the button) | The app's version | GitHub |

Each service sees your internet address and handles what it receives under its own terms, which you agreed to with your account. Check them before sending material that is private or that belongs to someone else.

If you connect an AI agent to a project (see AGENTS.md), what the agent reads goes wherever that agent runs.

## Reporting a problem

Open an issue at <https://github.com/Olusegune/Pulseframe-Music-Video-Maker/issues>. The page is public: do not post API keys, private songs or pictures of people.
