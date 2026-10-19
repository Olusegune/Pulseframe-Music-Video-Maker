# 1. Introduction and goals

## 1.1 What PULSEFRAME is

PULSEFRAME turns a song into a directed music video. It listens to the music (tempo, beats, sections, energy, vocals, lyric timing), plans every shot on the beat, renders the shots with AI video and image models the person chooses (in the cloud, or free on their own graphics card through ComfyUI), checks them, and exports one finished film with the song as its soundtrack. It also makes musicals (a *Show*: songs and spoken scenes in acts with one shared cast), sends the film to Premiere Pro or DaVinci Resolve, and can be driven by an AI agent under rules the person controls.

The person stays the director. Nothing is charged to their accounts without a confirmation that shows the price first; their projects stay on their computer.

It is a Windows desktop application (macOS builds are made in CI; Windows is what has been used and tested by hand). It is a single-user, offline-capable program that calls outward to AI services only when the person confirms.

## 1.2 Essential functional requirements

The promises made to the user are written as numbered requirements in [ACCEPTANCE.md](../ACCEPTANCE.md) (REQ-01 to REQ-19), each traced to the tests that prove it. In short:

| Capability | What the person gets | Where it lives |
|---|---|---|
| Understand the song | tempo, beats, sections, energy, vocals, timed lyrics | `analysis/pulseframe_analysis/analyze.py` |
| Direct | creative directions, a treatment, a shot list on the beat; or follow the person's own script; or plan a whole production from the song (*Create from song*) | `director.py`, `producer_plan.py`, `llm.py` |
| Render | each shot as a keyframe picture and a video, on fal.ai, Kie.ai, Google or free on ComfyUI, in five cost modes | `render.py`, `router.py`, `routing.py`, `comfy.py` |
| Review | pick keyframes, compare takes, find problems before they are paid for | `supervisor.py`, `integrity.py`, `checkup.py` |
| Assemble and check | a film as long as the song, with layers, captions and transitions, and eight automatic checks of the result | `export.py`, `export_validate.py`, `guardian.py`, `overlays.py` |
| Shows | acts of songs and spoken scenes, voiced per character | `show.py`, `voices.py` |
| Hand over | one import file for Premiere Pro or DaVinci Resolve; one `.pulse` file for the whole project | `editor_export.py`, `packer.py` |
| Be driven by an agent | the same engine through typed tools; suggestions only until the person applies them | `agentapi.py` |

## 1.3 Quality goals

The five that decide design questions, in order. When two of them pull against each other, the earlier one wins.

| # | Goal | What it means here |
|---|---|---|
| 1 | **Trust with money** | No paid call is made until the person has seen the price and confirmed it; no billable call is ever repeated without them; spend is shown against a budget. (REQ-02, REQ-09) |
| 2 | **The person's work is safe** | A crash, a power cut or a bad render never loses or replaces what the person chose: files are written whole or not at all, renders are kept as versions, clean-up goes to a trash, backups exist. (REQ-03, REQ-05, REQ-14) |
| 3 | **A film that matches the plan** | The result is as long as the song, in step with it, and checked against the plan before the person is told it is done. (REQ-04, REQ-06, REQ-08) |
| 4 | **Understandable by a non-technical filmmaker** | One path from song to film with the next step always visible; plain sentences instead of technical errors; advanced controls out of the way until wanted. (REQ-07, REQ-09; section 8.6) |
| 5 | **Private and local first** | Projects and keys stay on the computer (keys in the operating system's credential store); media is sent only to the service the person chose, only when they confirmed. |

Accessibility (keyboard use, names for screen readers, contrast) is a requirement of goal 4 and is checked automatically on every screen (section 10).

## 1.4 Stakeholders

| Who | What they expect |
|---|---|
| **Independent musician or filmmaker** (the main user) | a finished video without learning many tools; control over what is made and spent |
| **AI filmmaker / power user** | every model parameter reachable (Director Mode), consistent characters, exportable to an editor |
| **Label, manager or agency** (later) | reliability, rights clarity, repeatable results |
| **AI agent** acting for the person | typed tools, no hidden side effects, no spending |
| **The developer** (and later a team) | code that can be changed without fear: tests, documentation, a build that runs on every push |
| **AI service providers** (fal.ai, Kie.ai, Google, OpenAI, OpenRouter, ElevenLabs, ComfyUI) | their terms respected; their keys never exposed |
