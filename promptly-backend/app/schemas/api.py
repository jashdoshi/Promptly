"""Pydantic models for API request/response shapes."""

from typing import Any, Literal

from pydantic import BaseModel, Field


PromptIntent = Literal["GENERIC", "IMAGE", "VIDEO"]
SessionState = Literal[
    "CREATED",
    "INTENT_ANALYZED",
    "QUESTIONNAIRE_READY",
    "QUESTIONNAIRE_COMPLETED",
    "OPTIMIZED_V1",
    "COMPLETED",
    "DELETED",
]


class MeResponse(BaseModel):
    """Response model for GET /me."""
    user_id: str
    name: str | None
    email: str | None
    effective_plan: Literal["FREE", "PAID"]


class CreateSessionRequest(BaseModel):
    """Request model for POST /sessions."""
    original_prompt: str
    user_intent: PromptIntent
    use_auto_intent: bool


class CreateSessionResponse(BaseModel):
    """Response model for POST /sessions."""
    session_id: str


class SessionListItem(BaseModel):
    """List item model for GET /sessions."""
    session_id: str
    name: str | None
    state: SessionState
    created_at: str
    saved_at: str | None
    pinned_at: str | None = None


class SessionDetailResponse(BaseModel):
    """Response model for GET /sessions/{session_id}."""
    session_id: str
    name: str | None
    state: SessionState
    original_prompt: str
    intent: dict
    questions: Any | None
    answers: Any | None
    created_at: str


class SetNameRequest(BaseModel):
    """Request model for POST /sessions/{session_id}/name."""
    name: str = Field(min_length=1, max_length=80)


class SetIntentRequest(BaseModel):
    """Request model for PATCH /sessions/{session_id}/intent."""
    user_intent: PromptIntent


class AnalyzeResponse(BaseModel):
    """Response model for POST /sessions/{session_id}/analyze."""
    analyzed_intent: PromptIntent


class QuestionnaireResponse(BaseModel):
    """Response model for POST /sessions/{session_id}/questionnaire."""
    questions: Any


class AnswersRequest(BaseModel):
    """Request model for POST /sessions/{session_id}/answers."""
    answers: Any


class OptimizeResponse(BaseModel):
    """Response model for POST /sessions/{session_id}/optimize."""
    optimized_prompt: str
    metrics: dict


class RatingRequest(BaseModel):
    """Request model for POST /sessions/{session_id}/rating."""
    rating: int
    feedback: str | None = None


class ResultResponse(BaseModel):
    """Response model for GET /sessions/{session_id}/result."""
    optimized_prompt: str
    metrics: dict


class UsageResponse(BaseModel):
    """Response model for GET /usage."""
    current_month: dict


class PlanResponse(BaseModel):
    """Response model for GET /plan."""
    effective_plan: Literal["FREE", "PAID"]
    entitlements: dict
