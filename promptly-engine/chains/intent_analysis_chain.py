from langchain_openai import ChatOpenAI
from langchain_core.output_parsers import PydanticOutputParser

from models.engine_types import IntentAnalysisResult
from prompts.intent_analysis import INTENT_ANALYSIS_PROMPT
from utils.config import (
    DEFAULT_MODEL,
    DEFAULT_TEMPERATURE,
    build_reasoning_options,
)
from utils.logger import get_logger
from metrics.token_extractor import extract_token_usage
from metrics.token_usage_event import TokenUsageEvent
from utils.engine_config import EngineConfig
from utils.llm_response import extract_text_content


logger = get_logger("intent_analysis_chain")


class IntentAnalysisChain:
    """
    LangChain composition for intent analysis.

    This class owns:
    - model selection
    - prompt wiring
    - structured output parsing
    - token usage extraction (returned to caller)
    """

    def __init__(self):
        self.parser = PydanticOutputParser(
            pydantic_object=IntentAnalysisResult
        )

    def run(
        self,
        prompt: str,
        engine_config: EngineConfig,
    ) -> tuple[IntentAnalysisResult, TokenUsageEvent | None]:
        logger.info(
            "Initializing IntentAnalysisChain",
            extra={
                "context": {
                    "model": DEFAULT_MODEL,
                    "temperature": DEFAULT_TEMPERATURE,
                }
            },
        )

        llm = ChatOpenAI(
            model=DEFAULT_MODEL,
            temperature=DEFAULT_TEMPERATURE,
            **build_reasoning_options(DEFAULT_MODEL),
        )

        logger.info("Running intent analysis chain")

        # 1. Build messages
        messages = INTENT_ANALYSIS_PROMPT.format_messages(
            prompt=prompt,
            format_instructions=self.parser.get_format_instructions(),
        )

        # 2. Call LLM directly
        llm_response = llm.invoke(messages)

        # 3. Extract token usage
        token_event = extract_token_usage(
            llm_response,
            stage="intent_analysis",
            model=llm.model_name,
        )

        if token_event:
            logger.info(
                "Token usage captured",
                extra={"context": token_event.model_dump()},
            )

        # 4. Parse structured output
        result = self.parser.parse(extract_text_content(llm_response))

        logger.info(
            "Intent analysis chain completed",
            extra={
                "context": {
                    "domain": result.domain,
                    "confidence": result.confidence,
                }
            },
        )

        return result, token_event
