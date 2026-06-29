"""Session lifecycle orchestration and state enforcement."""

from concurrent.futures import ThreadPoolExecutor, TimeoutError
from datetime import datetime, timezone

from app.errors import ApiError
from app.logging.logger import get_logger
from app.repositories.sessions_repo import SessionsRepository
from app.services.engine_service import EngineService
from app.services.naming_service import NamingService
from app.services.plan_service import PlanService
from app.services.usage_service import UsageService


logger = get_logger("session_service")


INCOMPLETE_STATES = {
    "CREATED",
    "INTENT_ANALYZED",
    "QUESTIONNAIRE_READY",
    "QUESTIONNAIRE_COMPLETED",
}

COMPLETED_STATES = {"OPTIMIZED_V1", "COMPLETED"}


def _count_words(text: str) -> int:
    """Count whitespace-delimited words in text."""
    return len([w for w in text.split() if w])


def _utc_now_iso() -> str:
    """Return current UTC timestamp as ISO string."""
    return datetime.now(timezone.utc).isoformat()


def _entitlement_as_int(value) -> int | None:
    """Best-effort conversion of entitlement values to int."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return int(value)
    if isinstance(value, str):
        try:
            return int(value)
        except ValueError:
            return None
    if isinstance(value, dict) and "value" in value:
        try:
            return int(value["value"])
        except Exception:
            return None
    return None


class SessionService:
    """Service for session lifecycle and engine orchestration."""

    def __init__(
        self,
        sessions_repo: SessionsRepository,
        plan_service: PlanService,
        usage_service: UsageService,
        engine_service: EngineService,
        naming_service: NamingService,
    ):
        """Create session service with repositories and helpers."""
        self.sessions_repo = sessions_repo
        self.plan_service = plan_service
        self.usage_service = usage_service
        self.engine_service = engine_service
        self.naming_service = naming_service

    def create_session(
        self,
        user_id: str,
        original_prompt: str,
        user_intent: str,
        use_auto_intent: bool,
    ) -> str:
        """Create a session, run intent analysis, and set state to INTENT_ANALYZED.

        If use_auto_intent=True, downstream intent is the analyzed intent.
        Otherwise downstream intent is the user_intent, but analyzed intent is still stored.
        """
        logger.debug(
            "Create session requested",
            extra={
                "context": {
                    "user_id": user_id,
                    "use_auto_intent": use_auto_intent,
                }
            },
        )

        # Create the session first so we always have an ID, even if downstream calls fail.
        session_id = self.sessions_repo.create_session(
            user_id, original_prompt, user_intent
        )

        plan = self.plan_service.get_effective_plan(user_id)
        model = self.plan_service.get_model_for_step(plan, "INTENT")

        # Run naming and analysis concurrently. We still wait for analysis to decide intent/state.
        with ThreadPoolExecutor(max_workers=2) as executor:
            naming_future = executor.submit(
                self.naming_service.generate_session_name, original_prompt
            )
            analysis_future = executor.submit(
                self.engine_service.analyze_intent, original_prompt, model
            )

            try:
                engine_result = analysis_future.result(timeout=20)
            except TimeoutError as exc:
                raise ApiError("ENGINE_ERROR", "Intent analysis timed out", 502) from exc

            analyzed_intent = engine_result.get("analyzed_intent")
            if not analyzed_intent:
                raise ApiError("ENGINE_ERROR", "Invalid engine response", 502)
            intent_summary = engine_result.get("intent_summary")
            confidence = engine_result.get("confidence")

            token_usage = engine_result.get("token_usage")
            if token_usage:
                self.sessions_repo.insert_token_usage_event(
                    session_id=session_id,
                    stage=token_usage.get("stage", "intent_analysis"),
                    model=token_usage.get("model", model),
                    prompt_tokens=token_usage.get("prompt_tokens", 0),
                    completion_tokens=token_usage.get("completion_tokens", 0),
                    total_tokens=token_usage.get("total_tokens", 0),
                )

            # Persist analyzed intent for observability.
            self.sessions_repo.insert_session_intent(
                session_id,
                analyzed_intent,
                intent_summary=intent_summary,
                confidence=confidence,
            )

            chosen_intent = analyzed_intent if use_auto_intent else user_intent

            # Set state and chosen intent for downstream steps.
            self.sessions_repo.update_session(
                session_id,
                {
                    "user_selected_intent": chosen_intent,
                    "session_state": "INTENT_ANALYZED",
                },
            )

            # Best-effort: if naming finishes quickly, set it once.
            try:
                name = naming_future.result(timeout=0.5)
            except Exception:
                name = None

            if name:
                try:
                    session = self.sessions_repo.get_session(user_id, session_id)
                    if session and not session.get("name"):
                        self.sessions_repo.update_session(session_id, {"name": name})
                except Exception:
                    logger.error(
                        "Failed to persist session name",
                        extra={"context": {"session_id": session_id}},
                    )

        logger.info(
            "State transition",
            extra={
                "context": {
                    "session_id": session_id,
                    "from": "CREATED",
                    "to": "INTENT_ANALYZED",
                    "analyzed_intent": analyzed_intent,
                    "chosen_intent": chosen_intent,
                    "confidence": confidence,
                }
            },
        )
        return session_id

    def list_sessions(
        self, user_id: str, state: str | None, include_deleted: bool
    ):
        """List sessions for a user."""
        logger.debug(
            "List sessions requested",
            extra={
                "context": {
                    "user_id": user_id,
                    "state": state,
                    "include_deleted": include_deleted,
                }
            },
        )
        return self.sessions_repo.list_sessions(
            user_id, state, include_deleted
        )

    def get_session(self, user_id: str, session_id: str):
        """Get a session or raise NOT_FOUND."""
        logger.debug(
            "Get session requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.sessions_repo.get_session(user_id, session_id)
        if not session:
            raise ApiError("NOT_FOUND", "Session not found", 404)
        return session

    def get_session_detail(self, user_id: str, session_id: str):
        """Get session plus derived intent/questions/answers."""
        session = self.get_session(user_id, session_id)
        analyzed_intent_row = self.sessions_repo.get_intent(session_id)
        questionnaire_row = self.sessions_repo.get_questionnaire(session_id)
        answers_row = self.sessions_repo.get_answers(session_id)
        return {
            "session": session,
            "analyzed_intent": analyzed_intent_row["analyzed_intent"]
            if analyzed_intent_row
            else None,
            "intent_summary": analyzed_intent_row.get("intent_summary")
            if analyzed_intent_row
            else None,
            "confidence": analyzed_intent_row.get("confidence")
            if analyzed_intent_row
            else None,
            "questions": questionnaire_row["questions"]
            if questionnaire_row
            else None,
            "answers": answers_row["answers"] if answers_row else None,
        }

    def get_result(self, user_id: str, session_id: str):
        """Get optimized prompt and metrics for a session."""
        session = self.get_session(user_id, session_id)
        prompt_row = self.sessions_repo.get_prompt_version(session_id)
        metrics_row = self.sessions_repo.get_engine_metrics(session_id)
        if not prompt_row or not metrics_row:
            raise ApiError("NOT_FOUND", "Result not found", 404)
        optimized_prompt = prompt_row["prompt_text"]
        word_count_delta = (
            _count_words(optimized_prompt)
            - _count_words(session["original_prompt"])
        )
        return {
            "optimized_prompt": optimized_prompt,
            "metrics": {
                "processing_time_ms": metrics_row["processing_time_ms"],
                "word_count_delta": word_count_delta,
            },
        }

    def delete_session(self, user_id: str, session_id: str) -> None:
        """Hard delete incomplete sessions or soft delete completed ones."""
        logger.debug(
            "Delete session requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        state = session["session_state"]
        if state == "DELETED":
            raise ApiError("INVALID_STATE", "Session deleted", 400)
        if state in INCOMPLETE_STATES:
            self.sessions_repo.hard_delete_session(session_id)
            logger.info(
                "Session hard deleted",
                extra={"context": {"session_id": session_id}},
            )
            return
        if state in COMPLETED_STATES:
            self.sessions_repo.soft_delete_session(session_id)
            logger.info(
                "Session soft deleted",
                extra={"context": {"session_id": session_id}},
            )
            return
        raise ApiError("INVALID_STATE", "Invalid session state", 400)

    def set_session_name(
        self, user_id: str, session_id: str, name: str
    ) -> None:
        """Set session name once."""
        logger.debug(
            "Set session name requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        if session.get("name"):
            raise ApiError(
                "INVALID_STATE", "Session name already set", 400
            )
        self.sessions_repo.update_session(
            session_id, {"name": name}
        )

    def rename_session(
        self, user_id: str, session_id: str, name: str
    ) -> None:
        """Rename a session (overwrite allowed)."""
        logger.debug(
            "Rename session requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        _ = self.get_session(user_id, session_id)
        self.sessions_repo.update_session(session_id, {"name": name})

    def set_session_intent(
        self, user_id: str, session_id: str, user_intent: str
    ) -> None:
        """Update selected intent during INTENT_ANALYZED state."""
        logger.debug(
            "Set session intent requested",
            extra={
                "context": {
                    "user_id": user_id,
                    "session_id": session_id,
                    "user_intent": user_intent,
                }
            },
        )
        session = self.get_session(user_id, session_id)
        if session["session_state"] != "INTENT_ANALYZED":
            raise ApiError("INVALID_STATE", "Invalid state", 400)

        old_intent = session.get("user_selected_intent")
        intent_row = self.sessions_repo.get_intent(session_id)
        analyzed_intent = (
            intent_row.get("analyzed_intent") if intent_row else None
        )
        confidence = intent_row.get("confidence") if intent_row else None

        if old_intent == user_intent:
            logger.info(
                "Session intent unchanged",
                extra={
                    "context": {
                        "session_id": session_id,
                        "old_intent": old_intent,
                        "new_intent": user_intent,
                        "analyzed_intent": analyzed_intent,
                        "confidence": confidence,
                    }
                },
            )
            return

        self.sessions_repo.update_session(
            session_id, {"user_selected_intent": user_intent}
        )
        logger.info(
            "Session intent updated",
            extra={
                "context": {
                    "session_id": session_id,
                    "old_intent": old_intent,
                    "new_intent": user_intent,
                    "analyzed_intent": analyzed_intent,
                    "confidence": confidence,
                }
            },
        )

    def pin_session(self, user_id: str, session_id: str) -> None:
        """Pin a session (max 3 pinned sessions per user)."""
        logger.debug(
            "Pin session requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)

        # Re-pinning an already pinned session is allowed (it just refreshes the pinned_at timestamp).
        pinned_count = self.sessions_repo.count_pinned_sessions(user_id)
        if not session.get("pinned_at") and pinned_count >= 3:
            raise ApiError(
                "INVALID_INPUT",
                "You can pin up to 3 prompts",
                status_code=400,
            )

        self.sessions_repo.update_session(
            session_id, {"pinned_at": _utc_now_iso()}
        )

    def unpin_session(self, user_id: str, session_id: str) -> None:
        """Unpin a session by setting pinned_at to NULL."""
        logger.debug(
            "Unpin session requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        _ = self.get_session(user_id, session_id)
        self.sessions_repo.update_session(session_id, {"pinned_at": None})

    def analyze_intent(self, user_id: str, session_id: str) -> str:
        """Run intent analysis and transition to INTENT_ANALYZED."""
        logger.debug(
            "Analyze intent requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        if session["session_state"] != "CREATED":
            raise ApiError("INVALID_STATE", "Invalid state", 400)

        plan = self.plan_service.get_effective_plan(user_id)
        model = self.plan_service.get_model_for_step(plan, "INTENT")

        engine_result = self.engine_service.analyze_intent(
            session["original_prompt"], model
        )
        analyzed_intent = engine_result.get("analyzed_intent")
        if not analyzed_intent:
            raise ApiError("ENGINE_ERROR", "Invalid engine response", 502)
        intent_summary = engine_result.get("intent_summary")
        confidence = engine_result.get("confidence")
        token_usage = engine_result.get("token_usage")
        if token_usage:
            self.sessions_repo.insert_token_usage_event(
                session_id=session_id,
                stage=token_usage.get("stage", "intent_analysis"),
                model=token_usage.get("model", model),
                prompt_tokens=token_usage.get("prompt_tokens", 0),
                completion_tokens=token_usage.get("completion_tokens", 0),
                total_tokens=token_usage.get("total_tokens", 0),
            )

        self.sessions_repo.insert_session_intent(
            session_id,
            analyzed_intent,
            intent_summary=intent_summary,
            confidence=confidence,
        )
        self.sessions_repo.update_session(
            session_id, {"session_state": "INTENT_ANALYZED"}
        )
        logger.info(
            "State transition",
            extra={
                "context": {
                    "session_id": session_id,
                    "from": "CREATED",
                    "to": "INTENT_ANALYZED",
                }
            },
        )
        return analyzed_intent

    def generate_questionnaire(self, user_id: str, session_id: str):
        """Generate questionnaire and transition to QUESTIONNAIRE_READY."""
        logger.debug(
            "Generate questionnaire requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        if session["session_state"] != "INTENT_ANALYZED":
            raise ApiError("INVALID_STATE", "Invalid state", 400)

        plan = self.plan_service.get_effective_plan(user_id)
        model = self.plan_service.get_model_for_step(plan, "QUESTIONNAIRE")

        engine_result = self.engine_service.generate_questionnaire(
            session["original_prompt"], session["user_selected_intent"], model
        )
        questions = engine_result.get("questions")
        if questions is None:
            raise ApiError("ENGINE_ERROR", "Invalid engine response", 502)
        token_usage = engine_result.get("token_usage")
        if token_usage:
            self.sessions_repo.insert_token_usage_event(
                session_id=session_id,
                stage=token_usage.get("stage", "questionnaire"),
                model=token_usage.get("model", model),
                prompt_tokens=token_usage.get("prompt_tokens", 0),
                completion_tokens=token_usage.get("completion_tokens", 0),
                total_tokens=token_usage.get("total_tokens", 0),
            )
        self.sessions_repo.insert_questionnaire(session_id, questions)
        self.sessions_repo.update_session(
            session_id, {"session_state": "QUESTIONNAIRE_READY"}
        )
        logger.info(
            "State transition",
            extra={
                "context": {
                    "session_id": session_id,
                    "from": "INTENT_ANALYZED",
                    "to": "QUESTIONNAIRE_READY",
                }
            },
        )
        return questions

    def submit_answers(self, user_id: str, session_id: str, answers):
        """Store answers, build context, and transition to QUESTIONNAIRE_COMPLETED."""
        logger.debug(
            "Submit answers requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        if session["session_state"] != "QUESTIONNAIRE_READY":
            raise ApiError("INVALID_STATE", "Invalid state", 400)

        questionnaire = self.sessions_repo.get_questionnaire(session_id)
        if not questionnaire:
            raise ApiError(
                "INVALID_STATE", "Missing questionnaire", 400
            )
        question_count = questionnaire["question_count"]
        if isinstance(answers, list):
            if len(answers) != question_count:
                raise ApiError(
                    "INVALID_INPUT",
                    "All questions must be answered",
                    400,
                )
        elif isinstance(answers, dict):
            if len(answers.keys()) != question_count:
                raise ApiError(
                    "INVALID_INPUT",
                    "All questions must be answered",
                    400,
                )
        else:
            raise ApiError(
                "INVALID_INPUT",
                "Invalid answers format",
                400,
            )

        self.sessions_repo.insert_answers(session_id, answers)

        # Engine expects structured context. We store raw answers as provided, but for
        # the prompt context we normalize list answers into a dict keyed by question_id.
        normalized_answers = answers
        if isinstance(answers, list):
            mapped = {}
            for item in answers:
                if (
                    isinstance(item, dict)
                    and "question_id" in item
                    and isinstance(item["question_id"], str)
                ):
                    mapped[item["question_id"]] = {
                        "selected_options": item.get("selected_options"),
                        "other_text": item.get("other_text"),
                    }
            normalized_answers = mapped

        intent_row = self.sessions_repo.get_intent(session_id)
        context_payload = {
            "questions": questionnaire["questions"],
            "answers": normalized_answers,
            # This is used by the engine optimizer prompt template.
            "intent_summary": (intent_row or {}).get("intent_summary", "") or "",
        }
        self.sessions_repo.insert_context(session_id, context_payload)
        self.sessions_repo.update_session(
            session_id, {"session_state": "QUESTIONNAIRE_COMPLETED"}
        )
        logger.info(
            "State transition",
            extra={
                "context": {
                    "session_id": session_id,
                    "from": "QUESTIONNAIRE_READY",
                    "to": "QUESTIONNAIRE_COMPLETED",
                }
            },
        )

    def optimize(self, user_id: str, session_id: str):
        """Run optimization, persist outputs, enforce usage, and transition to OPTIMIZED_V1."""
        logger.debug(
            "Optimize requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        if session["session_state"] != "QUESTIONNAIRE_COMPLETED":
            raise ApiError("INVALID_STATE", "Invalid state", 400)

        plan = self.plan_service.get_effective_plan(user_id)
        max_prompts = self.plan_service.get_entitlement(
            plan, "max_prompts_per_month"
        )
        max_prompts_value = _entitlement_as_int(max_prompts)
        self.usage_service.enforce_monthly_quota(
            user_id, max_prompts_value
        )

        model = self.plan_service.get_model_for_step(plan, "OPTIMIZATION")
        context = self.sessions_repo.get_prompt_context(session_id)
        if not context:
            raise ApiError("INVALID_STATE", "Missing context", 400)
        engine_result = self.engine_service.optimize(
            session["original_prompt"],
            session["user_selected_intent"],
            context["context_payload"],
            model,
        )
        optimized_prompt = engine_result.get("optimized_prompt")
        if not optimized_prompt:
            raise ApiError("ENGINE_ERROR", "Invalid engine response", 502)
        metrics = engine_result.get("metrics", {})
        processing_time_ms = metrics.get("processing_time_ms", 0)
        token_usage = engine_result.get("token_usage")
        if token_usage:
            self.sessions_repo.insert_token_usage_event(
                session_id=session_id,
                stage=token_usage.get("stage", "prompt_optimization"),
                model=token_usage.get("model", model),
                prompt_tokens=token_usage.get("prompt_tokens", 0),
                completion_tokens=token_usage.get("completion_tokens", 0),
                total_tokens=token_usage.get("total_tokens", 0),
            )

        self.sessions_repo.insert_prompt_version(
            session_id, optimized_prompt
        )
        self.sessions_repo.insert_engine_metrics(
            session_id, processing_time_ms
        )

        # Token usage is persisted per step above (one row per engine call).

        self.usage_service.record_optimization_usage(
            user_id, session_id
        )
        saved_at_value = session.get("saved_at") or _utc_now_iso()
        self.sessions_repo.update_session(
            session_id,
            {
                "saved_at": saved_at_value,
                "session_state": "OPTIMIZED_V1",
            },
        )
        logger.info(
            "State transition",
            extra={
                "context": {
                    "session_id": session_id,
                    "from": "QUESTIONNAIRE_COMPLETED",
                    "to": "OPTIMIZED_V1",
                }
            },
        )

        max_saved = self.plan_service.get_entitlement(
            plan, "max_saved_prompts"
        )
        max_saved_value = _entitlement_as_int(max_saved)
        if max_saved_value is not None:
            count = self.usage_service.get_saved_session_count(user_id)
            if count > max_saved_value:
                oldest = self.usage_service.get_oldest_saved_session(user_id)
                if oldest:
                    logger.info(
                        "Evicting oldest saved session",
                        extra={
                            "context": {
                                "user_id": user_id,
                                "session_id": oldest,
                            }
                        },
                    )
                    self.sessions_repo.soft_delete_session(oldest)

        word_count_delta = (
            _count_words(optimized_prompt)
            - _count_words(session["original_prompt"])
        )
        # Exposed in API response only; not persisted.
        return optimized_prompt, {
            "processing_time_ms": processing_time_ms,
            "word_count_delta": word_count_delta,
        }

    def optimize_stream(self, user_id: str, session_id: str):
        """
        Stream prompt optimization as Server-Sent Events (SSE).

        Protocol:
        - event: chunk  data: {"delta": "<text>"}
        - event: done   data: {"processing_time_ms": <int>, "word_count_delta": <int>}
        - event: error  data: {"code": "<code>", "message": "<message>"}
        """
        import json
        import time

        logger.debug(
            "Optimize stream requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )

        session = self.get_session(user_id, session_id)
        if session["session_state"] != "QUESTIONNAIRE_COMPLETED":
            raise ApiError("INVALID_STATE", "Invalid state", 400)

        plan = self.plan_service.get_effective_plan(user_id)
        max_prompts = self.plan_service.get_entitlement(
            plan, "max_prompts_per_month"
        )
        max_prompts_value = _entitlement_as_int(max_prompts)
        self.usage_service.enforce_monthly_quota(
            user_id, max_prompts_value
        )

        model = self.plan_service.get_model_for_step(plan, "OPTIMIZATION")
        context = self.sessions_repo.get_prompt_context(session_id)
        if not context:
            raise ApiError("INVALID_STATE", "Missing context", 400)

        start = time.monotonic()
        optimized_parts: list[str] = []
        chunk_count = 0
        chunk_chars = 0

        def sse(event: str, payload: dict) -> str:
            return f"event: {event}\ndata: {json.dumps(payload)}\n\n"

        def generate():
            nonlocal optimized_parts, chunk_count, chunk_chars
            try:
                # Emit an initial event to encourage proxies/clients to flush headers early.
                # This also makes it easier to debug "no events received" issues.
                yield sse("open", {"ok": True})
                for delta in self.engine_service.optimize_stream(
                    session["original_prompt"],
                    session["user_selected_intent"],
                    context["context_payload"],
                    model,
                ):
                    optimized_parts.append(delta)
                    chunk_count += 1
                    chunk_chars += len(delta)
                    yield sse("chunk", {"delta": delta})

                optimized_prompt = "".join(optimized_parts).strip()
                if not optimized_prompt:
                    raise ApiError(
                        "ENGINE_ERROR",
                        "Invalid engine response",
                        status_code=502,
                    )

                processing_time_ms = int(
                    (time.monotonic() - start) * 1000
                )
                logger.info(
                    "Optimize stream complete",
                    extra={
                        "context": {
                            "user_id": user_id,
                            "session_id": session_id,
                            "chunk_count": chunk_count,
                            "chunk_chars": chunk_chars,
                            "processing_time_ms": processing_time_ms,
                        }
                    },
                )

                # Persist outputs just like the non-stream optimize path.
                self.sessions_repo.insert_prompt_version(
                    session_id, optimized_prompt
                )
                self.sessions_repo.insert_engine_metrics(
                    session_id, processing_time_ms
                )

                self.usage_service.record_optimization_usage(
                    user_id, session_id
                )
                saved_at_value = session.get("saved_at") or _utc_now_iso()
                self.sessions_repo.update_session(
                    session_id,
                    {
                        "saved_at": saved_at_value,
                        "session_state": "OPTIMIZED_V1",
                    },
                )
                logger.info(
                    "State transition",
                    extra={
                        "context": {
                            "session_id": session_id,
                            "from": "QUESTIONNAIRE_COMPLETED",
                            "to": "OPTIMIZED_V1",
                        }
                    },
                )

                max_saved = self.plan_service.get_entitlement(
                    plan, "max_saved_prompts"
                )
                max_saved_value = _entitlement_as_int(max_saved)
                if max_saved_value is not None:
                    count = self.usage_service.get_saved_session_count(
                        user_id
                    )
                    if count > max_saved_value:
                        oldest = (
                            self.usage_service.get_oldest_saved_session(
                                user_id
                            )
                        )
                        if oldest:
                            logger.info(
                                "Evicting oldest saved session",
                                extra={
                                    "context": {
                                        "user_id": user_id,
                                        "session_id": oldest,
                                    }
                                },
                            )
                            self.sessions_repo.soft_delete_session(oldest)

                word_count_delta = (
                    _count_words(optimized_prompt)
                    - _count_words(session["original_prompt"])
                )

                yield sse(
                    "done",
                    {
                        "processing_time_ms": processing_time_ms,
                        "word_count_delta": word_count_delta,
                    },
                )
            except ApiError as exc:
                logger.error(
                    "Optimize stream API error",
                    extra={
                        "context": {
                            "user_id": user_id,
                            "session_id": session_id,
                            "code": exc.code,
                            "message": exc.message,
                            "chunk_count": chunk_count,
                            "chunk_chars": chunk_chars,
                        }
                    },
                )
                yield sse(
                    "error",
                    {"code": exc.code, "message": exc.message},
                )
            except Exception as exc:
                logger.error(
                    "Optimize stream failed",
                    extra={
                        "context": {
                            "user_id": user_id,
                            "session_id": session_id,
                            "error": str(exc),
                            "chunk_count": chunk_count,
                            "chunk_chars": chunk_chars,
                        }
                    },
                )
                yield sse(
                    "error",
                    {"code": "INTERNAL_ERROR", "message": "Server error"},
                )

        return generate()

    def rate_session(
        self, user_id: str, session_id: str, rating: int, feedback: str | None
    ):
        """Store rating and transition to COMPLETED."""
        logger.debug(
            "Rate session requested",
            extra={"context": {"user_id": user_id, "session_id": session_id}},
        )
        session = self.get_session(user_id, session_id)
        if session["session_state"] != "OPTIMIZED_V1":
            raise ApiError("INVALID_STATE", "Invalid state", 400)
        self.sessions_repo.insert_rating(
            session_id, rating, feedback
        )
        self.sessions_repo.update_session(
            session_id, {"session_state": "COMPLETED"}
        )
        logger.info(
            "State transition",
            extra={
                "context": {
                    "session_id": session_id,
                    "from": "OPTIMIZED_V1",
                    "to": "COMPLETED",
                }
            },
        )
