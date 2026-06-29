from typing import List

from utils.logger import get_logger
from models.engine_types import IntentAnalysisResult
from models.answer_models import QuestionAnswer
from models.context_models import PromptContext
from metrics.metrics_collector import MetricsCollector


logger = get_logger("context_builder")


class ContextBuilder:
    """
    Day 3: Build structured prompt context from user answers.

    Responsibilities:
    - Perform mechanical interpretation only
    - Assemble PromptContext deterministically
    - Measure Day 3 processing time only
    - No LLM calls
    - No semantic inference
    """

    def build(
        self,
        prompt: str,
        intent: IntentAnalysisResult,
        answers: List[QuestionAnswer],
    ) -> tuple[PromptContext, int]:
        """
        Build a PromptContext from the original prompt, intent, and answers.

        Returns:
        - context: PromptContext
        - day3_context_ms: time spent building context (ms)
        """

        logger.info(
            "Building prompt context",
            extra={
                "context": {
                    "domain": intent.domain,
                    "answer_count": len(answers),
                }
            },
        )

        timer = MetricsCollector()

        with timer.track():
            context = PromptContext(
                original_prompt=prompt,
                domain=intent.domain,
                intent_summary=intent.intent_summary,
                answers=answers,
            )

        day3_ms = int(timer.processing_time_ms)

        logger.info(
            "Prompt context built",
            extra={
                "context": {
                    "domain": context.domain,
                    "context_version": context.context_version,
                    "answer_count": len(context.answers),
                    "day3_context_ms": day3_ms,
                }
            },
        )

        return context, day3_ms
