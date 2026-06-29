from chains.intent_analysis_chain import IntentAnalysisChain
from models.engine_types import IntentAnalysisResult
from metrics.token_usage_event import TokenUsageEvent
from utils.logger import get_logger
from metrics.metrics_collector import MetricsCollector
from metrics.session_token_aggregator import SessionTokenAggregator
from utils.engine_config import EngineConfig, resolve_engine_config


logger = get_logger("intent_analyzer")


class IntentAnalyzer:
    """
    Day 1: Intent analysis.

    Responsibilities:
    - Run intent analysis chain
    - Measure Day 1 processing time only
    - Aggregate token usage events (if aggregator provided)
    - Expose intent result without leaking chain internals
    """

    def __init__(
        self,
        chain: IntentAnalysisChain | None = None,
        token_aggregator: SessionTokenAggregator | None = None,
    ):
        self.chain = chain or IntentAnalysisChain()
        self.token_aggregator = token_aggregator

    def analyze(
        self,
        prompt: str,
        engine_config: EngineConfig | None = None,
    ) -> tuple[IntentAnalysisResult, int, TokenUsageEvent | None]:
        logger.info("Starting intent analysis")

        resolved_config = resolve_engine_config(engine_config)
        timer = MetricsCollector()

        with timer.track():
            result, token_event = self.chain.run(
                prompt,
                engine_config=resolved_config,
            )

        if token_event and self.token_aggregator:
            self.token_aggregator.add(token_event)

        day1_ms = int(timer.processing_time_ms)

        logger.info(
            "Intent analysis completed",
            extra={
                "context": {
                    "domain": result.domain,
                    "confidence": result.confidence,
                    "day1_intent_ms": day1_ms,
                }
            },
        )

        return result, day1_ms, token_event
