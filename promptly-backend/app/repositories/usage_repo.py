"""Repository for usage and quota-related RPC calls."""

from datetime import datetime, timezone
from uuid import uuid4

from app.repositories.base import unwrap_result
from app.logging.logger import get_logger


logger = get_logger("usage_repo")


def _utc_now_iso() -> str:
    """Return current UTC timestamp as ISO string."""
    return datetime.now(timezone.utc).isoformat()


class UsageRepository:
    """Supabase access for usage events and RPCs."""

    def __init__(self, client):
        """Create repository with a Supabase client."""
        self.client = client

    def get_monthly_prompt_usage(
        self, user_id: str, month_start_iso: str
    ) -> int:
        """Return monthly usage count via RPC."""
        logger.debug(
            "RPC get_monthly_prompt_usage",
            extra={"context": {"user_id": user_id, "month_start": month_start_iso}},
        )
        result = self.client.rpc(
            "get_monthly_prompt_usage",
            {"p_user_id": user_id, "p_month_start": month_start_iso},
        ).execute()
        data = unwrap_result(result, "get_monthly_prompt_usage")
        return int(data) if data is not None else 0

    def insert_usage_event(
        self, user_id: str, session_id: str
    ) -> None:
        """Insert a PROMPT_OPTIMIZED usage event."""
        logger.debug(
            "Insert usage event",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "user_id": user_id,
            "event_type": "PROMPT_OPTIMIZED",
            "session_id": session_id,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("usage_events").insert(payload).execute()
        )
        unwrap_result(result, "insert_usage_event")

    def get_saved_session_count(self, user_id: str) -> int:
        """Return count of saved sessions via RPC."""
        logger.debug(
            "RPC get_saved_session_count",
            extra={"context": {"user_id": user_id}},
        )
        result = self.client.rpc(
            "get_saved_session_count", {"p_user_id": user_id}
        ).execute()
        data = unwrap_result(result, "get_saved_session_count")
        return int(data) if data is not None else 0

    def get_oldest_saved_session(self, user_id: str) -> str | None:
        """Return oldest saved session ID via RPC."""
        logger.debug(
            "RPC get_oldest_saved_session",
            extra={"context": {"user_id": user_id}},
        )
        result = self.client.rpc(
            "get_oldest_saved_session", {"p_user_id": user_id}
        ).execute()
        data = unwrap_result(result, "get_oldest_saved_session")
        return data if data else None
