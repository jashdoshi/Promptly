from typing import Optional
from langchain_core.messages import AIMessage
from metrics.token_usage_event import TokenUsageEvent


def extract_token_usage(
    llm_response: AIMessage,
    *,
    stage: str,
    model: str,
) -> Optional[TokenUsageEvent]:
    """
    Extract token usage from a LangChain AIMessage.

    Returns None if token usage is unavailable.
    """

    usage = llm_response.response_metadata.get("token_usage")
    if not usage:
        return None

    return TokenUsageEvent(
        stage=stage,
        model=model,
        prompt_tokens=usage.get("prompt_tokens", 0),
        completion_tokens=usage.get("completion_tokens", 0),
        total_tokens=usage.get("total_tokens", 0),
    )
