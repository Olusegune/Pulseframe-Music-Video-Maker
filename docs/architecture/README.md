# PULSEFRAME architecture documentation (arc42)

This is the architecture of PULSEFRAME as it is built (version 1.53), written to the [arc42](https://arc42.org) template: twelve short sections, each answering one question about the system. It describes what the code does today. Where the original plan ([PLAN.md](../PLAN.md)) was changed on the way, the difference is recorded in section 2 and as a decision in section 9.

| # | Section | The question it answers |
|---|---|---|
| 1 | [Introduction and goals](01-introduction-and-goals.md) | What is it for, who uses it, and what matters most? |
| 2 | [Constraints](02-constraints.md) | What may we not change? |
| 3 | [Context and scope](03-context-and-scope.md) | What is inside, what is outside, and what does it talk to? |
| 4 | [Solution strategy](04-solution-strategy.md) | The few big ideas that shape everything else |
| 5 | [Building block view](05-building-blocks.md) | What are the parts, and what does each do? |
| 6 | [Runtime view](06-runtime-view.md) | How do the parts work together in the important situations? |
| 7 | [Deployment view](07-deployment-view.md) | Where does it run, and how does it get there? |
| 8 | [Cross-cutting concepts](08-crosscutting-concepts.md) | Rules that apply everywhere |
| 9 | [Architecture decisions](09-decisions.md) | Why is it this way? |
| 10 | [Quality requirements](10-quality-requirements.md) | How good must it be, and how do we know? |
| 11 | [Risks and technical debt](11-risks-and-debt.md) | What could hurt us, and what is untidy? |
| 12 | [Glossary](12-glossary.md) | What the words mean |

Related documents: the user guide [GETTING_STARTED.md](../GETTING_STARTED.md), the user-level requirements [ACCEPTANCE.md](../ACCEPTANCE.md), how the project is tested [TESTING.md](../TESTING.md), the security review [SECURITY_REVIEW.md](../SECURITY_REVIEW.md), how to set up a machine [SETUP.md](../../SETUP.md), and the review behind the 1.53 releases [MARKET_READY_AUDIT_2026-10-19.md](../MARKET_READY_AUDIT_2026-10-19.md).

## Keeping it true

- Diagrams are Mermaid text inside the Markdown: edit them as text. GitHub, VS Code (with a Markdown preview extension) and most viewers draw them.
- A test (`analysis/tests/test_architecture_docs.py`) checks that these twelve files exist, that every relative link works, that every Mermaid block is one of the diagram kinds used here, and that every source path written in `code font` (for example `src-tauri/src/lib.rs`) still exists. If you move a file, the test says which sentence to fix.
- When a decision changes, add a new entry to section 9 (do not rewrite the old one) and change the sections it touches.
- Numbers (file sizes, test counts) are as of the 1.53.4 review and will drift; they are there to show scale, not as promises.
