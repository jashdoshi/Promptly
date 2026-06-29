"""Repository for session and session-derived tables."""

from datetime import datetime, timezone
from uuid import uuid4

from app.logging.logger import get_logger
from app.repositories.base import unwrap_result


logger = get_logger("sessions_repo")


def _utc_now_iso() -> str:
    """Return current UTC timestamp as ISO string."""
    return datetime.now(timezone.utc).isoformat()


class SessionsRepository:
    """Supabase access for sessions and related tables."""

    def __init__(self, client):
        """Create repository with a Supabase client."""
        self.client = client

    def create_session(
        self, user_id: str, original_prompt: str, user_intent: str
    ) -> str:
        """Insert a new session and return its ID."""
        session_id = str(uuid4())
        payload = {
            "id": session_id,
            "user_id": user_id,
            "original_prompt": original_prompt,
            "user_selected_intent": user_intent,
            "session_state": "CREATED",
            "created_at": _utc_now_iso(),
            "updated_at": _utc_now_iso(),
        }
        logger.debug(
            "Creating session",
            extra={"context": {"user_id": user_id}},
        )
        result = self.client.table("sessions").insert(payload).execute()
        unwrap_result(result, "create_session")
        return session_id

    def list_sessions(
        self, user_id: str, state: str | None, include_deleted: bool
    ):
        """List sessions with optional state/deleted filtering."""
        logger.debug(
            "Listing sessions",
            extra={
                "context": {
                    "user_id": user_id,
                    "state": state,
                    "include_deleted": include_deleted,
                }
            },
        )
        query = (
            self.client.table("sessions")
            .select("id,name,session_state,created_at,saved_at,deleted_at,pinned_at")
            .eq("user_id", user_id)
        )
        if state:
            query = query.eq("session_state", state)
        if not include_deleted:
            query = query.is_("deleted_at", "null")
        result = query.execute()
        return unwrap_result(result, "list_sessions")

    def count_pinned_sessions(self, user_id: str) -> int:
        """Return the number of pinned (non-deleted) sessions for a user."""
        result = (
            self.client.table("sessions")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .is_("deleted_at", "null")
            .not_.is_("pinned_at", "null")
            .execute()
        )
        # postgrest-py exposes row count on result.count
        return int(getattr(result, "count", 0) or 0)

    def get_session(self, user_id: str, session_id: str):
        """Fetch a session for a user."""
        logger.debug(
            "Fetching session",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        result = (
            self.client.table("sessions")
            .select("*")
            .eq("id", session_id)
            .eq("user_id", user_id)
            .execute()
        )
        data = unwrap_result(result, "get_session")
        return data[0] if data else None

    def update_session(
        self, session_id: str, fields: dict
    ) -> None:
        """Update fields on a session."""
        logger.debug(
            "Updating session",
            extra={"context": {"session_id": session_id}},
        )
        fields = {**fields, "updated_at": _utc_now_iso()}
        result = (
            self.client.table("sessions")
            .update(fields)
            .eq("id", session_id)
            .execute()
        )
        unwrap_result(result, "update_session")

    def soft_delete_session(self, session_id: str) -> None:
        """Soft delete a session and set state to DELETED."""
        self.update_session(
            session_id,
            {
                "deleted_at": _utc_now_iso(),
                "session_state": "DELETED",
            },
        )

    def hard_delete_session(self, session_id: str) -> None:
        """Hard delete a session and derived rows."""
        logger.debug(
            "Hard deleting session",
            extra={"context": {"session_id": session_id}},
        )
        tables = [
            "session_intent",
            "session_questionnaires",
            "session_answers",
            "prompt_contexts",
            "prompt_versions",
            "engine_metrics",
            "token_usage_events",
            "ratings",
        ]
        for table in tables:
            result = (
                self.client.table(table)
                .delete()
                .eq("session_id", session_id)
                .execute()
            )
            unwrap_result(result, f"delete_{table}")
        result = (
            self.client.table("sessions")
            .delete()
            .eq("id", session_id)
            .execute()
        )
        unwrap_result(result, "delete_session")

    def insert_session_intent(
        self,
        session_id: str,
        analyzed_intent: str,
        intent_summary: str | None = None,
        confidence: float | None = None,
    ) -> None:
        """Insert analyzed intent for a session."""
        logger.debug(
            "Inserting session intent",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "analyzed_intent": analyzed_intent,
            "intent_summary": intent_summary,
            "confidence": confidence,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("session_intent").insert(payload).execute()
        )
        unwrap_result(result, "insert_session_intent")

    def insert_questionnaire(
        self, session_id: str, questions: list
    ) -> None:
        """Insert generated questionnaire for a session."""
        logger.debug(
            "Inserting questionnaire",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "questions": questions,
            "question_count": len(questions),
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("session_questionnaires")
            .insert(payload)
            .execute()
        )
        unwrap_result(result, "insert_questionnaire")

    def insert_answers(
        self, session_id: str, answers
    ) -> None:
        """Insert answers for a session."""
        logger.debug(
            "Inserting answers",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "answers": answers,
            "answered_count": len(answers)
            if hasattr(answers, "__len__")
            else None,
            "created_at": _utc_now_iso(),
        }
        try:
            result = (
                self.client.table("session_answers")
                .insert(payload)
                .execute()
            )
        except Exception as exc:
            # Most commonly a PostgREST/Supabase timeout or transient connectivity issue.
            logger.error(
                "Insert answers failed",
                extra={
                    "context": {
                        "action": "insert_answers",
                        "session_id": session_id,
                        "error_type": exc.__class__.__name__,
                        "error": str(exc),
                    }
                },
            )
            raise
        unwrap_result(result, "insert_answers")

    def insert_context(self, session_id: str, context_payload: dict):
        """Insert structured context payload."""
        logger.debug(
            "Inserting context",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "context_payload": context_payload,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("prompt_contexts").insert(payload).execute()
        )
        unwrap_result(result, "insert_context")

    def insert_prompt_version(
        self, session_id: str, prompt_text: str
    ) -> None:
        """Insert optimized prompt version v1."""
        logger.debug(
            "Inserting prompt version",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "version_number": 1,
            "prompt_text": prompt_text,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("prompt_versions")
            .insert(payload)
            .execute()
        )
        unwrap_result(result, "insert_prompt_version")

    def insert_engine_metrics(
        self, session_id: str, processing_time_ms: int
    ) -> None:
        """Insert engine metrics for a session."""
        logger.debug(
            "Inserting engine metrics",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "processing_time_ms": processing_time_ms,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("engine_metrics").insert(payload).execute()
        )
        unwrap_result(result, "insert_engine_metrics")

    def insert_token_usage_event(
        self,
        session_id: str,
        stage: str,
        model: str,
        prompt_tokens: int,
        completion_tokens: int,
        total_tokens: int,
    ) -> None:
        """Insert a token usage event for a session."""
        logger.debug(
            "Inserting token usage event",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "stage": stage,
            "model": model,
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": total_tokens,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("token_usage_events")
            .insert(payload)
            .execute()
        )
        unwrap_result(result, "insert_token_usage_event")


    def insert_rating(
        self, session_id: str, rating: int, feedback: str | None
    ) -> None:
        """Insert rating and feedback for a session."""
        logger.debug(
            "Inserting rating",
            extra={"context": {"session_id": session_id}},
        )
        payload = {
            "id": str(uuid4()),
            "session_id": session_id,
            "rating": rating,
            "feedback": feedback,
            "created_at": _utc_now_iso(),
        }
        result = (
            self.client.table("ratings").insert(payload).execute()
        )
        unwrap_result(result, "insert_rating")

    def get_questionnaire(self, session_id: str):
        """Fetch questionnaire for a session."""
        logger.debug(
            "Fetching questionnaire",
            extra={"context": {"session_id": session_id}},
        )
        result = (
            self.client.table("session_questionnaires")
            .select("questions,question_count")
            .eq("session_id", session_id)
            .execute()
        )
        data = unwrap_result(result, "get_questionnaire")
        return data[0] if data else None

    def get_answers(self, session_id: str):
        """Fetch answers for a session."""
        logger.debug(
            "Fetching answers",
            extra={"context": {"session_id": session_id}},
        )
        result = (
            self.client.table("session_answers")
            .select("answers")
            .eq("session_id", session_id)
            .execute()
        )
        data = unwrap_result(result, "get_answers")
        return data[0] if data else None

    def get_intent(self, session_id: str):
        """Fetch analyzed intent for a session."""
        logger.debug(
            "Fetching analyzed intent",
            extra={"context": {"session_id": session_id}},
        )
        result = (
            self.client.table("session_intent")
            .select("analyzed_intent,intent_summary,confidence,created_at")
            .eq("session_id", session_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        data = unwrap_result(result, "get_intent")
        return data[0] if data else None

    def get_prompt_context(self, session_id: str):
        """Fetch prompt context for a session."""
        logger.debug(
            "Fetching prompt context",
            extra={"context": {"session_id": session_id}},
        )
        result = (
            self.client.table("prompt_contexts")
            .select("context_payload")
            .eq("session_id", session_id)
            .execute()
        )
        data = unwrap_result(result, "get_prompt_context")
        return data[0] if data else None

    def get_prompt_version(self, session_id: str):
        """Fetch prompt version v1 for a session."""
        logger.debug(
            "Fetching prompt version",
            extra={"context": {"session_id": session_id}},
        )
        result = (
            self.client.table("prompt_versions")
            .select("prompt_text")
            .eq("session_id", session_id)
            .eq("version_number", 1)
            .execute()
        )
        data = unwrap_result(result, "get_prompt_version")
        return data[0] if data else None

    def get_engine_metrics(self, session_id: str):
        """Fetch engine metrics for a session."""
        logger.debug(
            "Fetching engine metrics",
            extra={"context": {"session_id": session_id}},
        )
        result = (
            self.client.table("engine_metrics")
            .select("processing_time_ms")
            .eq("session_id", session_id)
            .execute()
        )
        data = unwrap_result(result, "get_engine_metrics")
        return data[0] if data else None
