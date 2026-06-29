"""Supabase JWT verification and auth dependencies."""

import time
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import Depends, Header
from jose import jwt, jwk

from app.config import AppConfig
from app.deps import get_config, get_users_repo
from app.logging.logger import get_logger
from app.errors import ApiError
from app.repositories.users_repo import UsersRepository


logger = get_logger("auth")

_JWKS_CACHE: dict[str, Any] = {"expires_at": 0, "keys": {}}
# Short-lived cache to avoid fetching JWKS on every request.
_JWKS_TTL_SECONDS = 3600


@dataclass(frozen=True)
class AuthenticatedUser:
    """Authenticated user context extracted from JWT."""
    user_id: str
    token: str
    email: str | None


def _fetch_jwks(config: AppConfig) -> dict[str, Any]:
    """Fetch JWKS from Supabase auth endpoint."""
    url = f"{config.supabase_url}/auth/v1/.well-known/jwks.json"
    logger.debug(
        "Fetching JWKS",
        extra={"context": {"url": url}},
    )
    response = httpx.get(url, timeout=10)
    response.raise_for_status()
    return response.json()


def _get_jwks_keys(config: AppConfig) -> dict[str, Any]:
    """Return cached JWKS keys, refreshing as needed."""
    now = int(time.time())
    if _JWKS_CACHE["expires_at"] > now:
        return _JWKS_CACHE["keys"]

    jwks = _fetch_jwks(config)
    keys = {k["kid"]: k for k in jwks.get("keys", [])}
    _JWKS_CACHE["keys"] = keys
    _JWKS_CACHE["expires_at"] = now + _JWKS_TTL_SECONDS
    logger.debug(
        "JWKS cache refreshed",
        extra={"context": {"key_count": len(keys)}},
    )
    return keys


def verify_jwt(token: str, config: AppConfig) -> dict[str, Any]:
    """Verify a Supabase JWT and return decoded claims."""
    try:
        header = jwt.get_unverified_header(token)
    except Exception as exc:
        logger.info("Invalid JWT header")
        raise ApiError(
            "UNAUTHORIZED", "Invalid token", status_code=401
        ) from exc

    kid = header.get("kid")
    if not kid:
        logger.info("JWT missing kid")
        raise ApiError("UNAUTHORIZED", "Invalid token", status_code=401)

    keys = _get_jwks_keys(config)
    jwk_key = keys.get(kid)
    if not jwk_key:
        logger.info("JWT kid not found")
        raise ApiError("UNAUTHORIZED", "Invalid token", status_code=401)

    try:
        alg = header.get("alg")
        if not alg:
            logger.info("JWT missing alg")
            raise ApiError(
                "UNAUTHORIZED", "Invalid token", status_code=401
            )
        public_key = jwk.construct(jwk_key)
        payload = jwt.decode(
            token,
            public_key.to_pem().decode("utf-8"),
            algorithms=[alg],
            audience=config.jwt_audience,
            issuer=config.jwt_issuer,
        )
        return payload
    except Exception as exc:
        logger.info("JWT verification failed")
        raise ApiError(
            "UNAUTHORIZED", "Invalid token", status_code=401
        ) from exc


def get_current_user(
    authorization: str | None = Header(default=None),
    config: AppConfig = Depends(get_config),
) -> AuthenticatedUser:
    """FastAPI dependency that returns the authenticated user."""
    if not authorization or not authorization.startswith("Bearer "):
        logger.info("Missing Authorization header")
        raise ApiError("UNAUTHORIZED", "Missing token", status_code=401)

    token = authorization.split(" ", 1)[1].strip()
    payload = verify_jwt(token, config)
    user_id = payload.get("sub") or payload.get("auth.uid")
    if not user_id:
        logger.info("JWT missing user_id")
        raise ApiError("UNAUTHORIZED", "Invalid token", status_code=401)
    email = payload.get("email")

    logger.debug(
        "Authenticated user",
        extra={"context": {"user_id": user_id}},
    )
    return AuthenticatedUser(user_id=user_id, token=token, email=email)


def get_current_app_user(
    user: AuthenticatedUser = Depends(get_current_user),
    users_repo: UsersRepository = Depends(get_users_repo),
) -> AuthenticatedUser:
    """Authenticated user dependency that ensures a public.users record exists."""
    users_repo.ensure_user_exists(user.user_id, user.email)
    return user
