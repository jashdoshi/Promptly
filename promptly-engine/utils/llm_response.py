"""
Helpers for normalizing LangChain AIMessage content.
"""

from langchain_core.messages import AIMessage


def extract_text_content(message: AIMessage) -> str:
    """
    Convert AIMessage content into plain text.

    GPT-5/Responses-style payloads may return list-based content blocks instead
    of a raw string. We extract only output text blocks to avoid mixing
    non-answer metadata (e.g., reasoning blocks) into parser inputs.
    """
    content = message.content
    if isinstance(content, str):
        return content

    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
                continue
            if not isinstance(block, dict):
                continue

            block_type = block.get("type")
            text_value = block.get("text")

            if isinstance(text_value, str) and (
                block_type in {"text", "output_text"} or block_type is None
            ):
                parts.append(text_value)
                continue

            # Defensive: some providers nest text in a dict payload.
            if isinstance(text_value, dict):
                nested = text_value.get("value")
                if isinstance(nested, str) and (
                    block_type in {"text", "output_text"} or block_type is None
                ):
                    parts.append(nested)

        if parts:
            return "".join(parts)

    # Fallback to LangChain's canonical text extractor.
    # Newer LangChain versions expose `text` as a property.
    text_attr = getattr(message, "text", "")
    if isinstance(text_attr, str):
        return text_attr
    if callable(text_attr):
        return text_attr()
    return ""
