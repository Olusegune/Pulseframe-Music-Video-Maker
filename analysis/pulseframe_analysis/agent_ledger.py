"""Agent tools for the production agreement and the budget (registered by agentapi.py). Read-only, plus one proposal: terms are only ever PROPOSED by an agent, and only the filmmaker signs.
Nothing here reserves, queues, renders or charges."""
from __future__ import annotations


def register(tool, ToolError) -> None:
    from . import ledger

    def go(fn, *a, **k):
        try:
            return fn(*a, **k)
        except SystemExit as e:
            raise ToolError(str(e)) from None

    @tool("get_production_agreement", "The production agreement: the cap, the most one batch may cost, retries per shot, allowed services and kinds of work, the margin on estimates, where it must stop and ask, and whether the filmmaker has signed it.")
    def _get(d, a):
        s = go(ledger.status, d)
        return {"agreement": s["agreement"], "binding": s["binding"]}

    @tool("get_budget_room", "How much of the cap is left: charged so far, committed (spent, queued or being sent), held for other work, uncertain reservations, and the room. Free; changes nothing.")
    def _room(d, a):
        s = go(ledger.status, d)
        return {k: s[k] for k in ("charged_usd", "committed_usd", "held_usd", "room_usd", "binding")} | {"uncertain": len(s["uncertain"]), "open_reservations": len(s["open"])}

    @tool("get_production_status", "The supervised production run: its status, the steps (planned, awaiting approval, queued, done, escalated, uncertain), the batch waiting for the filmmaker, what needs a person, whether the plan is stale, and the money. Changes nothing.")
    def _run(d, a):
        from . import controller
        return go(controller.status, d)

    @tool("propose_agreement_terms", "Propose terms for the production agreement. Never binding: it only drafts them, and the filmmaker must read and sign (the agent cannot sign).",
          {"cap_usd": {"type": "number", "minimum": 1, "maximum": 500}, "batch_max_usd": {"type": "number", "minimum": 0.5, "maximum": 500}, "retry_limit": {"type": "integer", "minimum": 0, "maximum": 5},
           "providers": {"type": "array", "items": {"type": "string", "enum": list(ledger.PROVIDERS)}, "maxItems": 4}, "kinds": {"type": "array", "items": {"type": "string", "enum": list(ledger.KINDS)}, "maxItems": 3},
           "margin": {"type": "number", "minimum": 1, "maximum": 2}, "checkpoints": {"type": "array", "items": {"type": "string", "enum": list(ledger.CHECKPOINTS)}, "maxItems": 3},
           "reason": {"type": "string"}}, tier="write")
    def _prop(d, a):
        return go(ledger.set_terms, d, "agent", **{k: v for k, v in a.items() if k != "reason"})
