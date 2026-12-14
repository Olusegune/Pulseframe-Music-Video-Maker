# 10. Quality requirements

## 10.1 Quality tree

```mermaid
mindmap
  root((Quality))
    Trust with money
      No spend unseen
      No repeat of a billable call
      Budget and mode honoured
    Work is safe
      Atomic writes
      Versions, trash, backups, undo
    Result matches the plan
      Length and sync
      Eight export checks
    Understandable
      One path
      Plain words
      Accessible
    Private and local
      Keys in the OS store
      Offline for everything free
    Maintainable
      Layered tests
      Documented
      Fast feedback
```

## 10.2 Quality scenarios

Each is a concrete situation, what must happen, and how that is checked. "Target" means we have a number but do not measure it yet.

| # | Scenario | Required response | How it is checked |
|---|---|---|---|
| Q1 | The person presses *Render* | the price and its source are shown first; nothing is sent until they confirm; a blank-prompt or locked shot is never sent | REQ-02 (`test_acceptance.py`), `analysis/tests/test_routing.py`, `analysis/tests/test_render_queue.py` |
| Q2 | The app or computer stops while a job is being sent | on reopening, the job is marked *may have been submitted* and the person is asked; nothing is sent again by itself | `analysis/tests/test_render.py`, `analysis/tests/test_render_claim.py` |
| Q2b | A large video is slow or fails to upload before its render is sent | it is streamed with progress shown in the queue, tried three times, then fails saying nothing was charged; a render cancelled meanwhile is never sent | `analysis/tests/test_upload.py` |
| Q3 | The project is in Local First mode, or over its budget | the batch is refused with a plain sentence and nothing is sent or charged | `analysis/tests/test_routing.py` |
| Q4 | A write is interrupted | the previous file is intact; there is never a half-written plan | the write-then-rename helper; `analysis/tests/test_projectlock.py` for concurrent writers |
| Q5 | A new render finishes for a shot the person already chose a take for | it is kept as another version; the chosen take is unchanged | REQ-03 |
| Q6 | The person clears up files | they go to a trash inside the project; only emptying it deletes | REQ-05 |
| Q7 | The person exports | the film is as long as the song; the eight checks pass or say what is wrong; a file with the chosen name is never overwritten | REQ-04, REQ-06, `analysis/tests/test_export_validate.py`, `analysis/tests/test_export_output.py` |
| Q8 | A name or file arrives from outside (a shot id from an AI, an imported package, a typed file name) | it never becomes a path outside the project or the chosen folder | `analysis/tests/test_security.py`, `analysis/tests/test_export_output.py` |
| Q9 | Something cannot be done | one plain sentence; a program fault never shows raw technical text | REQ-07, `src/__tests__/errors.test.ts`, `src/__tests__/component/errorboundary.dom.test.tsx` |
| Q10 | A person uses only the keyboard | every control is reachable and named; a dialog takes focus, keeps Tab inside, closes on Escape and returns focus | `src/__tests__/component/sheet.dom.test.tsx`, `e2e/dialogs.spec.ts` |
| Q11 | Any screen is scanned for accessibility | no serious or critical WCAG 2.1 A/AA violation | `e2e/a11y.spec.ts` (Home, Studio, menus, Settings tabs, Export, wizard, 1100 px) |
| Q12 | The window is at its narrowest supported size (1100 px) | the Studio's top bar does not run over | `e2e/studio.spec.ts` |
| Q13 | An agent is connected | it can look and propose; a render it asks for waits for the person's Apply with its price; over HTTP it cannot change anything | `analysis/tests/test_agentapi.py`, `analysis/tests/test_agent_http.py` |
| Q14 | A new person opens the app for the first time | one clear way in (Create from song or New project), a free sample, and a first screen that loads about 300 KB of code | `e2e/home.spec.ts`; **target:** a first-time user reaches an approved keyframe in under 15 minutes without help (not measured; needs watching real people) |
| Q15 | A developer changes the code | the checks that matter run on every push in parallel jobs; the whole suite finishes in about ten minutes | `.github/workflows/build.yml`, `analysis/tests/test_ci_workflow.py` |
| Q16 | A whole song becomes a finished film | the full journey passes with the paid services stood in for | `analysis/tests/test_e2e_journey.py` |

## 10.3 What is not yet measured

- Start-up time of the installed program (the splash hides it; the first paint is small, but it is not timed in CI).
- Memory and disk use over a long session and a large project.
- Render reliability across providers in real use (the engine records a history per provider; nobody aggregates it).
- Usability with real first-time users (Q14's target).
