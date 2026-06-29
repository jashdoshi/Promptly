from langchain_openai import ChatOpenAI
from langchain_core.output_parsers import StrOutputParser

from utils.config import DEFAULT_TEMPERATURE, build_reasoning_options
from utils.logger import get_logger
from models.engine_types import PromptDomain
from models.context_models import PromptContext
from models.optimized_prompt_models import OptimizedPrompt
from prompts.optimizer.generic import OPTIMIZER_GENERIC_PROMPT
from prompts.optimizer.image import OPTIMIZER_IMAGE_PROMPT
from prompts.optimizer.video import OPTIMIZER_VIDEO_PROMPT
from metrics.token_extractor import extract_token_usage
from metrics.token_usage_event import TokenUsageEvent
from utils.engine_config import EngineConfig
from utils.llm_response import extract_text_content
from utils.prompt_output_sanitizer import (
    detect_generic_sanitization_reason,
    sanitize_generic_prompt_output,
)


logger = get_logger("prompt_optimizer_chain")


class PromptOptimizerChain:
    """
    LangChain composition for Day 4 prompt optimization.

    Owns:
    - optimizer prompt routing
    - LLM invocation
    - free-form prompt synthesis
    - token usage extraction (returned to caller)
    """

    def __init__(self):
        self.parser = StrOutputParser()

    def _select_prompt(self, domain: PromptDomain):
        if domain == PromptDomain.image:
            return OPTIMIZER_IMAGE_PROMPT
        if domain == PromptDomain.video:
            return OPTIMIZER_VIDEO_PROMPT
        return OPTIMIZER_GENERIC_PROMPT

    def run(
        self,
        context: PromptContext,
        engine_config: EngineConfig,
    ) -> tuple[OptimizedPrompt, TokenUsageEvent | None]:
        logger.info(
            "Initializing PromptOptimizerChain",
            extra={
                "context": {
                    "model": engine_config.optimizer_model,
                    "temperature": DEFAULT_TEMPERATURE,
                }
            },
        )

        llm = ChatOpenAI(
            model=engine_config.optimizer_model,
            temperature=DEFAULT_TEMPERATURE,
            **build_reasoning_options(engine_config.optimizer_model),
        )

        prompt_template = self._select_prompt(context.domain)

        logger.info(
            "Running prompt optimization",
            extra={
                "context": {
                    "domain": context.domain,
                    "context_version": context.context_version,
                }
            },
        )

        # ---- Step 1: Build messages ----
        messages = prompt_template.format_messages(
            context=context.model_dump_json()
        )

        # ---- Step 2: Call LLM directly ----
        llm_response = llm.invoke(messages)

        # ---- Step 3: Extract token usage ----
        token_event = extract_token_usage(
            llm_response,
            stage="prompt_optimization",
            model=llm.model_name,
        )

        if token_event:
            logger.info(
                "Token usage captured",
                extra={"context": token_event.model_dump()},
            )

        # ---- Step 4: Parse content ----
        optimized_text = extract_text_content(llm_response).strip()
        if context.domain == PromptDomain.generic:
            sanitize_reason = detect_generic_sanitization_reason(
                optimized_text
            )
            optimized_text, was_sanitized = sanitize_generic_prompt_output(
                optimized_text
            )
            if was_sanitized:
                logger.info(
                    "Prompt optimization output sanitized",
                    extra={
                        "context": {
                            "domain": context.domain,
                            "sanitized": True,
                            "reason": sanitize_reason or "unknown",
                        }
                    },
                )

        result = OptimizedPrompt(
            prompt_text=optimized_text,
            domain=context.domain,
            context_version=context.context_version,
            engine_version=context.engine_version,
        )

        logger.info(
            "Prompt optimization completed",
            extra={
                "context": {
                    "domain": result.domain,
                    "optimizer_version": result.optimizer_version,
                    "prompt_length": len(result.prompt_text),
                }
            },
        )

        return result, token_event
