"""Environment configuration for the engine service."""

import os

from utils.logger import get_logger


logger = get_logger("engine_service_config")


def validate_env() -> None:
    """Validate required env vars for engine service."""
    if not os.environ.get("OPENAI_API_KEY"):
        logger.warning("OPENAI_API_KEY is not set")

    log_level = os.environ.get("LOG_LEVEL")
    if log_level:
        logger.info(
            "Engine service LOG_LEVEL set",
            extra={"context": {"log_level": log_level}},
        )
