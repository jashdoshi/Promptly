from enum import Enum
from pydantic import BaseModel, Field


class PromptDomain(str, Enum):
    generic = "generic"
    image = "image"
    video = "video"


class IntentAnalysisResult(BaseModel):
    domain: PromptDomain = Field(
        description="Which prompt domain best fits the user's intent"
    )
    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description="Confidence in the domain classification"
    )
    intent_summary: str = Field(
        description="Short human-readable summary of user intent"
    )
