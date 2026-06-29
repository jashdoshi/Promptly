"""Plan resolution and entitlement logic."""

from app.errors import ApiError
from app.logging.logger import get_logger
from app.repositories.plan_repo import PlanRepository


logger = get_logger("plan_service")


class PlanService:
    """Service for effective plan, entitlements, and model routing."""

    def __init__(self, plan_repo: PlanRepository):
        """Create service with a plan repository."""
        self.plan_repo = plan_repo

    def get_effective_plan(self, user_id: str) -> str:
        """Return the effective plan for a user or raise."""
        plan = self.plan_repo.get_effective_plan(user_id)
        if not plan:
            raise ApiError(
                "NOT_FOUND",
                "User not found",
                status_code=404,
            )
        logger.debug(
            "Resolved effective plan",
            extra={"context": {"user_id": user_id, "plan": plan}},
        )
        return plan

    def get_entitlement(self, plan: str, key: str):
        """Return a raw entitlement value for a plan."""
        value = self.plan_repo.get_plan_entitlement(plan, key)
        logger.debug(
            "Resolved entitlement",
            extra={
                "context": {
                    "plan": plan,
                    "key": key,
                    "value": value,
                }
            },
        )
        return value

    def get_model_for_step(self, plan: str, engine_step: str) -> str:
        """Resolve the model name for a plan and engine step."""
        model = self.plan_repo.get_model_for_step(plan, engine_step)
        if not model:
            raise ApiError(
                "CONFIG_ERROR",
                "Model routing misconfigured",
                status_code=500,
            )
        logger.debug(
            "Resolved model",
            extra={
                "context": {
                    "plan": plan,
                    "engine_step": engine_step,
                    "model": model,
                }
            },
        )
        return model
