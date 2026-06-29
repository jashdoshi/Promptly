from typing import Optional
from pydantic import BaseModel, Field

from models.engine_types import PromptDomain
from metrics.engine_metrics import EngineMetrics


class OptimizedPrompt(BaseModel):
    """
    Output of Day 4 prompt optimization.

    This object represents the final authored prompt produced by the engine,
    along with optional observational metrics describing how the prompt was generated.
    """

    prompt_text: str = Field(
        description="Final optimized prompt text"
    )

    domain: PromptDomain = Field(
        description="Prompt domain"
    )

    optimizer_version: str = Field(
        default="v1",
        description="Version of the prompt optimizer"
    )

    context_version: str = Field(
        description="Context schema version used"
    )

    engine_version: str = Field(
        description="Engine version"
    )

    metrics: Optional[EngineMetrics] = Field(
        default=None,
        description=(
            "Optional engine metrics captured during optimization. "
            "Metrics are observational only and do not affect prompt generation."
        )
    )
