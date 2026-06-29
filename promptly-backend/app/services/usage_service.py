"""Usage enforcement and usage-event recording."""

from datetime import datetime, timezone

from app.errors import ApiError
from app.logging.logger import get_logger
from app.repositories.usage_repo import UsageRepository


logger = get_logger("usage_service")


def _month_start_utc_iso() -> str:
    """Return ISO timestamp for the start of current UTC month."""
    now = datetime.now(timezone.utc)
    month_start = datetime(
        year=now.year, month=now.month, day=1, tzinfo=timezone.utc
    )
    return month_start.isoformat()


class UsageService:
    """Service for usage checks and events."""

    def __init__(self, usage_repo: UsageRepository):
        """Create service with a usage repository."""
        self.usage_repo = usage_repo

    def get_monthly_usage(self, user_id: str) -> int:
        """Return monthly usage count for a user."""
        month_start = _month_start_utc_iso()
        return self.usage_repo.get_monthly_prompt_usage(
            user_id, month_start
        )

    def enforce_monthly_quota(
        self, user_id: str, max_prompts_per_month: int | None
    ) -> None:
        """Raise if user exceeds monthly quota."""
        if max_prompts_per_month is None:
            logger.debug(
                "No monthly quota enforced",
                extra={"context": {"user_id": user_id}},
            )
            return
        used = self.get_monthly_usage(user_id)
        logger.debug(
            "Monthly usage check",
            extra={
                "context": {
                    "user_id": user_id,
                    "used": used,
                    "limit": max_prompts_per_month,
                }
            },
        )
        if used >= max_prompts_per_month:
            raise ApiError(
                "UPGRADE_REQUIRED",
                "Monthly usage limit reached",
                status_code=402,
            )

    def record_optimization_usage(self, user_id: str, session_id: str) -> None:
        """Record a PROMPT_OPTIMIZED usage event."""
        self.usage_repo.insert_usage_event(user_id, session_id)

    def get_saved_session_count(self, user_id: str) -> int:
        """Return number of saved sessions for a user."""
        return self.usage_repo.get_saved_session_count(user_id)

    def get_oldest_saved_session(self, user_id: str) -> str | None:
        """Return oldest saved session ID for a user."""
        return self.usage_repo.get_oldest_saved_session(user_id)
