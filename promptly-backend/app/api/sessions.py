"""Session CRUD and result endpoints."""

from fastapi import APIRouter, Depends, Query

from app.auth.auth import get_current_app_user, AuthenticatedUser
from app.deps import get_session_service, get_config
from app.logging.logger import get_logger
from app.errors import ApiError
from app.schemas.api import (
    CreateSessionRequest,
    CreateSessionResponse,
    SessionListItem,
    SessionDetailResponse,
    SetIntentRequest,
    SetNameRequest,
    ResultResponse,
)
from app.services.session_service import SessionService


logger = get_logger("api.sessions")

router = APIRouter(prefix="/sessions")


@router.post("", response_model=CreateSessionResponse, status_code=201)
def create_session(
    body: CreateSessionRequest,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Create a new session."""
    logger.debug(
        "POST /sessions",
        extra={"context": {"user_id": user.user_id}},
    )
    session_id = service.create_session(
        user.user_id,
        body.original_prompt,
        body.user_intent,
        body.use_auto_intent,
    )
    return CreateSessionResponse(session_id=session_id)


@router.get("", response_model=list[SessionListItem])
def list_sessions(
    state: str | None = Query(default=None),
    include_deleted: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """List sessions for the authenticated user."""
    logger.debug(
        "GET /sessions",
        extra={
            "context": {
                "user_id": user.user_id,
                "state": state,
                "include_deleted": include_deleted,
            }
        },
    )
    sessions = service.list_sessions(
        user.user_id, state, include_deleted
    )
    return [
        SessionListItem(
            session_id=s["id"],
            name=s.get("name"),
            state=s["session_state"],
            created_at=s["created_at"],
            saved_at=s.get("saved_at"),
            pinned_at=s.get("pinned_at"),
        )
        for s in sessions
    ]


@router.get("/{session_id}", response_model=SessionDetailResponse)
def get_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Fetch full session details."""
    logger.debug(
        "GET /sessions/{session_id}",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    detail = service.get_session_detail(user.user_id, session_id)
    session = detail["session"]
    return SessionDetailResponse(
        session_id=session["id"],
        name=session.get("name"),
        state=session["session_state"],
        original_prompt=session["original_prompt"],
        intent={
            "user_selected": session["user_selected_intent"],
            "analyzed": detail["analyzed_intent"],
            "intent_summary": detail.get("intent_summary"),
            "confidence": detail.get("confidence"),
        },
        questions=detail["questions"],
        answers=detail["answers"],
        created_at=session["created_at"],
    )


@router.delete("/{session_id}", status_code=204)
def delete_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Delete a session (hard or soft based on state)."""
    logger.debug(
        "DELETE /sessions/{session_id}",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    service.delete_session(user.user_id, session_id)
    return None


@router.post("/{session_id}/name", status_code=204)
def set_session_name(
    session_id: str,
    body: SetNameRequest,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
    config=Depends(get_config),
):
    """Set session name once when allowed."""
    logger.debug(
        "POST /sessions/{session_id}/name",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    if not config.allow_direct_session_name_write:
        raise ApiError("FORBIDDEN", "Direct name write disabled", 403)
    service.set_session_name(user.user_id, session_id, body.name)
    return None


@router.patch("/{session_id}/name", status_code=204)
def rename_session(
    session_id: str,
    body: SetNameRequest,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Rename a session (user-initiated)."""
    logger.debug(
        "PATCH /sessions/{session_id}/name",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    service.rename_session(user.user_id, session_id, body.name)
    return None


@router.patch("/{session_id}/intent", status_code=204)
def set_session_intent(
    session_id: str,
    body: SetIntentRequest,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Update selected intent before questionnaire generation starts."""
    logger.debug(
        "PATCH /sessions/{session_id}/intent",
        extra={
            "context": {
                "user_id": user.user_id,
                "session_id": session_id,
            }
        },
    )
    service.set_session_intent(user.user_id, session_id, body.user_intent)
    return None


@router.post("/{session_id}/pin", status_code=204)
def pin_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Pin a session (max 3 pinned sessions per user)."""
    logger.debug(
        "POST /sessions/{session_id}/pin",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    service.pin_session(user.user_id, session_id)
    return None


@router.delete("/{session_id}/pin", status_code=204)
def unpin_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Unpin a session (sets pinned_at to NULL)."""
    logger.debug(
        "DELETE /sessions/{session_id}/pin",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    service.unpin_session(user.user_id, session_id)
    return None


@router.get("/{session_id}/result", response_model=ResultResponse)
def get_result(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_app_user),
    service: SessionService = Depends(get_session_service),
):
    """Return optimized prompt and metrics for a session."""
    logger.debug(
        "GET /sessions/{session_id}/result",
        extra={
            "context": {"user_id": user.user_id, "session_id": session_id}
        },
    )
    result = service.get_result(user.user_id, session_id)
    return ResultResponse(**result)
