from typing import List
from metrics.token_usage_event import TokenUsageEvent


class SessionTokenAggregator:
    """
    In-memory accumulator of token usage events for a single session.

    - Append-only
    - Order-preserving
    - No persistence logic
    """

    def __init__(self):
        self._events: List[TokenUsageEvent] = []

    def add(self, event: TokenUsageEvent) -> None:
        self._events.append(event)

    def all_events(self) -> List[TokenUsageEvent]:
        return list(self._events)

    def total_tokens(self) -> int:
        return sum(e.total_tokens for e in self._events)

    def tokens_by_stage(self) -> dict[str, int]:
        breakdown: dict[str, int] = {}
        for e in self._events:
            breakdown[e.stage] = breakdown.get(e.stage, 0) + e.total_tokens
        return breakdown

    def tokens_by_model(self) -> dict[str, int]:
        breakdown: dict[str, int] = {}
        for e in self._events:
            breakdown[e.model] = breakdown.get(e.model, 0) + e.total_tokens
        return breakdown
