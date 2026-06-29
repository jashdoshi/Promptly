from langchain_openai import ChatOpenAI
from langchain_core.output_parsers import PydanticOutputParser

from utils.config import DEFAULT_TEMPERATURE, build_reasoning_options
from utils.logger import get_logger
from models.questionnaire_models import QuestionnaireResponse
from prompts.questionnaire.generic import QUESTIONNAIRE_GENERIC_PROMPT
from prompts.questionnaire.image import QUESTIONNAIRE_IMAGE_PROMPT
from prompts.questionnaire.video import QUESTIONNAIRE_VIDEO_PROMPT
from models.engine_types import PromptDomain
from metrics.token_extractor import extract_token_usage
from metrics.token_usage_event import TokenUsageEvent
from utils.engine_config import EngineConfig
from utils.llm_response import extract_text_content


logger = get_logger("questionnaire_chain")


class QuestionnaireChain:
    """
    LangChain composition for questionnaire generation.

    Owns:
    - prompt routing by domain
    - model invocation
    - structured parsing
    - token usage extraction (returned to caller)
    """

    def __init__(self):
        self.parser = PydanticOutputParser(
            pydantic_object=QuestionnaireResponse
        )

    def _select_prompt(self, domain: PromptDomain):
        if domain == PromptDomain.image:
            prompt_type = "image"
            prompt = QUESTIONNAIRE_IMAGE_PROMPT
        elif domain == PromptDomain.video:
            prompt_type = "video"
            prompt = QUESTIONNAIRE_VIDEO_PROMPT
        else:
            prompt_type = "generic"
            prompt = QUESTIONNAIRE_GENERIC_PROMPT

        logger.info(
            "Selected questionnaire prompt",
            extra={
                "context": {
                    "domain": domain,
                    "prompt_type": prompt_type,
                }
            },
        )

        return prompt

    def run(
        self,
        prompt: str,
        intent_summary: str,
        domain: PromptDomain,
        engine_config: EngineConfig,
    ) -> tuple[list, TokenUsageEvent | None]:
        logger.info(
            "Initializing QuestionnaireChain",
            extra={
                "context": {
                    "model": engine_config.questionnaire_model,
                    "temperature": DEFAULT_TEMPERATURE,
                }
            },
        )

        llm = ChatOpenAI(
            model=engine_config.questionnaire_model,
            temperature=DEFAULT_TEMPERATURE,
            **build_reasoning_options(engine_config.questionnaire_model),
        )

        logger.info(
            "Starting questionnaire generation",
            extra={
                "context": {
                    "domain": domain,
                }
            },
        )

        prompt_template = self._select_prompt(domain)

        # 1. Build messages
        messages = prompt_template.format_messages(
            prompt=prompt,
            intent_summary=intent_summary,
            format_instructions=self.parser.get_format_instructions(),
        )

        # 2. Call LLM directly
        llm_response = llm.invoke(messages)

        # 3. Extract token usage
        token_event = extract_token_usage(
            llm_response,
            stage="questionnaire",
            model=llm.model_name,
        )

        if token_event:
            logger.info(
                "Token usage captured",
                extra={"context": token_event.model_dump()},
            )

        # 4. Parse structured output
        parsed = self.parser.parse(extract_text_content(llm_response))
        questions = parsed.questions

        logger.info(
            "Questionnaire generation completed",
            extra={
                "context": {
                    "domain": domain,
                    "question_count": len(questions),
                }
            },
        )

        return questions, token_event
