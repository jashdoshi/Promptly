from typing import List
from pydantic import BaseModel, Field

from models.engine_types import PromptDomain
from models.answer_models import QuestionAnswer


class PromptContext(BaseModel):
    """
    Structured context produced by Day 3.

    This object is:
    - deterministic
    - serializable
    - reusable
    - versionable
    """

    context_version: str = Field(
        default="1.0",
        description="Schema version for PromptContext"
    )

    engine_version: str = Field(
        default="v2",
        description="Engine version that produced this context"
    )

    original_prompt: str = Field(
        description="Raw user prompt"
    )

    domain: PromptDomain = Field(
        description="Prompt domain inferred during intent analysis"
    )

    intent_summary: str = Field(
        description="Short intent summary from Day 1"
    )

    answers: List[QuestionAnswer] = Field(
        default_factory=list,
        description="Normalized answers to clarification questions"
    )
