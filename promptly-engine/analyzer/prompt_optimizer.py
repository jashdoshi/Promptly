from utils.logger import get_logger
from chains.prompt_optimizer_chain import PromptOptimizerChain
from models.context_models import PromptContext
from models.optimized_prompt_models import OptimizedPrompt

from metrics.metrics_collector import MetricsCollector
from metrics.engine_metrics import (
    EngineMetrics,
    ProcessingTimeMetrics,
    StructuralCompletenessMetrics,
    ClarificationMetrics,
)
from metrics.session_token_aggregator import SessionTokenAggregator
from metrics.token_usage_event import TokenUsageEvent
from utils.engine_config import EngineConfig, resolve_engine_config



logger = get_logger("prompt_optimizer")


class PromptOptimizer:
    """
    Day 4: Engine-facing API for prompt optimization.

    Responsibilities:
    - Measure Day 4 optimization time (LLM call only)
    - Aggregate Day 1–4 timings into end-to-end metrics
    - Aggregate token usage events (session-scoped)
    - Attach observational metrics to OptimizedPrompt
    """

    def __init__(
        self,
        chain: PromptOptimizerChain | None = None,
        token_aggregator: SessionTokenAggregator | None = None,
    ):
        self.chain = chain or PromptOptimizerChain()
        self.token_aggregator = token_aggregator

    def optimize(
        self,
        context: PromptContext,
        day1_intent_ms: int,
        day2_questionnaire_ms: int,
        day3_context_ms: int,
        engine_config: EngineConfig | None = None,
    ) -> tuple[OptimizedPrompt, TokenUsageEvent | None]:
        logger.info(
            "Starting prompt optimization",
            extra={
                "context": {
                    "domain": context.domain,
                    "context_version": context.context_version,
                }
            },
        )

        # ---- Day 4 optimization timing only ----
        optimization_timer = MetricsCollector()

        resolved_config = resolve_engine_config(engine_config)
        with optimization_timer.track():
            result, token_event = self.chain.run(
                context,
                engine_config=resolved_config,
            )

        day4_optimization_ms = int(optimization_timer.processing_time_ms)

        # ---- Token aggregation (side effect) ----
        if token_event and self.token_aggregator:
            self.token_aggregator.add(token_event)

        # ---- End-to-end = SUM of independent day timers ----
        end_to_end_ms = (
            day1_intent_ms
            + day2_questionnaire_ms
            + day3_context_ms
            + day4_optimization_ms
        )

        # ---- Structural completeness (deterministic) ----
        REQUIRED_SECTIONS_BY_DOMAIN = {
            "generic": [
                "Context",
                "Task",
                "Requirements",
                "Output Format",
                "Quality Assurance",
            ],
            "image": [
                "SUBJECT",
                "STYLE / MEDIUM",
                "COMPOSITION",
                "LIGHTING",
                "COLOR PALETTE",
                "MOOD / ATMOSPHERE",
                "BACKGROUND / ENVIRONMENT",
                "CAMERA / LENS",
            ],
            "video": [
                "SCENE & SUBJECT",
                "ACTIONS & MOTION",
                "CAMERA MOVEMENT",
                "SHOT SEQUENCE",
                "STYLE & REALISM",
                "LIGHTING & MOOD",
                "DURATION & PACING",
                "AUDIO",
            ],
        }

        domain_key = result.domain.value
        required_sections = REQUIRED_SECTIONS_BY_DOMAIN.get(domain_key, [])

        present_sections = sum(
            1
            for section in required_sections
            if f"**{section}**" in result.prompt_text
        )

        # ---- Metrics assembly ----
        result.metrics = EngineMetrics(
            processing_time=ProcessingTimeMetrics(
                day1_intent_ms=day1_intent_ms,
                day2_questionnaire_ms=day2_questionnaire_ms,
                day3_context_ms=day3_context_ms,
                day4_optimization_ms=day4_optimization_ms,
                end_to_end_ms=end_to_end_ms,
            ),
            structural_completeness=StructuralCompletenessMetrics(
                present_sections=present_sections,
                expected_sections=len(required_sections),
            ),
            clarifications=ClarificationMetrics(
                questions_generated=len(context.answers),
                answers_used=len(context.answers),
            ),
            transformation_type=f"{domain_key}_prompt_authored",
        )

        logger.info(
            "Prompt optimization finished",
            extra={
                "context": {
                    "domain": result.domain,
                    "day4_optimization_ms": day4_optimization_ms,
                    "end_to_end_ms": end_to_end_ms,
                    "sections_present": present_sections,
                    "sections_expected": len(required_sections),
                    "questions_used": result.metrics.clarifications.answers_used,
                }
            },
        )

        return result, token_event
    
