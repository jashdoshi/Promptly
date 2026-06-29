"""Engine pipeline endpoints."""

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.auth.auth import get_current_app_user, AuthenticatedUser
from app.deps import get_session_service
from app.logging.logger import get_logger
from app.schemas.api import (
    AnalyzeResponse,
    QuestionnaireResponse,
    AnswersRequest,
    OptimizeResponse,
    RatingRequest,
)
from app.services.session_service import SessionService


logger = get_logger("api.engine")

router = APIRouter(prefix="/engine")


@router.post("/{session_id}/analyze", response_model=AnalyzeResponse)
def analyze_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Run intent analysis for a session."""
    logger.debug(
        "POST /engine/{session_id}/analyze",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    analyzed_intent = service.analyze_intent(user.user_id, session_id)
    return AnalyzeResponse(analyzed_intent=analyzed_intent)


@router.post(
    "/{session_id}/questionnaire", response_model=QuestionnaireResponse
)
def generate_questionnaire(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Generate clarification questions for a session."""
    logger.debug(
        "POST /engine/{session_id}/questionnaire",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    questions = service.generate_questionnaire(user.user_id, session_id)
    return QuestionnaireResponse(questions=questions)


@router.post("/{session_id}/answers", status_code=204)
def submit_answers(
    session_id: str,
    body: AnswersRequest,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Submit answers and build context."""
    logger.debug(
        "POST /engine/{session_id}/answers",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    service.submit_answers(user.user_id, session_id, body.answers)
    return None


@router.post("/{session_id}/optimize", response_model=OptimizeResponse)
def optimize(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Run prompt optimization for a session."""
    logger.debug(
        "POST /engine/{session_id}/optimize",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    optimized_prompt, metrics = service.optimize(
        user.user_id, session_id
    )
    return OptimizeResponse(
        optimized_prompt=optimized_prompt,
        metrics=metrics,
    )


@router.post("/{session_id}/optimize/stream")
def optimize_stream(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Run prompt optimization for a session and stream the optimized prompt as SSE."""
    logger.debug(
        "POST /engine/{session_id}/optimize/stream",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    generator = service.optimize_stream(user.user_id, session_id)
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            # Helps avoid buffering in some reverse proxies.
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/{session_id}/rating", status_code=204)
def rate_session(
    session_id: str,
    body: RatingRequest,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Submit rating and feedback for a session."""
    logger.debug(
        "POST /engine/{session_id}/rating",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    service.rate_session(
        user.user_id, session_id, body.rating, body.feedback
    )
    return None
