"""Repository for plan and model routing RPC calls."""

from app.repositories.base import unwrap_result
from app.logging.logger import get_logger


logger = get_logger("plan_repo")


class PlanRepository:
    """Supabase access for plan resolution and entitlements."""

    def __init__(self, client):
        """Create repository with a Supabase client."""
        self.client = client

    def get_effective_plan(self, user_id: str) -> str | None:
        """Return effective plan for a user via RPC."""
        logger.debug(
            "RPC get_effective_plan",
            extra={"context": {"user_id": user_id}},
        )
        result = self.client.rpc(
            "get_effective_plan", {"p_user_id": user_id}
        ).execute()
        data = unwrap_result(result, "get_effective_plan")
        return data

    def get_plan_entitlement(
        self, plan: str, key: str
    ):
        """Return raw entitlement value via RPC."""
        logger.debug(
            "RPC get_plan_entitlement",
            extra={"context": {"plan": plan, "key": key}},
        )
        result = self.client.rpc(
            "get_plan_entitlement",
            {"p_plan": plan, "p_entitlement_key": key},
        ).execute()
        data = unwrap_result(result, "get_plan_entitlement")
        return data

    def get_model_for_step(
        self, plan: str, engine_step: str
    ) -> str | None:
        """Return model name for a plan and step via RPC."""
        logger.debug(
            "RPC get_model_for_step",
            extra={"context": {"plan": plan, "engine_step": engine_step}},
        )
        result = self.client.rpc(
            "get_model_for_step",
            {"p_plan": plan, "p_engine_step": engine_step},
        ).execute()
        data = unwrap_result(result, "get_model_for_step")
        return data
