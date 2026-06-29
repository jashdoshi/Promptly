"""Usage and quota endpoints."""

from fastapi import APIRouter, Depends

from app.auth.auth import get_current_app_user, AuthenticatedUser
from app.deps import get_plan_service, get_usage_service
from app.logging.logger import get_logger
from app.schemas.api import UsageResponse
from app.services.plan_service import PlanService
from app.services.usage_service import UsageService


logger = get_logger("api.usage")

router = APIRouter()


def _entitlement_as_int(value) -> int | None:
    """Best-effort conversion of entitlement values to int."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return int(value)
    if isinstance(value, str):
        try:
            return int(value)
        except ValueError:
            return None
    if isinstance(value, dict) and "value" in value:
        try:
            return int(value["value"])
        except Exception:
            return None
    return None


@router.get("/usage", response_model=UsageResponse)
def get_usage(
    user: AuthenticatedUser = Depends(get_current_app_user),
    usage_service: UsageService = Depends(get_usage_service),
    plan_service: PlanService = Depends(get_plan_service),
):
    """Return current month usage counters and limits."""
    logger.debug(
        "GET /usage",
        extra={"context": {"user_id": user.user_id}},
    )
    plan = plan_service.get_effective_plan(user.user_id)
    max_prompts = plan_service.get_entitlement(
        plan, "max_prompts_per_month"
    )
    max_prompts_value = _entitlement_as_int(max_prompts)
    used = usage_service.get_monthly_usage(user.user_id)
    if max_prompts_value is None:
        limit = None
        remaining = None
    else:
        limit = max_prompts_value
        remaining = max(limit - used, 0)
    return UsageResponse(
        current_month={
            "used": used,
            "limit": limit,
            "remaining": remaining,
        }
    )
