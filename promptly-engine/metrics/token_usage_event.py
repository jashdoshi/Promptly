from pydantic import BaseModel, Field
from datetime import datetime
from typing import Literal


class TokenUsageEvent(BaseModel):
    """
    Immutable record of token usage for a single LLM call.
    """

    stage: Literal[
        "intent_analysis",
        "questionnaire",
        "prompt_optimization",
    ] = Field(
        description="Pipeline stage that triggered the LLM call"
    )

    model: str = Field(
        description="LLM model used for this call"
    )

    prompt_tokens: int = Field(
        description="Number of prompt tokens consumed"
    )

    completion_tokens: int = Field(
        description="Number of completion tokens generated"
    )

    total_tokens: int = Field(
        description="Total tokens consumed (prompt + completion)"
    )

    timestamp: datetime = Field(
        default_factory=datetime.utcnow,
        description="UTC timestamp when the call completed"
    )
