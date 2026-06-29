"""Request/response schemas for engine HTTP API."""

from typing import Any, Literal

from pydantic import BaseModel


PromptIntent = Literal["GENERIC", "IMAGE", "VIDEO"]


class IntentAnalyzeRequest(BaseModel):
    """Request model for /intent/analyze."""

    prompt: str
    model: str


class IntentAnalyzeResponse(BaseModel):
    """Response model for /intent/analyze."""

    analyzed_intent: PromptIntent
    confidence: float | None = None
    intent_summary: str | None = None
    token_usage: dict[str, Any] | None = None


class QuestionnaireRequest(BaseModel):
    """Request model for /questionnaire/generate."""

    prompt: str
    intent: PromptIntent
    model: str


class QuestionnaireResponse(BaseModel):
    """Response model for /questionnaire/generate."""

    questions: list[dict[str, Any]]
    token_usage: dict[str, Any] | None = None


class OptimizeRequest(BaseModel):
    """Request model for /optimize."""

    original_prompt: str
    intent: PromptIntent
    context: dict[str, Any]
    model: str


class OptimizeResponse(BaseModel):
    """Response model for /optimize."""

    optimized_prompt: str
    metrics: dict[str, Any]
    token_usage: dict[str, Any] | None = None
