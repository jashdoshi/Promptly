"""Plan and entitlement endpoints."""

from fastapi import APIRouter, Depends

from app.auth.auth import get_current_app_user, AuthenticatedUser
from app.deps import get_plan_service
from app.logging.logger import get_logger
from app.schemas.api import PlanResponse
from app.services.plan_service import PlanService


logger = get_logger("api.plan")

router = APIRouter()


@router.get("/plan", response_model=PlanResponse)
def get_plan(
    user: AuthenticatedUser = Depends(get_current_app_user),
    plan_service: PlanService = Depends(get_plan_service),
):
    """Return effective plan and entitlements."""
    logger.debug(
        "GET /plan",
        extra={"context": {"user_id": user.user_id}},
    )
    plan = plan_service.get_effective_plan(user.user_id)
    max_prompts = plan_service.get_entitlement(
        plan, "max_prompts_per_month"
    )
    max_saved = plan_service.get_entitlement(
        plan, "max_saved_prompts"
    )
    entitlements = {
        "max_prompts_per_month": max_prompts,
        "max_saved_prompts": max_saved,
    }
    return PlanResponse(effective_plan=plan, entitlements=entitlements)
