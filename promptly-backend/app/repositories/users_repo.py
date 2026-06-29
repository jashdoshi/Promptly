"""Repository for user records."""

import httpx
from postgrest.exceptions import APIError

from app.errors import ApiError
from app.repositories.base import unwrap_result
from app.logging.logger import get_logger


logger = get_logger("users_repo")


class UsersRepository:
    """Supabase access for users table."""

    def __init__(self, client):
        """Create repository with a Supabase client."""
        self.client = client

    def get_user(self, user_id: str):
        """Fetch a user row by ID."""
        logger.debug(
            "Fetching user",
            extra={"context": {"user_id": user_id}},
        )
        try:
            result = (
                self.client.table("users")
                .select("id,email")
                .eq("id", user_id)
                .execute()
            )
        except httpx.TimeoutException as exc:
            raise ApiError(
                "DB_UNAVAILABLE",
                "Database temporarily unavailable",
                status_code=503,
            ) from exc
        except Exception as exc:
            raise ApiError(
                "DB_UNAVAILABLE",
                "Database temporarily unavailable",
                status_code=503,
            ) from exc
        data = unwrap_result(result, "get_user")
        return data[0] if data else None

    def ensure_user_exists(self, user_id: str, email: str | None) -> None:
        """Ensure a public.users row exists for the authenticated user.

        Supabase Auth creates `auth.users`, but our app relies on `public.users`.
        We create it explicitly on first authenticated backend call.
        """
        logger.debug(
            "Ensuring user exists",
            extra={"context": {"user_id": user_id}},
        )
        existing = self.get_user(user_id)
        if existing:
            logger.debug(
                "User exists",
                extra={"context": {"user_id": user_id}},
            )
            return

        payload = {"id": user_id, "email": email}

        # Prefer upsert for concurrency-safety.
        try:
            result = (
                self.client.table("users")
                .upsert(payload, on_conflict="id")
                .execute()
            )
            unwrap_result(result, "ensure_user_exists_upsert")
            logger.info(
                "User created",
                extra={"context": {"user_id": user_id}},
            )
            return
        except AttributeError:
            # Older supabase-py versions might not have upsert on the builder.
            pass
        except Exception:
            # If upsert fails (API error, signature mismatch, etc.), fall back to insert below.
            logger.warning(
                "Upsert failed, falling back to insert",
                extra={"context": {"user_id": user_id}},
            )

        # Fallback path: try insert, and tolerate conflict races.
        try:
            result = self.client.table("users").insert(payload).execute()
            unwrap_result(result, "ensure_user_exists_insert")
            logger.info(
                "User created",
                extra={"context": {"user_id": user_id}},
            )
            return
        except APIError as exc:
            msg = str(exc)
            # Conflict/race: another request likely created the row.
            if "duplicate key value" in msg or "already exists" in msg:
                logger.debug(
                    "User insert conflicted, re-fetching",
                    extra={"context": {"user_id": user_id}},
                )
                if self.get_user(user_id):
                    return
            raise ApiError("DB_ERROR", "Database error", status_code=500) from exc
        except Exception as exc:
            # Surface as standardized DB error.
            raise ApiError("DB_ERROR", "Database error", status_code=500) from exc
