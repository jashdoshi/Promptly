"""Repository utilities and common helpers."""

from app.errors import ApiError
from app.logging.logger import get_logger


logger = get_logger("repositories")


def unwrap_result(result, action: str):
    """Unwrap a Supabase result or raise a standardized DB error."""
    if hasattr(result, "error") and result.error:
        logger.error(
            "Database error",
            extra={"context": {"action": action, "error": str(result.error)}},
        )
        raise ApiError("DB_ERROR", "Database error", status_code=500)
    return result.data
