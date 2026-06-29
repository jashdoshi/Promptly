from utils.config import DEFAULT_MAX_QUESTIONS
from utils.logger import get_logger
from chains.questionnaire_chain import QuestionnaireChain
from models.engine_types import IntentAnalysisResult
from metrics.metrics_collector import MetricsCollector
from metrics.session_token_aggregator import SessionTokenAggregator
from metrics.token_usage_event import TokenUsageEvent
from utils.engine_config import EngineConfig, resolve_engine_config


logger = get_logger("questionnaire_generator")


class QuestionnaireGenerator:
    """
    Day 2: Dynamically generate clarification questions.

    Responsibilities:
    - Generate clarification questions using the questionnaire chain
    - Enforce a hard cap on the number of questions (shape constraint)
    - Measure Day 2 processing time only
    - Aggregate token usage events (if aggregator provided)
    """

    def __init__(
        self,
        chain: QuestionnaireChain | None = None,
        token_aggregator: SessionTokenAggregator | None = None,
    ):
        logger.info("Initializing QuestionnaireGenerator")
        self.chain = chain or QuestionnaireChain()
        self.token_aggregator = token_aggregator

    def generate(
        self,
        prompt: str,
        intent: IntentAnalysisResult,
        engine_config: EngineConfig | None = None,
    ) -> tuple[list, int, TokenUsageEvent | None]:
        """
        Generate clarification questions for the given prompt and intent.

        Returns:
        - questions: list of generated questions (possibly capped)
        - day2_questionnaire_ms: time spent generating questions (ms)
        """

        logger.info(
            "Starting questionnaire generation",
            extra={"context": {"domain": intent.domain}},
        )

        timer = MetricsCollector()
        resolved_config = resolve_engine_config(engine_config)

        with timer.track():
            questions, token_event = self.chain.run(
                prompt=prompt,
                intent_summary=intent.intent_summary,
                domain=intent.domain,
                engine_config=resolved_config,
            )

        # ---- Token aggregation (side effect) ----
        if token_event and self.token_aggregator:
            self.token_aggregator.add(token_event)

        original_count = len(questions)

        if original_count > DEFAULT_MAX_QUESTIONS:
            questions = questions[: DEFAULT_MAX_QUESTIONS]

            logger.info(
                "Applied questionnaire question cap",
                extra={
                    "context": {
                        "domain": intent.domain,
                        "original_count": original_count,
                        "capped_count": len(questions),
                        "max_questions": DEFAULT_MAX_QUESTIONS,
                    }
                },
            )

        day2_ms = int(timer.processing_time_ms)

        logger.info(
            "Questionnaire generation completed",
            extra={
                "context": {
                    "domain": intent.domain,
                    "question_count": len(questions),
                    "day2_questionnaire_ms": day2_ms,
                }
            },
        )

        return questions, day2_ms, token_event
