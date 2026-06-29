"""User context endpoints."""

from fastapi import APIRouter, Depends

from app.auth.auth import get_current_app_user, AuthenticatedUser
from app.deps import get_users_repo, get_plan_service
from app.logging.logger import get_logger
from app.repositories.users_repo import UsersRepository
from app.schemas.api import MeResponse
from app.services.plan_service import PlanService
from app.errors import ApiError


logger = get_logger("api.me")

router = APIRouter()


@router.get("/me", response_model=MeResponse)
def get_me(
    user: AuthenticatedUser = Depends(get_current_app_user),
    users_repo: UsersRepository = Depends(get_users_repo),
    plan_service: PlanService = Depends(get_plan_service),
):
    """Return authenticated user context and effective plan."""
    logger.debug(
        "GET /me",
        extra={"context": {"user_id": user.user_id}},
    )
    user_row = users_repo.get_user(user.user_id)
    if not user_row:
        # Should not happen because get_current_app_user ensures the row exists.
        raise ApiError("DB_ERROR", "Database error", 500)
    plan = plan_service.get_effective_plan(user.user_id)
    return MeResponse(
        user_id=user.user_id,
        name=None,
        email=user_row.get("email"),
        effective_plan=plan,
    )
