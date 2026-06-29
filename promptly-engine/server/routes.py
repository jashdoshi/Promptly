"""HTTP routes for the engine service."""

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from analyzer.intent_analyzer import IntentAnalyzer
from analyzer.questionnaire_generator import QuestionnaireGenerator
from analyzer.prompt_optimizer import PromptOptimizer
from models.engine_types import PromptDomain, IntentAnalysisResult
from models.context_models import PromptContext
from models.answer_models import QuestionAnswer
from utils.engine_config import EngineConfig
from utils.logger import get_logger

from server.schemas import (
    IntentAnalyzeRequest,
    IntentAnalyzeResponse,
    QuestionnaireRequest,
    QuestionnaireResponse,
    OptimizeRequest,
    OptimizeResponse,
)


logger = get_logger("engine_service_routes")

router = APIRouter()


def _intent_to_domain(intent: str) -> PromptDomain:
    if intent == "IMAGE":
        return PromptDomain.image
    if intent == "VIDEO":
        return PromptDomain.video
    return PromptDomain.generic


def _build_answers(answers_payload) -> list[QuestionAnswer]:
    if isinstance(answers_payload, list):
        answers = []
        for item in answers_payload:
            if not isinstance(item, dict):
                continue
            answers.append(
                QuestionAnswer(
                    question_id=item.get("question_id", ""),
                    selected_options=item.get("selected_options"),
                    other_text=item.get("other_text"),
                )
            )
        return answers

    if isinstance(answers_payload, dict):
        answers = []
        for qid, value in answers_payload.items():
            if isinstance(value, list):
                answers.append(
                    QuestionAnswer(
                        question_id=qid,
                        selected_options=value,
                        other_text=None,
                    )
                )
            else:
                answers.append(
                    QuestionAnswer(
                        question_id=qid,
                        selected_options=None,
                        other_text=str(value),
                    )
                )
        return answers

    return []


@router.post("/intent/analyze", response_model=IntentAnalyzeResponse)
def analyze_intent(body: IntentAnalyzeRequest):
    """Analyze prompt intent. Model is ignored per engine rules."""
    logger.debug(
        "Intent analysis request",
        extra={"context": {"prompt_length": len(body.prompt)}},
    )
    result, _, token_event = IntentAnalyzer().analyze(body.prompt)
    return IntentAnalyzeResponse(
        analyzed_intent=result.domain.value.upper(),
        confidence=result.confidence,
        intent_summary=result.intent_summary,
        token_usage=token_event.model_dump() if token_event else None,
    )


@router.post(
    "/questionnaire/generate", response_model=QuestionnaireResponse
)
def generate_questionnaire(body: QuestionnaireRequest):
    """Generate clarification questions using model override."""
    logger.debug(
        "Questionnaire request",
        extra={
            "context": {
                "prompt_length": len(body.prompt),
                "intent": body.intent,
            }
        },
    )
    engine_config = EngineConfig(questionnaire_model=body.model)
    intent = IntentAnalysisResult(
        domain=_intent_to_domain(body.intent),
        confidence=1.0,
        intent_summary="",
    )
    questions, _, token_event = QuestionnaireGenerator().generate(
        prompt=body.prompt,
        intent=intent,
        engine_config=engine_config,
    )
    serialized = [q.model_dump() for q in questions]
    return QuestionnaireResponse(
        questions=serialized,
        token_usage=token_event.model_dump() if token_event else None,
    )


@router.post("/optimize", response_model=OptimizeResponse)
def optimize(body: OptimizeRequest):
    """Generate optimized prompt using model override."""
    logger.debug(
        "Optimize request",
        extra={
            "context": {
                "prompt_length": len(body.original_prompt),
                "intent": body.intent,
            }
        },
    )
    engine_config = EngineConfig(optimizer_model=body.model)
    intent_summary = body.context.get("intent_summary", "")
    answers = _build_answers(body.context.get("answers"))
    context = PromptContext(
        original_prompt=body.original_prompt,
        domain=_intent_to_domain(body.intent),
        intent_summary=intent_summary,
        answers=answers,
    )
    optimized, token_event = PromptOptimizer().optimize(
        context=context,
        day1_intent_ms=0,
        day2_questionnaire_ms=0,
        day3_context_ms=0,
        engine_config=engine_config,
    )
    word_count_delta = len(optimized.prompt_text.split()) - len(
        body.original_prompt.split()
    )
    return OptimizeResponse(
        optimized_prompt=optimized.prompt_text,
        metrics={
            "processing_time_ms": optimized.metrics.processing_time.day4_optimization_ms
            if optimized.metrics and optimized.metrics.processing_time
            else 0,
            "word_count_delta": word_count_delta,
        },
        token_usage=token_event.model_dump() if token_event else None,
    )


@router.post("/optimize/stream")
def optimize_stream(body: OptimizeRequest):
    """
    Stream an optimized prompt as plain text chunks.

    Notes:
    - This endpoint intentionally streams ONLY the final prompt text tokens.
    - It does not expose chain-of-thought or intermediate reasoning.
    - Token usage is not currently reported for streamed runs (depends on provider support).
    """
    logger.debug(
        "Optimize stream request",
        extra={
            "context": {
                "prompt_length": len(body.original_prompt),
                "intent": body.intent,
            }
        },
    )

    engine_config = EngineConfig(optimizer_model=body.model)
    intent_summary = body.context.get("intent_summary", "")
    answers = _build_answers(body.context.get("answers"))
    context = PromptContext(
        original_prompt=body.original_prompt,
        domain=_intent_to_domain(body.intent),
        intent_summary=intent_summary,
        answers=answers,
    )

    # Reuse the same prompt routing as the non-stream optimize path.
    from chains.prompt_optimizer_chain import PromptOptimizerChain

    prompt_template = PromptOptimizerChain()._select_prompt(context.domain)
    messages = prompt_template.format_messages(context=context.model_dump_json())

    # Use LangChain streaming to yield incremental content as it is generated.
    from langchain_openai import ChatOpenAI
    from utils.config import DEFAULT_TEMPERATURE, build_reasoning_options
    from utils.llm_response import extract_text_content
    from utils.prompt_output_sanitizer import GenericStreamSanitizer

    llm = ChatOpenAI(
        model=engine_config.optimizer_model,
        temperature=DEFAULT_TEMPERATURE,
        streaming=True,
        **build_reasoning_options(engine_config.optimizer_model),
    )
    stream_sanitizer = (
        GenericStreamSanitizer()
        if context.domain == PromptDomain.generic
        else None
    )

    def generate():
        try:
            for chunk in llm.stream(messages):
                delta = extract_text_content(chunk)
                if not delta:
                    continue

                if stream_sanitizer:
                    safe_delta = stream_sanitizer.feed(delta)
                    if safe_delta:
                        yield safe_delta
                    continue

                yield delta

            if stream_sanitizer:
                tail = stream_sanitizer.finish()
                if tail:
                    yield tail
                if stream_sanitizer.changed:
                    logger.info(
                        "Optimize stream output sanitized",
                        extra={
                            "context": {
                                "domain": context.domain,
                                "sanitized": True,
                                "reason": stream_sanitizer.reason
                                or "unknown",
                            }
                        },
                    )
        except Exception as exc:
            logger.error(
                "Optimize stream failed",
                extra={"context": {"error": str(exc)}},
            )
            # Let the connection end; the caller will surface a generic error.
            return

    return StreamingResponse(generate(), media_type="text/plain")
