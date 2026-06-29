"""Environment configuration loader for the backend."""

import os
from dataclasses import dataclass

from app.logging.logger import get_logger


logger = get_logger("config")


def _require_env(name: str) -> str:
    """Return a required env var or raise a clear error."""
    value = os.environ.get(name)
    if value is None or value == "":
        raise RuntimeError(f"Missing required env var: {name}")
    return value


def _parse_bool(name: str) -> bool:
    """Parse a strict boolean env var."""
    raw = _require_env(name).strip().lower()
    if raw in {"true", "1", "yes", "y"}:
        return True
    if raw in {"false", "0", "no", "n"}:
        return False
    raise RuntimeError(f"Invalid boolean env var {name}: {raw}")


def _parse_int(name: str) -> int:
    """Parse a strict integer env var."""
    raw = _require_env(name).strip()
    try:
        return int(raw)
    except ValueError as exc:
        raise RuntimeError(f"Invalid integer env var {name}: {raw}") from exc


@dataclass(frozen=True)
class AppConfig:
    """Validated runtime configuration."""
    environment: str
    log_level: str

    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str

    jwt_audience: str
    jwt_issuer: str

    engine_base_url: str
    engine_request_timeout_seconds: int

    openai_api_key: str

    edge_functions_enabled: bool
    allow_direct_session_name_write: bool


def load_config() -> AppConfig:
    """Load and validate configuration from environment variables."""
    logger.info("Loading configuration")
    config = AppConfig(
        environment=_require_env("ENVIRONMENT"),
        log_level=_require_env("LOG_LEVEL"),
        supabase_url=_require_env("SUPABASE_URL"),
        supabase_anon_key=_require_env("SUPABASE_ANON_KEY"),
        supabase_service_role_key=_require_env(
            "SUPABASE_SERVICE_ROLE_KEY"
        ),
        jwt_audience=_require_env("JWT_AUDIENCE"),
        jwt_issuer=_require_env("JWT_ISSUER"),
        engine_base_url=_require_env("ENGINE_BASE_URL"),
        engine_request_timeout_seconds=_parse_int(
            "ENGINE_REQUEST_TIMEOUT_SECONDS"
        ),
        openai_api_key=_require_env("OPENAI_API_KEY"),
        edge_functions_enabled=_parse_bool("EDGE_FUNCTIONS_ENABLED"),
        allow_direct_session_name_write=_parse_bool(
            "ALLOW_DIRECT_SESSION_NAME_WRITE"
        ),
    )
    logger.info(
        "Configuration loaded",
        extra={
            "context": {
                "environment": config.environment,
                "log_level": config.log_level,
                "engine_base_url": config.engine_base_url,
                "edge_functions_enabled": config.edge_functions_enabled,
                "allow_direct_session_name_write": (
                    config.allow_direct_session_name_write
                ),
            }
        },
    )
    return config
